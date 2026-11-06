import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Search, SearchX } from 'lucide-react';
import { EmptyState, TableSkeleton } from './Feedback';

/**
 * Client-side table with search, column sorting and pagination.
 * columns: [{ key, header, align, render(row), sortValue(row), sortable, className, headerClassName, minWidth }]
 */
export default function DataTable({
  columns,
  rows = [],
  rowKey = (r, i) => i,
  searchKeys,
  searchPlaceholder = 'Search…',
  pageSize = 10,
  initialSort,
  toolbar,
  loading = false,
  empty,
  dense = false,
  onRowClick,
  selectedKey,
  footer,
  stickyHeader = false,
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(initialSort || null);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    if (!searchKeys || !query.trim()) return rows;
    const q = query.trim().toLowerCase();
    return rows.filter((r) => searchKeys.some((k) => String(typeof k === 'function' ? k(r) : r[k] ?? '').toLowerCase().includes(q)));
  }, [rows, query, searchKeys]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return filtered;
    const get = col.sortValue || ((r) => r[col.key]);
    return [...filtered].sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va ?? '').localeCompare(String(vb ?? ''), undefined, { numeric: true });
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, sort, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  useEffect(() => setPage(0), [query, rows, pageSize]);
  useEffect(() => {
    if (page > pages - 1) setPage(pages - 1);
  }, [page, pages]);
  const visible = sorted.slice(page * pageSize, page * pageSize + pageSize);

  const toggleSort = (key) =>
    setSort((s) => (!s || s.key !== key ? { key, dir: 'desc' } : s.dir === 'desc' ? { key, dir: 'asc' } : null));

  const cellPad = dense ? 'px-3 py-1.5' : 'px-3 py-2.5';
  const showToolbar = searchKeys || toolbar;

  return (
    <div className="min-w-0">
      {showToolbar && (
        <div className="flex flex-col gap-2 border-b border-line px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          {searchKeys ? (
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="control h-7 pl-8 text-xs"
              />
            </div>
          ) : (
            <span />
          )}
          {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}
        </div>
      )}

      {loading ? (
        <TableSkeleton cols={Math.min(columns.length, 6)} />
      ) : (
        <div className={`overflow-x-auto ${stickyHeader ? 'max-h-[420px] overflow-y-auto' : ''}`}>
          <table className="w-full border-collapse text-left text-sm">
            <thead className={stickyHeader ? 'sticky top-0 z-[1]' : ''}>
              <tr className="border-b border-line bg-canvas">
                {columns.map((c) => {
                  const sortable = c.sortable !== false && !c.unsortable;
                  const active = sort?.key === c.key;
                  const alignRight = c.align === 'right';
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                      className={`whitespace-nowrap ${dense ? 'px-3 py-1.5' : 'px-3 py-2'} text-2xs font-medium uppercase tracking-[0.04em] text-ink-secondary first:pl-4 last:pr-4 ${alignRight ? 'text-right' : ''} ${c.headerClassName || ''}`}
                      style={c.minWidth ? { minWidth: c.minWidth } : undefined}
                    >
                      {sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(c.key)}
                          className={`group inline-flex items-center gap-1 uppercase hover:text-ink ${alignRight ? 'flex-row-reverse' : ''} ${active ? 'text-ink' : ''}`}
                        >
                          {c.header}
                          {active ? (
                            sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                          ) : (
                            <ChevronsUpDown className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-60" />
                          )}
                        </button>
                      ) : (
                        c.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visible.map((r, i) => {
                const key = rowKey(r, i);
                const selected = selectedKey != null && key === selectedKey;
                return (
                  <tr
                    key={key}
                    onClick={onRowClick ? () => onRowClick(r) : undefined}
                    className={`border-b border-line-soft transition-colors duration-100 last:border-0 ${onRowClick ? 'cursor-pointer' : ''} ${selected ? 'bg-accent-soft/70' : 'hover:bg-canvas'}`}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={`${cellPad} whitespace-nowrap first:pl-4 last:pr-4 ${c.align === 'right' ? 'text-right num' : ''} ${c.className || ''}`}
                      >
                        {c.render ? c.render(r) : r[c.key]}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            {footer}
          </table>
          {visible.length === 0 &&
            (query ? (
              <EmptyState icon={SearchX} title="No matching results" description={`Nothing matches “${query}”. Try a different search.`} />
            ) : (
              empty || <EmptyState title="No records" description="There is nothing to show yet." />
            ))}
        </div>
      )}

      {!loading && sorted.length > pageSize && (
        <Pagination page={page} pages={pages} total={sorted.length} pageSize={pageSize} onPage={setPage} />
      )}
    </div>
  );
}

export function Pagination({ page, pages, total, pageSize, onPage, label = 'rows' }) {
  const from = total === 0 ? 0 : page * pageSize + 1;
  const to = Math.min(total, (page + 1) * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2 text-xs text-ink-secondary">
      <span className="num">
        {from.toLocaleString()}–{to.toLocaleString()} of {total.toLocaleString()} {label}
      </span>
      <div className="flex items-center gap-1">
        <span className="mr-2 hidden num sm:inline">
          Page {page + 1} of {pages.toLocaleString()}
        </span>
        <button
          type="button"
          aria-label="Previous page"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
          className="press flex h-7 w-7 items-center justify-center rounded-md border border-line-strong bg-surface text-ink hover:border-ink-muted hover:bg-subtle disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= pages - 1}
          onClick={() => onPage(page + 1)}
          className="press flex h-7 w-7 items-center justify-center rounded-md border border-line-strong bg-surface text-ink hover:border-ink-muted hover:bg-subtle disabled:opacity-40"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
