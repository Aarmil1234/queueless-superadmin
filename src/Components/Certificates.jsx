import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { FileCheck2, Plus, X, Search, User, Eye, Download, Printer, Pencil, Loader2 } from "lucide-react";
import { apiRequest, readDepartmentId } from "../reusable";
import { toDownloadUrl, printPdfUrl } from "./certificateFileUtils";
import Pagination from "./Pagination";
import useDebouncedValue from "../hooks/useDebouncedValue";
import usePagedList from "../hooks/usePagedList";
import usePatientSearch from "../hooks/usePatientSearch";
import DateRangeFilter, { EMPTY_DATE_RANGE, dateRangeKey, dateRangeParams } from "./DateRangeFilter";

const Certificates = () => {
  const [templates, setTemplates] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [dateRange, setDateRange] = useState(EMPTY_DATE_RANGE);

  // "Issue Certificate" modal — picks patient + template, then hands off
  // to the dedicated IssueCertificate page (like the appointment list's
  // "New Appointment" modal, which stays inline instead of navigating).
  const [showModal, setShowModal] = useState(false);
  const [modalPatientQuery, setModalPatientQuery] = useState("");
  const [showPatientDropdown, setShowPatientDropdown] = useState(false);
  const [modalPatient, setModalPatient] = useState(null); // {userId, name, mobile}
  const [modalTemplateId, setModalTemplateId] = useState("");
  const [modalError, setModalError] = useState("");
  const patientBoxRef = useRef(null);
  const navigate = useNavigate();

  // Print opens the browser's print dialog right here (see printPdfUrl);
  // the spinner covers the moment it takes to fetch the PDF.
  const [printingId, setPrintingId] = useState(null);
  const handlePrint = async (cert) => {
    setPrintingId(cert._id);
    try {
      await printPdfUrl(cert.fileUrl);
    } finally {
      setPrintingId(null);
    }
  };

  // Templates for the Issue modal. Certificates load via the paged list,
  // patients via the picker's own server-side search.
  useEffect(() => {
    fetchTemplates();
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

  const fetchTemplates = async () => {
    try {
      const res = await apiRequest("get", "admin/certificate/templates");
      setTemplates(res?.data?.templates || []);
    } catch (err) {
      console.error("Error fetching templates:", err.message);
    }
  };

  // Certificates list — server-side pagination + search by patient name /
  // mobile / certificate # / template (see hooks/usePagedList). This page
  // used to load only the first 50 certificates and search just those.
  const [hospitalId] = useState(
    () => document.cookie.split("; ").find((row) => row.startsWith("hospitalId="))?.split("=")[1] || null
  );
  const debouncedSearch = useDebouncedValue(searchTerm);
  const certList = usePagedList(
    async ({ page, limit }) => {
      const res = await apiRequest("post", "admin/certificate/list", {
        hospitalId,
        departmentId: readDepartmentId() || undefined,
        searchQuery: debouncedSearch.trim() || undefined,
        ...dateRangeParams(dateRange),
        limit,
        offset: (page - 1) * limit,
      });
      return { rows: res?.data?.certificates || [], totalRecords: res?.data?.totalRecords || 0 };
    },
    { filtersKey: `${debouncedSearch}|${dateRangeKey(dateRange)}`, enabled: !!hospitalId, cacheKey: "certificates" }
  );
  const certificates = certList.rows;

  // Server-side patient search (top 8 matches / 8 most recent), only while
  // the picker is open — nothing is downloaded when the page opens.
  const { results: filteredPatients } = usePatientSearch(modalPatientQuery, {
    hospitalId,
    enabled: showModal && showPatientDropdown,
  });

  const openIssueModal = () => {
    setModalPatientQuery("");
    setModalPatient(null);
    setModalTemplateId("");
    setModalError("");
    setShowModal(true);
  };

  const handleSelectPatient = (p) => {
    setModalPatient(p);
    setModalPatientQuery(`${p.name} — ${p.mobile}`);
    setShowPatientDropdown(false);
  };

  const handleContinueToIssue = () => {
    const name = modalPatient?.name || modalPatientQuery.trim();
    if (!name) {
      setModalError("Select or enter a patient.");
      return;
    }
    if (!modalTemplateId) {
      setModalError("Select a certificate template.");
      return;
    }
    const template = templates.find((t) => t._id === modalTemplateId);
    setShowModal(false);
    navigate("/certificates/issue", {
      state: {
        patientName: name,
        patientMobile: modalPatient?.mobile || "",
        userId: modalPatient?.userId || null,
        template,
      },
    });
  };

  const handleEditDraft = (cert) => {
    navigate("/certificates/issue", { state: { certificateId: cert._id } });
  };

  // Search runs server-side; this is already the filtered page.
  const visibleCertificates = certificates;

  return (
    <div style={{ padding: "30px", background: "#f8f9fa", minHeight: "100vh", marginLeft: "280px", marginTop: "80px", fontFamily: "Inter, sans-serif" }}>
      {/* Header */}
      <div style={{ background: "white", padding: "24px", borderRadius: "16px", marginBottom: "24px", boxShadow: "0 2px 8px rgba(0,0,0,0.05)", border: "1px solid #f3f4f6" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "20px" }}>
          <div>
            <h1 style={{ fontSize: "1.75rem", fontWeight: 700, color: "#1f2937", margin: "0 0 8px 0", display: "flex", alignItems: "center", gap: "10px" }}>
              <FileCheck2 size={28} style={{ color: "#667eea" }} />
              Certificates
            </h1>
            <p style={{ fontSize: "0.9rem", color: "#6b7280", margin: 0 }}>Issue and manage patient certificates</p>
          </div>

          <button
            onClick={openIssueModal}
            style={{
              display: "flex", alignItems: "center", gap: "8px", padding: "10px 20px",
              background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", color: "white",
              border: "none", borderRadius: "10px", fontSize: "0.9rem", fontWeight: 600,
              cursor: "pointer", boxShadow: "none",
            }}
          >
            <Plus size={18} /> Issue Certificate
          </button>
        </div>

        <div style={{ marginTop: "20px", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ position: "relative", flex: "1 1 280px", maxWidth: "400px" }}>
            <Search size={18} style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", color: "#9ca3af" }} />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by patient name, mobile, or certificate #..."
              style={{ width: "100%", padding: "12px 14px 12px 42px", border: "2px solid #e5e7eb", borderRadius: "10px", fontSize: "0.9rem", boxSizing: "border-box" }}
            />
          </div>
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
        </div>
      </div>

      {/* List */}
      <div style={{ background: "white", borderRadius: "16px", border: "1px solid #f3f4f6", boxShadow: "0 2px 8px rgba(0,0,0,0.05)", overflow: "hidden" }}>
        <table className="qs-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead style={{ background: "#f9fafb" }}>
            <tr>
              <th style={thStyle}>Certificate #</th>
              <th style={thStyle}>Patient</th>
              <th style={thStyle}>Mobile</th>
              <th style={thStyle}>Template</th>
              <th style={thStyle}>Status</th>
              <th style={thStyle}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {certList.loading && visibleCertificates.length === 0 ? (
              <tr><td colSpan="6" style={{ padding: "48px", textAlign: "center", color: "#9ca3af" }}>Loading certificates...</td></tr>
            ) : visibleCertificates.length === 0 ? (
              <tr><td colSpan="6" style={{ padding: "48px", textAlign: "center", color: "#9ca3af" }}>
                {debouncedSearch.trim() ? "No certificates match your search." : 'No certificates yet — click "Issue Certificate" to create one.'}
              </td></tr>
            ) : (
              visibleCertificates.map((cert) => (
                <tr key={cert._id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                  <td style={tdStyle}>{cert.certificateNumber}</td>
                  <td style={tdStyle}>{cert.patientName}</td>
                  <td style={tdStyle}>{cert.patientMobile || "—"}</td>
                  <td style={tdStyle}>{cert.templateName || cert.templateType || "—"}</td>
                  <td style={tdStyle}>
                    <span style={{
                      background: cert.status === "Issued" ? "#d1fae5" : "#fef9c3",
                      color: cert.status === "Issued" ? "#059669" : "#ca8a04",
                      padding: "4px 10px", borderRadius: "12px", fontWeight: 600, fontSize: "0.8rem",
                    }}>
                      {cert.status}
                    </span>
                  </td>
                  <td style={tdStyle}>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "nowrap" }}>
                      {cert.fileUrl && (
                        <>
                          <a href={cert.fileUrl} target="_blank" rel="noreferrer" style={actionBtnStyle} title="View">
                            <Eye size={16} />
                          </a>
                          {/* Cloudinary is cross-origin, so the `download` attribute is
                              ignored — fl_attachment makes Cloudinary itself send it as a
                              file download, opened in a new tab so this page stays put. */}
                          <a href={toDownloadUrl(cert.fileUrl, cert.certificateNumber)} target="_blank" rel="noreferrer" style={actionBtnStyle} title="Download">
                            <Download size={16} />
                          </a>
                          <button
                            onClick={() => handlePrint(cert)}
                            disabled={printingId === cert._id}
                            style={actionBtnStyle}
                            title="Print"
                          >
                            {printingId === cert._id ? <Loader2 size={16} className="spin" /> : <Printer size={16} />}
                          </button>
                        </>
                      )}
                      {cert.status === "Draft" && (
                        <button onClick={() => handleEditDraft(cert)} style={actionBtnStyle} title="Edit">
                          <Pencil size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {certList.totalRecords > 0 && (
          <Pagination
            page={certList.page}
            limit={certList.pageSize}
            totalRecords={certList.totalRecords}
            onPageChange={certList.setPage}
            onLimitChange={certList.setPageSize}
            loading={certList.loading}
            label="certificates"
          />
        )}
      </div>

      <style>{`
        @keyframes cert-spin { to { transform: rotate(360deg); } }
        .spin { animation: cert-spin 0.8s linear infinite; }
      `}</style>

      {/* Issue Certificate modal */}
      {showModal && (
        <div style={overlayStyle}>
          <div style={modalStyle}>
            <div style={{
              padding: "24px", borderBottom: "2px solid #f3f4f6", display: "flex",
              justifyContent: "space-between", alignItems: "center",
              background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", color: "white",
              borderRadius: "16px 16px 0 0",
            }}>
              <h3 style={{ margin: 0, fontSize: "1.3rem", fontWeight: 700 }}>📄 Issue Certificate</h3>
              <button onClick={() => setShowModal(false)} style={{ background: "transparent", border: "none", color: "white", cursor: "pointer", padding: "8px" }}>
                <X size={24} />
              </button>
            </div>

            <div style={{ padding: "24px" }}>
              {modalError && (
                <div style={{ marginBottom: "16px", padding: "12px 16px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", color: "#dc2626", fontSize: "0.85rem" }}>
                  {modalError}
                </div>
              )}

              <FormGroup label="Patient" icon={<User size={16} />}>
                <div ref={patientBoxRef} style={{ position: "relative" }}>
                  <input
                    value={modalPatientQuery}
                    onChange={(e) => {
                      setModalPatientQuery(e.target.value);
                      setModalPatient(null);
                      setShowPatientDropdown(true);
                    }}
                    onFocus={() => setShowPatientDropdown(true)}
                    placeholder="Search patient history by name or mobile..."
                    style={inputStyle}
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
                <p style={{ fontSize: "0.78rem", color: "#9ca3af", margin: "6px 0 0" }}>
                  Not in the list? Just type a name — it'll be used as a walk-in entry.
                </p>
              </FormGroup>

              <FormGroup label="Certificate Template">
                <select value={modalTemplateId} onChange={(e) => setModalTemplateId(e.target.value)} style={inputStyle}>
                  <option value="">Select a template...</option>
                  {templates.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
                </select>
                {templates.length === 0 && (
                  <p style={{ fontSize: "0.8rem", color: "#9ca3af", marginTop: "6px" }}>
                    No templates yet — add one from Settings → Certificate Templates.
                  </p>
                )}
              </FormGroup>

              <button
                onClick={handleContinueToIssue}
                style={{
                  width: "100%", padding: "14px", background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
                  color: "white", border: "none", borderRadius: "10px", fontSize: "1rem", fontWeight: 600,
                  cursor: "pointer", marginTop: "10px",
                }}
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const FormGroup = ({ label, icon, children }) => (
  <div style={{ marginBottom: "20px" }}>
    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.9rem", fontWeight: 600, color: "#374151", marginBottom: "8px" }}>
      {icon && <span style={{ color: "#667eea" }}>{icon}</span>}
      {label}
    </label>
    {children}
  </div>
);

const inputStyle = { width: "100%", padding: "12px 14px", border: "2px solid #e5e7eb", borderRadius: "10px", fontSize: "0.9rem", fontFamily: "Inter, sans-serif", background: "#f9fafb", boxSizing: "border-box" };
const thStyle = { padding: "16px", textAlign: "left", fontSize: "0.85rem", fontWeight: 600, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.5px", borderBottom: "2px solid #f3f4f6" };
const tdStyle = { padding: "16px", fontSize: "0.9rem", color: "#374151" };
const actionBtnStyle = { width: "34px", height: "34px", border: "1px solid #e5e7eb", background: "white", borderRadius: "8px", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#374151", textDecoration: "none" };
const overlayStyle = { position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: "20px" };
const modalStyle = { background: "white", borderRadius: "16px", maxWidth: "560px", width: "100%", maxHeight: "90vh", overflow: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" };
const dropdownStyle = { position: "absolute", top: "100%", left: 0, right: 0, background: "white", border: "1px solid #e5e7eb", borderRadius: "8px", marginTop: "4px", maxHeight: "220px", overflowY: "auto", zIndex: 20, boxShadow: "0 8px 24px rgba(0,0,0,0.08)" };
const dropdownItemStyle = { padding: "10px 14px", cursor: "pointer", borderBottom: "1px solid #f3f4f6" };

export default Certificates;
