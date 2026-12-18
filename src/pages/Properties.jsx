import React from 'react';
import { FiCheckCircle, FiDollarSign, FiHome, FiKey, FiMapPin } from 'react-icons/fi';
import CrudPage from '../components/CrudPage';
import { colors } from '../lib/theme';
import { useStaffDirectory } from '../hooks/useDirectories';
import {
  CURRENCY_CHOICES,
  PROPERTY_STATUSES,
  PROPERTY_TYPES,
  formatOpsMoney,
  optionLabel,
  sumBy,
} from '../lib/operations';

export default function Properties() {
  const { names: staffNames } = useStaffDirectory();
  return (
    <CrudPage
      table="company_properties"
      eyebrow="Company Ops / Property"
      title="Property & assets"
      subtitle="Register offices, land, vehicles and equipment the company owns, together with value, location and custodian."
      icon={FiMapPin}
      entityLabel="property"
      searchPlaceholder="Search property by name, location, type or custodian…"
      searchKeys={['name', 'location', 'custodian', 'property_type']}
      statusField="status"
      statusOptions={PROPERTY_STATUSES}
      defaultValues={{
        name: '',
        property_type: 'office',
        location: '',
        value: '',
        currency: 'UGX',
        status: 'active',
        acquisition_date: '',
        custodian: '',
        notes: '',
      }}
      fields={[
        { key: 'name', label: 'Property / asset', type: 'text', required: true, span: 2 },
        { key: 'property_type', label: 'Type', type: 'select', options: PROPERTY_TYPES },
        { key: 'status', label: 'Status', type: 'select', options: PROPERTY_STATUSES },
        { key: 'location', label: 'Location', type: 'text', span: 2 },
        { key: 'value', label: 'Value', type: 'number' },
        { key: 'currency', label: 'Currency', type: 'select', options: CURRENCY_CHOICES },
        { key: 'acquisition_date', label: 'Acquired on', type: 'date' },
        { key: 'custodian', label: 'Custodian', type: 'text', options: staffNames, placeholder: 'Pick a staff member or type a name' },
        { key: 'notes', label: 'Notes', type: 'textarea', span: 2 },
      ]}
      columns={[
        {
          key: 'name',
          label: 'Property',
          render: (row) => (
            <div>
              <div style={{ fontWeight: 700, fontSize: 12 }}>{row.name}</div>
              <div style={{ fontSize: 10, color: colors.textMuted, marginTop: 2 }}>
                {row.location || 'No location set'}
              </div>
            </div>
          ),
        },
        {
          key: 'property_type',
          label: 'Type',
          render: (row) => optionLabel(PROPERTY_TYPES, row.property_type),
        },
        { key: 'value', label: 'Value', type: 'money' },
        {
          key: 'custodian',
          label: 'Custodian',
          render: (row) => row.custodian || <span style={{ color: colors.textDim }}>—</span>,
        },
        { key: 'status', label: 'Status', type: 'status', options: PROPERTY_STATUSES },
        { key: 'acquisition_date', label: 'Acquired', type: 'date' },
      ]}
      stats={(rows) => {
        const currency = rows[0]?.currency || 'UGX';
        const active = rows.filter((row) => row.status === 'active');
        const leased = rows.filter((row) => row.status === 'leased');
        return [
          {
            icon: FiHome,
            label: 'Assets',
            value: rows.length,
            detail: 'Registered company property',
            tone: 'primary',
          },
          {
            icon: FiDollarSign,
            label: 'Total value',
            value: formatOpsMoney(sumBy(rows, (row) => row.value), currency),
            detail: 'Across all registered assets',
            tone: 'teal',
          },
          {
            icon: FiCheckCircle,
            label: 'Active',
            value: active.length,
            detail: 'In company use',
            tone: 'success',
          },
          {
            icon: FiKey,
            label: 'Leased',
            value: leased.length,
            detail: 'Out on lease',
            tone: 'warning',
          },
        ];
      }}
    />
  );
}
