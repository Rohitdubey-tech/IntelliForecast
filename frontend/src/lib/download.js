import api from '../services/api';

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function filenameFrom(res, fallback) {
  const cd = res.headers?.['content-disposition'] || '';
  const m = cd.match(/filename="?([^";]+)"?/i);
  return m ? m[1] : fallback;
}

/** Download a file produced by the API (keeps auth headers and surfaces errors). */
export async function downloadFromApi(path, fallbackName) {
  const res = await api.get(path, { responseType: 'blob' });
  saveBlob(res.data, filenameFrom(res, fallbackName));
}

/** Export rows that are already on screen as CSV. */
export function downloadCsv(rows, columns, filename) {
  const esc = (v) => {
    if (v == null) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = columns.map((c) => esc(c.header)).join(',');
  const body = rows.map((r) => columns.map((c) => esc(typeof c.value === 'function' ? c.value(r) : r[c.key])).join(','));
  saveBlob(new Blob([[header, ...body].join('\n')], { type: 'text/csv;charset=utf-8' }), filename);
}
