import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FiAlertCircle,
  FiCheckCircle,
  FiClock,
  FiCopy,
  FiCreditCard,
  FiDownload,
  FiEye,
  FiPackage,
  FiRefreshCw,
  FiShield,
  FiTrendingUp,
  FiUser,
  FiXCircle,
} from 'react-icons/fi';
import { useAppSettings } from '../context/AppSettingsContext';
import { db } from '../lib/db';
import { supabase } from '../lib/supabase';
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

const REFUND_API_URL = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

function isFlutterwave(transaction) {
  return (
    String(transaction?.provider || '').toLowerCase() === 'flutterwave' ||
    String(transaction?.method || '').toLowerCase() === 'flutterwave'
  );
}

const STATUS_META = {
  completed: { label: 'Completed', tone: 'success' },
  pending: { label: 'Pending', tone: 'warning' },
  processing: { label: 'Processing', tone: 'primary' },
  confirmed: { label: 'Confirmed', tone: 'primary' },
  shipped: { label: 'Shipped', tone: 'purple' },
  disputed: { label: 'Disputed', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  failed: { label: 'Failed', tone: 'danger' },
  refunded: { label: 'Refunded', tone: 'teal' },
  partially_refunded: { label: 'Partially refunded', tone: 'teal' },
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

function typeLabel(type) {
  if (type === 'service_booking') return 'Service booking';
  if (type === 'order') return 'Product order';
  if (!type) return 'Transaction';
  return String(type).replace(/_/g, ' ');
}

function referenceOf(transaction) {
  return transaction.reference || `TXN-${String(transaction.id || '').slice(-8).toUpperCase()}`;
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

function feeOf(transaction) {
  if (transaction.fee_amount !== null && transaction.fee_amount !== undefined) {
    return number(transaction.fee_amount);
  }
  const amount = number(transaction.amount);
  const sellerReceived = number(transaction.seller_received);
  return sellerReceived ? Math.max(0, amount - sellerReceived) : 0;
}

function payoutOf(transaction) {
  if (transaction.seller_received !== null && transaction.seller_received !== undefined) {
    return number(transaction.seller_received);
  }
  return Math.max(0, number(transaction.amount) - feeOf(transaction));
}

function downloadCsv(filename, rows) {
  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          const text = value === null || value === undefined ? '' : String(value);
          return `"${text.replace(/"/g, '""')}"`;
        })
        .join(',')
    )
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function Avatar({ name, src, size = 30 }) {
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

export default function Transactions() {
  const { formatMoney } = useAppSettings();
  const [transactions, setTransactions] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [page, setPage] = useState(1);
  const [refunding, setRefunding] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [transactionResult, userResult] = await Promise.all([
        db('transactions').select('*').order('created_at', { ascending: false }).limit(600),
        db('users').select('id,full_name,email,avatar_url').limit(1200),
      ]);
      if (transactionResult.error) throw new Error(transactionResult.error.message);
      setTransactions(asArray(transactionResult));
      setUsers(asArray(userResult));
    } catch (loadError) {
      setError(loadError.message || 'Could not load transactions.');
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const usersById = useMemo(
    () => new Map(users.map((member) => [member.id, member])),
    [users]
  );

  const enriched = useMemo(
    () =>
      transactions.map((transaction) => {
        const buyer =
          usersById.get(transaction.buyer_id) ||
          usersById.get(transaction.user_id) ||
          null;
        const seller = usersById.get(transaction.seller_id) || null;
        return {
          ...transaction,
          buyer,
          seller,
          buyerName: buyer?.full_name || buyer?.email || 'Guest buyer',
          sellerName: seller?.full_name || seller?.email || transaction.merchant || 'Unassigned seller',
          referenceLabel: referenceOf(transaction),
          fee: feeOf(transaction),
          payout: payoutOf(transaction),
          statusInfo: statusMeta(transaction.status),
        };
      }),
    [transactions, usersById]
  );

  const stats = useMemo(() => {
    const completed = enriched.filter((row) => row.status === 'completed');
    const pending = enriched.filter((row) => ['pending', 'processing', 'confirmed'].includes(row.status));
    const disputed = enriched.filter(
      (row) => row.status === 'disputed' || Boolean(row.disputed_at)
    );
    return {
      volume: enriched.reduce((sum, row) => sum + number(row.amount), 0),
      completed: completed.length,
      pending: pending.length,
      disputed: disputed.length,
      fees: enriched.reduce((sum, row) => sum + row.fee, 0),
      payouts: enriched.reduce((sum, row) => sum + row.payout, 0),
      orders: enriched.filter((row) => row.type !== 'service_booking').length,
      bookings: enriched.filter((row) => row.type === 'service_booking').length,
    };
  }, [enriched]);

  const methods = useMemo(
    () =>
      [...new Set(enriched.map((row) => row.method).filter(Boolean))]
        .sort()
        .map((method) => ({ value: method, label: String(method).replace(/_/g, ' ') })),
    [enriched]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return enriched.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (typeFilter !== 'all' && row.type !== typeFilter) return false;
      if (methodFilter !== 'all' && row.method !== methodFilter) return false;
      if (!query) return true;
      return [
        row.reference,
        row.referenceLabel,
        row.merchant,
        row.method,
        row.type,
        row.buyerName,
        row.sellerName,
        row.id,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [enriched, statusFilter, typeFilter, methodFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  useEffect(() => {
    if (selected) {
      setRefundAmount(String(number(selected.amount) || ''));
      setRefundReason('');
    } else {
      setRefundAmount('');
      setRefundReason('');
    }
  }, [selected]);

  const handleRefund = async () => {
    if (!selected) return;
    if (!REFUND_API_URL) {
      setNotice({
        tone: 'danger',
        message: 'Set VITE_API_URL to the Munolink backend before issuing refunds.',
      });
      return;
    }
    const amount = Number(refundAmount);
    if (Number.isFinite(amount) && amount > number(selected.amount) + 0.01) {
      setNotice({ tone: 'danger', message: 'Refund amount cannot exceed the original payment.' });
      return;
    }
    setRefunding(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Admin session expired. Sign in again.');
      }
      const response = await fetch(`${REFUND_API_URL}/payments/flutterwave/refund`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          reference: selected.reference,
          ...(Number.isFinite(amount) && amount > 0 ? { amount } : {}),
          ...(refundReason.trim() ? { reason: refundReason.trim() } : {}),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || `Refund failed (${response.status}).`);
      }
      setNotice({
        tone: 'success',
        message: `Refunded ${formatMoney(payload.amount ?? selected.amount)} for ${selected.referenceLabel}.`,
      });
      setSelected(null);
      await loadData();
    } catch (refundError) {
      setNotice({ tone: 'danger', message: refundError.message || 'Could not issue refund.' });
    } finally {
      setRefunding(false);
    }
  };

  const handleExport = () => {
    downloadCsv('munolink-transactions.csv', [
      ['Reference', 'Type', 'Status', 'Buyer', 'Seller', 'Amount', 'Fee', 'Seller payout', 'Method', 'Created'],
      ...filtered.map((row) => [
        row.referenceLabel,
        typeLabel(row.type),
        row.status,
        row.buyerName,
        row.sellerName,
        number(row.amount),
        row.fee,
        row.payout,
        row.method || '',
        row.created_at || '',
      ]),
    ]);
    setNotice({ tone: 'success', message: `Exported ${filtered.length} transactions.` });
  };

  const copyReference = async (reference) => {
    try {
      await navigator.clipboard.writeText(reference);
      setNotice({ tone: 'success', message: `Copied ${reference}.` });
    } catch {
      setNotice({ tone: 'warning', message: 'Clipboard access is unavailable in this browser.' });
    }
  };

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: 'All statuses' },
      ...Object.entries(STATUS_META).map(([value, meta]) => ({
        value,
        label: meta.label,
      })),
    ],
    []
  );

  return (
    <div>
      <PageHeader
        eyebrow="Commerce"
        title="Transactions"
        subtitle="Monitor product orders, service bookings, direct payments, platform fees and seller payouts across Munolink."
        actions={
          <>
            <button type="button" onClick={handleExport} style={ghostButton}>
              <FiDownload size={14} /> Export CSV
            </button>
            <button type="button" onClick={loadData} disabled={loading} style={primaryButton}>
              <FiRefreshCw size={14} /> {loading ? 'Refreshing…' : 'Refresh'}
            </button>
          </>
        }
      />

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

      <div style={styles.statsGrid}>
        <StatCard
          icon={FiCreditCard}
          label="Gross volume"
          value={formatMoney(stats.volume)}
          detail={`${transactions.length} transaction records`}
          tone="primary"
        />
        <StatCard
          icon={FiCheckCircle}
          label="Completed"
          value={stats.completed}
          detail="Successfully settled"
          tone="success"
        />
        <StatCard
          icon={FiClock}
          label="In progress"
          value={stats.pending}
          detail="Pending, processing or confirmed"
          tone="warning"
        />
        <StatCard
          icon={FiShield}
          label="Disputes"
          value={stats.disputed}
          detail="Needs admin attention"
          tone="danger"
        />
        <StatCard
          icon={FiTrendingUp}
          label="Platform fees"
          value={formatMoney(stats.fees)}
          detail="Recorded commission and fees"
          tone="purple"
        />
        <StatCard
          icon={FiUser}
          label="Seller payouts"
          value={formatMoney(stats.payouts)}
          detail={`${stats.orders} orders · ${stats.bookings} bookings`}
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
          placeholder="Search reference, buyer, seller…"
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
          <option value="order">Product orders</option>
          <option value="service_booking">Service bookings</option>
        </select>
        <select
          value={methodFilter}
          onChange={(event) => {
            setMethodFilter(event.target.value);
            setPage(1);
          }}
          style={styles.select}
        >
          <option value="all">All methods</option>
          {methods.map((method) => (
            <option key={method.value} value={method.value}>
              {method.label}
            </option>
          ))}
        </select>
        <span style={styles.resultMeta}>
          {filtered.length} transaction{filtered.length === 1 ? '' : 's'} found
        </span>
      </Toolbar>

      {loading ? (
        <SkeletonTable rows={7} columns={10} />
      ) : !paged.length ? (
        <div style={card}>
          <EmptyState
            icon={FiCreditCard}
            title="No transactions found"
            description={
              search || statusFilter !== 'all' || typeFilter !== 'all' || methodFilter !== 'all'
                ? 'No transactions match the current filters.'
                : 'Completed and pending marketplace payments will appear here.'
            }
          />
        </div>
      ) : (
        <TableShell>
          <table style={styles.table}>
            <thead>
              <tr>
                <Th>Reference</Th>
                <Th>Buyer</Th>
                <Th>Seller</Th>
                <Th>Type</Th>
                <Th>Amount</Th>
                <Th>Fee</Th>
                <Th>Payout</Th>
                <Th>Status</Th>
                <Th>Date</Th>
                <Th style={{ textAlign: 'right' }}>View</Th>
              </tr>
            </thead>
            <tbody>
              {paged.map((row) => (
                <tr key={row.id} style={{ cursor: 'pointer' }} onClick={() => setSelected(row)}>
                  <Td>
                    <div style={styles.reference}>{row.referenceLabel}</div>
                    <div style={styles.muted}>{row.method ? String(row.method).replace(/_/g, ' ') : 'No method'}</div>
                  </Td>
                  <Td>
                    <div style={styles.person}>
                      <Avatar name={row.buyerName} src={row.buyer?.avatar_url} />
                      <div style={styles.personText}>
                        <span style={styles.personName}>{row.buyerName}</span>
                        <span style={styles.muted}>{row.buyer?.email || 'No email'}</span>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <div style={styles.person}>
                      <Avatar name={row.sellerName} src={row.seller?.avatar_url} />
                      <div style={styles.personText}>
                        <span style={styles.personName}>{row.sellerName}</span>
                        <span style={styles.muted}>{row.merchant || 'Seller account'}</span>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <span style={badgeStyle(row.type === 'service_booking' ? 'purple' : 'primary')}>
                      {typeLabel(row.type)}
                    </span>
                  </Td>
                  <Td>
                    <div style={styles.amount}>{formatMoney(row.amount)}</div>
                    {number(row.discount_applied) > 0 && (
                      <div style={styles.muted}>− {formatMoney(row.discount_applied)} discount</div>
                    )}
                  </Td>
                  <Td>{formatMoney(row.fee)}</Td>
                  <Td>{formatMoney(row.payout)}</Td>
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
                        title="View transaction"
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
          title={selected.referenceLabel}
          subtitle={`${typeLabel(selected.type)} · ${dateTimeLabel(selected.created_at)}`}
          onClose={() => setSelected(null)}
          width={620}
          footer={
            <>
              <button
                type="button"
                onClick={() => copyReference(selected.referenceLabel)}
                style={ghostButton}
              >
                <FiCopy size={14} /> Copy reference
              </button>
              <button type="button" onClick={() => setSelected(null)} style={primaryButton}>
                Close
              </button>
            </>
          }
        >
          <div style={styles.drawerBody}>
            <div style={styles.drawerHero}>
              <div style={styles.drawerHeroIcon}>
                {selected.statusInfo.tone === 'success' ? (
                  <FiCheckCircle size={22} />
                ) : selected.statusInfo.tone === 'danger' ? (
                  <FiXCircle size={22} />
                ) : (
                  <FiClock size={22} />
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={styles.drawerAmount}>{formatMoney(selected.amount)}</div>
                <div style={styles.drawerMetaRow}>
                  <span style={badgeStyle(selected.statusInfo.tone)}>{selected.statusInfo.label}</span>
                  <span style={badgeStyle(selected.type === 'service_booking' ? 'purple' : 'primary')}>
                    {typeLabel(selected.type)}
                  </span>
                  {selected.method && <span style={styles.drawerMethod}>{selected.method}</span>}
                </div>
              </div>
            </div>

            <div style={styles.detailGrid}>
              <section style={styles.detailCard}>
                <div style={styles.detailTitle}>Buyer</div>
                <div style={styles.person}>
                  <Avatar name={selected.buyerName} src={selected.buyer?.avatar_url} size={38} />
                  <div style={styles.personText}>
                    <span style={styles.personName}>{selected.buyerName}</span>
                    <span style={styles.muted}>{selected.buyer?.email || 'No email on record'}</span>
                  </div>
                </div>
                <div style={styles.kv}>
                  <span>Buyer ID</span>
                  <strong style={styles.mono}>{selected.buyer_id || selected.user_id || '—'}</strong>
                </div>
              </section>

              <section style={styles.detailCard}>
                <div style={styles.detailTitle}>Seller</div>
                <div style={styles.person}>
                  <Avatar name={selected.sellerName} src={selected.seller?.avatar_url} size={38} />
                  <div style={styles.personText}>
                    <span style={styles.personName}>{selected.sellerName}</span>
                    <span style={styles.muted}>{selected.seller?.email || selected.merchant || 'No email on record'}</span>
                  </div>
                </div>
                <div style={styles.kv}>
                  <span>Seller ID</span>
                  <strong style={styles.mono}>{selected.seller_id || '—'}</strong>
                </div>
              </section>
            </div>

            <section style={styles.detailCard}>
              <div style={styles.detailTitle}>Financial breakdown</div>
              <div style={styles.kv}>
                <span>Gross amount</span>
                <strong>{formatMoney(selected.amount)}</strong>
              </div>
              <div style={styles.kv}>
                <span>Discount applied</span>
                <strong>{formatMoney(selected.discount_applied)}</strong>
              </div>
              <div style={styles.kv}>
                <span>Platform fee</span>
                <strong>{formatMoney(selected.fee)}</strong>
              </div>
              <div style={styles.kv}>
                <span>Seller payout</span>
                <strong>{formatMoney(selected.payout)}</strong>
              </div>
              <div style={styles.kv}>
                <span>Payment method</span>
                <strong>{selected.method ? String(selected.method).replace(/_/g, ' ') : '—'}</strong>
              </div>
              <div style={styles.kv}>
                <span>Merchant</span>
                <strong>{selected.merchant || '—'}</strong>
              </div>
            </section>

            {selected.status === 'completed' && isFlutterwave(selected) && (
              <section style={styles.detailCard}>
                <div style={styles.detailTitle}>Refund</div>
                <div style={styles.kv}>
                  <span>Refund amount ({selected.currency || 'UGX'})</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={refundAmount}
                    onChange={(event) => setRefundAmount(event.target.value)}
                    style={{ ...input, width: 150, textAlign: 'right' }}
                  />
                </div>
                <div style={{ marginTop: 8 }}>
                  <span style={styles.muted}>Reason (optional)</span>
                  <textarea
                    value={refundReason}
                    onChange={(event) => setRefundReason(event.target.value)}
                    placeholder="Why is this payment being refunded?"
                    style={{ ...input, width: '100%', minHeight: 64, marginTop: 5, resize: 'vertical', fontFamily: 'inherit' }}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleRefund}
                  disabled={refunding}
                  style={{
                    ...ghostButton,
                    color: colors.danger,
                    marginTop: 10,
                    opacity: refunding ? 0.6 : 1,
                  }}
                >
                  <FiRefreshCw size={14} /> {refunding ? 'Issuing refund...' : 'Refund through Flutterwave'}
                </button>
                <div style={{ ...styles.muted, marginTop: 8 }}>
                  Refunds are processed by Flutterwave and reverse the split payout from the seller's
                  Flutterwave balance. Leave the amount as-is for a full refund.
                </div>
              </section>
            )}

            <section style={styles.detailCard}>
              <div style={styles.detailTitle}>Timeline</div>
              <div style={styles.kv}>
                <span>Created</span>
                <strong>{dateTimeLabel(selected.created_at)}</strong>
              </div>
              <div style={styles.kv}>
                <span>Confirmed</span>
                <strong>{dateTimeLabel(selected.confirmed_at)}</strong>
              </div>
              <div style={styles.kv}>
                <span>Completed</span>
                <strong>{dateTimeLabel(selected.completed_at)}</strong>
              </div>
              <div style={styles.kv}>
                <span>Released</span>
                <strong>{dateTimeLabel(selected.released_at)}</strong>
              </div>
              <div style={styles.kv}>
                <span>Disputed</span>
                <strong>{dateTimeLabel(selected.disputed_at)}</strong>
              </div>
            </section>

            {(selected.dispute_reason || selected.status === 'disputed') && (
              <Notice tone="danger">
                <strong>Dispute:</strong> {selected.dispute_reason || 'This transaction is marked as disputed.'}
              </Notice>
            )}

            <section style={styles.detailCard}>
              <div style={styles.detailTitle}>Identifiers</div>
              <div style={styles.kv}>
                <span>Transaction ID</span>
                <strong style={styles.mono}>{selected.id}</strong>
              </div>
              <div style={styles.kv}>
                <span>Shop ID</span>
                <strong style={styles.mono}>{selected.shop_id || '—'}</strong>
              </div>
              <div style={styles.kv}>
                <span>Payment code</span>
                <strong style={styles.mono}>{selected.payment_code || '—'}</strong>
              </div>
            </section>

            <Notice tone="primary">
              <FiPackage size={13} /> Transactions are settled by the payments service. Use this view
              to audit order type, fees, payouts and dispute state.
            </Notice>
          </div>
        </Drawer>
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
  reference: {
    fontSize: 11.5,
    fontWeight: 700,
    color: colors.primary,
  },
  muted: {
    marginTop: 2,
    fontSize: 10,
    color: colors.textDim,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    display: 'block',
    maxWidth: 210,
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
  amount: {
    fontSize: 12,
    fontWeight: 800,
    color: colors.text,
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
    gap: 13,
    padding: 15,
    borderRadius: radii.lg,
    background: colors.bgSoft,
    border: `1px solid ${colors.border}`,
  },
  drawerHeroIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    display: 'grid',
    placeItems: 'center',
    background: colors.primarySoft,
    color: colors.primary,
    flexShrink: 0,
  },
  drawerAmount: {
    fontSize: 23,
    fontWeight: 800,
    letterSpacing: -0.5,
  },
  drawerMetaRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 7,
  },
  drawerMethod: {
    fontSize: 10,
    color: colors.textDim,
    textTransform: 'capitalize',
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
};
