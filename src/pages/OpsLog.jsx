import React from 'react';
import { FiActivity, FiCheckCircle, FiClock, FiClipboard } from 'react-icons/fi';
import CrudPage from '../components/CrudPage';
import { colors } from '../lib/theme';
import { useStaffDirectory } from '../hooks/useDirectories';
import {
  LOG_CATEGORIES,
  LOG_STATUSES,
  isThisMonth,
  optionLabel,
} from '../lib/operations';

export default function OpsLog() {
  const { names: staffNames } = useStaffDirectory();
  return (
    <CrudPage
      table="ops_daily_logs"
      eyebrow="Company Ops / Daily log"
      title="Daily operations log"
      subtitle="Capture what the team is working on each day — partner follow-ups, staff issues, marketing pushes, stock and property tasks."
      icon={FiClipboard}
      entityLabel="log entry"
      searchPlaceholder="Search the log by title, summary, staff or category…"
      searchKeys={['title', 'summary', 'staff', 'category']}
      statusField="status"
      statusOptions={LOG_STATUSES}
      defaultValues={{
        title: '',
        log_date: '',
        category: 'general',
        status: 'open',
        staff: '',
        summary: '',
      }}
      fields={[
        { key: 'title', label: 'What happened / task', type: 'text', required: true, span: 2 },
        { key: 'log_date', label: 'Date', type: 'date', omitWhenEmpty: true },
        { key: 'category', label: 'Category', type: 'select', options: LOG_CATEGORIES },
        { key: 'status', label: 'Status', type: 'select', options: LOG_STATUSES },
        { key: 'staff', label: 'Logged by', type: 'text', options: staffNames, placeholder: 'Pick a staff member or type a name' },
        { key: 'summary', label: 'Details', type: 'textarea', span: 2 },
      ]}
      columns={[
        {
          key: 'title',
          label: 'Log entry',
          render: (row) => (
            <div style={{ maxWidth: 420 }}>
              <div style={{ fontWeight: 700, fontSize: 12 }}>{row.title}</div>
              <div
                style={{
                  fontSize: 10,
                  color: colors.textMuted,
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: 420,
                }}
              >
                {row.summary || 'No details'}
              </div>
            </div>
          ),
        },
        {
          key: 'category',
          label: 'Category',
          render: (row) => optionLabel(LOG_CATEGORIES, row.category),
        },
        {
          key: 'staff',
          label: 'Logged by',
          render: (row) => row.staff || <span style={{ color: colors.textDim }}>—</span>,
        },
        { key: 'status', label: 'Status', type: 'status', options: LOG_STATUSES },
        { key: 'log_date', label: 'Date', type: 'date' },
      ]}
      stats={(rows) => {
        const open = rows.filter((row) => row.status === 'open');
        const inProgress = rows.filter((row) => row.status === 'in_progress');
        const doneThisMonth = rows.filter(
          (row) => row.status === 'done' && isThisMonth(row.log_date || row.created_at)
        );
        return [
          { icon: FiClipboard, label: 'Entries', value: rows.length, detail: 'All time', tone: 'primary' },
          { icon: FiClock, label: 'Open', value: open.length, detail: 'Waiting to be picked up', tone: 'warning' },
          { icon: FiActivity, label: 'In progress', value: inProgress.length, detail: 'Being worked on', tone: 'teal' },
          { icon: FiCheckCircle, label: 'Done this month', value: doneThisMonth.length, detail: 'Closed out', tone: 'success' },
        ];
      }}
    />
  );
}
