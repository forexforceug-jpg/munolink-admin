import React, { useEffect, useMemo, useState } from 'react';
import {
  FiAlertTriangle,
  FiDollarSign,
  FiEdit2,
  FiPackage,
  FiPlus,
  FiRefreshCw,
  FiRepeat,
  FiTrash2,
} from 'react-icons/fi';
import { db } from '../lib/db';
import { useAuth } from '../context/AuthContext';
import { usePartnerDirectory } from '../hooks/useDirectories';
import {
  badgeStyle,
  colors,
  ghostButton,
  input,
  primaryButton,
  radii,
} from '../lib/theme';
import {
  CURRENCY_CHOICES,
  INVENTORY_STATUSES,
  MOVEMENT_TYPES,
  formatOpsDate,
  formatOpsMoney,
  isThisMonth,
  numberValue,
  optionLabel,
  statusTone,
  sumBy,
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
} from '../components/ui';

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

const emptyItemForm = {
  name: '',
  sku: '',
  category: '',
  unit: 'pcs',
  quantity: '',
  reorder_level: '',
  unit_cost: '',
  currency: 'UGX',
  location: '',
  supplier: '',
  status: 'active',
  notes: '',
};

function itemValue(row) {
  return numberValue(row.quantity) * numberValue(row.unit_cost);
}

function formatQty(value) {
  return numberValue(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export default function Inventory() {
  const { user } = useAuth();
  const { names: partnerNames } = usePartnerDirectory();
  const [items, setItems] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('stock');
  const [search, setSearch] = useState('');
  const [movementSearch, setMovementSearch] = useState('');
  const [notice, setNotice] = useState(null);
  const [editor, setEditor] = useState(null);
  const [itemForm, setItemForm] = useState(emptyItemForm);
  const [savingItem, setSavingItem] = useState(false);
  const [adjust, setAdjust] = useState(null);
  const [movementForm, setMovementForm] = useState({
    item_id: '',
    movement_type: 'in',
    quantity: '',
    note: '',
  });
  const [savingMovement, setSavingMovement] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const flash = (tone, text) => setNotice({ tone, text });

  const load = async () => {
    setLoading(true);
    try {
      const [itemsResult, movementsResult] = await Promise.all([
        db('inventory_items')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(2000),
        db('inventory_movements')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(800),
      ]);
      if (itemsResult.error) throw new Error(itemsResult.error.message);
      if (movementsResult.error) throw new Error(movementsResult.error.message);
      setItems(itemsResult.data || []);
      setMovements(movementsResult.data || []);
    } catch (error) {
      flash('danger', error.message || 'Could not load inventory.');
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const itemById = useMemo(() => {
    const map = new Map();
    items.forEach((item) => map.set(item.id, item));
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) =>
      [item.name, item.sku, item.category, item.supplier, item.location]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [items, search]);

  const filteredMovements = useMemo(() => {
    const query = movementSearch.trim().toLowerCase();
    if (!query) return movements;
    return movements.filter((movement) => {
      const item = itemById.get(movement.item_id);
      return [item?.name, movement.movement_type, movement.note]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [movements, movementSearch, itemById]);

  const stats = useMemo(() => {
    const currency = items[0]?.currency || 'UGX';
    const lowStock = items.filter(
      (item) => numberValue(item.quantity) <= numberValue(item.reorder_level)
    );
    const monthMovements = movements.filter((movement) =>
      isThisMonth(movement.created_at)
    );
    return [
      { icon: FiPackage, label: 'Stock items', value: items.length, detail: 'Tracked SKUs', tone: 'primary' },
      {
        icon: FiDollarSign,
        label: 'Stock value',
        value: formatOpsMoney(sumBy(items, itemValue), currency),
        detail: 'Quantity × unit cost',
        tone: 'teal',
      },
      {
        icon: FiAlertTriangle,
        label: 'Low stock',
        value: lowStock.length,
        detail: 'At or below reorder level',
        tone: lowStock.length ? 'warning' : 'success',
      },
      {
        icon: FiRepeat,
        label: 'Movements this month',
        value: monthMovements.length,
        detail: 'Stock in, out and adjustments',
        tone: 'purple',
      },
    ];
  }, [items, movements]);

  const openCreateItem = () => {
    setEditor({ mode: 'create', row: null });
    setItemForm({ ...emptyItemForm });
  };

  const openEditItem = (row) => {
    setEditor({ mode: 'edit', row });
    const next = { ...emptyItemForm };
    Object.keys(emptyItemForm).forEach((key) => {
      next[key] = row[key] ?? emptyItemForm[key];
    });
    next.quantity = row.quantity ?? '';
    next.reorder_level = row.reorder_level ?? '';
    next.unit_cost = row.unit_cost ?? '';
    setItemForm(next);
  };

  const closeEditor = () => {
    if (savingItem) return;
    setEditor(null);
  };

  const changeItemField = (key, value) => {
    setItemForm((current) => ({ ...current, [key]: value }));
  };

  const saveItem = async () => {
    if (!String(itemForm.name || '').trim()) {
      flash('danger', 'Item name is required.');
      return;
    }
    const payload = {
      name: itemForm.name.trim(),
      sku: itemForm.sku?.trim() || null,
      category: itemForm.category?.trim() || null,
      unit: itemForm.unit?.trim() || 'pcs',
      quantity: numberValue(itemForm.quantity),
      reorder_level: numberValue(itemForm.reorder_level),
      unit_cost: numberValue(itemForm.unit_cost),
      currency: itemForm.currency || 'UGX',
      location: itemForm.location?.trim() || null,
      supplier: itemForm.supplier?.trim() || null,
      status: itemForm.status || 'active',
      notes: itemForm.notes?.trim() || null,
    };
    setSavingItem(true);
    try {
      const result =
        editor.mode === 'create'
          ? await db('inventory_items').insert(payload)
          : await db('inventory_items').update(payload).eq('id', editor.row.id);
      if (result.error) throw new Error(result.error.message);
      await load();
      flash('success', editor.mode === 'create' ? 'Stock item created.' : 'Stock item updated.');
      setEditor(null);
    } catch (error) {
      flash('danger', error.message || 'Could not save this stock item.');
    }
    setSavingItem(false);
  };

  const openAdjust = (row) => {
    setAdjust(row);
    setMovementForm({
      item_id: row?.id || items[0]?.id || '',
      movement_type: 'in',
      quantity: '',
      note: '',
    });
  };

  const closeAdjust = () => {
    if (savingMovement) return;
    setAdjust(null);
  };

  const saveMovement = async () => {
    const item = itemById.get(movementForm.item_id);
    if (!item) {
      flash('danger', 'Choose the stock item this movement affects.');
      return;
    }
    const quantity = numberValue(movementForm.quantity);
    if (quantity <= 0) {
      flash('danger', 'Enter a quantity greater than zero.');
      return;
    }
    const current = numberValue(item.quantity);
    let nextQuantity = quantity;
    if (movementForm.movement_type === 'in') nextQuantity = current + quantity;
    if (movementForm.movement_type === 'out') nextQuantity = Math.max(0, current - quantity);

    setSavingMovement(true);
    try {
      const movementResult = await db('inventory_movements').insert({
        item_id: item.id,
        movement_type: movementForm.movement_type,
        quantity,
        note: movementForm.note?.trim() || null,
        created_by: user?.id || null,
      });
      if (movementResult.error) throw new Error(movementResult.error.message);

      const itemResult = await db('inventory_items')
        .update({ quantity: nextQuantity })
        .eq('id', item.id);
      if (itemResult.error) throw new Error(itemResult.error.message);

      await load();
      flash('success', `Stock updated for ${item.name}.`);
      setAdjust(null);
    } catch (error) {
      flash('danger', error.message || 'Could not record this stock movement.');
    }
    setSavingMovement(false);
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const { error } = await db('inventory_items').delete().eq('id', removeTarget.id);
      if (error) throw new Error(error.message);
      setItems((current) => current.filter((item) => item.id !== removeTarget.id));
      flash('success', 'Stock item deleted.');
      setRemoveTarget(null);
    } catch (error) {
      flash('danger', error.message || 'Could not delete this stock item.');
    }
    setRemoving(false);
  };

  const lowStockCount = items.filter(
    (item) => numberValue(item.quantity) <= numberValue(item.reorder_level)
  ).length;

  return (
    <div style={{ padding: '30px 32px' }}>
      <PageHeader
        eyebrow="Company Ops / Inventory"
        title="Inventory & stock"
        subtitle="Track stock levels, reorder points and every movement in and out of the company store."
        actions={
          <>
            <button type="button" onClick={load} style={ghostButton} disabled={loading}>
              <FiRefreshCw size={14} /> Refresh
            </button>
            <button type="button" onClick={() => openAdjust(null)} style={ghostButton}>
              <FiRepeat size={14} /> Record movement
            </button>
            <button type="button" onClick={openCreateItem} style={primaryButton}>
              <FiPlus size={15} /> New item
            </button>
          </>
        }
      />

      {notice ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      ) : null}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 12,
          marginBottom: 18,
        }}
      >
        {stats.map((entry) => (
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

      {lowStockCount ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="warning">
            {lowStockCount} item{lowStockCount === 1 ? ' is' : 's are'} at or below the
            reorder level. Review the stock list before the next order.
          </Notice>
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        {[
          { key: 'stock', label: `Stock (${items.length})` },
          { key: 'movements', label: `Movements (${movements.length})` },
        ].map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => setTab(entry.key)}
            style={{
              padding: '9px 16px',
              borderRadius: radii.md,
              border: `1px solid ${tab === entry.key ? colors.primaryBorder : colors.border}`,
              background: tab === entry.key ? colors.primarySoft : colors.surface,
              color: tab === entry.key ? colors.primary : colors.textMuted,
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {tab === 'stock' ? (
        <>
          <Toolbar>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search stock by name, SKU, category or supplier…"
              style={{ flex: 1, minWidth: 240 }}
            />
            <span style={{ marginLeft: 'auto', fontSize: 11, color: colors.textMuted }}>
              {filteredItems.length} items
            </span>
          </Toolbar>

          {loading ? (
            <SkeletonTable rows={6} columns={7} />
          ) : filteredItems.length === 0 ? (
            <div
              style={{
                background: colors.surface,
                border: `1px solid ${colors.border}`,
                borderRadius: radii.lg,
              }}
            >
              <EmptyState
                icon={FiPackage}
                title={items.length ? 'Nothing matches this search' : 'No stock items yet'}
                description={
                  items.length
                    ? 'Try a different search term.'
                    : 'Add the first item to start tracking quantity and value.'
                }
                action={
                  <button type="button" onClick={openCreateItem} style={primaryButton}>
                    <FiPlus size={14} /> New item
                  </button>
                }
              />
            </div>
          ) : (
            <TableShell>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <Th>Item</Th>
                    <Th>Category</Th>
                    <Th>Quantity</Th>
                    <Th>Reorder</Th>
                    <Th>Unit cost</Th>
                    <Th>Value</Th>
                    <Th>Status</Th>
                    <Th style={{ textAlign: 'right' }}>Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => (
                    <tr key={item.id}>
                      <Td>
                        <div style={{ fontWeight: 700, fontSize: 12 }}>{item.name}</div>
                        <div style={{ fontSize: 10, color: colors.textMuted, marginTop: 2 }}>
                          {[item.sku, item.location, item.supplier].filter(Boolean).join(' · ') || 'No SKU'}
                        </div>
                      </Td>
                      <Td>{item.category || <span style={{ color: colors.textDim }}>—</span>}</Td>
                      <Td>
                        <span
                          style={{
                            fontWeight: 700,
                            color:
                              numberValue(item.quantity) <= numberValue(item.reorder_level)
                                ? colors.warning
                                : colors.text,
                          }}
                        >
                          {formatQty(item.quantity)} {item.unit}
                        </span>
                      </Td>
                      <Td>{formatQty(item.reorder_level)}</Td>
                      <Td>{formatOpsMoney(item.unit_cost, item.currency)}</Td>
                      <Td>{formatOpsMoney(itemValue(item), item.currency)}</Td>
                      <Td>
                        <span style={badgeStyle(statusTone(item.status))}>
                          {optionLabel(INVENTORY_STATUSES, item.status)}
                        </span>
                      </Td>
                      <Td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 5 }}>
                          <button
                            type="button"
                            onClick={() => openAdjust(item)}
                            style={iconButtonStyle}
                            title="Adjust stock"
                          >
                            <FiRepeat size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditItem(item)}
                            style={iconButtonStyle}
                            title="Edit item"
                          >
                            <FiEdit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRemoveTarget(item)}
                            style={dangerIconButtonStyle}
                            title="Delete item"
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
        </>
      ) : (
        <>
          <Toolbar>
            <SearchInput
              value={movementSearch}
              onChange={setMovementSearch}
              placeholder="Search movements by item, type or note…"
              style={{ flex: 1, minWidth: 240 }}
            />
            <span style={{ marginLeft: 'auto', fontSize: 11, color: colors.textMuted }}>
              {filteredMovements.length} movements
            </span>
          </Toolbar>

          {loading ? (
            <SkeletonTable rows={6} columns={5} />
          ) : filteredMovements.length === 0 ? (
            <div
              style={{
                background: colors.surface,
                border: `1px solid ${colors.border}`,
                borderRadius: radii.lg,
              }}
            >
              <EmptyState
                icon={FiRepeat}
                title="No stock movements yet"
                description="Record stock in, stock out or a quantity adjustment to build the audit trail."
                action={
                  <button type="button" onClick={() => openAdjust(null)} style={primaryButton}>
                    <FiRepeat size={14} /> Record movement
                  </button>
                }
              />
            </div>
          ) : (
            <TableShell>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Item</Th>
                    <Th>Type</Th>
                    <Th>Quantity</Th>
                    <Th>Note</Th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMovements.map((movement) => {
                    const item = itemById.get(movement.item_id);
                    const typeLabel = optionLabel(MOVEMENT_TYPES, movement.movement_type);
                    const sign =
                      movement.movement_type === 'in'
                        ? '+'
                        : movement.movement_type === 'out'
                          ? '−'
                          : '=';
                    return (
                      <tr key={movement.id}>
                        <Td>
                          <span style={{ color: colors.textMuted }}>
                            {formatOpsDate(movement.created_at)}
                          </span>
                        </Td>
                        <Td>{item?.name || 'Deleted item'}</Td>
                        <Td>
                          <span style={badgeStyle(movement.movement_type === 'out' ? 'warning' : movement.movement_type === 'set' ? 'purple' : 'success')}>
                            {typeLabel}
                          </span>
                        </Td>
                        <Td style={{ fontWeight: 700 }}>
                          {sign}
                          {formatQty(movement.quantity)} {item?.unit || ''}
                        </Td>
                        <Td>
                          {movement.note || <span style={{ color: colors.textDim }}>—</span>}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableShell>
          )}
        </>
      )}

      {editor ? (
        <Modal
          title={`${editor.mode === 'create' ? 'New' : 'Edit'} stock item`}
          subtitle="Set quantity, reorder level and unit cost so the dashboard can value your stock."
          onClose={closeEditor}
          width={680}
          footer={
            <>
              <button type="button" onClick={closeEditor} style={ghostButton}>
                Cancel
              </button>
              <button
                type="button"
                onClick={saveItem}
                disabled={savingItem}
                style={{ ...primaryButton, opacity: savingItem ? 0.7 : 1 }}
              >
                {savingItem ? 'Saving…' : 'Save item'}
              </button>
            </>
          }
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 13,
            }}
          >
            <div style={{ gridColumn: '1 / -1' }}>
              <Field label="Item name">
                <input
                  value={itemForm.name}
                  onChange={(event) => changeItemField('name', event.target.value)}
                  placeholder="e.g. Branded T-shirts"
                  style={input}
                />
              </Field>
            </div>
            <Field label="SKU">
              <input
                value={itemForm.sku}
                onChange={(event) => changeItemField('sku', event.target.value)}
                style={input}
              />
            </Field>
            <Field label="Category">
              <input
                value={itemForm.category}
                onChange={(event) => changeItemField('category', event.target.value)}
                style={input}
              />
            </Field>
            <Field label="Unit">
              <input
                value={itemForm.unit}
                onChange={(event) => changeItemField('unit', event.target.value)}
                placeholder="pcs, box, litre…"
                style={input}
              />
            </Field>
            <Field label="Quantity">
              <input
                type="number"
                step="any"
                inputMode="decimal"
                value={itemForm.quantity}
                onChange={(event) => changeItemField('quantity', event.target.value)}
                style={input}
              />
            </Field>
            <Field label="Reorder level">
              <input
                type="number"
                step="any"
                inputMode="decimal"
                value={itemForm.reorder_level}
                onChange={(event) => changeItemField('reorder_level', event.target.value)}
                style={input}
              />
            </Field>
            <Field label="Unit cost">
              <input
                type="number"
                step="any"
                inputMode="decimal"
                value={itemForm.unit_cost}
                onChange={(event) => changeItemField('unit_cost', event.target.value)}
                style={input}
              />
            </Field>
            <Field label="Currency">
              <select
                value={itemForm.currency}
                onChange={(event) => changeItemField('currency', event.target.value)}
                style={selectStyle}
              >
                {CURRENCY_CHOICES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <select
                value={itemForm.status}
                onChange={(event) => changeItemField('status', event.target.value)}
                style={selectStyle}
              >
                {INVENTORY_STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Location">
              <input
                value={itemForm.location}
                onChange={(event) => changeItemField('location', event.target.value)}
                style={input}
              />
            </Field>
            <Field label="Supplier">
              <input
                value={itemForm.supplier}
                onChange={(event) => changeItemField('supplier', event.target.value)}
                list="inventory-suppliers"
                placeholder="Pick a partner or type a supplier"
                style={input}
              />
              <datalist id="inventory-suppliers">
                {partnerNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </Field>
            <div style={{ gridColumn: '1 / -1' }}>
              <Field label="Notes">
                <textarea
                  value={itemForm.notes}
                  onChange={(event) => changeItemField('notes', event.target.value)}
                  rows={3}
                  style={{ ...input, resize: 'vertical', fontFamily: 'inherit' }}
                />
              </Field>
            </div>
          </div>
        </Modal>
      ) : null}

      {adjust ? (
        <Modal
          title="Record stock movement"
          subtitle={
            adjust
              ? `${adjust.name} · currently ${formatQty(adjust.quantity)} ${adjust.unit}`
              : 'Choose an item and record stock in, stock out or a quantity adjustment.'
          }
          onClose={closeAdjust}
          width={560}
          footer={
            <>
              <button type="button" onClick={closeAdjust} style={ghostButton}>
                Cancel
              </button>
              <button
                type="button"
                onClick={saveMovement}
                disabled={savingMovement}
                style={{ ...primaryButton, opacity: savingMovement ? 0.7 : 1 }}
              >
                {savingMovement ? 'Saving…' : 'Save movement'}
              </button>
            </>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <Field label="Stock item">
              <select
                value={movementForm.item_id}
                onChange={(event) =>
                  setMovementForm((current) => ({ ...current, item_id: event.target.value }))
                }
                style={selectStyle}
              >
                <option value="">Choose an item…</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({formatQty(item.quantity)} {item.unit})
                  </option>
                ))}
              </select>
            </Field>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 13,
              }}
            >
              <Field label="Movement">
                <select
                  value={movementForm.movement_type}
                  onChange={(event) =>
                    setMovementForm((current) => ({
                      ...current,
                      movement_type: event.target.value,
                    }))
                  }
                  style={selectStyle}
                >
                  {MOVEMENT_TYPES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Quantity"
                hint={
                  movementForm.movement_type === 'set'
                    ? 'The item will be set to this exact quantity.'
                    : undefined
                }
              >
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={movementForm.quantity}
                  onChange={(event) =>
                    setMovementForm((current) => ({ ...current, quantity: event.target.value }))
                  }
                  style={input}
                />
              </Field>
            </div>
            <Field label="Note">
              <textarea
                value={movementForm.note}
                onChange={(event) =>
                  setMovementForm((current) => ({ ...current, note: event.target.value }))
                }
                rows={2}
                placeholder="Reason, supplier, reference…"
                style={{ ...input, resize: 'vertical', fontFamily: 'inherit' }}
              />
            </Field>
          </div>
        </Modal>
      ) : null}

      {removeTarget ? (
        <ConfirmDialog
          title={`Delete ${removeTarget.name}?`}
          description="The stock item and its movement history will be removed."
          confirmLabel="Delete item"
          onConfirm={confirmRemove}
          onClose={() => setRemoveTarget(null)}
          loading={removing}
        />
      ) : null}
    </div>
  );
}
