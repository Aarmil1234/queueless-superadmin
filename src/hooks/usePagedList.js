import { useCallback, useEffect, useRef, useState } from "react";
import { readDepartmentId } from "../reusable";

// Server-side paginated list state, shared by every admin list page.
//
//   const list = usePagedList(fetchPage, { filtersKey, enabled, cacheKey });
//
//   fetchPage({ page, limit }) -> Promise<{ rows, totalRecords }>
//   filtersKey  — a string of everything that filters the list (search
//                 text, date filter…). When it (or the page size) changes the
//                 list goes back to page 1 — in ONE request, not a fetch of
//                 the old page followed by page 1.
//   enabled     — false until prerequisites (e.g. hospitalId) are known.
//   cacheKey    — optional name for the list (e.g. "appointments"). Every page
//                 it fetches is remembered for the rest of the session, so
//                 coming back to the page (or to a filter already seen) shows
//                 the last rows instantly while a fresh copy loads behind
//                 them — instead of an empty table and a spinner every visit.
//
// Returns { rows, page, setPage, pageSize, setPageSize, totalRecords,
//           loading, reload, updateRows }. `reload()` re-fetches the current
//           page (after a create / edit / delete); `updateRows(fn)` edits the
//           rows on screen right away (optimistic updates).
//
// Responses that arrive after a newer request was made are ignored, so fast
// paging or typing can never show a stale page.
const pageCache = new Map();

const readHospitalId = () =>
  document.cookie.split("; ").find((row) => row.startsWith("hospitalId="))?.split("=")[1] || "";

// Scoped to the logged-in hospital so another account never sees these rows,
// and to the sidebar's department so switching it never flashes the old one's.
const cacheEntryKey = (cacheKey, queryKey, page) =>
  cacheKey ? `${cacheKey}|${readHospitalId()}|${readDepartmentId()}|${queryKey}|${page}` : null;

const usePagedList = (fetchPage, { filtersKey = "", enabled = true, initialPageSize = 10, cacheKey } = {}) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const queryKey = `${filtersKey}|${pageSize}`;

  const [cached] = useState(() => pageCache.get(cacheEntryKey(cacheKey, queryKey, 1)));
  const [rows, setRows] = useState(cached?.rows || []);
  const [totalRecords, setTotalRecords] = useState(cached?.totalRecords || 0);
  const [loading, setLoading] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const latestRequest = useRef(0);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  const lastQueryKey = useRef(queryKey);

  useEffect(() => {
    if (!enabled) return;

    if (lastQueryKey.current !== queryKey) {
      lastQueryKey.current = queryKey;
      if (page !== 1) {
        setPage(1); // this effect re-runs for page 1 — the only fetch
        return;
      }
    }

    const entryKey = cacheEntryKey(cacheKey, queryKey, page);
    const hit = entryKey && pageCache.get(entryKey);
    if (hit) {
      // Show what we had straight away; the request below refreshes it.
      setRows(hit.rows);
      setTotalRecords(hit.totalRecords);
    }

    const requestId = ++latestRequest.current;
    setLoading(true);

    fetchRef.current({ page, limit: pageSize })
      .then(({ rows: nextRows, totalRecords: total }) => {
        if (requestId !== latestRequest.current) return; // superseded
        // pageSize 0 = "All" (one page holding every row).
        const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil((total || 0) / pageSize));
        if (page > totalPages) {
          // e.g. the last row of the last page was deleted — step back.
          if (entryKey) pageCache.delete(entryKey);
          setPage(totalPages);
          return;
        }
        const fresh = { rows: nextRows || [], totalRecords: total || 0 };
        if (entryKey) pageCache.set(entryKey, fresh);
        setRows(fresh.rows);
        setTotalRecords(fresh.totalRecords);
      })
      .catch((err) => {
        if (requestId === latestRequest.current) console.error("Failed to load list:", err?.message || err);
      })
      .finally(() => {
        if (requestId === latestRequest.current) setLoading(false);
      });
  }, [enabled, queryKey, page, reloadTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = useCallback(() => setReloadTick((t) => t + 1), []);
  // Local edit of the rows on screen, for instant feedback on an action
  // before the server confirms it, e.g. updateRows(rs => rs.map(...)).
  const updateRows = useCallback((fn) => setRows((prev) => fn(prev)), []);

  return { rows, page, setPage, pageSize, setPageSize, totalRecords, loading, reload, updateRows };
};

export default usePagedList;
