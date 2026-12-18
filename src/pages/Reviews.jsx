import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FiAlertCircle,
  FiCheckCircle,
  FiClock,
  FiEye,
  FiFlag,
  FiMessageSquare,
  FiPauseCircle,
  FiPlayCircle,
  FiRefreshCw,
  FiSend,
  FiStar,
  FiTrash2,
  FiX,
  FiXCircle,
} from 'react-icons/fi';
import { db } from '../lib/db';
import { useAuth } from '../context/AuthContext';
import CommentsPanel from '../components/CommentsPanel';
import {
  badgeStyle,
  card,
  colors,
  ghostButton,
  initials,
  input,
  primaryButton,
  radii,
  timeAgo,
} from '../lib/theme';
import {
  ConfirmDialog,
  Drawer,
  EmptyState,
  Notice,
  PageHeader,
  SearchInput,
  SkeletonTable,
  StatCard,
  TableShell,
  Td,
  Th,
  Toolbar,
} from '../components/ui';

const PAGE_SIZE = 12;

const STATUS_META = {
  published: { label: 'Published', tone: 'success' },
  pending: { label: 'Pending', tone: 'warning' },
  reported: { label: 'Reported', tone: 'danger' },
  hidden: { label: 'Hidden', tone: 'neutral' },
  rejected: { label: 'Rejected', tone: 'danger' },
};

function asArray(result) {
  return Array.isArray(result?.data) ? result.data : [];
}

function number(value) {
  return Number(value || 0);
}

function statusMeta(status) {
  return STATUS_META[status] || {
    label: status ? String(status).replace(/_/g, ' ') : 'Unknown',
    tone: 'neutral',
  };
}

function entityName(entity) {
  if (!entity) return 'Unknown business';
  return (
    entity.name ||
    entity.display_name ||
    entity.full_name ||
    [entity.first_name, entity.last_name].filter(Boolean).join(' ') ||
    entity.email ||
    'Unknown business'
  );
}

function entityImage(entity) {
  return entity?.logo_url || entity?.logo || entity?.profile_image || entity?.cover_image || '';
}

function ownerIdOf(business) {
  if (!business) return null;
  return business.owner_id || business.created_by || null;
}

function isBusinessActive(business) {
  if (!business) return false;
  if (business.__kind === 'provider') return business.is_active !== false;
  if (business.__kind === 'institution') return business.is_open !== false;
  return business.is_open !== false && business.is_active !== false;
}

function businessTableFor(kind) {
  if (kind === 'provider') return 'individual_providers';
  if (kind === 'institution') return 'institutions';
  return 'shops';
}

function businessStatusPayload(kind, active) {
  if (kind === 'provider') return { is_active: active };
  if (kind === 'institution') return { is_open: active };
  return { is_open: active, is_active: active };
}

function businessStatusPatch(kind, active) {
  if (kind === 'provider') return { is_active: active };
  if (kind === 'institution') return { is_open: active };
  return { is_open: active, is_active: active };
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

function Stars({ rating, size = 12 }) {
  const rounded = Math.round(number(rating));
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }} title={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <FiStar
          key={value}
          size={size}
          fill={value <= rounded ? colors.warning : 'transparent'}
          color={value <= rounded ? colors.warning : colors.textDim}
        />
      ))}
    </span>
  );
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

export default function Reviews() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const businessFilter = searchParams.get('business') || '';
  const activeTab = businessFilter
    ? 'reviews'
    : searchParams.get('tab') === 'comments'
      ? 'comments'
      : 'reviews';
  const adminLabel = user?.email || 'Munolink admin';
  const [reviews, setReviews] = useState([]);
  const [comments, setComments] = useState([]);
  const [commentsError, setCommentsError] = useState(null);
  const [users, setUsers] = useState([]);
  const [shops, setShops] = useState([]);
  const [providers, setProviders] = useState([]);
  const [institutions, setInstitutions] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [replyDraft, setReplyDraft] = useState({ customer: '', seller: '' });
  const [sendingReply, setSendingReply] = useState(null);
  const [sellerTarget, setSellerTarget] = useState(null);
  const [suspending, setSuspending] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setCommentsError(null);
    try {
      const results = await Promise.all([
        db('reviews').select('*').order('created_at', { ascending: false }).limit(600),
        db('users').select('id,full_name,email,avatar_url').limit(1000),
        db('shops').select('id,owner_id,name,category,logo_url,city').limit(600),
        db('individual_providers')
          .select('id,created_by,full_name,display_name,profession,profile_image,city')
          .limit(600),
        db('institutions').select('id,created_by,name,type,logo,cover_image,city').limit(600),
        db('catalog').select('id,name,category,images,user_id').limit(1000),
        db('service_catalog').select('id,name,category,images').limit(600),
        db('comments').select('*').order('created_at', { ascending: false }).limit(1000),
      ]);
      if (results[0].error) throw new Error(results[0].error.message);
      setReviews(asArray(results[0]));
      setUsers(asArray(results[1]));
      setShops(asArray(results[2]));
      setProviders(asArray(results[3]));
      setInstitutions(asArray(results[4]));
      setCatalog(asArray(results[5]));
      setServices(asArray(results[6]));
      if (results[7].error) {
        setComments([]);
        setCommentsError(results[7].error.message);
      } else {
        setComments(asArray(results[7]));
      }
    } catch (loadError) {
      setError(loadError.message || 'Could not load reviews.');
      setReviews([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [businessFilter]);

  useEffect(() => {
    setReplyDraft({
      customer: selected?.admin_reply || '',
      seller: selected?.seller_notice || '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  const lookups = useMemo(() => {
    const userMap = new Map(users.map((member) => [member.id, member]));
    const entityMap = new Map();
    for (const shop of shops) entityMap.set(shop.id, { ...shop, __kind: 'shop' });
    for (const provider of providers) {
      if (!entityMap.has(provider.id)) {
        entityMap.set(provider.id, { ...provider, __kind: 'provider' });
      }
    }
    for (const institution of institutions) {
      if (!entityMap.has(institution.id)) {
        entityMap.set(institution.id, { ...institution, __kind: 'institution' });
      }
    }
    const itemMap = new Map();
    for (const item of catalog) itemMap.set(item.id, { ...item, __kind: 'product' });
    for (const item of services) {
      if (!itemMap.has(item.id)) itemMap.set(item.id, { ...item, __kind: 'service' });
    }
    return { userMap, entityMap, itemMap };
  }, [users, shops, providers, institutions, catalog, services]);

  const enriched = useMemo(
    () =>
      reviews.map((review) => {
        const customer = lookups.userMap.get(review.customer_id) || null;
        const business = lookups.entityMap.get(review.business_id) || null;
        const item =
          lookups.itemMap.get(review.product_id) ||
          lookups.itemMap.get(review.service_id) ||
          null;
        return {
          ...review,
          customer,
          customerName: customer?.full_name || customer?.email || 'Anonymous customer',
          business,
          businessName: entityName(business),
          businessImage: entityImage(business),
          businessKind: business?.__kind || 'business',
          item,
          itemName: item?.name || review.title || 'Unspecified item',
          statusInfo: statusMeta(review.status),
        };
      }),
    [reviews, lookups]
  );

  const stats = useMemo(() => {
    const published = enriched.filter((row) => row.status === 'published');
    const total = enriched.length;
    const ratingSum = enriched.reduce((sum, row) => sum + number(row.rating), 0);
    return {
      total,
      published: published.length,
      pending: enriched.filter((row) => row.status === 'pending').length,
      reported: enriched.filter((row) => row.status === 'reported').length,
      hidden: enriched.filter((row) => row.status === 'hidden').length,
      average: total ? (ratingSum / total).toFixed(1) : '0.0',
      fiveStar: enriched.filter((row) => number(row.rating) >= 5).length,
      businesses: new Set(enriched.map((row) => row.business_id).filter(Boolean)).size,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return enriched.filter((row) => {
      if (businessFilter && row.business_id !== businessFilter) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (typeFilter !== 'all' && row.type !== typeFilter) return false;
      if (ratingFilter !== 'all' && Math.round(number(row.rating)) !== Number(ratingFilter)) {
        return false;
      }
      if (!query) return true;
      return [
        row.comment,
        row.title,
        row.customerName,
        row.businessName,
        row.itemName,
        row.reported_reason,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [enriched, search, statusFilter, typeFilter, ratingFilter, businessFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const updateStatus = async (review, status) => {
    if (!review) return;
    setProcessing(true);
    try {
      const result = await db('reviews')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', review.id);
      if (result.error) throw new Error(result.error.message);
      const next = { ...review, status, statusInfo: statusMeta(status) };
      setReviews((current) =>
        current.map((row) => (row.id === review.id ? { ...row, status } : row))
      );
      setSelected((current) => (current?.id === review.id ? next : current));
      setNotice({
        tone: status === 'published' ? 'success' : 'warning',
        message:
          status === 'published'
            ? 'Review published. It is now visible to customers.'
            : status === 'hidden'
              ? 'Review hidden from customers.'
              : 'Review status updated.',
      });
    } catch (updateError) {
      setNotice({ tone: 'danger', message: updateError.message || 'Could not update review.' });
    } finally {
      setProcessing(false);
    }
  };

  const deleteReview = async () => {
    if (!deleteTarget) return;
    setProcessing(true);
    try {
      const result = await db('reviews').delete().eq('id', deleteTarget.id);
      if (result.error) throw new Error(result.error.message);
      setReviews((current) => current.filter((row) => row.id !== deleteTarget.id));
      if (selected?.id === deleteTarget.id) setSelected(null);
      setDeleteTarget(null);
      setNotice({ tone: 'success', message: 'Review deleted.' });
    } catch (deleteError) {
      setNotice({ tone: 'danger', message: deleteError.message || 'Could not delete review.' });
    } finally {
      setProcessing(false);
    }
  };

  const applyReviewPatch = (reviewId, patch) => {
    setReviews((current) =>
      current.map((row) => (row.id === reviewId ? { ...row, ...patch } : row))
    );
    setSelected((current) =>
      current?.id === reviewId ? { ...current, ...patch } : current
    );
  };

  const notifyUser = async (userId, title, body, data, type = 'review_reply') => {
    if (!userId) throw new Error('No recipient is linked to this review.');
    const result = await db('notifications').insert({
      user_id: userId,
      type,
      title,
      body,
      data,
      read: false,
      created_at: new Date().toISOString(),
    });
    if (result.error) throw new Error(result.error.message);
  };

  const sendCustomerReply = async () => {
    if (!selected) return;
    const text = replyDraft.customer.trim();
    if (!text) {
      setNotice({ tone: 'danger', message: 'Write a reply before sending.' });
      return;
    }
    setSendingReply('customer');
    try {
      await notifyUser(selected.customer_id, 'Munolink replied to your review',
        `Hi ${selected.customerName}, this is Munolink admin following up on your review of "${selected.itemName}" at ${selected.businessName}:\n\n${text}`,
        { kind: 'review_reply', review_id: selected.id, business_id: selected.business_id, item_id: selected.product_id || selected.service_id || null }
      );
      const stamp = new Date().toISOString();
      const patch = {
        admin_reply: text,
        admin_replied_at: stamp,
        admin_replied_by: adminLabel,
      };
      const result = await db('reviews').update(patch).eq('id', selected.id);
      applyReviewPatch(selected.id, patch);
      setReplyDraft((current) => ({ ...current, customer: '' }));
      setNotice(
        result.error
          ? {
              tone: 'warning',
              message: `Reply delivered to the customer inbox, but it could not be saved on the review (${result.error.message}). Run the latest review reply SQL to enable that.`,
            }
          : { tone: 'success', message: 'Reply delivered to the customer inbox under Munolink Updates.' }
      );
    } catch (error) {
      setNotice({ tone: 'danger', message: error.message || 'Could not send the reply.' });
    } finally {
      setSendingReply(null);
    }
  };

  const sendSellerMessage = async () => {
    if (!selected?.business) return;
    const text = replyDraft.seller.trim();
    if (!text) {
      setNotice({ tone: 'danger', message: 'Write a message before sending.' });
      return;
    }
    const ownerId = ownerIdOf(selected.business);
    if (!ownerId) {
      setNotice({ tone: 'danger', message: 'This business has no linked owner account to message.' });
      return;
    }
    setSendingReply('seller');
    try {
      await notifyUser(ownerId, 'Munolink message about a customer review',
        `Regarding the review by ${selected.customerName} on "${selected.itemName}":\n\n${text}`,
        { kind: 'seller_message', review_id: selected.id, business_id: selected.business_id, customer_id: selected.customer_id }
      );
      const stamp = new Date().toISOString();
      const patch = { seller_notice: text, seller_notified_at: stamp };
      const result = await db('reviews').update(patch).eq('id', selected.id);
      applyReviewPatch(selected.id, patch);
      setReplyDraft((current) => ({ ...current, seller: '' }));
      setNotice(
        result.error
          ? {
              tone: 'warning',
              message: `Message delivered to the seller inbox, but it could not be saved on the review (${result.error.message}). Run the latest review reply SQL to enable that.`,
            }
          : { tone: 'success', message: 'Message delivered to the seller under Munolink Updates.' }
      );
    } catch (error) {
      setNotice({ tone: 'danger', message: error.message || 'Could not message the seller.' });
    } finally {
      setSendingReply(null);
    }
  };

  const confirmSellerStatus = async () => {
    if (!sellerTarget) return;
    const { business, active } = sellerTarget;
    setSuspending(true);
    try {
      const table = businessTableFor(business.__kind);
      const payload = businessStatusPayload(business.__kind, active);
      const result = await db(table).update(payload).eq('id', business.id);
      if (result.error) throw new Error(result.error.message);
      const patch = businessStatusPatch(business.__kind, active);
      if (business.__kind === 'provider') {
        setProviders((current) =>
          current.map((row) => (row.id === business.id ? { ...row, ...patch } : row))
        );
      } else if (business.__kind === 'institution') {
        setInstitutions((current) =>
          current.map((row) => (row.id === business.id ? { ...row, ...patch } : row))
        );
      } else {
        setShops((current) =>
          current.map((row) => (row.id === business.id ? { ...row, ...patch } : row))
        );
      }
      setSelected((current) =>
        current?.business?.id === business.id
          ? { ...current, business: { ...current.business, ...patch } }
          : current
      );

      let notifyWarning = null;
      const ownerId = ownerIdOf(business);
      if (ownerId) {
        try {
          await notifyUser(
            ownerId,
            active ? 'Your business has been reactivated' : 'Your business has been suspended',
            active
              ? `${business.name || business.full_name || 'Your business'} has been reactivated by Munolink admin.`
              : `${business.name || business.full_name || 'Your business'} was suspended by Munolink admin following a review moderation issue. Contact support to appeal.`,
            { kind: active ? 'business_reactivated' : 'business_suspended', business_id: business.id },
            'account_notice'
          );
        } catch (notifyError) {
          notifyWarning = notifyError.message;
        }
      }

      setNotice({
        tone: notifyWarning ? 'warning' : 'success',
        message: notifyWarning
          ? `Seller ${active ? 'reactivated' : 'suspended'}, but the owner could not be notified: ${notifyWarning}`
          : `Seller ${active ? 'reactivated' : 'suspended'} and notified in their inbox.`,
      });
      setSellerTarget(null);
    } catch (error) {
      setNotice({ tone: 'danger', message: error.message || 'Could not update this seller.' });
    } finally {
      setSuspending(false);
    }
  };

  const changeTab = (tab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'comments') {
      next.set('tab', 'comments');
      next.delete('business');
    } else {
      next.delete('tab');
    }
    setSearchParams(next);
  };

  const clearBusinessFilter = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('business');
    setSearchParams(next);
  };

  const statusOptions = [
    { value: 'all', label: `All statuses (${stats.total})` },
    { value: 'published', label: `Published (${stats.published})` },
    { value: 'pending', label: `Pending (${stats.pending})` },
    { value: 'reported', label: `Reported (${stats.reported})` },
    { value: 'hidden', label: `Hidden (${stats.hidden})` },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Trust and quality"
        title="Reviews"
        subtitle={
          activeTab === 'comments'
            ? 'Moderate the comments customers leave on feed posts. Hide abusive replies or delete content that breaks the rules.'
            : 'Moderate customer reviews for products and services. Publish genuine feedback, hide abusive content and investigate reported reviews.'
        }
        actions={
          <button type="button" onClick={loadData} disabled={loading} style={primaryButton}>
            <FiRefreshCw size={14} /> {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        }
      />

      <div style={styles.tabs}>
        <button
          type="button"
          onClick={() => changeTab('reviews')}
          style={{ ...styles.tab, ...(activeTab === 'reviews' ? styles.tabActive : {}) }}
        >
          <FiStar size={13} /> Reviews
          <span style={styles.tabCount}>{reviews.length}</span>
        </button>
        <button
          type="button"
          onClick={() => changeTab('comments')}
          style={{ ...styles.tab, ...(activeTab === 'comments' ? styles.tabActive : {}) }}
        >
          <FiMessageSquare size={13} /> Comments
          <span style={styles.tabCount}>{comments.length}</span>
        </button>
      </div>

      {notice && (
        <div style={{ marginBottom: 14 }}>
          <Notice tone={notice.tone}>{notice.message}</Notice>
        </div>
      )}

      {error && (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="danger">
            <FiAlertCircle size={13} /> {error}
          </Notice>
        </div>
      )}

      {businessFilter && (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="primary">
            Showing reviews for one business only.{' '}
            <button
              type="button"
              onClick={clearBusinessFilter}
              style={{
                border: 'none',
                background: 'transparent',
                color: colors.primary,
                fontWeight: 800,
                fontSize: 11,
                cursor: 'pointer',
                padding: 0,
                textDecoration: 'underline',
              }}
            >
              Show all reviews
            </button>
          </Notice>
        </div>
      )}

      {activeTab === 'comments' ? (
        <CommentsPanel
          comments={comments}
          setComments={setComments}
          users={users}
          catalog={catalog}
          services={services}
          loading={loading}
          error={commentsError}
          onNotice={setNotice}
        />
      ) : (
        <>
      <div style={styles.statsGrid}>
        <StatCard
          icon={FiMessageSquare}
          label="Total reviews"
          value={stats.total}
          detail={`${stats.businesses} businesses reviewed`}
          tone="primary"
        />
        <StatCard
          icon={FiCheckCircle}
          label="Published"
          value={stats.published}
          detail="Visible to customers"
          tone="success"
        />
        <StatCard
          icon={FiClock}
          label="Pending"
          value={stats.pending}
          detail="Awaiting moderation"
          tone="warning"
        />
        <StatCard
          icon={FiFlag}
          label="Reported"
          value={stats.reported}
          detail="Needs investigation"
          tone="danger"
        />
        <StatCard
          icon={FiStar}
          label="Average rating"
          value={`${stats.average} / 5`}
          detail={`${stats.fiveStar} five-star reviews`}
          tone="purple"
        />
        <StatCard
          icon={FiEye}
          label="Hidden"
          value={stats.hidden}
          detail="Removed from public view"
          tone="teal"
        />
      </div>

      <Toolbar>
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="Search review, customer, business…"
          style={{ flex: 1, maxWidth: 330 }}
        />
        <select
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
          style={styles.select}
        >
          {statusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(event) => {
            setTypeFilter(event.target.value);
            setPage(1);
          }}
          style={styles.select}
        >
          <option value="all">All types</option>
          <option value="product">Product reviews</option>
          <option value="service">Service reviews</option>
        </select>
        <select
          value={ratingFilter}
          onChange={(event) => {
            setRatingFilter(event.target.value);
            setPage(1);
          }}
          style={styles.select}
        >
          <option value="all">All ratings</option>
          <option value="5">5 stars</option>
          <option value="4">4 stars</option>
          <option value="3">3 stars</option>
          <option value="2">2 stars</option>
          <option value="1">1 star</option>
        </select>
        <span style={styles.resultMeta}>
          {filtered.length} review{filtered.length === 1 ? '' : 's'} found
        </span>
      </Toolbar>

      {loading ? (
        <SkeletonTable rows={7} columns={9} />
      ) : !paged.length ? (
        <div style={card}>
          <EmptyState
            icon={FiMessageSquare}
            title="No reviews found"
            description={
              search || statusFilter !== 'all' || typeFilter !== 'all' || ratingFilter !== 'all'
                ? 'No reviews match the current filters.'
                : 'Customer product and service reviews will appear here.'
            }
          />
        </div>
      ) : (
        <TableShell>
          <table style={styles.table}>
            <thead>
              <tr>
                <Th>Review</Th>
                <Th>Customer</Th>
                <Th>Business</Th>
                <Th>Item</Th>
                <Th>Rating</Th>
                <Th>Type</Th>
                <Th>Status</Th>
                <Th>Date</Th>
                <Th style={{ textAlign: 'right' }}>View</Th>
              </tr>
            </thead>
            <tbody>
              {paged.map((row) => (
                <tr key={row.id} style={{ cursor: 'pointer' }} onClick={() => setSelected(row)}>
                  <Td>
                    <div style={styles.reviewTitle}>
                      {row.title || row.comment?.slice(0, 48) || 'Untitled review'}
                    </div>
                    <div style={styles.muted}>{row.comment?.slice(0, 72) || 'No comment'}</div>
                  </Td>
                  <Td>
                    <div style={styles.person}>
                      <Avatar name={row.customerName} src={row.customer?.avatar_url} />
                      <div style={styles.personText}>
                        <span style={styles.personName}>{row.customerName}</span>
                        <span style={styles.muted}>{row.customer?.email || 'No email'}</span>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <div style={styles.person}>
                      <Avatar name={row.businessName} src={row.businessImage} />
                      <div style={styles.personText}>
                        <span style={styles.personName}>{row.businessName}</span>
                        <span style={styles.muted}>
                          {row.businessKind === 'provider'
                            ? 'Individual provider'
                            : row.businessKind === 'institution'
                              ? 'Institution'
                              : 'Shop'}
                        </span>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <div style={styles.itemName}>{row.itemName}</div>
                    <div style={styles.muted}>{row.item?.category || 'Uncategorised'}</div>
                  </Td>
                  <Td>
                    <Stars rating={row.rating} />
                    <div style={styles.muted}>{number(row.rating).toFixed(1)} / 5</div>
                  </Td>
                  <Td>
                    <span style={badgeStyle(row.type === 'service' ? 'purple' : 'primary')}>
                      {row.type === 'service' ? 'Service' : 'Product'}
                    </span>
                  </Td>
                  <Td>
                    <span style={badgeStyle(row.statusInfo.tone)}>{row.statusInfo.label}</span>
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
                        title="View review"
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
          title="Review details"
          subtitle={`${selected.type === 'service' ? 'Service' : 'Product'} review · ${dateTimeLabel(selected.created_at)}`}
          onClose={() => setSelected(null)}
          width={620}
          footer={
            <>
              {selected.status !== 'published' && (
                <button
                  type="button"
                  onClick={() => updateStatus(selected, 'published')}
                  disabled={processing}
                  style={{ ...primaryButton, opacity: processing ? 0.65 : 1 }}
                >
                  <FiCheckCircle size={14} /> Publish
                </button>
              )}
              {selected.status !== 'hidden' && (
                <button
                  type="button"
                  onClick={() => updateStatus(selected, 'hidden')}
                  disabled={processing}
                  style={ghostButton}
                >
                  <FiX size={14} /> Deactivate
                </button>
              )}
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
              <div style={styles.drawerRating}>
                <div style={styles.drawerRatingValue}>{number(selected.rating).toFixed(1)}</div>
                <Stars rating={selected.rating} size={14} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={styles.drawerTitle}>{selected.title || 'Customer review'}</div>
                <div style={styles.drawerMetaRow}>
                  <span style={badgeStyle(selected.statusInfo.tone)}>{selected.statusInfo.label}</span>
                  <span style={badgeStyle(selected.type === 'service' ? 'purple' : 'primary')}>
                    {selected.type === 'service' ? 'Service' : 'Product'}
                  </span>
                  <span style={styles.drawerTime}>{timeAgo(selected.created_at)}</span>
                </div>
              </div>
            </div>

            <section style={styles.quoteCard}>
              <div style={styles.quoteMark}>“</div>
              <p style={styles.quoteText}>{selected.comment || 'No written comment was provided.'}</p>
            </section>

            <div style={styles.detailGrid}>
              <section style={styles.detailCard}>
                <div style={styles.detailTitle}>Customer</div>
                <div style={styles.person}>
                  <Avatar name={selected.customerName} src={selected.customer?.avatar_url} size={38} />
                  <div style={styles.personText}>
                    <span style={styles.personName}>{selected.customerName}</span>
                    <span style={styles.muted}>{selected.customer?.email || 'No email on record'}</span>
                  </div>
                </div>
                <div style={styles.kv}>
                  <span>Customer ID</span>
                  <strong style={styles.mono}>{selected.customer_id || '—'}</strong>
                </div>
              </section>

              <section style={styles.detailCard}>
                <div style={styles.detailTitle}>Business</div>
                <div style={styles.person}>
                  <Avatar name={selected.businessName} src={selected.businessImage} size={38} />
                  <div style={styles.personText}>
                    <span style={styles.personName}>{selected.businessName}</span>
                    <span style={styles.muted}>
                      {selected.businessKind === 'provider'
                        ? selected.business?.profession || 'Individual provider'
                        : selected.businessKind === 'institution'
                          ? selected.business?.type || 'Institution'
                          : selected.business?.category || 'Shop'}
                    </span>
                  </div>
                </div>
                <div style={styles.kv}>
                  <span>Business ID</span>
                  <strong style={styles.mono}>{selected.business_id || '—'}</strong>
                </div>
                <div style={styles.kv}>
                  <span>Owner</span>
                  <strong>
                    {lookups.userMap.get(ownerIdOf(selected.business))?.full_name ||
                      lookups.userMap.get(ownerIdOf(selected.business))?.email ||
                      'Not linked'}
                  </strong>
                </div>
                <div style={styles.kv}>
                  <span>Seller status</span>
                  <strong style={{ color: isBusinessActive(selected.business) ? colors.success : colors.danger }}>
                    {isBusinessActive(selected.business) ? 'Active' : 'Suspended'}
                  </strong>
                </div>
                {selected.business && (
                  <button
                    type="button"
                    onClick={() =>
                      setSellerTarget({
                        business: selected.business,
                        active: !isBusinessActive(selected.business),
                      })
                    }
                    style={{
                      ...styles.moderationButton,
                      marginTop: 10,
                      borderColor: isBusinessActive(selected.business)
                        ? 'rgba(231,76,60,0.35)'
                        : 'rgba(46,204,113,0.35)',
                      color: isBusinessActive(selected.business) ? colors.danger : colors.success,
                    }}
                  >
                    {isBusinessActive(selected.business) ? (
                      <>
                        <FiPauseCircle size={14} /> Suspend seller
                      </>
                    ) : (
                      <>
                        <FiPlayCircle size={14} /> Reactivate seller
                      </>
                    )}
                  </button>
                )}
              </section>
            </div>

            <section style={styles.detailCard}>
              <div style={styles.detailTitle}>Review context</div>
              <div style={styles.kv}>
                <span>Item</span>
                <strong>{selected.itemName}</strong>
              </div>
              <div style={styles.kv}>
                <span>Item type</span>
                <strong>{selected.item?.__kind === 'service' ? 'Service' : 'Product'}</strong>
              </div>
              <div style={styles.kv}>
                <span>Product ID</span>
                <strong style={styles.mono}>{selected.product_id || '—'}</strong>
              </div>
              <div style={styles.kv}>
                <span>Service ID</span>
                <strong style={styles.mono}>{selected.service_id || '—'}</strong>
              </div>
              <div style={styles.kv}>
                <span>Order ID</span>
                <strong style={styles.mono}>{selected.order_id || '—'}</strong>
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

            {selected.reported_reason && (
              <Notice tone="danger">
                <FiFlag size={13} /> <strong>Reported:</strong> {selected.reported_reason}
              </Notice>
            )}

            <section style={styles.detailCard}>
              <div style={styles.detailTitle}>Replies & announcements</div>
              <p style={{ margin: '0 0 10px', fontSize: 10.5, color: colors.textMuted, lineHeight: 1.55 }}>
                Messages are delivered to the recipient's Munolink Updates inbox. The customer
                sees the reply under the special announcements chat.
              </p>

              <div style={styles.replyBlock}>
                <div style={styles.replyHeader}>To customer · {selected.customerName}</div>
                {selected.admin_reply ? (
                  <div style={styles.replySaved}>
                    <strong>Last reply</strong>
                    <span>{selected.admin_reply}</span>
                    <span style={styles.replyMeta}>
                      {dateTimeLabel(selected.admin_replied_at)}
                      {selected.admin_replied_by ? ` · ${selected.admin_replied_by}` : ''}
                    </span>
                  </div>
                ) : null}
                <textarea
                  value={replyDraft.customer}
                  onChange={(event) =>
                    setReplyDraft((current) => ({ ...current, customer: event.target.value }))
                  }
                  rows={3}
                  placeholder="Write a reply to the customer…"
                  style={{ ...input, resize: 'vertical', fontFamily: 'inherit', marginTop: 8 }}
                />
                <button
                  type="button"
                  onClick={sendCustomerReply}
                  disabled={sendingReply === 'customer' || !selected.customer_id}
                  style={{
                    ...primaryButton,
                    marginTop: 8,
                    opacity: sendingReply === 'customer' || !selected.customer_id ? 0.6 : 1,
                  }}
                >
                  <FiSend size={13} />
                  {sendingReply === 'customer' ? 'Sending…' : 'Send reply to customer'}
                </button>
              </div>

              <div style={{ ...styles.replyBlock, marginTop: 14 }}>
                <div style={styles.replyHeader}>To seller · {selected.businessName}</div>
                {selected.seller_notice ? (
                  <div style={styles.replySaved}>
                    <strong>Last message</strong>
                    <span>{selected.seller_notice}</span>
                    <span style={styles.replyMeta}>
                      {dateTimeLabel(selected.seller_notified_at)}
                    </span>
                  </div>
                ) : null}
                <textarea
                  value={replyDraft.seller}
                  onChange={(event) =>
                    setReplyDraft((current) => ({ ...current, seller: event.target.value }))
                  }
                  rows={3}
                  placeholder="Write a message to the seller…"
                  style={{ ...input, resize: 'vertical', fontFamily: 'inherit', marginTop: 8 }}
                />
                <button
                  type="button"
                  onClick={sendSellerMessage}
                  disabled={sendingReply === 'seller' || !ownerIdOf(selected.business)}
                  style={{
                    ...ghostButton,
                    marginTop: 8,
                    opacity: sendingReply === 'seller' || !ownerIdOf(selected.business) ? 0.6 : 1,
                  }}
                >
                  <FiSend size={13} />
                  {sendingReply === 'seller' ? 'Sending…' : 'Message seller'}
                </button>
                {!ownerIdOf(selected.business) ? (
                  <div style={{ marginTop: 6, fontSize: 10, color: colors.textDim }}>
                    This business has no linked owner account, so it cannot be messaged.
                  </div>
                ) : null}
              </div>
            </section>

            <section style={styles.detailCard}>
              <div style={styles.detailTitle}>Moderation</div>
              <div style={styles.actionRow}>
                <button
                  type="button"
                  onClick={() => updateStatus(selected, 'published')}
                  disabled={processing || selected.status === 'published'}
                  style={{
                    ...styles.moderationButton,
                    borderColor: 'rgba(46,204,113,0.35)',
                    color: colors.success,
                    opacity: processing || selected.status === 'published' ? 0.5 : 1,
                  }}
                >
                  <FiCheckCircle size={14} /> Publish
                </button>
                <button
                  type="button"
                  onClick={() => updateStatus(selected, 'hidden')}
                  disabled={processing || selected.status === 'hidden'}
                  style={{
                    ...styles.moderationButton,
                    borderColor: 'rgba(241,196,15,0.35)',
                    color: colors.warning,
                    opacity: processing || selected.status === 'hidden' ? 0.5 : 1,
                  }}
                >
                  <FiXCircle size={14} /> Deactivate
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selected)}
                  disabled={processing}
                  style={{
                    ...styles.moderationButton,
                    borderColor: 'rgba(231,76,60,0.35)',
                    color: colors.danger,
                  }}
                >
                  <FiTrash2 size={14} /> Delete
                </button>
              </div>
            </section>
          </div>
        </Drawer>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete this review?"
          description="The review will be permanently removed from the platform. This cannot be undone."
          confirmLabel="Delete review"
          tone="danger"
          loading={processing}
          onConfirm={deleteReview}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      {sellerTarget && (
        <ConfirmDialog
          title={`${sellerTarget.active ? 'Reactivate' : 'Suspend'} ${
            sellerTarget.business.name ||
            sellerTarget.business.display_name ||
            sellerTarget.business.full_name ||
            'this seller'
          }?`}
          description={
            sellerTarget.active
              ? 'The seller will become visible to customers again and will be notified in their inbox.'
              : 'The seller will be hidden from customers and notified in their inbox. You can reactivate them later.'
          }
          confirmLabel={sellerTarget.active ? 'Reactivate seller' : 'Suspend seller'}
          tone={sellerTarget.active ? 'primary' : 'danger'}
          loading={suspending}
          onConfirm={confirmSellerStatus}
          onClose={() => setSellerTarget(null)}
        />
      )}
        </>
      )}
    </div>
  );
}

const styles = {
  tabs: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    width: 'fit-content',
    marginBottom: 16,
    padding: 4,
    borderRadius: 12,
    background: colors.surfaceAlt,
    border: `1px solid ${colors.border}`,
  },
  tab: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 7,
    padding: '8px 14px',
    borderRadius: 9,
    border: 'none',
    background: 'transparent',
    color: colors.textMuted,
    fontSize: 11.5,
    fontWeight: 700,
    cursor: 'pointer',
  },
  tabActive: {
    background: colors.primarySoft,
    color: colors.primary,
  },
  tabCount: {
    padding: '1px 7px',
    borderRadius: 999,
    background: colors.bgSoft,
    fontSize: 9.5,
    fontWeight: 800,
    color: colors.textMuted,
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
    gap: 12,
    marginBottom: 16,
  },
  select: {
    ...input,
    width: 'auto',
    minWidth: 145,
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
    minWidth: 1120,
  },
  reviewTitle: {
    fontSize: 11.5,
    fontWeight: 700,
    color: colors.text,
    maxWidth: 250,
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
    maxWidth: 250,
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
  drawerRating: {
    width: 66,
    height: 66,
    borderRadius: 18,
    display: 'grid',
    placeItems: 'center',
    alignContent: 'center',
    gap: 3,
    background: colors.warningSoft,
    border: '1px solid rgba(241,196,15,0.28)',
    flexShrink: 0,
  },
  drawerRatingValue: {
    fontSize: 20,
    fontWeight: 800,
    color: colors.warning,
    lineHeight: 1,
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
  actionRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
  },
  moderationButton: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 7,
    padding: '8px 12px',
    borderRadius: 9,
    border: `1px solid ${colors.border}`,
    background: colors.bgSoft,
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
  },
  replyBlock: {
    padding: 12,
    borderRadius: radii.md,
    background: colors.bgSoft,
    border: `1px solid ${colors.border}`,
  },
  replyHeader: {
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.textDim,
  },
  replySaved: {
    display: 'grid',
    gap: 3,
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    background: colors.surfaceAlt,
    border: `1px solid ${colors.border}`,
    fontSize: 11,
    color: colors.text,
    lineHeight: 1.55,
  },
  replyMeta: {
    fontSize: 9.5,
    color: colors.textDim,
  },
};
