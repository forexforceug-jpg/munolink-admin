import React, { useEffect, useMemo, useState } from 'react';
import { FiEdit2, FiPlus, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import { db } from '../lib/db';
import {
  badgeStyle,
  colors,
  ghostButton,
  input,
  primaryButton,
  radii,
} from '../lib/theme';
import {
  formatOpsDate,
  formatOpsMoney,
  optionLabel,
  statusTone,
  toDateInput,
} from '../lib/operations';
import {
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  Notice,
  PageHeader,
  SearchInput,
  SkeletonTable,
  StatCard,
  TableShell,
  Td,
  Th,
  Toolbar,
} from './ui';

const selectStyle = { ...input, cursor: 'pointer' };

const iconButtonStyle = {
  width: 27,
  height: 27,
  borderRadius: 8,
  border: `1px solid ${colors.border}`,
  background: colors.surfaceAlt,
  color: colors.textMuted,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
};

const dangerIconButtonStyle = {
  ...iconButtonStyle,
  color: colors.danger,
  borderColor: 'rgba(231,76,60,0.25)',
  background: colors.dangerSoft,
};

function coerceValue(field, value) {
  if (field.type === 'number') {
    if (value === '' || value === null || value === undefined) return 0;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (field.type === 'date') {
    return value ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  return value ?? null;
}

function fieldInputType(field) {
  if (field.type === 'email') return 'email';
  if (field.type === 'tel') return 'tel';
  if (field.type === 'number') return 'number';
  return 'text';
}

export default function CrudPage({
  table,
  eyebrow,
  title,
  subtitle,
  icon,
  entityLabel = 'record',
  searchPlaceholder = 'Search…',
  searchKeys = [],
  fields = [],
  columns = [],
  defaultValues = {},
  orderBy = { column: 'created_at', ascending: false },
  loadLimit = 2000,
  statusField,
  statusOptions = [],
  stats,
  emptyTitle,
  emptyDescription,
  initialSearch = '',
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState('all');
  const [notice, setNotice] = useState(null);
  const [editor, setEditor] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const entityTitle = entityLabel.charAt(0).toUpperCase() + entityLabel.slice(1);

  const flash = (tone, text) => setNotice({ tone, text });

  const load = async () => {
    setLoading(true);
    try {
      const { data, error } = await db(table)
        .select('*')
        .order(orderBy.column, { ascending: orderBy.ascending })
        .limit(loadLimit);
      if (error) throw new Error(error.message);
      setRows(data || []);
    } catch (error) {
      flash('danger', error.message || `Could not load ${table}.`);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table]);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusField && statusFilter !== 'all' && row[statusField] !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return searchKeys.some((key) =>
        String(row[key] ?? '')
          .toLowerCase()
          .includes(query)
      );
    });
  }, [rows, search, statusFilter, statusField, searchKeys]);

  const openCreate = () => {
    setEditor({ mode: 'create', row: null });
    setForm({ ...defaultValues });
  };

  const openEdit = (row) => {
    const next = { ...defaultValues };
    fields.forEach((field) => {
      const value = row[field.key];
      next[field.key] = field.type === 'date' ? toDateInput(value) : value ?? '';
    });
    setEditor({ mode: 'edit', row });
    setForm(next);
  };

  const closeEditor = () => {
    if (saving) return;
    setEditor(null);
  };

  const handleChange = (key, value) => {
    setForm((current) => {
      const next = { ...current, [key]: value };
      const field = fields.find((entry) => entry.key === key);
      if (field?.onChange) {
        const patch = field.onChange(value, next);
        if (patch && typeof patch === 'object') Object.assign(next, patch);
      }
      return next;
    });
  };

  const save = async () => {
    for (const field of fields) {
      if (field.required && String(form[field.key] ?? '').trim() === '') {
        flash('danger', `${field.label} is required.`);
        return;
      }
    }

    const payload = {};
    fields.forEach((field) => {
      const value = coerceValue(field, form[field.key]);
      if (field.omitWhenEmpty && value === null) return;
      payload[field.key] = value;
    });

    setSaving(true);
    try {
      const result =
        editor.mode === 'create'
          ? await db(table).insert(payload)
          : await db(table).update(payload).eq('id', editor.row.id);
      if (result.error) throw new Error(result.error.message);
      await load();
      flash(
        'success',
        editor.mode === 'create'
          ? `${entityTitle} created.`
          : `${entityTitle} updated.`
      );
      setEditor(null);
    } catch (error) {
      flash('danger', error.message || `Could not save this ${entityLabel}.`);
    }
    setSaving(false);
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const { error } = await db(table).delete().eq('id', removeTarget.id);
      if (error) throw new Error(error.message);
      setRows((current) => current.filter((row) => row.id !== removeTarget.id));
      flash('success', `${entityTitle} deleted.`);
      setRemoveTarget(null);
    } catch (error) {
      flash('danger', error.message || `Could not delete this ${entityLabel}.`);
    }
    setRemoving(false);
  };

  const renderCell = (column, row) => {
    if (column.render) return column.render(row);
    const value = row[column.key];
    if (column.type === 'status') {
      return (
        <span style={badgeStyle(statusTone(value))}>
          {optionLabel(column.options, value)}
        </span>
      );
    }
    if (column.type === 'money') {
      return formatOpsMoney(value, row[column.currencyKey || 'currency']);
    }
    if (column.type === 'date') {
      return <span style={{ color: colors.textMuted }}>{formatOpsDate(value)}</span>;
    }
    if (value === null || value === undefined || value === '') {
      return <span style={{ color: colors.textDim }}>—</span>;
    }
    return value;
  };

  const renderField = (field) => {
    const value = form[field.key] ?? '';
    if (field.type === 'select') {
      const options = (field.options || []).map((option) =>
        typeof option === 'string' ? { value: option, label: option } : option
      );
      return (
        <select
          value={value ?? ''}
          onChange={(event) => handleChange(field.key, event.target.value)}
          style={selectStyle}
        >
          {field.placeholder ? (
            <option value="">{field.placeholder}</option>
          ) : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    }
    if (field.type === 'textarea') {
      return (
        <textarea
          value={value ?? ''}
          onChange={(event) => handleChange(field.key, event.target.value)}
          placeholder={field.placeholder}
          rows={3}
          style={{ ...input, resize: 'vertical', fontFamily: 'inherit' }}
        />
      );
    }
    const listId =
      field.options && field.options.length
        ? `crud-${table}-${field.key}`.replace(/[^a-zA-Z0-9_-]/g, '-')
        : null;
    const inputNode = (
      <input
        type={fieldInputType(field)}
        value={value ?? ''}
        onChange={(event) => handleChange(field.key, event.target.value)}
        placeholder={field.placeholder}
        step={field.type === 'number' ? 'any' : undefined}
        inputMode={field.type === 'number' ? 'decimal' : undefined}
        list={listId || undefined}
        style={input}
      />
    );
    if (!listId) return inputNode;
    return (
      <>
        {inputNode}
        <datalist id={listId}>
          {field.options.map((option) => {
            const optionValue =
              typeof option === 'string' ? option : option?.value ?? option?.label;
            if (!optionValue) return null;
            return <option key={optionValue} value={optionValue} />;
          })}
        </datalist>
      </>
    );
  };

  const statCards = stats ? stats(rows) : [];

  return (
    <div style={{ padding: '30px 32px' }}>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        subtitle={subtitle}
        actions={
          <>
            <button type="button" onClick={load} style={ghostButton} disabled={loading}>
              <FiRefreshCw size={14} /> Refresh
            </button>
            <button type="button" onClick={openCreate} style={primaryButton}>
              <FiPlus size={15} /> New {entityLabel}
            </button>
          </>
        }
      />

      {notice ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      ) : null}

      {statCards.length ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
            marginBottom: 18,
          }}
        >
          {statCards.map((entry) => (
            <StatCard
              key={entry.label}
              icon={entry.icon}
              label={entry.label}
              value={entry.value}
              detail={entry.detail}
              tone={entry.tone}
            />
          ))}
        </div>
      ) : null}

      <Toolbar>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={searchPlaceholder}
          style={{ flex: 1, minWidth: 240 }}
        />
        {statusField && statusOptions.length ? (
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            style={{ ...selectStyle, width: 190 }}
          >
            <option value="all">All statuses</option>
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : null}
        <span style={{ marginLeft: 'auto', fontSize: 11, color: colors.textMuted }}>
          {filtered.length} of {rows.length}
        </span>
      </Toolbar>

      {loading ? (
        <SkeletonTable rows={6} columns={Math.max(columns.length, 4)} />
      ) : filtered.length === 0 ? (
        <div
          style={{
            background: colors.surface,
            border: `1px solid ${colors.border}`,
            borderRadius: radii.lg,
          }}
        >
          <EmptyState
            icon={icon}
            title={emptyTitle || (rows.length ? 'Nothing matches this filter' : `No ${title.toLowerCase()} yet`)}
            description={
              emptyDescription ||
              (rows.length
                ? 'Try a different search or status filter.'
                : `Create your first ${entityLabel} to start tracking it here.`)
            }
            action={
              <button type="button" onClick={openCreate} style={primaryButton}>
                <FiPlus size={14} /> New {entityLabel}
              </button>
            }
          />
        </div>
      ) : (
        <TableShell>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {columns.map((column) => (
                  <Th key={column.key}>{column.label}</Th>
                ))}
                <Th style={{ textAlign: 'right' }}>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id}>
                  {columns.map((column) => (
                    <Td key={column.key}>{renderCell(column, row)}</Td>
                  ))}
                  <Td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: 5 }}>
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        style={iconButtonStyle}
                        title={`Edit ${entityLabel}`}
                      >
                        <FiEdit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRemoveTarget(row)}
                        style={dangerIconButtonStyle}
                        title={`Delete ${entityLabel}`}
                      >
                        <FiTrash2 size={13} />
                      </button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}

      {editor ? (
        <Modal
          title={`${editor.mode === 'create' ? 'New' : 'Edit'} ${entityLabel}`}
          subtitle={
            editor.mode === 'create'
              ? `Add a new ${entityLabel} to the company operations record.`
              : 'Update the details and save your changes.'
          }
          onClose={closeEditor}
          width={640}
          footer={
            <>
              <button type="button" onClick={closeEditor} style={ghostButton}>
                Cancel
              </button>
              <button
                type="button"
                onClick={save}
                disabled={saving}
                style={{ ...primaryButton, opacity: saving ? 0.7 : 1 }}
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </>
          }
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 13,
            }}
          >
            {fields
              .filter((field) => !field.hidden)
              .map((field) => (
              <div
                key={field.key}
                style={{ gridColumn: field.span === 2 ? '1 / -1' : 'auto' }}
              >
                <Field label={field.label} hint={field.hint}>
                  {renderField(field)}
                </Field>
              </div>
            ))}
          </div>
        </Modal>
      ) : null}

      {removeTarget ? (
        <ConfirmDialog
          title={`Delete this ${entityLabel}?`}
          description="This removes the record permanently."
          confirmLabel="Delete"
          onConfirm={confirmRemove}
          onClose={() => setRemoveTarget(null)}
          loading={removing}
        />
      ) : null}
    </div>
  );
}
