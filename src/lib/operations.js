import { CURRENCY_OPTIONS, formatMoney } from './theme';

export const CURRENCY_CHOICES = CURRENCY_OPTIONS.map((entry) => ({
  value: entry.code,
  label: `${entry.code} · ${entry.symbol}`,
}));

export const PARTNER_TYPES = [
  { value: 'partner', label: 'Partner' },
  { value: 'supplier', label: 'Supplier' },
  { value: 'logistics', label: 'Logistics' },
  { value: 'investor', label: 'Investor' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'other', label: 'Other' },
];

export const PARTNER_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'ended', label: 'Ended' },
];

export const PAYMENT_TYPES = [
  { value: 'salary', label: 'Salary' },
  { value: 'bonus', label: 'Bonus' },
  { value: 'allowance', label: 'Allowance' },
  { value: 'commission', label: 'Commission' },
];

export const PAYMENT_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'paid', label: 'Paid' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const PAYMENT_METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'mobile_money', label: 'Mobile money' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
];

export const EXPENSE_CATEGORIES = [
  { value: 'marketing', label: 'Marketing' },
  { value: 'transport', label: 'Transport' },
  { value: 'rent', label: 'Rent' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'supplies', label: 'Supplies' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'salaries', label: 'Salaries' },
  { value: 'other', label: 'Other' },
];

export const EXPENSE_STATUSES = [
  { value: 'planned', label: 'Planned' },
  { value: 'recorded', label: 'Recorded' },
  { value: 'paid', label: 'Paid' },
  { value: 'reimbursed', label: 'Reimbursed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const INVENTORY_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'discontinued', label: 'Discontinued' },
];

export const MOVEMENT_TYPES = [
  { value: 'in', label: 'Stock in' },
  { value: 'out', label: 'Stock out' },
  { value: 'set', label: 'Set quantity' },
];

export const PROPERTY_TYPES = [
  { value: 'office', label: 'Office' },
  { value: 'land', label: 'Land' },
  { value: 'vehicle', label: 'Vehicle' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'other', label: 'Other' },
];

export const PROPERTY_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'leased', label: 'Leased' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'sold', label: 'Sold' },
];

export const LOG_CATEGORIES = [
  { value: 'general', label: 'General' },
  { value: 'partners', label: 'Partners' },
  { value: 'staff', label: 'Staff' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'stock', label: 'Stock' },
  { value: 'property', label: 'Property' },
  { value: 'finance', label: 'Finance' },
];

export const LOG_STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
  { value: 'blocked', label: 'Blocked' },
];

const TONES = {
  active: 'success',
  paid: 'success',
  done: 'success',
  completed: 'success',
  recorded: 'primary',
  in_progress: 'primary',
  pending: 'warning',
  planned: 'warning',
  open: 'warning',
  maintenance: 'warning',
  paused: 'warning',
  leased: 'teal',
  reimbursed: 'purple',
  discontinued: 'neutral',
  ended: 'neutral',
  cancelled: 'danger',
  blocked: 'danger',
  sold: 'neutral',
};

export function statusTone(value) {
  return TONES[String(value || '').toLowerCase()] || 'neutral';
}

export function optionLabel(options, value, fallback = '—') {
  const match = (options || []).find((entry) => entry.value === value);
  if (match) return match.label;
  if (!value) return fallback;
  return String(value)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function formatOpsMoney(value, currency) {
  return formatMoney(Number(value || 0), currency || 'UGX');
}

export function formatOpsDate(value, fallback = '—') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function toDateInput(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

export function numberValue(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function monthStart(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function isThisMonth(value) {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const start = monthStart();
  return date >= start && date <= new Date();
}

export function sumBy(rows, selector) {
  return (rows || []).reduce((total, row) => total + numberValue(selector(row)), 0);
}
