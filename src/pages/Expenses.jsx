import React from 'react';
import { FiCalendar, FiCreditCard, FiDollarSign, FiTrendingDown } from 'react-icons/fi';
import CrudPage from '../components/CrudPage';
import { colors } from '../lib/theme';
import { usePartnerDirectory } from '../hooks/useDirectories';
import {
  CURRENCY_CHOICES,
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  PAYMENT_METHODS,
  formatOpsMoney,
  isThisMonth,
  optionLabel,
  sumBy,
} from '../lib/operations';

function monthTotal(rows, currency, filter) {
  return formatOpsMoney(
    sumBy(
      rows.filter((row) => filter(row) && isThisMonth(row.expense_date || row.created_at)),
      (row) => row.amount
    ),
    currency
  );
}

export default function Expenses() {
  const { names: partnerNames } = usePartnerDirectory();
  return (
    <CrudPage
      table="company_expenses"
      eyebrow="Company Ops / Expenses"
      title="Expenses"
      subtitle="Record marketing, transport, rent, utilities and every other company cost so spending stays visible."
      icon={FiTrendingDown}
      entityLabel="expense"
      searchPlaceholder="Search expenses by title, vendor, category or reference…"
      searchKeys={['title', 'vendor', 'category', 'reference', 'payment_method']}
      statusField="status"
      statusOptions={EXPENSE_STATUSES}
      defaultValues={{
        title: '',
        category: 'marketing',
        amount: '',
        currency: 'UGX',
        expense_date: '',
        vendor: '',
        payment_method: 'mobile_money',
        status: 'recorded',
        reference: '',
        notes: '',
      }}
      fields={[
        { key: 'title', label: 'Expense', type: 'text', required: true, span: 2, placeholder: 'e.g. Facebook ads — December' },
        { key: 'category', label: 'Category', type: 'select', options: EXPENSE_CATEGORIES },
        { key: 'amount', label: 'Amount', type: 'number', required: true },
        { key: 'currency', label: 'Currency', type: 'select', options: CURRENCY_CHOICES },
        { key: 'expense_date', label: 'Date', type: 'date', omitWhenEmpty: true },
        { key: 'vendor', label: 'Vendor / payee', type: 'text', options: partnerNames, placeholder: 'Pick a partner or type a name' },
        { key: 'payment_method', label: 'Payment method', type: 'select', options: PAYMENT_METHODS },
        { key: 'status', label: 'Status', type: 'select', options: EXPENSE_STATUSES },
        { key: 'reference', label: 'Reference', type: 'text', placeholder: 'Receipt or invoice number' },
        { key: 'notes', label: 'Notes', type: 'textarea', span: 2 },
      ]}
      columns={[
        {
          key: 'title',
          label: 'Expense',
          render: (row) => (
            <div>
              <div style={{ fontWeight: 700, fontSize: 12 }}>{row.title}</div>
              <div style={{ fontSize: 10, color: colors.textMuted, marginTop: 2 }}>
                {row.vendor || row.reference || 'No vendor'}
              </div>
            </div>
          ),
        },
        {
          key: 'category',
          label: 'Category',
          render: (row) => optionLabel(EXPENSE_CATEGORIES, row.category),
        },
        { key: 'amount', label: 'Amount', type: 'money' },
        { key: 'status', label: 'Status', type: 'status', options: EXPENSE_STATUSES },
        { key: 'expense_date', label: 'Date', type: 'date' },
      ]}
      stats={(rows) => {
        const currency = rows[0]?.currency || 'UGX';
        const relevant = rows.filter((row) => row.status !== 'cancelled');
        const marketing = relevant.filter((row) => row.category === 'marketing');
        const transport = relevant.filter((row) => row.category === 'transport');
        return [
          {
            icon: FiDollarSign,
            label: 'Total recorded',
            value: formatOpsMoney(sumBy(relevant, (row) => row.amount), currency),
            detail: `${relevant.length} expenses`,
            tone: 'primary',
          },
          {
            icon: FiCalendar,
            label: 'This month',
            value: monthTotal(relevant, currency, () => true),
            detail: 'All categories',
            tone: 'warning',
          },
          {
            icon: FiCreditCard,
            label: 'Marketing',
            value: monthTotal(marketing, currency, () => true),
            detail: 'This month',
            tone: 'purple',
          },
          {
            icon: FiCreditCard,
            label: 'Transport',
            value: monthTotal(transport, currency, () => true),
            detail: 'This month',
            tone: 'teal',
          },
        ];
      }}
    />
  );
}
