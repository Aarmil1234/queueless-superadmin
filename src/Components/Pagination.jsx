import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Shared server-side pagination bar for every admin list.
// Styled in Scss/theme.scss (.qs-pagination*).
//
//   page, limit, totalRecords   — current position (from the API's pagination block)
//   onPageChange(page)          — fetch that page
//   onLimitChange(limit)        — rows per page (caller resets to page 1)
//   loading                     — dims the bar and blocks clicks mid-request

// 0 = "All": every matching row on one page (the API treats limit 0 as no limit).
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 0];

// 1 … 4 5 [6] 7 8 … 20 — always first, last, and two either side of current.
const pageList = (page, totalPages) => {
  const pages = new Set([1, totalPages, page - 2, page - 1, page, page + 1, page + 2]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const out = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(`gap-${p}`);
    out.push(p);
  });
  return out;
};

const Pagination = ({ page, limit, totalRecords, onPageChange, onLimitChange, loading = false, label = "records" }) => {
  const showAll = limit === 0;
  const totalPages = showAll ? 1 : Math.max(1, Math.ceil((totalRecords || 0) / limit));
  const from = totalRecords ? (showAll ? 1 : (page - 1) * limit + 1) : 0;
  const to = showAll ? totalRecords || 0 : Math.min(page * limit, totalRecords || 0);

  const go = (p) => {
    if (loading || p < 1 || p > totalPages || p === page) return;
    onPageChange(p);
  };

  return (
    <div className={`qs-pagination${loading ? " is-loading" : ""}`}>
      <div className="qs-pagination__info">
        Showing <strong>{from}</strong>–<strong>{to}</strong> of <strong>{totalRecords || 0}</strong> {label}
      </div>

      <div className="qs-pagination__controls">
        {onLimitChange && (
          <label className="qs-pagination__size">
            Rows
            <select value={limit} onChange={(e) => onLimitChange(Number(e.target.value))} disabled={loading}>
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>{n === 0 ? "All" : n}</option>
              ))}
            </select>
          </label>
        )}

        <button type="button" className="qs-page-btn" onClick={() => go(page - 1)} disabled={page <= 1 || loading} aria-label="Previous page">
          <ChevronLeft size={16} />
        </button>

        {pageList(page, totalPages).map((p) =>
          typeof p === "string" ? (
            <span key={p} className="qs-page-gap">…</span>
          ) : (
            <button
              key={p}
              type="button"
              className={`qs-page-btn${p === page ? " is-current" : ""}`}
              onClick={() => go(p)}
              aria-current={p === page ? "page" : undefined}
              disabled={loading && p !== page}
            >
              {p}
            </button>
          )
        )}

        <button type="button" className="qs-page-btn" onClick={() => go(page + 1)} disabled={page >= totalPages || loading} aria-label="Next page">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
};

export default Pagination;
