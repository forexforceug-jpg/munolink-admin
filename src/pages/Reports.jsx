import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FiActivity,
  FiAlertCircle,
  FiBarChart2,
  FiBriefcase,
  FiCheckCircle,
  FiCreditCard,
  FiDownload,
  FiFileText,
  FiHome,
  FiMessageSquare,
  FiPackage,
  FiRefreshCw,
  FiStar,
  FiTrendingUp,
  FiUsers,
} from 'react-icons/fi';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppSettings } from '../context/AppSettingsContext';
import { db } from '../lib/db';
import {
  badgeStyle,
  card,
  colors,
  formatNumber,
  input,
  primaryButton,
} from '../lib/theme';
import {
  EmptyState,
  Notice,
  PageHeader,
  Skeleton,
  SkeletonCards,
  SkeletonChart,
  SkeletonTable,
  StatCard,
  TableShell,
  Td,
  Th,
  Toolbar,
} from '../components/ui';

const RANGE_OPTIONS = [
  { value: '7d', label: 'Last 7 days', days: 7 },
  { value: '30d', label: 'Last 30 days', days: 30 },
  { value: '90d', label: 'Last 90 days', days: 90 },
  { value: '1y', label: 'This year', days: 365 },
];

const REPORT_TYPES = [
  { value: 'sales', label: 'Sales report', icon: FiTrendingUp, tone: 'primary' },
  { value: 'payouts', label: 'Payout report', icon: FiCreditCard, tone: 'teal' },
  { value: 'businesses', label: 'Business report', icon: FiBriefcase, tone: 'purple' },
  { value: 'customers', label: 'Customer report', icon: FiUsers, tone: 'warning' },
  { value: 'reviews', label: 'Review report', icon: FiStar, tone: 'pink' },
];

function asArray(result) {
  return Array.isArray(result?.data) ? result.data : [];
}

function number(value) {
  return Number(value || 0);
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

function startOfDay(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function startOfMonth(date) {
  const next = new Date(date);
  next.setDate(1);
  next.setHours(0, 0, 0, 0);
  return next;
}

function dayKey(date) {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) return null;
  return value.toISOString().slice(0, 10);
}

function monthKey(date) {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) return null;
  return value.toISOString().slice(0, 7);
}

function rangeStart(range) {
  const option = RANGE_OPTIONS.find((item) => item.value === range) || RANGE_OPTIONS[0];
  const date = startOfDay(new Date());
  date.setDate(date.getDate() - option.days + 1);
  return date;
}

function inRange(value, start) {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  return date >= start;
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function buildBuckets(range, start) {
  const buckets = [];
  if (range === '1y') {
    const cursor = startOfMonth(start);
    for (let index = 0; index < 12; index += 1) {
      const date = new Date(cursor);
      date.setMonth(date.getMonth() + index);
      buckets.push({
        key: monthKey(date),
        label: date.toLocaleDateString(undefined, { month: 'short' }),
      });
    }
    return buckets;
  }
  const step = range === '90d' ? 7 : 1;
  const totalDays = RANGE_OPTIONS.find((item) => item.value === range)?.days || 7;
  for (let offset = 0; offset < totalDays; offset += step) {
    const date = new Date(start);
    date.setDate(date.getDate() + offset);
    buckets.push({
      key: dayKey(date),
      label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      start: date,
      end: (() => {
        const end = new Date(date);
        end.setDate(end.getDate() + step);
        return end;
      })(),
    });
  }
  return buckets;
}

function bucketFor(value, range) {
  return range === '1y' ? monthKey(value) : dayKey(value);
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

export default function Reports() {
  const { formatMoney } = useAppSettings();
  const [transactions, setTransactions] = useState([]);
  const [users, setUsers] = useState([]);
  const [shops, setShops] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [range, setRange] = useState('30d');
  const [reportType, setReportType] = useState('sales');
  const [exportFormat, setExportFormat] = useState('csv');
  const [ops, setOps] = useState({
    expenses: [],
    staffPayments: [],
    inventory: [],
    properties: [],
    partners: [],
    available: false,
  });

  const loadOps = useCallback(async () => {
    const results = await Promise.allSettled([
      db('company_expenses').select('*').limit(1200),
      db('staff_payments').select('*').limit(1200),
      db('inventory_items').select('*').limit(1200),
      db('company_properties').select('*').limit(600),
      db('company_partners').select('*').limit(600),
    ]);
    const read = (result) =>
      result.status === 'fulfilled' && !result.value?.error ? asArray(result.value) : [];
    const rows = results.map(read);
    setOps({
      expenses: rows[0],
      staffPayments: rows[1],
      inventory: rows[2],
      properties: rows[3],
      partners: rows[4],
      available: results.some((result) => result.status === 'fulfilled' && !result.value?.error),
    });
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.all([
        db('transactions').select('*').order('created_at', { ascending: false }).limit(1200),
        db('users')
          .select('id,full_name,email,avatar_url,kyc_verified,created_at,location_city')
          .order('created_at', { ascending: false })
          .limit(1500),
        db('shops')
          .select('id,owner_id,name,category,logo_url,city,rating,review_count,is_verified,created_at')
          .limit(1000),
        db('catalog')
          .select('id,user_id,name,category,price,images,created_at,status')
          .limit(1500),
        db('reviews').select('*').order('created_at', { ascending: false }).limit(1200),
        db('verification_requests').select('*').order('submitted_at', { ascending: false }).limit(600),
      ]);
      if (results[0].error) throw new Error(results[0].error.message);
      setTransactions(asArray(results[0]));
      setUsers(asArray(results[1]));
      setShops(asArray(results[2]));
      setCatalog(asArray(results[3]));
      setReviews(asArray(results[4]));
      setVerifications(asArray(results[5]));
    } catch (loadError) {
      setError(loadError.message || 'Could not load reporting data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    loadOps();
  }, [loadOps]);

  const start = useMemo(() => rangeStart(range), [range]);

  const scopedTransactions = useMemo(
    () => transactions.filter((row) => inRange(row.created_at, start)),
    [transactions, start]
  );
  const scopedUsers = useMemo(
    () => users.filter((row) => inRange(row.created_at, start)),
    [users, start]
  );
  const scopedShops = useMemo(
    () => shops.filter((row) => inRange(row.created_at, start)),
    [shops, start]
  );
  const scopedReviews = useMemo(
    () => reviews.filter((row) => inRange(row.created_at, start)),
    [reviews, start]
  );
  const scopedVerifications = useMemo(
    () => verifications.filter((row) => inRange(row.submitted_at, start)),
    [verifications, start]
  );

  const stats = useMemo(() => {
    const gross = scopedTransactions.reduce((sum, row) => sum + number(row.amount), 0);
    const fees = scopedTransactions.reduce((sum, row) => sum + feeOf(row), 0);
    const payouts = scopedTransactions.reduce((sum, row) => sum + payoutOf(row), 0);
    const completed = scopedTransactions.filter((row) => row.status === 'completed').length;
    const ratingSum = scopedReviews.reduce((sum, row) => sum + number(row.rating), 0);
    return {
      gross,
      fees,
      payouts,
      orders: scopedTransactions.length,
      completed,
      customers: users.length,
      newCustomers: scopedUsers.length,
      businesses: shops.length,
      reviews: scopedReviews.length,
      averageRating: scopedReviews.length ? (ratingSum / scopedReviews.length).toFixed(1) : '0.0',
      verifications: scopedVerifications.length,
    };
  }, [scopedTransactions, scopedReviews, scopedVerifications, scopedUsers, users, shops]);

  const opsMetrics = useMemo(() => {
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const expenses = ops.expenses || [];
    const staffPayments = ops.staffPayments || [];
    const inventory = ops.inventory || [];
    const properties = ops.properties || [];
    const partners = ops.partners || [];

    const monthlyExpenses = expenses
      .filter((row) => {
        const date = new Date(row.expense_date || row.created_at || 0);
        return !Number.isNaN(date.getTime()) && date >= monthStart;
      })
      .reduce((sum, row) => sum + number(row.amount), 0);

    const pendingPayouts = staffPayments
      .filter((row) => ['pending', 'approved'].includes(String(row.status || '').toLowerCase()))
      .reduce((sum, row) => sum + number(row.amount), 0);

    const stockValue = inventory.reduce(
      (sum, row) => sum + number(row.quantity) * number(row.unit_cost || row.unit_price),
      0
    );

    const activeProperties = properties.filter((row) => {
      const status = String(row.status || '').toLowerCase();
      return status ? status === 'active' || status === 'rented' || status === 'occupied' : row.is_active !== false;
    }).length;

    const activePartners = partners.filter(
      (row) => String(row.status || '').toLowerCase() === 'active'
    ).length;

    return {
      monthlyExpenses,
      pendingPayouts,
      stockValue,
      activeProperties,
      activePartners,
      replies: reviews.filter((row) => row.admin_reply).length,
      sellerMessages: reviews.filter((row) => row.seller_notice).length,
      deactivated: reviews.filter((row) => row.status === 'hidden' || row.is_hidden).length,
      reported: reviews.filter((row) => row.status === 'reported').length,
      lowStock: inventory.filter((row) => number(row.quantity) <= number(row.reorder_level)).length,
    };
  }, [ops, reviews]);

  const series = useMemo(() => {
    const buckets = buildBuckets(range, start);
    const map = new Map(
      buckets.map((bucket) => [
        bucket.key,
        { ...bucket, revenue: 0, orders: 0, customers: 0, payouts: 0 },
      ])
    );
    const findBucket = (value) => {
      if (range === '90d') {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return null;
        return buckets.find(
          (bucket) => bucket.start && date >= bucket.start && date < bucket.end
        );
      }
      return map.get(bucketFor(value, range)) || null;
    };
    for (const transaction of scopedTransactions) {
      const bucket = findBucket(transaction.created_at);
      if (!bucket) continue;
      const target = map.get(bucket.key);
      if (!target) continue;
      target.revenue += number(transaction.amount);
      target.payouts += payoutOf(transaction);
      target.orders += 1;
    }
    for (const member of scopedUsers) {
      const bucket = findBucket(member.created_at);
      if (!bucket) continue;
      const target = map.get(bucket.key);
      if (target) target.customers += 1;
    }
    return [...map.values()];
  }, [range, start, scopedTransactions, scopedUsers]);

  const topCategories = useMemo(() => {
    const counts = new Map();
    for (const item of catalog) {
      const key = item.category || 'Uncategorised';
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));
  }, [catalog]);

  const recentTransactions = useMemo(
    () => scopedTransactions.slice(0, 10),
    [scopedTransactions]
  );

  const reportRows = useMemo(() => {
    if (reportType === 'payouts') {
      return {
        headers: ['Reference', 'Seller ID', 'Amount', 'Fee', 'Payout', 'Status', 'Date'],
        rows: scopedTransactions.map((row) => [
          row.reference || row.id,
          row.seller_id || '',
          number(row.amount),
          feeOf(row),
          payoutOf(row),
          row.status || '',
          row.created_at || '',
        ]),
      };
    }
    if (reportType === 'businesses') {
      return {
        headers: ['Business', 'Category', 'City', 'Rating', 'Reviews', 'Verified', 'Created'],
        rows: scopedShops.map((shop) => [
          shop.name || '',
          shop.category || '',
          shop.city || '',
          number(shop.rating),
          number(shop.review_count),
          shop.is_verified ? 'Yes' : 'No',
          shop.created_at || '',
        ]),
      };
    }
    if (reportType === 'customers') {
      return {
        headers: ['Name', 'Email', 'City', 'Verified', 'Joined'],
        rows: scopedUsers.map((member) => [
          member.full_name || '',
          member.email || '',
          member.location_city || '',
          member.kyc_verified ? 'Yes' : 'No',
          member.created_at || '',
        ]),
      };
    }
    if (reportType === 'reviews') {
      return {
        headers: ['Rating', 'Type', 'Status', 'Customer ID', 'Business ID', 'Comment', 'Created'],
        rows: scopedReviews.map((review) => [
          number(review.rating),
          review.type || '',
          review.status || '',
          review.customer_id || '',
          review.business_id || '',
          review.comment || '',
          review.created_at || '',
        ]),
      };
    }
    return {
      headers: ['Reference', 'Type', 'Buyer ID', 'Seller ID', 'Amount', 'Fee', 'Payout', 'Status', 'Date'],
      rows: scopedTransactions.map((row) => [
        row.reference || row.id,
        row.type || '',
        row.buyer_id || row.user_id || '',
        row.seller_id || '',
        number(row.amount),
        feeOf(row),
        payoutOf(row),
        row.status || '',
        row.created_at || '',
      ]),
    };
  }, [reportType, scopedTransactions, scopedReviews, scopedShops, scopedUsers]);

  const handleExport = () => {
    const label = RANGE_OPTIONS.find((item) => item.value === range)?.label || range;
    if (exportFormat === 'print') {
      window.print();
      setNotice({ tone: 'primary', message: 'Print dialog opened for a PDF copy.' });
      return;
    }
    downloadCsv(`munolink-${reportType}-${range}.csv`, [
      [reportRows.headers.join(', ')],
      ...reportRows.rows,
    ]);
    setNotice({
      tone: 'success',
      message: `${reportRows.rows.length} rows exported for ${label.toLowerCase()}.`,
    });
  };

  const activeReport = REPORT_TYPES.find((item) => item.value === reportType) || REPORT_TYPES[0];
  const ActiveReportIcon = activeReport.icon;

  const tooltipStyle = {
    background: colors.surface,
    border: `1px solid ${colors.border}`,
    borderRadius: 10,
    color: colors.text,
    fontSize: 11,
  };

  if (loading && transactions.length === 0 && users.length === 0) {
    return (
      <div>
        <Skeleton width={90} height={10} />
        <Skeleton width={190} height={28} radius={10} style={{ marginTop: 12 }} />
        <Skeleton width="62%" height={11} style={{ marginTop: 12 }} />
        <div style={{ marginTop: 22 }}>
          <SkeletonCards count={6} />
        </div>
        <div style={{ ...styles.chartGrid, marginTop: 18 }}>
          {[0, 1].map((panel) => (
            <section key={panel} style={{ ...card, padding: 18 }}>
              <Skeleton width={70} height={9} />
              <Skeleton width={170} height={16} style={{ marginTop: 10 }} />
              <div style={{ marginTop: 18 }}>
                <SkeletonChart height={220} />
              </div>
            </section>
          ))}
        </div>
        <div style={{ marginTop: 18 }}>
          <SkeletonTable rows={6} columns={6} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Insights"
        title="Reports"
        subtitle="Generate live reports from transactions, payouts, businesses, customers and reviews. Export the current view for finance or operations."
        actions={
          <>
            <select
              value={range}
              onChange={(event) => setRange(event.target.value)}
              style={styles.select}
            >
              {RANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                loadData();
                loadOps();
              }}
              disabled={loading}
              style={primaryButton}
            >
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
          icon={FiTrendingUp}
          label="Gross volume"
          value={formatMoney(stats.gross)}
          detail={`${stats.orders} transactions in range`}
          tone="primary"
        />
        <StatCard
          icon={FiCreditCard}
          label="Seller payouts"
          value={formatMoney(stats.payouts)}
          detail={`${formatMoney(stats.fees)} platform fees`}
          tone="teal"
        />
        <StatCard
          icon={FiCheckCircle}
          label="Completed"
          value={stats.completed}
          detail={`${stats.orders ? Math.round((stats.completed / stats.orders) * 100) : 0}% completion rate`}
          tone="success"
        />
        <StatCard
          icon={FiUsers}
          label="Customers"
          value={formatNumber(stats.customers)}
          detail={`${stats.newCustomers} joined in range`}
          tone="warning"
        />
        <StatCard
          icon={FiBriefcase}
          label="Businesses"
          value={formatNumber(stats.businesses)}
          detail={`${stats.verifications} verification requests`}
          tone="purple"
        />
        <StatCard
          icon={FiStar}
          label="Average rating"
          value={`${stats.averageRating} / 5`}
          detail={`${stats.reviews} reviews in range`}
          tone="pink"
        />
      </div>

      {ops.available && (
        <section style={{ ...card, padding: 18, marginBottom: 18 }}>
          <div style={styles.sectionHeader}>
            <div>
              <div style={styles.sectionEyebrow}>Company operations</div>
              <h3 style={styles.sectionTitle}>Spend, stock and moderation</h3>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span style={badgeStyle('primary')}>{opsMetrics.activePartners} active partners</span>
              <span style={badgeStyle(opsMetrics.pendingPayouts > 0 ? 'warning' : 'success')}>
                {opsMetrics.pendingPayouts > 0 ? 'Payouts pending' : 'Payouts clear'}
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
              gap: 10,
            }}
          >
            {[
              {
                icon: FiFileText,
                label: 'Expenses this month',
                value: formatMoney(opsMetrics.monthlyExpenses),
                detail: 'Recorded in Company Ops',
              },
              {
                icon: FiCreditCard,
                label: 'Pending staff payouts',
                value: formatMoney(opsMetrics.pendingPayouts),
                detail: 'Awaiting payment or approval',
              },
              {
                icon: FiPackage,
                label: 'Inventory value',
                value: formatMoney(opsMetrics.stockValue),
                detail: `${opsMetrics.lowStock} low-stock items`,
              },
              {
                icon: FiHome,
                label: 'Active properties',
                value: formatNumber(opsMetrics.activeProperties),
                detail: 'Available or occupied units',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  style={{
                    padding: 13,
                    borderRadius: 12,
                    border: `1px solid ${colors.border}`,
                    background: colors.bgSoft,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: colors.textMuted }}>
                    <Icon size={13} />
                    <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: 0.55, textTransform: 'uppercase' }}>
                      {item.label}
                    </span>
                  </div>
                  <div style={{ marginTop: 7, fontSize: 17, fontWeight: 800, color: colors.text }}>
                    {item.value}
                  </div>
                  <div style={{ marginTop: 3, fontSize: 10, color: colors.textDim }}>{item.detail}</div>
                </div>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 12,
              paddingTop: 12,
              borderTop: `1px solid ${colors.border}`,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
              gap: 10,
            }}
          >
            {[
              { label: 'Customer replies sent', value: opsMetrics.replies },
              { label: 'Seller messages sent', value: opsMetrics.sellerMessages },
              { label: 'Reviews deactivated', value: opsMetrics.deactivated },
              { label: 'Reported reviews', value: opsMetrics.reported },
            ].map((item) => (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 9,
                    background: colors.primarySoft,
                    color: colors.primary,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <FiMessageSquare size={12} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: colors.text }}>{item.value}</div>
                  <div style={{ fontSize: 9.5, color: colors.textMuted }}>{item.label}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div style={styles.chartGrid}>
        <section style={{ ...card, padding: 18 }}>
          <div style={styles.sectionHeader}>
            <div>
              <div style={styles.sectionEyebrow}>Revenue</div>
              <h3 style={styles.sectionTitle}>Gross volume trend</h3>
            </div>
            <span style={badgeStyle('primary')}>{formatMoney(stats.gross)}</span>
          </div>
          {series.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={series}>
                <defs>
                  <linearGradient id="reportRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={colors.primary} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={colors.primary} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={colors.border} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: colors.textDim }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 10, fill: colors.textDim }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => formatNumber(value)}
                />
                <RechartsTooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [formatMoney(value), 'Revenue']}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke={colors.primary}
                  strokeWidth={2.5}
                  fill="url(#reportRevenue)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState icon={FiBarChart2} title="No revenue data" description="No transactions in this range." />
          )}
        </section>

        <section style={{ ...card, padding: 18 }}>
          <div style={styles.sectionHeader}>
            <div>
              <div style={styles.sectionEyebrow}>Orders</div>
              <h3 style={styles.sectionTitle}>Transaction volume</h3>
            </div>
            <span style={badgeStyle('teal')}>{stats.orders} total</span>
          </div>
          {series.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke={colors.border} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: colors.textDim }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 10, fill: colors.textDim }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <RechartsTooltip contentStyle={tooltipStyle} />
                <Bar dataKey="orders" name="Orders" fill={colors.teal} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState icon={FiActivity} title="No order data" description="No transactions in this range." />
          )}
        </section>
      </div>

      <div style={styles.lowerGrid}>
        <section style={{ ...card, padding: 18 }}>
          <div style={styles.sectionHeader}>
            <div>
              <div style={styles.sectionEyebrow}>Customers</div>
              <h3 style={styles.sectionTitle}>New sign-ups</h3>
            </div>
            <span style={badgeStyle('warning')}>{stats.newCustomers} in range</span>
          </div>
          {series.length ? (
            <ResponsiveContainer width="100%" height={190}>
              <LineChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke={colors.border} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: colors.textDim }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 10, fill: colors.textDim }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <RechartsTooltip contentStyle={tooltipStyle} />
                <Line
                  type="monotone"
                  dataKey="customers"
                  name="New customers"
                  stroke={colors.warning}
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: colors.warning, strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState icon={FiUsers} title="No customer data" description="No sign-ups in this range." />
          )}
        </section>

        <section style={{ ...card, padding: 18 }}>
          <div style={styles.sectionHeader}>
            <div>
              <div style={styles.sectionEyebrow}>Catalog</div>
              <h3 style={styles.sectionTitle}>Top categories</h3>
            </div>
            <span style={badgeStyle('purple')}>{catalog.length} posts</span>
          </div>
          {topCategories.length ? (
            <div style={styles.categoryList}>
              {topCategories.map((category) => {
                const max = topCategories[0]?.count || 1;
                return (
                  <div key={category.name} style={styles.categoryRow}>
                    <div style={styles.categoryMeta}>
                      <span>{category.name}</span>
                      <span style={styles.muted}>{category.count} posts</span>
                    </div>
                    <div style={styles.progressTrack}>
                      <div
                        style={{
                          ...styles.progressFill,
                          width: `${Math.max(6, (category.count / max) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState icon={FiBriefcase} title="No catalog data" description="Add catalog posts to see category performance." />
          )}
        </section>
      </div>

      <Toolbar>
        <div style={styles.reportPicker}>
          {REPORT_TYPES.map((item) => {
            const Icon = item.icon;
            const active = reportType === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setReportType(item.value)}
                style={{
                  ...styles.reportButton,
                  ...(active ? styles.reportButtonActive : null),
                }}
              >
                <Icon size={13} />
                {item.label.replace(' report', '')}
              </button>
            );
          })}
        </div>
        <div style={styles.exportGroup}>
          <select
            value={exportFormat}
            onChange={(event) => setExportFormat(event.target.value)}
            style={styles.select}
          >
            <option value="csv">CSV export</option>
            <option value="print">Print / PDF</option>
          </select>
          <button type="button" onClick={handleExport} style={primaryButton}>
            <FiDownload size={14} /> Export {reportRows.rows.length} rows
          </button>
        </div>
      </Toolbar>

      <div style={styles.reportGrid}>
        <section style={{ ...card, overflow: 'hidden' }}>
          <div style={styles.tableHeader}>
            <div>
              <div style={styles.sectionEyebrow}>Report preview</div>
              <h3 style={styles.sectionTitle}>
                <ActiveReportIcon size={15} style={{ marginRight: 7, verticalAlign: -2 }} />
                {activeReport.label}
              </h3>
            </div>
            <span style={badgeStyle('neutral')}>
              {RANGE_OPTIONS.find((item) => item.value === range)?.label}
            </span>
          </div>
          <TableShell>
            <table style={styles.table}>
              <thead>
                <tr>
                  {reportRows.headers.map((header) => (
                    <Th key={header}>{header}</Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reportRows.rows.slice(0, 12).map((row, index) => (
                  <tr key={`${reportType}-${index}`}>
                    {row.map((value, cellIndex) => (
                      <Td key={`${index}-${cellIndex}`}>
                        {typeof value === 'number' && cellIndex > 0
                          ? formatNumber(value)
                          : String(value || '—')}
                      </Td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableShell>
          {!reportRows.rows.length && (
            <EmptyState
              icon={FiFileText}
              title="No rows for this report"
              description="Change the date range or report type to generate a different view."
            />
          )}
        </section>

        <aside style={styles.sidePanel}>
          <section style={{ ...card, padding: 16 }}>
            <div style={styles.sectionHeader}>
              <div>
                <div style={styles.sectionEyebrow}>Data health</div>
                <h3 style={styles.sectionTitle}>Sources connected</h3>
              </div>
              <FiCheckCircle size={16} color={colors.success} />
            </div>
            <div style={styles.healthList}>
              {[
                { label: 'Transactions', value: transactions.length, tone: 'primary' },
                { label: 'Customers', value: users.length, tone: 'warning' },
                { label: 'Businesses', value: shops.length, tone: 'purple' },
                { label: 'Catalog posts', value: catalog.length, tone: 'teal' },
                { label: 'Reviews', value: reviews.length, tone: 'pink' },
                { label: 'Verification requests', value: verifications.length, tone: 'success' },
              ].map((item) => (
                <div key={item.label} style={styles.healthRow}>
                  <span style={styles.healthLabel}>{item.label}</span>
                  <span style={badgeStyle(item.tone)}>{formatNumber(item.value)}</span>
                </div>
              ))}
            </div>
          </section>

          <section style={{ ...card, padding: 16 }}>
            <div style={styles.sectionHeader}>
              <div>
                <div style={styles.sectionEyebrow}>Latest</div>
                <h3 style={styles.sectionTitle}>Recent transactions</h3>
              </div>
              <FiCreditCard size={16} color={colors.primary} />
            </div>
            {recentTransactions.length ? (
              <div style={styles.recentList}>
                {recentTransactions.slice(0, 6).map((row) => (
                  <div key={row.id} style={styles.recentRow}>
                    <div style={styles.recentIcon}>
                      <FiCreditCard size={12} />
                    </div>
                    <div style={styles.recentText}>
                      <div style={styles.recentTitle}>
                        {row.reference || row.id?.slice(0, 8)}
                      </div>
                      <div style={styles.muted}>
                        {row.type === 'service_booking' ? 'Service booking' : 'Product order'} ·{' '}
                        {formatDate(row.created_at)}
                      </div>
                    </div>
                    <div style={styles.recentAmount}>{formatMoney(row.amount)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={styles.muted}>No transactions in this range.</div>
            )}
          </section>

          <section style={{ ...card, padding: 16 }}>
            <div style={styles.sectionHeader}>
              <div>
                <div style={styles.sectionEyebrow}>Export</div>
                <h3 style={styles.sectionTitle}>Current selection</h3>
              </div>
              <FiDownload size={16} color={colors.teal} />
            </div>
            <div style={styles.exportSummary}>
              <div style={styles.exportLine}>
                <span>Report</span>
                <strong>{activeReport.label}</strong>
              </div>
              <div style={styles.exportLine}>
                <span>Range</span>
                <strong>{RANGE_OPTIONS.find((item) => item.value === range)?.label}</strong>
              </div>
              <div style={styles.exportLine}>
                <span>Rows</span>
                <strong>{reportRows.rows.length}</strong>
              </div>
              <div style={styles.exportLine}>
                <span>Format</span>
                <strong>{exportFormat === 'print' ? 'Print / PDF' : 'CSV'}</strong>
              </div>
            </div>
            <button type="button" onClick={handleExport} style={{ ...primaryButton, width: '100%', marginTop: 12 }}>
              <FiDownload size={14} /> Generate & export
            </button>
            <div style={{ marginTop: 10 }}>
              <Notice tone="primary">
                Reports use live Supabase data. The print option opens the browser print dialog so you
                can save the current view as PDF.
              </Notice>
            </div>
          </section>
        </aside>
      </div>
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
  chartGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: 16,
    marginBottom: 16,
  },
  lowerGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: 16,
    marginBottom: 16,
  },
  reportGrid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) 330px',
    gap: 16,
    alignItems: 'start',
  },
  sidePanel: {
    display: 'grid',
    gap: 16,
  },
  sectionHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  sectionEyebrow: {
    fontSize: 9,
    fontWeight: 800,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.textDim,
    marginBottom: 4,
  },
  sectionTitle: {
    margin: 0,
    fontSize: 14,
    fontWeight: 700,
    color: colors.text,
  },
  select: {
    ...input,
    width: 'auto',
    minWidth: 145,
    cursor: 'pointer',
  },
  muted: {
    color: colors.textDim,
    fontSize: 10,
  },
  categoryList: {
    display: 'grid',
    gap: 11,
  },
  categoryRow: {
    display: 'grid',
    gap: 5,
  },
  categoryMeta: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: 12,
    fontSize: 11,
    color: colors.text,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    background: 'rgba(255,255,255,0.06)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    background: `linear-gradient(90deg, ${colors.primary}, ${colors.purple})`,
  },
  reportPicker: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
  },
  reportButton: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 11px',
    borderRadius: 9,
    border: `1px solid ${colors.border}`,
    background: colors.surfaceAlt,
    color: colors.textMuted,
    fontSize: 10.5,
    fontWeight: 700,
    cursor: 'pointer',
  },
  reportButtonActive: {
    background: colors.primarySoft,
    border: `1px solid ${colors.primaryBorder}`,
    color: colors.text,
  },
  exportGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginLeft: 'auto',
    flexWrap: 'wrap',
  },
  tableHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    padding: '16px 18px',
    borderBottom: `1px solid ${colors.border}`,
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    minWidth: 760,
  },
  healthList: {
    display: 'grid',
    gap: 8,
  },
  healthRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: '7px 9px',
    borderRadius: 9,
    background: colors.surfaceAlt,
    border: `1px solid ${colors.border}`,
  },
  healthLabel: {
    fontSize: 10.5,
    color: colors.textMuted,
    fontWeight: 600,
  },
  recentList: {
    display: 'grid',
    gap: 8,
  },
  recentRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '7px 0',
    borderBottom: `1px solid ${colors.border}`,
  },
  recentIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    display: 'grid',
    placeItems: 'center',
    background: colors.primarySoft,
    color: colors.primary,
    flexShrink: 0,
  },
  recentText: {
    flex: 1,
    minWidth: 0,
  },
  recentTitle: {
    fontSize: 10.5,
    fontWeight: 700,
    color: colors.text,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  recentAmount: {
    fontSize: 10.5,
    fontWeight: 800,
    color: colors.text,
    whiteSpace: 'nowrap',
  },
  exportSummary: {
    display: 'grid',
    gap: 4,
  },
  exportLine: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: '6px 0',
    borderBottom: `1px solid ${colors.border}`,
    fontSize: 10.5,
    color: colors.textMuted,
  },
};
