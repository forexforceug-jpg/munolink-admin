import React, { useEffect, useMemo, useState } from 'react';
import {
  FiAlertCircle,
  FiCheckCircle,
  FiCornerDownRight,
  FiEye,
  FiImage,
  FiMessageCircle,
  FiMessageSquare,
  FiSend,
  FiTrash2,
  FiUsers,
  FiXCircle,
} from 'react-icons/fi';
import { db } from '../lib/db';
import {
  badgeStyle,
  card,
  colors,
  ghostButton,
  input,
  initials,
  primaryButton,
  radii,
  timeAgo,
} from '../lib/theme';
import {
  ConfirmDialog,
  Drawer,
  EmptyState,
  Notice,
  SearchInput,
  SkeletonTable,
  StatCard,
  TableShell,
  Td,
  Th,
  Toolbar,
} from './ui';

const PAGE_SIZE = 12;

function number(value) {
  return Number(value || 0);
}

function dateLabel(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function dateTimeLabel(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function truncate(value, length = 90) {
  const text = String(value || '').trim();
  if (!text) return '';
  return text.length > length ? `${text.slice(0, length)}…` : text;
}

function Avatar({ name, src, size = 32 }) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        style={{ width: size, height: size, borderRadius: 9, objectFit: 'cover', flexShrink: 0 }}
      />
    );
  }
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 9,
        background: colors.primarySoft,
        color: colors.primary,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 10,
        fontWeight: 800,
        flexShrink: 0,
      }}
    >
      {initials(name)}
    </span>
  );
}

export default function CommentsPanel({
  comments,
  setComments,
  users,
  catalog,
  services,
  loading,
  error,
  onNotice,
}) {
  const [search, setSearch] = useState('');
  const [approval, setApproval] = useState('all');
  const [kind, setKind] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [replyTarget, setReplyTarget] = useState('author');
  const [replyMessage, setReplyMessage] = useState('');
  const [replySending, setReplySending] = useState(false);

  useEffect(() => {
    setReplyTarget('author');
    setReplyMessage('');
  }, [selected?.id]);

  const lookups = useMemo(() => {
    const userMap = new Map((users || []).map((member) => [member.id, member]));
    const postMap = new Map();
    for (const item of catalog || []) postMap.set(item.id, { ...item, __kind: 'product' });
    for (const item of services || []) {
      if (!postMap.has(item.id)) postMap.set(item.id, { ...item, __kind: 'service' });
    }
    const commentMap = new Map((comments || []).map((comment) => [comment.id, comment]));
    return { userMap, postMap, commentMap };
  }, [users, catalog, services, comments]);

  const replyCounts = useMemo(() => {
    const counts = new Map();
    for (const comment of comments || []) {
      if (!comment.parent_id) continue;
      counts.set(comment.parent_id, (counts.get(comment.parent_id) || 0) + 1);
    }
    return counts;
  }, [comments]);

  const enriched = useMemo(
    () =>
      (comments || []).map((comment) => {
        const author = lookups.userMap.get(comment.user_id) || null;
        const post = lookups.postMap.get(comment.post_id) || null;
        const parent = comment.parent_id ? lookups.commentMap.get(comment.parent_id) || null : null;
        return {
          ...comment,
          author,
          authorName: author?.full_name || author?.email || 'Unknown user',
          post,
          postName: post?.name || 'Deleted or unavailable post',
          parent,
          isReply: Boolean(comment.parent_id),
        };
      }),
    [comments, lookups]
  );

  const stats = useMemo(
    () => ({
      total: enriched.length,
      visible: enriched.filter((row) => row.is_approved).length,
      hidden: enriched.filter((row) => !row.is_approved).length,
      replies: enriched.filter((row) => row.isReply).length,
      commenters: new Set(enriched.map((row) => row.user_id).filter(Boolean)).size,
      posts: new Set(enriched.map((row) => row.post_id).filter(Boolean)).size,
    }),
    [enriched]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return enriched.filter((row) => {
      if (approval === 'visible' && !row.is_approved) return false;
      if (approval === 'hidden' && row.is_approved) return false;
      if (kind === 'comments' && row.isReply) return false;
      if (kind === 'replies' && !row.isReply) return false;
      if (!query) return true;
      return [row.content, row.authorName, row.author?.email, row.postName, row.parent?.content]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [enriched, search, approval, kind]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const applyPatch = (commentId, patch) => {
    setComments((current) =>
      current.map((row) => (row.id === commentId ? { ...row, ...patch } : row))
    );
    setSelected((current) => (current?.id === commentId ? { ...current, ...patch } : current));
  };

  const updateApproval = async (comment) => {
    if (!comment) return;
    const next = !comment.is_approved;
    setProcessing(true);
    try {
      const result = await db('comments')
        .update({ is_approved: next, updated_at: new Date().toISOString() })
        .eq('id', comment.id);
      if (result.error) throw new Error(result.error.message);
      applyPatch(comment.id, { is_approved: next });
      onNotice?.({
        tone: next ? 'success' : 'warning',
        message: next ? 'Comment is visible in the app again.' : 'Comment hidden from the app.',
      });
    } catch (updateError) {
      onNotice?.({ tone: 'danger', message: updateError.message || 'Could not update comment.' });
    } finally {
      setProcessing(false);
    }
  };

  const deleteComment = async () => {
    if (!deleteTarget) return;
    setProcessing(true);
    try {
      const result = await db('comments').delete().eq('id', deleteTarget.id);
      if (result.error) throw new Error(result.error.message);
      setComments((current) => current.filter((row) => row.id !== deleteTarget.id));
      if (selected?.id === deleteTarget.id) setSelected(null);
      setDeleteTarget(null);
      onNotice?.({ tone: 'success', message: 'Comment deleted.' });
    } catch (deleteError) {
      onNotice?.({ tone: 'danger', message: deleteError.message || 'Could not delete comment.' });
    } finally {
      setProcessing(false);
    }
  };

  const ownerId = selected?.post?.user_id || selected?.post?.owner_id || null;
  const owner = ownerId ? lookups.userMap.get(ownerId) || null : null;
  const ownerName = owner?.full_name || owner?.email || 'the post owner';
  const replyRecipientId = replyTarget === 'owner' ? ownerId : selected?.user_id || null;
  const replyRecipientName = replyTarget === 'owner' ? ownerName : selected?.authorName;

  const sendReply = async () => {
    if (!selected) return;
    const message = replyMessage.trim();
    if (!message) return;
    if (!replyRecipientId) {
      onNotice?.({ tone: 'danger', message: 'This recipient is unavailable for the selected comment.' });
      return;
    }
    setReplySending(true);
    try {
      const payload = {
        kind: 'comment_reply',
        comment_id: selected.id,
        comment_text: selected.content || '',
        comment_author: selected.authorName || 'a user',
        post_id: selected.post_id || null,
        post_title: selected.postName || null,
        recipient: replyTarget,
        admin_message: message,
      };
      const result = await db('notifications').insert({
        user_id: replyRecipientId,
        type: 'comment_reply',
        title:
          replyTarget === 'owner'
            ? 'Munolink replied about a comment on your post'
            : 'Munolink replied to your comment',
        body: message,
        data: payload,
        read: false,
        created_at: new Date().toISOString(),
      });
      if (result.error) throw new Error(result.error.message);
      onNotice?.({
        tone: 'success',
        message: `Reply sent to ${replyRecipientName} in Munolink Updates.`,
      });
      setReplyMessage('');
    } catch (replyError) {
      onNotice?.({ tone: 'danger', message: replyError.message || 'Could not send reply.' });
    } finally {
      setReplySending(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="danger">
            <FiAlertCircle size={13} /> {error}
          </Notice>
        </div>
      )}

      <div style={styles.statsGrid}>
        <StatCard
          icon={FiMessageSquare}
          label="Total comments"
          value={stats.total}
          detail={`${stats.posts} posts discussed`}
          tone="primary"
        />
        <StatCard
          icon={FiCheckCircle}
          label="Visible"
          value={stats.visible}
          detail="Shown in the feed"
          tone="success"
        />
        <StatCard
          icon={FiXCircle}
          label="Hidden"
          value={stats.hidden}
          detail="Removed from the feed"
          tone="warning"
        />
        <StatCard
          icon={FiCornerDownRight}
          label="Replies"
          value={stats.replies}
          detail="Threaded responses"
          tone="purple"
        />
        <StatCard
          icon={FiUsers}
          label="Commenters"
          value={stats.commenters}
          detail="Unique accounts"
          tone="teal"
        />
        <StatCard
          icon={FiImage}
          label="Posts"
          value={stats.posts}
          detail="With customer comments"
          tone="danger"
        />
      </div>

      <Toolbar>
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="Search comment, author, post…"
          style={{ flex: 1, maxWidth: 330 }}
        />
        <select
          value={approval}
          onChange={(event) => {
            setApproval(event.target.value);
            setPage(1);
          }}
          style={styles.select}
        >
          <option value="all">All statuses ({stats.total})</option>
          <option value="visible">Visible ({stats.visible})</option>
          <option value="hidden">Hidden ({stats.hidden})</option>
        </select>
        <select
          value={kind}
          onChange={(event) => {
            setKind(event.target.value);
            setPage(1);
          }}
          style={styles.select}
        >
          <option value="all">All comments</option>
          <option value="comments">Top-level only</option>
          <option value="replies">Replies only</option>
        </select>
        <span style={styles.resultMeta}>
          {filtered.length} comment{filtered.length === 1 ? '' : 's'} found
        </span>
      </Toolbar>

      {loading ? (
        <SkeletonTable rows={7} columns={8} />
      ) : !paged.length ? (
        <div style={card}>
          <EmptyState
            icon={FiMessageCircle}
            title="No comments found"
            description={
              search || approval !== 'all' || kind !== 'all'
                ? 'No comments match the current filters.'
                : 'Comments customers leave on feed posts will appear here.'
            }
          />
        </div>
      ) : (
        <TableShell>
          <table style={styles.table}>
            <thead>
              <tr>
                <Th>Comment</Th>
                <Th>Author</Th>
                <Th>Post</Th>
                <Th>Type</Th>
                <Th>Replies</Th>
                <Th>Status</Th>
                <Th>Date</Th>
                <Th style={{ textAlign: 'right' }}>View</Th>
              </tr>
            </thead>
            <tbody>
              {paged.map((row) => (
                <tr key={row.id} style={{ cursor: 'pointer' }} onClick={() => setSelected(row)}>
                  <Td>
                    <div style={styles.commentText}>{truncate(row.content, 110) || 'Empty comment'}</div>
                    <div style={styles.muted}>
                      {row.images?.length
                        ? `${row.images.length} image${row.images.length === 1 ? '' : 's'}`
                        : row.is_edited
                          ? 'Edited'
                          : 'No attachments'}
                    </div>
                  </Td>
                  <Td>
                    <div style={styles.person}>
                      <Avatar name={row.authorName} src={row.author?.avatar_url} />
                      <div style={styles.personText}>
                        <span style={styles.personName}>{row.authorName}</span>
                        <span style={styles.muted}>{row.author?.email || 'No email'}</span>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <div style={styles.itemName}>{row.postName}</div>
                    <div style={styles.muted}>{row.post?.category || 'Uncategorised'}</div>
                  </Td>
                  <Td>
                    <span style={badgeStyle(row.isReply ? 'purple' : 'primary')}>
                      {row.isReply ? 'Reply' : 'Comment'}
                    </span>
                    {row.parent && (
                      <div style={styles.muted}>to {truncate(row.parent.content, 28)}</div>
                    )}
                  </Td>
                  <Td>
                    <span style={styles.replyCount}>{replyCounts.get(row.id) || 0}</span>
                  </Td>
                  <Td>
                    <span style={badgeStyle(row.is_approved ? 'success' : 'neutral')}>
                      {row.is_approved ? 'Visible' : 'Hidden'}
                    </span>
                  </Td>
                  <Td>
                    <div style={styles.date}>{dateLabel(row.created_at)}</div>
                    <div style={styles.muted}>{timeAgo(row.created_at)}</div>
                  </Td>
                  <Td>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelected(row);
                        }}
                        style={styles.iconButton}
                        title="View comment"
                      >
                        <FiEye size={13} />
                      </button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={styles.pagination}>
            <span style={styles.pageMeta}>
              Showing {paged.length} of {filtered.length}
            </span>
            <div style={styles.pageControls}>
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={safePage === 1}
                style={{ ...styles.pageButton, opacity: safePage === 1 ? 0.45 : 1 }}
              >
                Previous
              </button>
              <span style={styles.pageInfo}>
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={safePage === totalPages}
                style={{ ...styles.pageButton, opacity: safePage === totalPages ? 0.45 : 1 }}
              >
                Next
              </button>
            </div>
          </div>
        </TableShell>
      )}

      {selected && (
        <Drawer
          title="Comment details"
          subtitle={`${selected.isReply ? 'Reply' : 'Comment'} · ${dateTimeLabel(selected.created_at)}`}
          onClose={() => setSelected(null)}
          width={620}
          footer={
            <>
              <button
                type="button"
                onClick={() => updateApproval(selected)}
                disabled={processing}
                style={{
                  ...(selected.is_approved ? ghostButton : primaryButton),
                  opacity: processing ? 0.65 : 1,
                }}
              >
                {selected.is_approved ? <FiXCircle size={14} /> : <FiCheckCircle size={14} />}
                {selected.is_approved ? 'Hide comment' : 'Show comment'}
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(selected)}
                disabled={processing}
                style={{ ...ghostButton, color: colors.danger }}
              >
                <FiTrash2 size={14} /> Delete
              </button>
            </>
          }
        >
          <div style={styles.drawerBody}>
            <div style={styles.drawerHero}>
              <div style={styles.drawerIcon}>
                {selected.isReply ? (
                  <FiCornerDownRight size={24} />
                ) : (
                  <FiMessageSquare size={24} />
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={styles.drawerTitle}>Comment by {selected.authorName}</div>
                <div style={styles.drawerMetaRow}>
                  <span style={badgeStyle(selected.is_approved ? 'success' : 'neutral')}>
                    {selected.is_approved ? 'Visible' : 'Hidden'}
                  </span>
                  <span style={badgeStyle(selected.isReply ? 'purple' : 'primary')}>
                    {selected.isReply ? 'Reply' : 'Comment'}
                  </span>
                  <span style={styles.drawerTime}>{timeAgo(selected.created_at)}</span>
                </div>
              </div>
            </div>

            <section style={styles.quoteCard}>
              <div style={styles.quoteMark}>“</div>
              <p style={styles.quoteText}>{selected.content || 'No text was provided.'}</p>
            </section>

            {selected.images?.length ? (
              <section style={styles.detailCard}>
                <div style={styles.detailTitle}>Attachments</div>
                <div style={styles.imageRow}>
                  {selected.images.map((image) => (
                    <img key={image} src={image} alt="Comment attachment" style={styles.image} />
                  ))}
                </div>
              </section>
            ) : null}

            <section style={styles.replySection}>
              <div style={styles.detailTitle}>Reply as Munolink</div>
              <p style={styles.replyHint}>
                The reply lands in {replyRecipientName}&apos;s inbox under
                &ldquo;Munolink Updates&rdquo; with this comment highlighted.
              </p>
              <div style={styles.replyTargetRow}>
                <button
                  type="button"
                  onClick={() => setReplyTarget('author')}
                  disabled={!selected.user_id}
                  style={{
                    ...styles.replyTarget,
                    ...(replyTarget === 'author' ? styles.replyTargetActive : {}),
                    opacity: selected.user_id ? 1 : 0.45,
                  }}
                >
                  Comment author
                  <span style={styles.replyTargetName}>{selected.authorName}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReplyTarget('owner')}
                  disabled={!ownerId}
                  style={{
                    ...styles.replyTarget,
                    ...(replyTarget === 'owner' ? styles.replyTargetActive : {}),
                    opacity: ownerId ? 1 : 0.45,
                  }}
                >
                  Post owner
                  <span style={styles.replyTargetName}>{ownerName}</span>
                </button>
              </div>
              <textarea
                value={replyMessage}
                onChange={(event) => setReplyMessage(event.target.value)}
                placeholder="Write the official reply..."
                rows={3}
                style={styles.replyTextarea}
              />
              <div style={styles.replyActions}>
                <span style={styles.replyRecipient}>
                  To: {replyRecipientName}
                </span>
                <button
                  type="button"
                  onClick={sendReply}
                  disabled={!replyMessage.trim() || replySending}
                  style={{
                    ...primaryButton,
                    opacity: !replyMessage.trim() || replySending ? 0.55 : 1,
                  }}
                >
                  <FiSend size={13} />
                  {replySending ? 'Sending...' : 'Send reply'}
                </button>
              </div>
            </section>

            <div style={styles.detailGrid}>
              <section style={styles.detailCard}>
                <div style={styles.detailTitle}>Author</div>
                <div style={styles.person}>
                  <Avatar name={selected.authorName} src={selected.author?.avatar_url} size={38} />
                  <div style={styles.personText}>
                    <span style={styles.personName}>{selected.authorName}</span>
                    <span style={styles.muted}>{selected.author?.email || 'No email on record'}</span>
                  </div>
                </div>
                <div style={styles.kv}>
                  <span>User ID</span>
                  <strong style={styles.mono}>{selected.user_id || '—'}</strong>
                </div>
              </section>

              <section style={styles.detailCard}>
                <div style={styles.detailTitle}>Post</div>
                <div style={styles.person}>
                  <Avatar name={selected.postName} src={selected.post?.images?.[0]} size={38} />
                  <div style={styles.personText}>
                    <span style={styles.personName}>{selected.postName}</span>
                    <span style={styles.muted}>{selected.post?.category || 'Uncategorised'}</span>
                  </div>
                </div>
                <div style={styles.kv}>
                  <span>Post ID</span>
                  <strong style={styles.mono}>{selected.post_id || '—'}</strong>
                </div>
              </section>
            </div>

            <section style={styles.detailCard}>
              <div style={styles.detailTitle}>Context</div>
              {selected.parent && (
                <div style={styles.kv}>
                  <span>Replying to</span>
                  <strong style={styles.parentText}>{truncate(selected.parent.content, 120)}</strong>
                </div>
              )}
              <div style={styles.kv}>
                <span>Replies</span>
                <strong>{number(replyCounts.get(selected.id))}</strong>
              </div>
              <div style={styles.kv}>
                <span>Helpful votes</span>
                <strong>{number(selected.helpful_count)}</strong>
              </div>
              <div style={styles.kv}>
                <span>Edited</span>
                <strong>{selected.is_edited ? 'Yes' : 'No'}</strong>
              </div>
              <div style={styles.kv}>
                <span>Submitted</span>
                <strong>{dateTimeLabel(selected.created_at)}</strong>
              </div>
              <div style={styles.kv}>
                <span>Last updated</span>
                <strong>{dateTimeLabel(selected.updated_at)}</strong>
              </div>
            </section>
          </div>
        </Drawer>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete this comment?"
          description={`"${truncate(deleteTarget.content, 140)}" will be permanently removed. This cannot be undone.`}
          confirmLabel="Delete comment"
          tone="danger"
          loading={processing}
          onConfirm={deleteComment}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

const styles = {
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
    gap: 12,
    marginBottom: 16,
  },
  select: {
    padding: '8px 10px',
    borderRadius: 9,
    border: `1px solid ${colors.border}`,
    background: colors.surfaceAlt,
    color: colors.text,
    fontSize: 11,
    fontWeight: 600,
    outline: 'none',
    cursor: 'pointer',
  },
  resultMeta: {
    marginLeft: 'auto',
    fontSize: 10,
    color: colors.textDim,
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    minWidth: 1000,
  },
  commentText: {
    fontSize: 11.5,
    fontWeight: 700,
    color: colors.text,
    maxWidth: 270,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  muted: {
    marginTop: 2,
    fontSize: 10,
    color: colors.textDim,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    display: 'block',
    maxWidth: 270,
  },
  person: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  personText: {
    display: 'grid',
    minWidth: 0,
  },
  personName: {
    fontSize: 11.5,
    fontWeight: 600,
    color: colors.text,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: 190,
  },
  itemName: {
    fontSize: 11.5,
    fontWeight: 600,
    color: colors.text,
    maxWidth: 180,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  replyCount: {
    fontSize: 11.5,
    fontWeight: 700,
    color: colors.textMuted,
  },
  date: {
    fontSize: 11,
    color: colors.textMuted,
    whiteSpace: 'nowrap',
  },
  iconButton: {
    width: 28,
    height: 28,
    display: 'grid',
    placeItems: 'center',
    borderRadius: 8,
    border: `1px solid ${colors.border}`,
    background: colors.surfaceAlt,
    color: colors.textMuted,
    cursor: 'pointer',
  },
  pagination: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: '12px 14px',
    borderTop: `1px solid ${colors.border}`,
  },
  pageMeta: {
    fontSize: 10,
    color: colors.textDim,
  },
  pageControls: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  pageButton: {
    padding: '7px 11px',
    borderRadius: 8,
    border: `1px solid ${colors.border}`,
    background: colors.surfaceAlt,
    color: colors.text,
    fontSize: 10.5,
    fontWeight: 700,
    cursor: 'pointer',
  },
  pageInfo: {
    fontSize: 10,
    color: colors.textMuted,
  },
  drawerBody: {
    display: 'grid',
    gap: 14,
  },
  drawerHero: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    padding: 15,
    borderRadius: radii.lg,
    background: colors.bgSoft,
    border: `1px solid ${colors.border}`,
  },
  drawerIcon: {
    width: 66,
    height: 66,
    borderRadius: 18,
    display: 'grid',
    placeItems: 'center',
    background: colors.primarySoft,
    border: '1px solid rgba(74,125,255,0.28)',
    color: colors.primary,
    flexShrink: 0,
  },
  drawerTitle: {
    fontSize: 15,
    fontWeight: 800,
    lineHeight: 1.35,
  },
  drawerMetaRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 7,
  },
  drawerTime: {
    fontSize: 10,
    color: colors.textDim,
  },
  quoteCard: {
    position: 'relative',
    padding: '18px 18px 18px 34px',
    borderRadius: radii.md,
    background: colors.surfaceAlt,
    border: `1px solid ${colors.border}`,
  },
  quoteMark: {
    position: 'absolute',
    left: 12,
    top: 4,
    fontSize: 38,
    lineHeight: 1,
    color: colors.primary,
    opacity: 0.6,
    fontFamily: 'Georgia, serif',
  },
  quoteText: {
    margin: 0,
    fontSize: 12,
    lineHeight: 1.7,
    color: colors.text,
    whiteSpace: 'pre-wrap',
  },
  detailGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: 12,
  },
  detailCard: {
    padding: 14,
    borderRadius: radii.md,
    background: colors.surfaceAlt,
    border: `1px solid ${colors.border}`,
  },
  detailTitle: {
    fontSize: 9.5,
    fontWeight: 800,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: colors.textDim,
    marginBottom: 10,
  },
  replySection: {
    padding: 14,
    borderRadius: radii.md,
    background: colors.surfaceAlt,
    border: `1px solid ${colors.border}`,
  },
  replyHint: {
    margin: '0 0 12px',
    fontSize: 10.5,
    lineHeight: 1.6,
    color: colors.textMuted,
  },
  replyTargetRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 8,
    marginBottom: 10,
  },
  replyTarget: {
    display: 'grid',
    gap: 2,
    padding: '9px 12px',
    borderRadius: radii.md,
    border: `1px solid ${colors.border}`,
    background: colors.bgSoft,
    color: colors.textMuted,
    textAlign: 'left',
    fontSize: 10.5,
    fontWeight: 700,
    cursor: 'pointer',
  },
  replyTargetActive: {
    border: `1px solid ${colors.primaryBorder}`,
    background: colors.primarySoft,
    color: colors.primary,
  },
  replyTargetName: {
    fontSize: 10,
    fontWeight: 500,
    color: colors.textDim,
  },
  replyTextarea: {
    ...input,
    minHeight: 74,
    resize: 'vertical',
    fontFamily: 'inherit',
    lineHeight: 1.5,
  },
  replyActions: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 10,
  },
  replyRecipient: {
    fontSize: 10,
    color: colors.textDim,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  kv: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    padding: '6px 0',
    borderBottom: `1px solid ${colors.border}`,
    fontSize: 10.5,
    color: colors.textMuted,
  },
  mono: {
    fontFamily: 'monospace',
    fontSize: 9.5,
    maxWidth: 190,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  parentText: {
    fontSize: 10.5,
    fontWeight: 600,
    color: colors.text,
    maxWidth: 320,
    textAlign: 'right',
    lineHeight: 1.5,
  },
  imageRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
  },
  image: {
    width: 84,
    height: 84,
    borderRadius: 10,
    objectFit: 'cover',
    border: `1px solid ${colors.border}`,
  },
};
