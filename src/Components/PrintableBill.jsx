import React from "react";
import moment from "moment";
import { Hospital } from "lucide-react";

// Layout modeled on the "Medical Billing Invoice" reference the user
// provided — top accent bar, two-column patient/physician info blocks,
// an invoice-number/date/status/amount-due strip, a bordered line-item
// table, and a dark footer band with hospital contact details. Rendered
// off-screen in Billing.jsx and printed via react-to-print — nothing is
// generated or stored server-side.
const ACCENT = "#2c5f88";
const HIGHLIGHT_BG = "#eef2fb";

const Label = ({ children }) => (
  <p style={{ margin: "0 0 4px 0", fontWeight: 700, color: ACCENT, fontSize: "0.72rem", letterSpacing: "0.6px" }}>
    {children}
  </p>
);

const TotalRow = ({ label, value, bold }) => (
  <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontWeight: bold ? 700 : 400 }}>
    <span>{label}</span>
    <span>₹{value}</span>
  </div>
);

// `fullPage` (used for Download PDF) stretches the invoice to a full A4
// height so the footer band sits at the bottom of the page instead of right
// under the totals. Left off for Print, where the browser's own page margins
// would push a full-height page onto a second sheet.
const PrintableBill = ({ bill, fullPage = false }) => {
  if (!bill) return null;

  const hospital = bill.hospitalId || {};
  const doctor = bill.doctorId || {};
  const patient = bill.userId || {};

  return (
    <div
      style={{
        width: "210mm",
        fontFamily: "Arial, sans-serif",
        color: "#1f2937",
        boxSizing: "border-box",
        background: "#ffffff",
        ...(fullPage ? { minHeight: "297mm", display: "flex", flexDirection: "column" } : {}),
      }}
    >
      <div style={{ height: "10px", background: ACCENT }} />

      <div style={{ padding: "32px 40px 8px 40px", ...(fullPage ? { flex: 1 } : {}) }}>
        <h1 style={{ fontSize: "1.7rem", fontWeight: 800, letterSpacing: "0.5px", margin: "0 0 28px 0" }}>
          MEDICAL BILLING INVOICE
        </h1>

        {/* Patient / Physician info — gathered automatically from the bill's
            linked patient and doctor records, not typed by hand. */}
        <div style={{ display: "flex", gap: "40px", marginBottom: "20px" }}>
          <div style={{ flex: 1, borderLeft: `3px solid ${ACCENT}`, paddingLeft: "14px" }}>
            <Label>PATIENT INFORMATION</Label>
            <p style={{ margin: "2px 0" }}>{bill.patientName || patient.fullName}</p>
            <p style={{ margin: "2px 0" }}>{bill.patientMobile || patient.mobileNumber}</p>
            {patient.address && <p style={{ margin: "2px 0" }}>{patient.address}</p>}
          </div>
          <div style={{ flex: 1, borderLeft: `3px solid ${ACCENT}`, paddingLeft: "14px" }}>
            <Label>PRESCRIBING PHYSICIAN'S INFORMATION</Label>
            {doctor.name ? (
              <>
                <p style={{ margin: "2px 0" }}>{doctor.degree ? `Dr. ${doctor.name}, ${doctor.degree}` : `Dr. ${doctor.name}`}</p>
                {doctor.mobileNumber && <p style={{ margin: "2px 0" }}>{doctor.mobileNumber}</p>}
                {doctor.address && <p style={{ margin: "2px 0" }}>{doctor.address}</p>}
              </>
            ) : (
              <p style={{ margin: "2px 0", color: "#9ca3af" }}>—</p>
            )}
          </div>
        </div>

        <hr style={{ border: "none", borderTop: "1px solid #d1d5db", margin: "16px 0" }} />

        {/* Invoice meta + amount due */}
        <div style={{ display: "flex", alignItems: "stretch", gap: "28px", margin: "16px 0" }}>
          <div>
            <Label>INVOICE NUMBER</Label>
            <p style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>{bill.billNumber}</p>
          </div>
          <div>
            <Label>DATE</Label>
            <p style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>{moment(bill.create).format("DD/MM/YY")}</p>
          </div>
          <div>
            <Label>STATUS</Label>
            <p style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>{bill.paymentStatus}</p>
          </div>
          <div style={{ marginLeft: "auto", background: HIGHLIGHT_BG, padding: "10px 22px", borderRadius: "4px", textAlign: "right" }}>
            <Label>BALANCE DUE</Label>
            <p style={{ margin: 0, fontSize: "1.5rem", fontWeight: 800 }}>₹{bill.balanceAmount}</p>
          </div>
        </div>

        <hr style={{ border: "none", borderTop: "1px solid #d1d5db", margin: "16px 0 24px 0" }} />

        {/* Line items */}
        <div style={{ border: `1px solid ${ACCENT}`, borderRadius: "2px" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${ACCENT}` }}>
                <th style={{ textAlign: "left", padding: "10px 14px", fontSize: "0.78rem", letterSpacing: "0.4px" }}>ITEM</th>
                <th style={{ textAlign: "left", padding: "10px 14px", fontSize: "0.78rem", letterSpacing: "0.4px" }}>CATEGORY</th>
                <th style={{ textAlign: "right", padding: "10px 14px", fontSize: "0.78rem", letterSpacing: "0.4px" }}>QTY</th>
                <th style={{ textAlign: "right", padding: "10px 14px", fontSize: "0.78rem", letterSpacing: "0.4px" }}>RATE</th>
                <th style={{ textAlign: "right", padding: "10px 14px", fontSize: "0.78rem", letterSpacing: "0.4px" }}>AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              {(bill.lineItems || []).map((item, idx) => (
                <tr key={idx} style={{ borderBottom: "1px solid #f3f4f6" }}>
                  <td style={{ padding: "10px 14px" }}>{item.name}</td>
                  <td style={{ padding: "10px 14px", color: "#6b7280" }}>{item.category || "—"}</td>
                  <td style={{ textAlign: "right", padding: "10px 14px" }}>{item.quantity}</td>
                  <td style={{ textAlign: "right", padding: "10px 14px" }}>₹{item.unitAmount}</td>
                  <td style={{ textAlign: "right", padding: "10px 14px", fontWeight: 600 }}>₹{item.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Payment history + totals */}
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "24px" }}>
          <div style={{ maxWidth: "280px" }}>
            <Label>PAYMENTS RECEIVED</Label>
            {(bill.payments || []).length ? (
              bill.payments.map((p, idx) => (
                <p key={idx} style={{ margin: "2px 0", fontSize: "0.85rem", color: "#4b5563" }}>
                  ₹{p.amount} via {p.method} — {moment(p.paidAt).format("DD MMM YYYY")}
                </p>
              ))
            ) : (
              <p style={{ margin: "2px 0", fontSize: "0.85rem", color: "#9ca3af" }}>No payments recorded yet.</p>
            )}
          </div>
          <div style={{ width: "260px" }}>
            <TotalRow label="SUB TOTAL" value={bill.subTotal} />
            <TotalRow label="DISCOUNT" value={bill.discount} />
            <TotalRow label="TAX" value={bill.tax} />
            <div style={{ background: HIGHLIGHT_BG, padding: "10px 14px", display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: "1.15rem", marginTop: "8px", borderRadius: "4px" }}>
              <span>TOTAL</span><span>₹{bill.totalAmount}</span>
            </div>
            <TotalRow label="PAID" value={bill.paidAmount} />
            <TotalRow label="BALANCE DUE" value={bill.balanceAmount} bold />
          </div>
        </div>
      </div>

      {/* Footer */}
      <div style={{ background: ACCENT, color: "white", padding: "20px 40px", display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "32px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ width: "36px", height: "36px", borderRadius: "8px", background: "rgba(255,255,255,0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Hospital size={20} color="white" />
          </div>
          <div>
            <p style={{ margin: 0, fontWeight: 700 }}>{hospital.name || "Hospital"}</p>
            <p style={{ margin: 0, fontSize: "0.8rem" }}>
              {[hospital.address, hospital.city].filter(Boolean).join(", ")}
            </p>
          </div>
        </div>
        <div style={{ fontSize: "0.8rem", textAlign: "right" }}>
          For any issues or concerns, contact us at{" "}
          <strong>{hospital.email || hospital.mobileNumber || "—"}</strong>
        </div>
      </div>
    </div>
  );
};

export default PrintableBill;
