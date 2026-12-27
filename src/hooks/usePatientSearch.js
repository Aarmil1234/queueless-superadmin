import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../reusable";
import useDebouncedValue from "./useDebouncedValue";

// "Select patient from history" picker data (Billing → Create Bill,
// Certificates → Issue Certificate). Searches patients server-side
// (admin/patients/list) as the user types — top 8 matches, or the 8 most
// recent patients when the box is empty. These pages used to download every
// appointment on open just to build this dropdown in the browser.
//
// -> { results: [{ userId, name, mobile }], loading }
const usePatientSearch = (query, { hospitalId, enabled = true, limit = 8 } = {}) => {
  const debounced = useDebouncedValue(query, 250);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);

  useEffect(() => {
    if (!enabled || !hospitalId) return;
    const requestId = ++latest.current;
    setLoading(true);
    apiRequest(
      "post",
      "admin/patients/list",
      { hospitalId, page: 1, limit, search: debounced.trim() || undefined },
      false
    )
      .then((res) => {
        if (requestId !== latest.current) return; // a newer search superseded this one
        setResults(
          (res?.data?.patients || [])
            .filter((p) => p.phone && p.phone !== "N/A")
            .map((p) => ({ userId: p.userId || null, name: p.name, mobile: p.phone }))
        );
      })
      .catch((err) => {
        if (requestId === latest.current) console.error("Patient search failed:", err?.message || err);
      })
      .finally(() => {
        if (requestId === latest.current) setLoading(false);
      });
  }, [debounced, hospitalId, enabled, limit]);

  return { results, loading };
};

export default usePatientSearch;
