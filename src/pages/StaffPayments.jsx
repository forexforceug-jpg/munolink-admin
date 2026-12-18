import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FiCheckCircle, FiClock, FiDollarSign, FiUsers } from 'react-icons/fi';
import CrudPage from '../components/CrudPage';
import { colors } from '../lib/theme';
import { useStaffDirectory } from '../hooks/useDirectories';
import {
  CURRENCY_CHOICES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PAYMENT_TYPES,
  formatOpsMoney,
  isThisMonth,
  optionLabel,
  sumBy,
} from '../lib/operations';

export default function StaffPayments() {
  const [searchParams] = useSearchParams();
  const staffQuery = searchParams.get('staff') || '';
  const { staff } = useStaffDirectory();

  const { staffById, staffOptions } = useMemo(() => {
    const byId = new Map(staff.map((member) => [member.id, member]));
    const options = staff.map((member) => ({
      value: member.id,
      label: `${member.full_name || member.email} · ${member.roleName}`,
    }));
    return { staffById: byId, staffOptions: options };
  }, [staff]);

  const fields = useMemo(
    () => [
      {
        key: 'staff_id',
        label: 'Link staff account',
        type: 'select',
        options: staffOptions,
        placeholder: 'Choose a staff account…',
        span: 2,
        onChange: (value) => {
          const member = staffById.get(value);
          return member
            ? { staff_name: member.full_name || '', role: member.roleName || '' }
            : {};
        },
      },
      { key: 'staff_name', label: 'Staff member', type: 'text', required: true },
      { key: 'role', label: 'Role', type: 'text', placeholder: 'e.g. Operations lead' },
      { key: 'payment_type', label: 'Type', type: 'select', options: PAYMENT_TYPES },
      { key: 'period', label: 'Period', type: 'text', placeholder: 'e.g. 2026-12' },
      { key: 'amount', label: 'Amount', type: 'number', required: true },
      { key: 'currency', label: 'Currency', type: 'select', options: CURRENCY_CHOICES },
      { key: 'status', label: 'Status', type: 'select', options: PAYMENT_STATUSES },
      { key: 'method', label: 'Method', type: 'select', options: PAYMENT_METHODS },
      { key: 'paid_at', label: 'Paid on', type: 'date' },
      { key: 'notes', label: 'Notes', type: 'textarea', span: 2 },
    ],
    [staffById, staffOptions]
  );

  return (
    <CrudPage
      table="staff_payments"
      eyebrow="Company Ops / Staff payments"
      title="Staff payments"
      subtitle="Track salaries, bonuses, allowances and commissions for the company team and know what is still pending."
      icon={FiDollarSign}
      entityLabel="payment"
      initialSearch={staffQuery}
      searchPlaceholder="Search payments by staff, role, period or method…"
      searchKeys={['staff_name', 'role', 'period', 'method', 'payment_type']}
      statusField="status"
      statusOptions={PAYMENT_STATUSES}
      defaultValues={{
        staff_id: '',
        staff_name: '',
        role: '',
        payment_type: 'salary',
        period: '',
        amount: '',
        currency: 'UGX',
        status: 'pending',
        method: 'bank_transfer',
        paid_at: '',
        notes: '',
      }}
      fields={fields}
      columns={[
        {
          key: 'staff_name',
          label: 'Staff member',
          render: (row) => (
            <div>
              <div style={{ fontWeight: 700, fontSize: 12 }}>{row.staff_name}</div>
              <div style={{ fontSize: 10, color: colors.textMuted, marginTop: 2 }}>
                {row.role || 'No role set'}
              </div>
            </div>
          ),
        },
        {
          key: 'payment_type',
          label: 'Type',
          render: (row) => optionLabel(PAYMENT_TYPES, row.payment_type),
        },
        { key: 'period', label: 'Period' },
        { key: 'amount', label: 'Amount', type: 'money' },
        { key: 'status', label: 'Status', type: 'status', options: PAYMENT_STATUSES },
        { key: 'paid_at', label: 'Paid', type: 'date' },
      ]}
      stats={(rows) => {
        const currency = rows[0]?.currency || 'UGX';
        const pending = rows.filter((row) => row.status === 'pending');
        const paid = rows.filter((row) => row.status === 'paid');
        const paidThisMonth = paid.filter((row) => isThisMonth(row.paid_at || row.created_at));
        const uniqueStaff = new Set(paid.map((row) => row.staff_name).filter(Boolean));
        return [
          {
            icon: FiClock,
            label: 'Pending',
            value: formatOpsMoney(sumBy(pending, (row) => row.amount), currency),
            detail: `${pending.length} payment${pending.length === 1 ? '' : 's'} awaiting`,
            tone: 'warning',
          },
          {
            icon: FiCheckCircle,
            label: 'Paid this month',
            value: formatOpsMoney(sumBy(paidThisMonth, (row) => row.amount), currency),
            detail: `${paidThisMonth.length} payment${paidThisMonth.length === 1 ? '' : 's'} settled`,
            tone: 'success',
          },
          {
            icon: FiUsers,
            label: 'Staff paid',
            value: uniqueStaff.size,
            detail: 'Unique people paid',
            tone: 'teal',
          },
          { icon: FiDollarSign, label: 'Records', value: rows.length, detail: 'All payment entries', tone: 'primary' },
        ];
      }}
    />
  );
}
