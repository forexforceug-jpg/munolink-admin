import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FiActivity,
  FiArrowUpRight,
  FiClipboard,
  FiClock,
  FiDollarSign,
  FiHome,
  FiPackage,
  FiRefreshCw,
  FiTrendingDown,
  FiUsers,
} from 'react-icons/fi';
import { db } from '../lib/db';
import {
  badgeStyle,
  card,
  colors,
  ghostButton,
  radii,
} from '../lib/theme';
import {
  EXPENSE_CATEGORIES,
  LOG_CATEGORIES,
  LOG_STATUSES,
  formatOpsDate,
  formatOpsMoney,
  isThisMonth,
  numberValue,
  optionLabel,
  statusTone,
  sumBy,
} from '../lib/operations';
import {
  Notice,
  PageHeader,
  SkeletonCards,
  SkeletonTable,
  StatCard,
} from '../components/ui';

const QUICK_LINKS = [
  { label: 'Partners', path: '/operations/partners', icon: FiUsers, detail: 'Vendors & allies' },
  { label: 'Staff payments', path: '/operations/staff-payments', icon: FiDollarSign, detail: 'Salaries & bonuses' },
  { label: 'Expenses', path: '/operations/expenses', icon: FiTrendingDown, detail: 'Marketing, transport' },
  { label: 'Inventory', path: '/operations/inventory', icon: FiPackage, detail: 'Stock & movements' },
  { label: 'Property', path: '/operations/properties', icon: FiHome, detail: 'Assets & land' },
  { label: 'Daily log', path: '/operations/log', icon: FiClipboard, detail: 'What the team did' },
];

const BAR_TONES = [
  colors.primary,
  colors.teal,
  colors.warning,
  colors.purple,
  colors.pink,
  colors.success,
  colors.danger,
  colors.textMuted,
];

function byRecentDate(a, b) {
  const left = new Date(a.log_date || a.expense_date || a.created_at || 0).getTime();
  const right = new Date(b.log_date || b.expense_date || b.created_at || 0).getTime();
  return right - left;
}

function itemValue(row) {
  return numberValue(row.quantity) * numberValue(row.unit_cost);
}

export default function Operations() {
  const [partners, setPartners] = useState([]);
  const [payments, setPayments] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [items, setItems] = useState([]);
  const [properties, setProperties] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.all([
        db('company_partners').select('*').order('created_at', { ascending: false }).limit(500),
        db('staff_payments').select('*').order('created_at', { ascending: false }).limit(1000),
        db('company_expenses').select('*').order('created_at', { ascending: false }).limit(1000),
        db('inventory_items').select('*').order('created_at', { ascending: false }).limit(1000),
        db('company_properties').select('*').order('created_at', { ascending: false }).limit(500),
        db('ops_daily_logs').select('*').order('created_at', { ascending: false }).limit(1000),
      ]);
      const failed = results.find((result) => result.error);
      if (failed) throw new Error(failed.error.message);
      setPartners(results[0].data || []);
      setPayments(results[1].data || []);
      setExpenses(results[2].data || []);
      setItems(results[3].data || []);
      setProperties(results[4].data || []);
      setLogs(results[5].data || []);
    } catch (loadError) {
      setError(loadError.message || 'Could not load company operations data.');
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const currency =
    expenses[0]?.currency || payments[0]?.currency || items[0]?.currency || 'UGX';

  const summary = useMemo(() => {
    const liveExpenses = expenses.filter((row) => row.status !== 'cancelled');
    const monthExpenses = liveExpenses.filter((row) =>
      isThisMonth(row.expense_date || row.created_at)
    );
    const paidThisMonth = payments.filter(
      (row) => row.status === 'paid' && isThisMonth(row.paid_at || row.created_at)
    );
    const pendingPayouts = payments.filter((row) => row.status === 'pending');
    const openTasks = logs.filter((row) => row.status === 'open' || row.status === 'in_progress');
    const activePartners = partners.filter((row) => row.status === 'active');
    return {
      cashOut: sumBy(monthExpenses, (row) => row.amount) +
        sumBy(paidThisMonth, (row) => row.amount),
      monthExpenses,
      paidThisMonth,
      pendingPayouts,
      openTasks,
      activePartners,
    };
  }, [expenses, payments, logs, partners]);

  const categoryBreakdown = useMemo(() => {
    const totals = new Map();
    summary.monthExpenses.forEach((row) => {
      const key = row.category || 'other';
      totals.set(key, (totals.get(key) || 0) + numberValue(row.amount));
    });
    return Array.from(totals.entries())
      .map(([key, value]) => ({
        key,
        label: optionLabel(EXPENSE_CATEGORIES, key),
        value,
      }))
      .sort((a, b) => b.value - a.value);
  }, [summary.monthExpenses]);

  const recentExpenses = useMemo(
    () => expenses.filter((row) => row.status !== 'cancelled').sort(byRecentDate).slice(0, 5),
    [expenses]
  );

  const headlineTasks = useMemo(
    () =>
      logs
        .filter((row) => row.status === 'open' || row.status === 'in_progress' || row.status === 'blocked')
        .sort(byRecentDate)
        .slice(0, 5),
    [logs]
  );

  const stockValue = sumBy(items, itemValue);

  return (
    <div style={{ padding: '30px 32px' }}>
      <PageHeader
        eyebrow="Company Ops"
        title="Operations overview"
        subtitle="One place for partners, staff pay, spending, stock, property and the day-to-day log — so nothing falls through the cracks."
        actions={
          <button type="button" onClick={load} style={ghostButton} disabled={loading}>
            <FiRefreshCw size={14} /> Refresh
          </button>
        }
      />

      {error ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="danger">
            {error} If the tables are missing, run{' '}
            <code>supabase/company_operations.sql</code> in the Supabase SQL editor.
          </Notice>
        </div>
      ) : null}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <SkeletonCards count={6} />
          <SkeletonTable rows={6} columns={4} />
        </div>
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: 12,
              marginBottom: 18,
            }}
          >
            <StatCard
              icon={FiTrendingDown}
              label="Cash out this month"
              value={formatOpsMoney(summary.cashOut, currency)}
              detail={`${summary.monthExpenses.length} expenses · ${summary.paidThisMonth.length} staff paid`}
              tone="primary"
            />
            <StatCard
              icon={FiClock}
              label="Pending payouts"
              value={formatOpsMoney(sumBy(summary.pendingPayouts, (row) => row.amount), currency)}
              detail={`${summary.pendingPayouts.length} payment${summary.pendingPayouts.length === 1 ? '' : 's'} awaiting`}
              tone="warning"
            />
            <StatCard
              icon={FiPackage}
              label="Stock value"
              value={formatOpsMoney(stockValue, items[0]?.currency || currency)}
              detail={`${items.length} tracked item${items.length === 1 ? '' : 's'}`}
              tone="teal"
            />
            <StatCard
              icon={FiActivity}
              label="Open tasks"
              value={summary.openTasks.length}
              detail="From the daily log"
              tone="purple"
            />
            <StatCard
              icon={FiUsers}
              label="Active partners"
              value={summary.activePartners.length}
              detail={`${partners.length} partner${partners.length === 1 ? '' : 's'} on record`}
              tone="success"
            />
            <StatCard
              icon={FiHome}
              label="Property & assets"
              value={properties.length}
              detail={formatOpsMoney(sumBy(properties, (row) => row.value), properties[0]?.currency || currency)}
              tone="pink"
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1.7fr) minmax(0, 1fr)',
              gap: 16,
              alignItems: 'start',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ ...card, padding: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ fontSize: 14, fontWeight: 800 }}>Spending this month</div>
                  <span style={{ fontSize: 11, color: colors.textMuted }}>
                    {formatOpsMoney(sumBy(summary.monthExpenses, (row) => row.amount), currency)}
                  </span>
                </div>
                {categoryBreakdown.length === 0 ? (
                  <div style={{ padding: '22px 0', fontSize: 11.5, color: colors.textMuted }}>
                    No expenses recorded this month yet.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
                    {categoryBreakdown.map((entry, index) => {
                      const max = categoryBreakdown[0].value || 1;
                      return (
                        <div key={entry.key}>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 10,
                              fontSize: 11,
                              marginBottom: 5,
                            }}
                          >
                            <span style={{ color: colors.textMuted, fontWeight: 600 }}>
                              {entry.label}
                            </span>
                            <span style={{ fontWeight: 700 }}>
                              {formatOpsMoney(entry.value, currency)}
                            </span>
                          </div>
                          <div
                            style={{
                              height: 7,
                              borderRadius: 99,
                              background: colors.surfaceAlt,
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${Math.max(4, (entry.value / max) * 100)}%`,
                                height: '100%',
                                borderRadius: 99,
                                background: BAR_TONES[index % BAR_TONES.length],
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div style={{ ...card, padding: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 4 }}>
                  <div style={{ fontSize: 14, fontWeight: 800 }}>Recent expenses</div>
                  <Link
                    to="/operations/expenses"
                    style={{ fontSize: 11, color: colors.primary, fontWeight: 700, textDecoration: 'none' }}
                  >
                    View all
                  </Link>
                </div>
                {recentExpenses.length === 0 ? (
                  <div style={{ padding: '18px 0', fontSize: 11.5, color: colors.textMuted }}>
                    Nothing recorded yet.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {recentExpenses.map((row) => (
                      <div
                        key={row.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '10px 0',
                          borderBottom: `1px solid ${colors.border}`,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 700 }}>{row.title}</div>
                          <div style={{ fontSize: 10, color: colors.textMuted, marginTop: 2 }}>
                            {optionLabel(EXPENSE_CATEGORIES, row.category)}
                            {row.vendor ? ` · ${row.vendor}` : ''}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 700 }}>
                            {formatOpsMoney(row.amount, row.currency || currency)}
                          </div>
                          <div style={{ fontSize: 10, color: colors.textDim, marginTop: 2 }}>
                            {formatOpsDate(row.expense_date || row.created_at)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ ...card, padding: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 4 }}>
                  <div style={{ fontSize: 14, fontWeight: 800 }}>Needs attention</div>
                  <Link
                    to="/operations/log"
                    style={{ fontSize: 11, color: colors.primary, fontWeight: 700, textDecoration: 'none' }}
                  >
                    Open log
                  </Link>
                </div>
                {headlineTasks.length === 0 ? (
                  <div style={{ padding: '18px 0', fontSize: 11.5, color: colors.textMuted }}>
                    Nothing open. The team is all caught up.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {headlineTasks.map((row) => (
                      <div
                        key={row.id}
                        style={{
                          padding: '10px 0',
                          borderBottom: `1px solid ${colors.border}`,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontSize: 12, fontWeight: 700 }}>{row.title}</span>
                          <span style={badgeStyle(statusTone(row.status))}>
                            {optionLabel(LOG_STATUSES, row.status)}
                          </span>
                        </div>
                        <div style={{ fontSize: 10, color: colors.textMuted, marginTop: 3 }}>
                          {optionLabel(LOG_CATEGORIES, row.category)}
                          {row.staff ? ` · ${row.staff}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ ...card, padding: 18 }}>
                <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 12 }}>Quick links</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
                  {QUICK_LINKS.map((entry) => {
                    const Icon = entry.icon;
                    return (
                      <Link
                        key={entry.path}
                        to={entry.path}
                        style={{
                          padding: 12,
                          borderRadius: radii.md,
                          border: `1px solid ${colors.border}`,
                          background: colors.surfaceAlt,
                          textDecoration: 'none',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 9,
                            background: colors.primarySoft,
                            color: colors.primary,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon size={15} />
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: colors.text }}>
                            {entry.label}
                          </span>
                          <FiArrowUpRight size={11} style={{ color: colors.textDim }} />
                        </span>
                        <span style={{ fontSize: 9.5, color: colors.textMuted, lineHeight: 1.4 }}>
                          {entry.detail}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
