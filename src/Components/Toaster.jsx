import React, { useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";
import { subscribe, dismiss } from "../toast";

// Renders the global toast stack (see src/toast.js). Mounted once in App.
const ICONS = { success: CheckCircle2, warning: AlertTriangle, error: XCircle, info: Info };

const Toaster = () => {
  const [toasts, setToasts] = useState([]);
  useEffect(() => subscribe(setToasts), []);

  return (
    <div className="qs-toaster" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => {
        const Icon = ICONS[t.type] || Info;
        return (
          <div key={t.id} className={`qs-toast qs-toast--${t.type}`} role={t.type === "error" ? "alert" : "status"}>
            <Icon size={18} className="qs-toast__icon" />
            <div className="qs-toast__text">{t.text}</div>
            <button type="button" className="qs-toast__close" onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default Toaster;
