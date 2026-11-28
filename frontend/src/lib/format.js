// Formatting helpers. Every number on screen goes through one of these so units and
// precision stay consistent across pages.

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export const DASH = '—';

export function fmtNumber(v, digits = 0) {
  if (!isNum(v)) return DASH;
  return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtCompact(v, digits = 1) {
  if (!isNum(v)) return DASH;
  if (Math.abs(v) < 1000) return fmtNumber(v, Math.abs(v) < 10 && v % 1 !== 0 ? 1 : 0);
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: digits,
  }).format(v);
}

export function fmtCurrency(v, { compact = false, digits } = {}) {
  if (!isNum(v)) return DASH;
  if (compact && Math.abs(v) >= 10000) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      notation: 'compact',
      maximumFractionDigits: digits ?? 2,
    }).format(v);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits ?? 0,
    maximumFractionDigits: digits ?? 0,
  }).format(v);
}

export function fmtPct(v, digits = 1) {
  if (!isNum(v)) return DASH;
  return `${v.toFixed(digits)}%`;
}

export function fmtSignedPct(v, digits = 1) {
  if (!isNum(v)) return DASH;
  const s = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${s}${Math.abs(v).toFixed(digits)}%`;
}

export function fmtSigned(v, digits = 1, suffix = '') {
  if (!isNum(v)) return DASH;
  const s = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${s}${Math.abs(v).toFixed(digits)}${suffix}`;
}

// Dates from the API are ISO 'YYYY-MM-DD'; parse as local midnight so they never shift a day.
export function parseDate(s) {
  if (!s) return null;
  if (s instanceof Date) return s;
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function fmtDate(s, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  const d = parseDate(s);
  return d ? d.toLocaleDateString('en-US', opts) : DASH;
}

export const fmtDateShort = (s) => fmtDate(s, { month: 'short', day: 'numeric' });

export function fmtMonth(s, long = false) {
  const d = parseDate(`${s}-01`.slice(0, 10));
  return d ? d.toLocaleDateString('en-US', { month: 'short', year: long ? 'numeric' : '2-digit' }) : DASH;
}

export function fmtDateTime(iso) {
  if (!iso) return DASH;
  const d = new Date(iso);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function fmtRange(a, b) {
  const da = parseDate(a);
  const db = parseDate(b);
  if (!da || !db) return DASH;
  const sameYear = da.getFullYear() === db.getFullYear();
  const left = da.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
  return `${left} – ${fmtDate(b)}`;
}

export function fmtVersion(v) {
  if (!v) return DASH;
  const m = String(v).match(/^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})/);
  return m ? `${m[1]}.${m[2]}.${m[3]}-${m[4]}${m[5]}` : v;
}

export const titleCase = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
