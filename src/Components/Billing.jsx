import React, { useState, useEffect, useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { User, Printer, FileDown, Wallet, Link2, Send, BadgeCheck, Loader2, ChevronDown, Search } from "lucide-react";
import { apiRequest, readDepartmentId } from "../reusable";
import PrintableBill from "./PrintableBill";
import Pagination from "./Pagination";
import useDebouncedValue from "../hooks/useDebouncedValue";
import usePagedList from "../hooks/usePagedList";
import usePatientSearch from "../hooks/usePatientSearch";
import DateRangeFilter, { EMPTY_DATE_RANGE, dateRangeKey, dateRangeParams } from "./DateRangeFilter";

const STATUS_COLORS = {
  Unpaid: { bg: "#fee2e2", text: "#dc2626" },
  PartiallyPaid: { bg: "#fef9c3", text: "#ca8a04" },
  Paid: { bg: "#d1fae5", text: "#059669" },
  Refunded: { bg: "#e5e7eb", text: "#6b7280" },
  Cancelled: { bg: "#e5e7eb", text: "#6b7280" },
};

// The statuses this page works with (same as the filter bar).
const BILL_STATUSES = ["Unpaid", "PartiallyPaid", "Paid"];
// Payments can still be taken on these; Paid/Refunded/Cancelled are closed.
const OPEN_STATUSES = ["Unpaid", "PartiallyPaid"];

const emptyLineItem = { name: "", category: "Other", quantity: 1, unitAmount: 0, isCustom: true };

const emptyBill = () => ({
  patientName: "", patientMobile: "", userId: null, lineItems: [{ ...emptyLineItem }], discount: 0, tax: 0,
  // Default Unpaid. Paid / PartiallyPaid record the payment taken at creation.
  paymentStatus: "Unpaid", paymentMethod: "Cash", paidAmount: "", paymentReference: "",
});

const Billing = () => {
  const [hospitalId, setHospitalId] = useState(null);
  const [charges, setCharges] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newBill, setNewBill] = useState(emptyBill);

  // Patient search, attaching the bill to an actual patient record — same
  // dedup-by-mobile pattern + UI as Certificates.jsx's "Issue Certificate"
  // patient picker, so bills end up linked (userId) exactly like certificates.
  const [patientQuery, setPatientQuery] = useState("");
  const [showPatientDropdown, setShowPatientDropdown] = useState(false);
  const patientBoxRef = useRef(null);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [activeBill, setActiveBill] = useState(null);
  const [paymentForm, setPaymentForm] = useState({ method: "Cash", amount: "", reference: "" });

  // Printable bill — rendered off-screen once populated, printed via the
  // browser's native dialog. No file is generated or stored anywhere.
  const [printBill, setPrintBill] = useState(null);
  const printRef = useRef(null);
  const triggerPrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: printBill?.billNumber || "Bill",
    onAfterPrint: () => setPrintBill(null),
  });

  useEffect(() => {
    const hospitalCookie = document.cookie
      .split("; ")
      .find((row) => row.startsWith("hospitalId="))
      ?.split("=")[1];
    setHospitalId(hospitalCookie);
    if (hospitalCookie) {
      // (bills load via the paged list once hospitalId is set)
      fetchCharges(hospitalCookie);
    }
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (patientBoxRef.current && !patientBoxRef.current.contains(e.target)) {
        setShowPatientDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Server-side patient search (top 8 matches / 8 most recent), only while
  // the dropdown is open — nothing is downloaded when the page opens.
  const { results: filteredPatients } = usePatientSearch(patientQuery, {
    hospitalId,
    enabled: showCreateModal && showPatientDropdown,
  });

  const handleSelectPatient = (p) => {
    setNewBill((prev) => ({ ...prev, patientName: p.name, patientMobile: p.mobile, userId: p.userId }));
    setPatientQuery(`${p.name} — ${p.mobile}`);
    setShowPatientDropdown(false);
  };

  // Bills list — server-side pagination, status filter and search by bill
  // number / patient name / mobile (see hooks/usePagedList). The backend
  // already supported limit/offset; this page used to load only the first
  // 50 bills and silently stop there.
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebouncedValue(searchTerm);
  const [dateRange, setDateRange] = useState(EMPTY_DATE_RANGE);
  const billList = usePagedList(
    async ({ page, limit }) => {
      const res = await apiRequest("post", "admin/billing/list", {
        hospitalId,
        paymentStatus: statusFilter || undefined,
        departmentId: readDepartmentId() || undefined,
        searchQuery: debouncedSearch.trim() || undefined,
        ...dateRangeParams(dateRange),
        limit,
        offset: (page - 1) * limit,
      });
      return { rows: res?.data?.bills || [], totalRecords: res?.data?.totalRecords || 0 };
    },
    { filtersKey: `${statusFilter}|${debouncedSearch}|${dateRangeKey(dateRange)}`, enabled: !!hospitalId, cacheKey: "bills" }
  );
  const bills = billList.rows;
  const loading = billList.loading;
  // Kept under its old name: every action refreshes the current page with it.
  const fetchBills = billList.reload;

  // Read-only here — managing the charge list itself now lives in
  // Settings → Charges (ChargeMasterSettings.jsx). This page only needs the
  // list to populate the Create Bill line-item picker below.
  const fetchCharges = async (hid) => {
    try {
      const res = await apiRequest("post", "admin/billing/charges/list", { hospitalId: hid });
      setCharges(res?.data?.charges || []);
    } catch (err) {
      console.error("Error fetching charges:", err.message);
    }
  };

  // The paged list refetches (from page 1) when the filter changes.
  const handleStatusFilterChange = (status) => setStatusFilter(status);

  // ---- Create bill ----
  const addLineItemRow = () => setNewBill((prev) => ({ ...prev, lineItems: [...prev.lineItems, { ...emptyLineItem }] }));
  const removeLineItemRow = (index) => setNewBill((prev) => ({ ...prev, lineItems: prev.lineItems.filter((_, i) => i !== index) }));

  const updateLineItem = (index, field, value) => {
    setNewBill((prev) => {
      const items = [...prev.lineItems];
      items[index] = { ...items[index], [field]: value };
      return { ...prev, lineItems: items };
    });
  };

  const applyChargeToRow = (index, chargeId) => {
    const charge = charges.find((c) => c._id === chargeId);
    if (!charge) return;
    setNewBill((prev) => {
      const items = [...prev.lineItems];
      items[index] = { chargeMasterId: charge._id, name: charge.name, category: charge.category, quantity: 1, unitAmount: charge.amount, isCustom: false };
      return { ...prev, lineItems: items };
    });
  };

  const previewTotal = newBill.lineItems.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitAmount) || 0), 0)
    - (Number(newBill.discount) || 0) + (Number(newBill.tax) || 0);

  const takesPayment = newBill.paymentStatus === "Paid" || newBill.paymentStatus === "PartiallyPaid";
  const previewPaid =
    newBill.paymentStatus === "Paid" ? previewTotal
      : newBill.paymentStatus === "PartiallyPaid" ? Number(newBill.paidAmount) || 0
        : 0;
  const previewBalance = Math.max(0, previewTotal - previewPaid);

  const handleCreateBill = async (e) => {
    e.preventDefault();
    if (newBill.paymentStatus === "PartiallyPaid") {
      const paid = Number(newBill.paidAmount);
      if (!(paid > 0 && paid < previewTotal)) {
        alert(`Amount paid must be more than 0 and less than the total (₹${previewTotal.toFixed(2)}).`);
        return;
      }
    }
    try {
      await apiRequest("post", "admin/billing/add", { ...newBill, hospitalId });
      setNewBill(emptyBill());
      setPatientQuery("");
      setShowCreateModal(false);
      fetchBills(hospitalId, statusFilter);
    } catch (err) {
      alert("Failed to create bill: " + (err.message || "Please try again."));
    }
  };

  // ---- Payments ----
  const openPaymentModal = (bill) => {
    setActiveBill(bill);
    setPaymentForm({ method: "Cash", amount: bill.balanceAmount, reference: "" });
    setShowPaymentModal(true);
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    try {
      await apiRequest("post", "admin/billing/recordPayment", {
        billId: activeBill._id, method: paymentForm.method, amount: Number(paymentForm.amount), reference: paymentForm.reference,
      });
      setShowPaymentModal(false);
      fetchBills(hospitalId, statusFilter);
    } catch (err) {
      alert("Failed to record payment: " + (err.message || "Please try again."));
    }
  };

  const handleGenerateLink = async (bill) => {
    try {
      await apiRequest("post", "admin/billing/paymentLink/generate", { billId: bill._id });
      alert("Payment link generated.");
      fetchBills(hospitalId, statusFilter);
    } catch (err) {
      alert("Failed to generate link: " + (err.message || "Please try again."));
    }
  };

  const handleSendLink = async (bill) => {
    try {
      const res = await apiRequest("post", "admin/billing/paymentLink/send", { billId: bill._id, mobile: bill.patientMobile });
      if (res?.data?.whatsappUrl) {
        window.open(res.data.whatsappUrl, "_blank");
      }
      fetchBills(hospitalId, statusFilter);
    } catch (err) {
      alert("Failed to send link: " + (err.message || "Please try again."));
    }
  };

  const handleVerifyLink = async (bill) => {
    try {
      await apiRequest("post", "admin/billing/paymentLink/verify", { billId: bill._id });
      fetchBills(hospitalId, statusFilter);
    } catch (err) {
      alert("Failed to verify payment: " + (err.message || "Please try again."));
    }
  };

  // Fetches the full bill (with hospital/doctor names populated) before
  // printing — the list view doesn't carry those fields.
  const handlePrintClick = async (bill) => {
    try {
      const res = await apiRequest("post", "admin/billing/detail", { billId: bill._id });
      setPrintBill(res?.data || null);
    } catch (err) {
      alert("Failed to load bill for printing: " + (err.message || "Please try again."));
    }
  };

  useEffect(() => {
    if (printBill) {
      triggerPrint();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printBill]);

  // ---- Payment actions dropdown ----
  // Rendered position:fixed at the page root (anchored to the clicked
  // button) so the table container's overflow can't clip it.
  const [paymentMenu, setPaymentMenu] = useState(null); // { bill, top, right }
  const paymentMenuRef = useRef(null);

  const togglePaymentMenu = (e, bill) => {
    if (paymentMenu?.bill._id === bill._id) {
      setPaymentMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setPaymentMenu({ bill, top: rect.bottom + 6, right: window.innerWidth - rect.right });
  };

  const runPaymentAction = (action) => {
    const bill = paymentMenu.bill;
    setPaymentMenu(null);
    action(bill);
  };

  useEffect(() => {
    if (!paymentMenu) return;
    const close = () => setPaymentMenu(null);
    const handleMouseDown = (e) => {
      if (paymentMenuRef.current?.contains(e.target)) return;
      // The toggle button handles its own click (open another / close this).
      if (e.target.closest?.("[data-payment-toggle]")) return;
      close();
    };
    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [paymentMenu]);

  // ---- Download PDF ----
  // Same PrintableBill layout, rendered off-screen, snapshotted with
  // html2canvas and wrapped in an A4 PDF by jsPDF — all in the browser, the
  // file goes straight to the user's downloads and is never stored anywhere.
  //
  // There's a single off-screen render target, so PDFs are made one at a
  // time: clicks are queued per bill (only the clicked rows show a spinner —
  // every other row's button stays usable) and processed in order.
  const [pdfBill, setPdfBill] = useState(null);
  const [pdfQueue, setPdfQueue] = useState([]); // bill ids, head = in progress
  const pdfBusyRef = useRef(false);
  const pdfRef = useRef(null);

  const handleDownloadPdfClick = (bill) =>
    setPdfQueue((q) => (q.includes(bill._id) ? q : [...q, bill._id]));

  // Done with the queue head (success or failure) — move on to the next one.
  const finishPdf = () => {
    pdfBusyRef.current = false;
    setPdfBill(null);
    setPdfQueue((q) => q.slice(1));
  };

  useEffect(() => {
    if (!pdfQueue.length || pdfBusyRef.current) return;
    pdfBusyRef.current = true;

    (async () => {
      try {
        const res = await apiRequest("post", "admin/billing/detail", { billId: pdfQueue[0] });
        if (!res?.data) throw new Error("Bill not found");
        setPdfBill(res.data); // the effect below generates once it has rendered
      } catch (err) {
        alert("Failed to load bill for PDF: " + (err.message || "Please try again."));
        finishPdf();
      }
    })();
  }, [pdfQueue]);

  useEffect(() => {
    if (!pdfBill || !pdfRef.current) return;

    const generate = async () => {
      try {
        const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
        const canvas = await html2canvas(pdfRef.current, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });

        const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const imgHeight = (canvas.height * pageWidth) / canvas.width;
        const img = canvas.toDataURL("image/jpeg", 0.95);

        // A long bill (many line items) continues onto further A4 pages. The
        // 1mm tolerance absorbs px→mm rounding on an exactly-one-page bill,
        // which would otherwise add a blank second page.
        let offset = 0;
        pdf.addImage(img, "JPEG", 0, offset, pageWidth, imgHeight);
        while (imgHeight + offset > pageHeight + 1) {
          offset -= pageHeight;
          pdf.addPage();
          pdf.addImage(img, "JPEG", 0, offset, pageWidth, imgHeight);
        }

        pdf.save(`${pdfBill.billNumber || "Bill"}.pdf`);
      } catch (err) {
        console.error("PDF generation failed:", err);
        alert("Failed to generate PDF. Please try again.");
      } finally {
        finishPdf();
      }
    };

    generate();
  }, [pdfBill]);

  return (
    <div style={{ minHeight: "100vh", padding: "30px", margin: "60px 0 0 280px", background: "#f8f9fa", fontFamily: "Inter, sans-serif" }}>
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h1>Billing</h1>
          <div style={{ display: "flex", gap: "12px" }}>
            <button
              onClick={() => {
                setNewBill(emptyBill());
                setPatientQuery("");
                setShowCreateModal(true);
              }}
              style={primaryBtnStyle}
            >
              ➕ Create Bill
            </button>
          </div>
        </div>

        <div style={{ marginBottom: "16px", display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ position: "relative", flex: "1 1 260px", maxWidth: "360px", marginRight: "8px" }}>
            <Search size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "#9ca3af" }} />
            <input
              type="text"
              placeholder="Search bill #, patient or mobile..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ ...inputStyle, paddingLeft: "36px", borderRadius: "20px" }}
            />
          </div>
          {["", ...BILL_STATUSES].map((s) => (
            <button
              key={s}
              onClick={() => handleStatusFilterChange(s)}
              style={{
                padding: "8px 16px", borderRadius: "20px", border: "1px solid #e5e7eb", cursor: "pointer",
                background: statusFilter === s ? "#667eea" : "white",
                color: statusFilter === s ? "white" : "#374151", fontWeight: 600, fontSize: "0.85rem",
              }}
            >
              {s || "All"}
            </button>
          ))}
          <DateRangeFilter value={dateRange} onChange={setDateRange} style={{ marginLeft: "auto" }} />
        </div>

        <div style={{ background: "#fff", borderRadius: "16px", border: "1px solid #e5e7eb", overflow: "hidden" }}>
          <div style={{ overflowX: "auto" }}>
          <table className="qs-table" style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e5e7eb" }}>
                <th style={thStyle}>Bill #</th>
                <th style={thStyle}>Patient</th>
                <th style={thStyle}>Total</th>
                <th style={thStyle}>Paid</th>
                <th style={thStyle}>Balance</th>
                <th style={thStyle}>Status</th>
                <th style={thStyle}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && bills.length === 0 ? (
                <tr><td colSpan="7" style={{ padding: "40px", textAlign: "center" }}>Loading...</td></tr>
              ) : bills.length === 0 ? (
                <tr><td colSpan="7" style={{ padding: "40px", textAlign: "center", color: "#9ca3af" }}>No bills found</td></tr>
              ) : (
                bills.map((bill) => {
                  const colors = STATUS_COLORS[bill.paymentStatus] || STATUS_COLORS.Unpaid;
                  return (
                    <tr key={bill._id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                      <td style={tdStyle}>{bill.billNumber}</td>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: 600 }}>{bill.patientName}</div>
                        <div style={{ fontSize: "0.8rem", color: "#6b7280" }}>{bill.patientMobile}</div>
                      </td>
                      <td style={tdStyle}>₹{bill.totalAmount}</td>
                      <td style={tdStyle}>₹{bill.paidAmount}</td>
                      <td style={tdStyle}>₹{bill.balanceAmount}</td>
                      <td style={tdStyle}>
                        <span style={{ background: colors.bg, color: colors.text, padding: "4px 10px", borderRadius: "12px", fontWeight: 600, fontSize: "0.8rem" }}>
                          {bill.paymentStatus}
                        </span>
                      </td>
                      <td style={tdStyle}>
                        <div style={actionsRowStyle}>
                          {/* Document actions — compact icon buttons, labels in tooltips */}
                          <button onClick={() => handlePrintClick(bill)} style={iconBtnStyle} title="Print bill">
                            <Printer size={16} />
                          </button>
                          <button
                            onClick={() => handleDownloadPdfClick(bill)}
                            disabled={pdfQueue.includes(bill._id)}
                            style={iconBtnStyle}
                            title={pdfQueue.includes(bill._id) ? "Generating PDF..." : "Download PDF"}
                          >
                            {pdfQueue.includes(bill._id) ? <Loader2 size={16} className="spin" /> : <FileDown size={16} />}
                          </button>

                          {/* Payment actions — only while something is still due */}
                          {OPEN_STATUSES.includes(bill.paymentStatus) && (
                            <button
                              data-payment-toggle
                              onClick={(e) => togglePaymentMenu(e, bill)}
                              style={actionBtnStyle(paymentMenu?.bill._id === bill._id ? "#5a67d8" : "#667eea")}
                            >
                              <Wallet size={14} /> Payment <ChevronDown size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
          {billList.totalRecords > 0 && (
            <Pagination
              page={billList.page}
              limit={billList.pageSize}
              totalRecords={billList.totalRecords}
              onPageChange={billList.setPage}
              onLimitChange={billList.setPageSize}
              loading={loading}
              label="bills"
            />
          )}
        </div>
      </div>

      {/* Create Bill Modal */}
      {showCreateModal && (
        <div style={modalOverlayStyle}>
          <div style={{ ...modalStyle, maxWidth: "700px" }}>
            <h2>Create Bill</h2>
            <form onSubmit={handleCreateBill}>
              <div style={{ display: "flex", gap: "12px", marginBottom: "4px" }}>
                <div ref={patientBoxRef} style={{ position: "relative", flex: 1 }}>
                  <input
                    required
                    value={patientQuery}
                    onChange={(e) => {
                      setPatientQuery(e.target.value);
                      // Typing after a selection means it's no longer that
                      // confirmed patient — clears the attachment until
                      // something is picked from the dropdown again.
                      setNewBill({ ...newBill, patientName: e.target.value, userId: null });
                      setShowPatientDropdown(true);
                    }}
                    onFocus={() => setShowPatientDropdown(true)}
                    placeholder="Search patient history by name or mobile..."
                    style={{ ...inputStyle, display: "flex", alignItems: "center" }}
                  />
                  {showPatientDropdown && filteredPatients.length > 0 && (
                    <div style={dropdownStyle}>
                      {filteredPatients.map((p) => (
                        <div key={p.mobile} onClick={() => handleSelectPatient(p)} style={dropdownItemStyle}>
                          <strong>{p.name}</strong>
                          <span style={{ color: "#6b7280", marginLeft: "8px" }}>{p.mobile}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <input required placeholder="Mobile Number" value={newBill.patientMobile}
                  onChange={(e) => setNewBill({ ...newBill, patientMobile: e.target.value })} style={{ ...inputStyle, flex: "0 0 160px" }} />
              </div>
              <p style={{ fontSize: "0.78rem", color: "#9ca3af", margin: "0 0 12px" }}>
                {newBill.userId ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "#059669" }}>
                    <User size={12} /> Attached to this patient's record
                  </span>
                ) : (
                  "Not in the list? Just type a name and mobile — it'll be used as a walk-in entry, not linked to a patient record."
                )}
              </p>

              <h4>Line Items</h4>
              {newBill.lineItems.map((item, index) => (
                <div key={index} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
                  <select
                    onChange={(e) => e.target.value && applyChargeToRow(index, e.target.value)}
                    style={{ ...inputStyle, flex: "0 0 160px" }}
                    defaultValue=""
                  >
                    <option value="">Custom item...</option>
                    {charges.map((c) => <option key={c._id} value={c._id}>{c.name} (₹{c.amount})</option>)}
                  </select>
                  <input required placeholder="Item name" value={item.name}
                    onChange={(e) => updateLineItem(index, "name", e.target.value)} style={{ ...inputStyle, flex: 1 }} />
                  <input required type="number" min="1" placeholder="Qty" value={item.quantity}
                    onChange={(e) => updateLineItem(index, "quantity", e.target.value)} style={{ ...inputStyle, flex: "0 0 70px" }} />
                  <input required type="number" min="0" placeholder="Rate" value={item.unitAmount}
                    onChange={(e) => updateLineItem(index, "unitAmount", e.target.value)} style={{ ...inputStyle, flex: "0 0 90px" }} />
                  {newBill.lineItems.length > 1 && (
                    <button type="button" onClick={() => removeLineItemRow(index)} style={{ ...actionBtnStyle("#ef4444"), flex: "0 0 auto" }}>✕</button>
                  )}
                </div>
              ))}
              <button type="button" onClick={addLineItemRow} style={{ ...secondaryBtnStyle, marginBottom: "16px" }}>+ Add Line Item</button>

              <div style={{ display: "flex", gap: "12px", marginBottom: "16px" }}>
                <label style={{ flex: 1 }}>Discount
                  <input type="number" min="0" value={newBill.discount}
                    onChange={(e) => setNewBill({ ...newBill, discount: e.target.value })} style={inputStyle} />
                </label>
                <label style={{ flex: 1 }}>Tax
                  <input type="number" min="0" value={newBill.tax}
                    onChange={(e) => setNewBill({ ...newBill, tax: e.target.value })} style={inputStyle} />
                </label>
              </div>

              <div style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "16px" }}>
                Total: ₹{previewTotal.toFixed(2)}
              </div>

              <h4>Bill Status</h4>
              <div style={{ display: "flex", gap: "12px", marginBottom: "8px", flexWrap: "wrap" }}>
                <label style={{ flex: 1, minWidth: "160px" }}>Status
                  <select
                    value={newBill.paymentStatus}
                    onChange={(e) => setNewBill({ ...newBill, paymentStatus: e.target.value })}
                    style={{
                      ...inputStyle,
                      background: STATUS_COLORS[newBill.paymentStatus].bg,
                      color: STATUS_COLORS[newBill.paymentStatus].text,
                      fontWeight: 600,
                    }}
                  >
                    {BILL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                {takesPayment && (
                  <label style={{ flex: 1, minWidth: "140px" }}>Payment Method
                    <select value={newBill.paymentMethod}
                      onChange={(e) => setNewBill({ ...newBill, paymentMethod: e.target.value })} style={inputStyle}>
                      {["Cash", "Card", "UPI"].map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </label>
                )}
                {newBill.paymentStatus === "PartiallyPaid" && (
                  <label style={{ flex: 1, minWidth: "140px" }}>Amount Paid
                    <input required type="number" min="0.01" step="0.01" value={newBill.paidAmount}
                      onChange={(e) => setNewBill({ ...newBill, paidAmount: e.target.value })} style={inputStyle} />
                  </label>
                )}
              </div>
              {takesPayment && (
                <input placeholder="Payment reference (optional)" value={newBill.paymentReference}
                  onChange={(e) => setNewBill({ ...newBill, paymentReference: e.target.value })} style={{ ...inputStyle, marginBottom: "8px" }} />
              )}
              <div style={{ display: "flex", gap: "20px", marginBottom: "16px", fontSize: "0.95rem", color: "#374151" }}>
                <span>Paid: <strong>₹{previewPaid.toFixed(2)}</strong></span>
                <span>Balance: <strong>₹{previewBalance.toFixed(2)}</strong></span>
              </div>

              <div style={{ display: "flex", gap: "12px" }}>
                <button type="button" onClick={() => setShowCreateModal(false)} style={secondaryBtnStyle}>Cancel</button>
                <button type="submit" style={primaryBtnStyle}>Create Bill</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {showPaymentModal && activeBill && (
        <div style={modalOverlayStyle}>
          <div style={modalStyle}>
            <h2>Record Payment — {activeBill.billNumber}</h2>
            <p>Balance due: ₹{activeBill.balanceAmount}</p>
            <form onSubmit={handleRecordPayment}>
              <select value={paymentForm.method} onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })} style={{ ...inputStyle, marginBottom: "8px" }}>
                {["Cash", "Card", "UPI"].map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <input required type="number" min="0" placeholder="Amount" value={paymentForm.amount}
                onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} style={{ ...inputStyle, marginBottom: "8px" }} />
              <input placeholder="Reference (optional)" value={paymentForm.reference}
                onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })} style={{ ...inputStyle, marginBottom: "16px" }} />
              <div style={{ display: "flex", gap: "12px" }}>
                <button type="button" onClick={() => setShowPaymentModal(false)} style={secondaryBtnStyle}>Cancel</button>
                <button type="submit" style={primaryBtnStyle}>Record Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Off-screen (not display:none, so it still lays out/renders
          correctly) — react-to-print copies this into a hidden iframe and
          opens the browser's native print dialog on it. */}
      <div className="qs-paper" data-bs-theme="light" style={{ position: "absolute", top: "-10000px", left: "-10000px" }}>
        <div ref={printRef}>
          <PrintableBill bill={printBill} />
        </div>
      </div>

      {/* Payment actions dropdown */}
      {paymentMenu && (
        <div
          ref={paymentMenuRef}
          style={{ ...paymentMenuStyle, top: paymentMenu.top, right: paymentMenu.right }}
        >
          <div style={paymentMenuHeaderStyle}>
            Balance due: <strong>₹{paymentMenu.bill.balanceAmount}</strong>
          </div>
          <button className="payment-menu-item" style={paymentMenuItemStyle} onClick={() => runPaymentAction(openPaymentModal)}>
            <Wallet size={15} color="#10b981" /> Record Payment
          </button>
          {!paymentMenu.bill.paymentLink?.url ? (
            <button className="payment-menu-item" style={paymentMenuItemStyle} onClick={() => runPaymentAction(handleGenerateLink)}>
              <Link2 size={15} color="#667eea" /> Generate Payment Link
            </button>
          ) : (
            <>
              <button className="payment-menu-item" style={paymentMenuItemStyle} onClick={() => runPaymentAction(handleSendLink)}>
                <Send size={15} color="#667eea" /> Send Link on WhatsApp
              </button>
              <button className="payment-menu-item" style={paymentMenuItemStyle} onClick={() => runPaymentAction(handleVerifyLink)}>
                <BadgeCheck size={15} color="#f59e0b" /> Verify Link Payment
              </button>
            </>
          )}
        </div>
      )}

      <style>{`
        .payment-menu-item:hover { background: #f3f4f6 !important; }
        .spin { animation: billing-spin 0.8s linear infinite; }
        @keyframes billing-spin { to { transform: rotate(360deg); } }
      `}</style>

      {/* Off-screen source for Download PDF. position:fixed so its on-page
          coordinates don't depend on how far the list is scrolled, which
          html2canvas would otherwise pick up as an offset. */}
      <div className="qs-paper" data-bs-theme="light" style={{ position: "fixed", top: 0, left: "-10000px", background: "#ffffff" }}>
        <div ref={pdfRef}>
          <PrintableBill bill={pdfBill} fullPage />
        </div>
      </div>
    </div>
  );
};

const thStyle = { padding: "12px 16px", textAlign: "left", fontSize: "0.85rem", color: "#6b7280" };
const tdStyle = { padding: "12px 16px" };
const primaryBtnStyle = { padding: "10px 20px", borderRadius: "10px", border: "none", background: "#667eea", color: "white", fontWeight: 600, cursor: "pointer" };
const secondaryBtnStyle = { padding: "10px 20px", borderRadius: "10px", border: "1px solid #e5e7eb", background: "white", color: "#374151", fontWeight: 600, cursor: "pointer" };
const actionBtnStyle = (color) => ({
  display: "inline-flex", alignItems: "center", gap: "6px", height: "34px", padding: "0 12px",
  borderRadius: "8px", border: "none", background: color, color: "white",
  fontSize: "0.8rem", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap",
});
const iconBtnStyle = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", width: "34px", height: "34px",
  borderRadius: "8px", border: "1px solid #e5e7eb", background: "white", color: "#374151", cursor: "pointer",
};
// Always a single line — on narrow screens the table scrolls sideways instead.
const actionsRowStyle = { display: "flex", alignItems: "center", gap: "6px", flexWrap: "nowrap", whiteSpace: "nowrap" };
const paymentMenuStyle = {
  position: "fixed", zIndex: 1100, minWidth: "230px", background: "white", borderRadius: "10px",
  border: "1px solid #e5e7eb", boxShadow: "0 12px 32px rgba(0,0,0,0.12)", padding: "6px",
};
const paymentMenuHeaderStyle = { padding: "8px 10px", fontSize: "0.8rem", color: "#6b7280", borderBottom: "1px solid #f3f4f6", marginBottom: "4px" };
const paymentMenuItemStyle = {
  display: "flex", alignItems: "center", gap: "10px", width: "100%", padding: "9px 10px",
  border: "none", background: "transparent", borderRadius: "6px", cursor: "pointer",
  fontSize: "0.85rem", fontWeight: 500, color: "#374151", textAlign: "left", whiteSpace: "nowrap",
};
const inputStyle = { width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #e5e7eb", boxSizing: "border-box" };
const modalOverlayStyle = { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 };
const modalStyle = { background: "white", borderRadius: "16px", padding: "24px", maxWidth: "500px", width: "90%", maxHeight: "90vh", overflowY: "auto" };
const dropdownStyle = { position: "absolute", top: "100%", left: 0, right: 0, background: "white", border: "1px solid #e5e7eb", borderRadius: "8px", marginTop: "4px", maxHeight: "220px", overflowY: "auto", zIndex: 20, boxShadow: "0 8px 24px rgba(0,0,0,0.08)" };
const dropdownItemStyle = { padding: "10px 14px", cursor: "pointer", borderBottom: "1px solid #f3f4f6" };

export default Billing;
