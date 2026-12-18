import React from 'react';
import { FiCheckCircle, FiPauseCircle, FiPercent, FiUsers } from 'react-icons/fi';
import CrudPage from '../components/CrudPage';
import { colors } from '../lib/theme';
import {
  PARTNER_STATUSES,
  PARTNER_TYPES,
  optionLabel,
  numberValue,
} from '../lib/operations';

function percent(value) {
  const amount = numberValue(value);
  if (!amount) return '—';
  return `${amount}%`;
}

export default function Partners() {
  return (
    <CrudPage
      table="company_partners"
      eyebrow="Company Ops / Partners"
      title="Partners"
      subtitle="Keep the company's partners, suppliers and investors in one place with their contacts and commercial terms."
      icon={FiUsers}
      entityLabel="partner"
      searchPlaceholder="Search partners by name, contact, email or phone…"
      searchKeys={['name', 'contact_person', 'email', 'phone', 'partner_type']}
      statusField="status"
      statusOptions={PARTNER_STATUSES}
      defaultValues={{
        name: '',
        contact_person: '',
        email: '',
        phone: '',
        partner_type: 'partner',
        stake_percent: '',
        commission_percent: '',
        status: 'active',
        notes: '',
      }}
      fields={[
        { key: 'name', label: 'Partner name', type: 'text', required: true, span: 2 },
        { key: 'partner_type', label: 'Type', type: 'select', options: PARTNER_TYPES },
        { key: 'status', label: 'Status', type: 'select', options: PARTNER_STATUSES },
        { key: 'contact_person', label: 'Contact person', type: 'text' },
        { key: 'phone', label: 'Phone', type: 'tel' },
        { key: 'email', label: 'Email', type: 'email' },
        { key: 'stake_percent', label: 'Stake %', type: 'number' },
        { key: 'commission_percent', label: 'Commission %', type: 'number' },
        { key: 'notes', label: 'Notes', type: 'textarea', span: 2, placeholder: 'Agreement summary, terms, renewal dates…' },
      ]}
      columns={[
        {
          key: 'name',
          label: 'Partner',
          render: (row) => (
            <div>
              <div style={{ fontWeight: 700, fontSize: 12 }}>{row.name}</div>
              <div style={{ fontSize: 10, color: colors.textMuted, marginTop: 2 }}>
                {row.contact_person || row.email || row.phone || 'No contact'}
              </div>
            </div>
          ),
        },
        {
          key: 'partner_type',
          label: 'Type',
          render: (row) => optionLabel(PARTNER_TYPES, row.partner_type),
        },
        {
          key: 'stake_percent',
          label: 'Stake',
          render: (row) => percent(row.stake_percent),
        },
        {
          key: 'commission_percent',
          label: 'Commission',
          render: (row) => percent(row.commission_percent),
        },
        { key: 'status', label: 'Status', type: 'status', options: PARTNER_STATUSES },
        { key: 'created_at', label: 'Added', type: 'date' },
      ]}
      stats={(rows) => {
        const active = rows.filter((row) => row.status === 'active').length;
        const paused = rows.filter((row) => row.status === 'paused').length;
        const withStake = rows.filter((row) => numberValue(row.stake_percent) > 0).length;
        return [
          { icon: FiUsers, label: 'Partners', value: rows.length, detail: 'Total relationships', tone: 'primary' },
          { icon: FiCheckCircle, label: 'Active', value: active, detail: 'Currently working with', tone: 'success' },
          { icon: FiPauseCircle, label: 'Paused', value: paused, detail: 'On hold right now', tone: 'warning' },
          { icon: FiPercent, label: 'With stake', value: withStake, detail: 'Equity or shareholding', tone: 'purple' },
        ];
      }}
    />
  );
}
