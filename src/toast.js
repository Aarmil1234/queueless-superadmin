// Tiny global toast store — no dependencies. Rendered by <Toaster/>
// (Components/Toaster.jsx), styled in Scss/theme.scss (.qs-toast*).
//
//   toast.success("Saved")   toast.error("Failed")   toast.info("…")
//
// index.js also routes window.alert() here, so the panel's existing
// alert(...) calls show as non-blocking toasts instead of freezing the page.

let nextId = 1;
let toasts = [];
const listeners = new Set();

const emit = () => listeners.forEach((fn) => fn(toasts));

export const subscribe = (fn) => {
  listeners.add(fn);
  fn(toasts);
  return () => listeners.delete(fn);
};

export const dismiss = (id) => {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
};

const DURATION = { success: 3500, info: 4000, warning: 5000, error: 6500 };

const show = (type, message) => {
  const text = String(message ?? "").trim();
  if (!text) return;
  // Same message already on screen (e.g. a double click) — don't stack it.
  if (toasts.some((t) => t.text === text)) return;
  const id = nextId++;
  toasts = [...toasts.slice(-3), { id, type, text }]; // at most 4 visible
  emit();
  setTimeout(() => dismiss(id), DURATION[type] || 4000);
};

// Infers the tone of a plain alert() message from its wording.
export const toneOf = (message) => {
  const m = String(message || "").toLowerCase().trim();
  if (/(fail|error|could not|couldn't|unable|invalid|went wrong|not found|denied|expired|missing)/.test(m)) return "error";
  // Instructions ("Enter the OTP sent to…") — checked before the success
  // words so a stray "sent"/"saved" in them doesn't read as a success.
  if (/^(please|enter|select|pick|save as|no |add )/.test(m)) return "warning";
  if (/(success|saved|created|updated|issued|deleted|removed|moved|discharged|generated|uploaded|linked|unlinked|sent|copied|recorded|verified|added|cancelled|pushed|ready)/.test(m)) return "success";
  if (/(please|required|must |first|at least|exceeds|already|not available|booked)/.test(m)) return "warning";
  return "info";
};

const toast = {
  success: (m) => show("success", m),
  error: (m) => show("error", m),
  warning: (m) => show("warning", m),
  info: (m) => show("info", m),
  auto: (m) => show(toneOf(m), m),
};

export default toast;
