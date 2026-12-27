import { useEffect, useState } from "react";

// `value`, but only after it has stopped changing for `delay` ms — so a
// search box sends one request when the user pauses typing, not one per
// keystroke.
const useDebouncedValue = (value, delay = 350) => {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
};

export default useDebouncedValue;
