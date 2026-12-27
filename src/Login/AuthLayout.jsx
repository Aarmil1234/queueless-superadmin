import React, { useState } from "react";
import {
  CalendarCheck,
  Receipt,
  FileText,
  ShieldCheck,
  Eye,
  EyeOff,
} from "lucide-react";

// Shared shell for the sign-in / reset-password screens. Styled in
// Scss/theme.scss (.qs-auth*) — a plain left panel in the sidebar's dark
// colour so signing in feels like the same product.

const FEATURES = [
  { icon: CalendarCheck, title: "Appointments", text: "Bookings, reminders and follow-ups in one place." },
  { icon: Receipt, title: "Billing & IPD", text: "Bills, payments and admissions without the paperwork." },
  { icon: FileText, title: "Certificates", text: "Numbered certificates from your own templates." },
];

const Showcase = () => (
  <aside className="qs-auth__showcase" aria-hidden="true">
    <div className="qs-auth__brand">
      <img src="/logo-q.png" alt="" className="qs-sidebar__logo" />
      <span>Queueless</span>
    </div>

    <div className="qs-auth__pitch">
      <h1>
        Run your hospital
        <br />
        <span>without the waiting room.</span>
      </h1>
      <p>Appointments, certificates and billing — one calm dashboard for your whole front desk.</p>

      <ul className="qs-auth__features">
        {FEATURES.map(({ icon: Icon, title: featureTitle, text }) => (
          <li key={featureTitle}>
            <div className="qs-auth__feature-icon">
              <Icon size={18} />
            </div>
            <div>
              <strong>{featureTitle}</strong>
              <span>{text}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>

    <div className="qs-auth__showcase-foot">
      <ShieldCheck size={16} />
      Encrypted sign-in · Your data stays with your hospital
    </div>
  </aside>
);

const AuthLayout = ({ eyebrow, title, subtitle, children, footer }) => (
  <div className="qs-auth">
    <Showcase />

    <main className="qs-auth__panel">
      <div className="qs-auth__card">
        <div className="qs-auth__mobile-brand">
          <img src="/logo-q.png" alt="" className="qs-sidebar__logo" />
          <span>Queueless</span>
        </div>

        {eyebrow && <span className="qs-auth__eyebrow">{eyebrow}</span>}
        <h2 className="qs-auth__title">{title}</h2>
        {subtitle && <p className="qs-auth__subtitle">{subtitle}</p>}

        {children}
      </div>

      {footer && <div className="qs-auth__footer">{footer}</div>}
    </main>
  </div>
);

// Labelled input with a leading icon. type="password" gets a show/hide toggle.
export const AuthField = ({ id, label, icon: Icon, type = "text", action, ...inputProps }) => {
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="qs-auth__field">
      <div className="qs-auth__label-row">
        <label htmlFor={id}>{label}</label>
        {action}
      </div>
      <div className={`qs-auth__input${isPassword ? " has-toggle" : ""}`}>
        {Icon && <Icon size={18} className="qs-auth__input-icon" />}
        <input id={id} name={id} type={isPassword && revealed ? "text" : type} {...inputProps} />
        {isPassword && (
          <button
            type="button"
            className="qs-auth__reveal"
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? "Hide password" : "Show password"}
          >
            {revealed ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
    </div>
  );
};

export const AuthSubmit = ({ loading, loadingText, children, type = "submit", ...props }) => (
  <button type={type} className="qs-auth__submit" disabled={loading} {...props}>
    {loading ? (
      <>
        <span className="qs-auth__spinner" />
        {loadingText}
      </>
    ) : (
      children
    )}
  </button>
);

export default AuthLayout;
