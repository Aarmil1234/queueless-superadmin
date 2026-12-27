import { Calendar } from "lucide-react";

// Shared "All Time / Today / This Week / This Month / Last Month / Custom"
// filter for the list pages (Patients, Billing, IPD, Certificates). The
// backend reads the same fields — see helper/dateFilter.js.
//
//   const [range, setRange] = useState(EMPTY_DATE_RANGE);
//   <DateRangeFilter value={range} onChange={setRange} />
//   apiRequest(..., { ...dateRangeParams(range) })   // body (or URLSearchParams)
//   usePagedList(..., { filtersKey: `${...}|${dateRangeKey(range)}` })

export const EMPTY_DATE_RANGE = { dateFilter: "", fromDate: "", toDate: "" };

const OPTIONS = [
  ["", "All Time"],
  ["today", "Today"],
  ["week", "This Week"],
  ["month", "This Month"],
  ["lastMonth", "Last Month"],
  ["custom", "Custom Range"],
];

// A custom range with neither date picked yet filters nothing.
const isActive = (v) => !!v.dateFilter && (v.dateFilter !== "custom" || !!(v.fromDate || v.toDate));

// Request fields — empty when no filter applies. The browser's timezone
// offset makes "today" the clinic's today rather than the server's UTC day.
export const dateRangeParams = (v) =>
  isActive(v)
    ? {
        dateFilter: v.dateFilter,
        ...(v.dateFilter === "custom" ? { fromDate: v.fromDate || undefined, toDate: v.toDate || undefined } : {}),
        tzOffsetMinutes: new Date().getTimezoneOffset(),
      }
    : {};

// For usePagedList's filtersKey: changes only when the effective filter does.
export const dateRangeKey = (v) =>
  isActive(v) ? `${v.dateFilter}:${v.dateFilter === "custom" ? `${v.fromDate}~${v.toDate}` : ""}` : "";

const DateRangeFilter = ({ value, onChange, style }) => {
  const set = (patch) => onChange({ ...value, ...patch });

  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", ...style }}>
      <div style={{ position: "relative" }}>
        <Calendar size={16} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#9ca3af", pointerEvents: "none" }} />
        <select
          value={value.dateFilter}
          onChange={(e) => set({ dateFilter: e.target.value })}
          aria-label="Date range"
          style={{ ...fieldStyle, paddingLeft: 36, minWidth: 170, cursor: "pointer", fontWeight: 500 }}
        >
          {OPTIONS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      </div>

      {value.dateFilter === "custom" && (
        <>
          <input
            type="date"
            value={value.fromDate}
            max={value.toDate || undefined}
            onChange={(e) => set({ fromDate: e.target.value })}
            aria-label="From date"
            style={fieldStyle}
          />
          <span style={{ color: "#6b7280", fontSize: "0.85rem" }}>to</span>
          <input
            type="date"
            value={value.toDate}
            min={value.fromDate || undefined}
            onChange={(e) => set({ toDate: e.target.value })}
            aria-label="To date"
            style={fieldStyle}
          />
          {(value.fromDate || value.toDate) && (
            <button type="button" onClick={() => set({ fromDate: "", toDate: "" })} style={clearStyle}>
              Clear
            </button>
          )}
        </>
      )}
    </div>
  );
};

const fieldStyle = {
  padding: "9px 12px",
  border: "2px solid #e5e7eb",
  borderRadius: 10,
  fontSize: "0.9rem",
  fontFamily: "Inter, sans-serif",
  background: "white",
  color: "#1f2937",
};

const clearStyle = {
  border: "none",
  background: "none",
  color: "#dc2626",
  fontWeight: 600,
  fontSize: "0.85rem",
  cursor: "pointer",
  padding: "4px 6px",
};

export default DateRangeFilter;
