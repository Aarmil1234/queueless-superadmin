import React, { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, FileDown, Eye, Loader2, Upload, CheckCircle2, Printer } from "lucide-react";
import { apiRequest, liveUrl } from "../reusable";
import { toDownloadUrl, printPdfUrl } from "./certificateFileUtils";

const humanize = (key) =>
  String(key)
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());

// Posts JSON and returns the raw binary response as a blob — used for the
// preview (PDF) and editable-copy (.docx) endpoints, neither of which
// return JSON, so they can't go through the shared apiRequest helper.
const fetchBlob = async (path, body) => {
  const token = sessionStorage.getItem("authToken");
  const res = await fetch(`${liveUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let message = "Request failed";
    try {
      const data = await res.json();
      message = data.message || message;
    } catch {
      // response wasn't JSON (e.g. a plain error page) — keep the default message
    }
    throw new Error(message);
  }
  return res.blob();
};

// certificateId (when the cert has a manually-edited override document)
// takes priority server-side over templateId+fields — see
// certificateController.js renderCertificatePreview.
const fetchPreviewPdf = async (templateId, fields, certificateId) => {
  const blob = await fetchBlob("admin/certificate/preview", { templateId, fields, certificateId });
  return URL.createObjectURL(blob);
};

// Reached two ways (via navigate state from the Certificates list):
//   - New:  { patientName, patientMobile, userId, template: {_id,name,variables} }
//   - Edit: { certificateId }
// A direct page load/refresh has no state (React Router state doesn't
// survive a reload) — handled below by bouncing back to the list rather
// than rendering a broken half-page.
const IssueCertificate = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { certificateId, template: incomingTemplate, patientName: incomingName, patientMobile: incomingMobile, userId: incomingUserId } = location.state || {};

  const [loading, setLoading] = useState(!!certificateId);
  const [notFound, setNotFound] = useState(false);
  const [template, setTemplate] = useState(incomingTemplate || null);
  const [activeCertificate, setActiveCertificate] = useState(null);
  const [patientName, setPatientName] = useState(incomingName || "");
  const [patientMobile, setPatientMobile] = useState(incomingMobile || "");
  const [userId] = useState(incomingUserId || null);
  const [fieldValues, setFieldValues] = useState({});
  const [busy, setBusy] = useState(false); // false | "save" | "issue"
  const [justIssued, setJustIssued] = useState(false);
  const [overrideBusy, setOverrideBusy] = useState(false);

  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const previewUrlRef = useRef(null); // for revoking on regenerate/unmount

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!certificateId && !incomingTemplate) {
      // Neither flow's state is present — most likely a page refresh.
      return;
    }
    if (certificateId) {
      (async () => {
        try {
          const res = await apiRequest("post", "admin/certificate/detail", { certificateId });
          const cert = res?.data;
          if (!cert) { setNotFound(true); return; }
          setActiveCertificate(cert);
          setPatientName(cert.patientName || "");
          setPatientMobile(cert.patientMobile || "");
          setFieldValues(cert.fields || {});

          // Resolve the template for the field list / preview — it may
          // since have been deleted, in which case we fall back to the
          // cert's own saved field keys so editing still works.
          if (cert.templateId) {
            const tplRes = await apiRequest("get", "admin/certificate/templates");
            const found = (tplRes?.data?.templates || []).find((t) => t._id === cert.templateId || t._id === cert.templateId?._id);
            setTemplate(found || null);
          }
        } catch (err) {
          console.error("Error loading certificate:", err.message);
          setNotFound(true);
        } finally {
          setLoading(false);
        }
      })();
    } else {
      // New certificate — seed obvious variables from the selected patient.
      const seeded = {};
      (incomingTemplate?.variables || []).forEach((key) => {
        const lower = key.toLowerCase();
        if (lower === "patientname" || lower === "name") seeded[key] = incomingName || "";
        else if (["patientmobile", "mobile", "phone", "mobilenumber"].includes(lower)) seeded[key] = incomingMobile || "";
      });
      setFieldValues(seeded);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const editableVariableKeys = template
    ? template.variables
    : activeCertificate
    ? Object.keys(activeCertificate.fields || {})
    : [];
  const isOrphanedTemplate = !template && activeCertificate;
  const isUpdatingExisting = !!activeCertificate && activeCertificate.status === "Draft";
  const isAlreadyIssued = activeCertificate?.status === "Issued";

  const handleFieldChange = (key, value) => setFieldValues((prev) => ({ ...prev, [key]: value }));

  // Creates the draft, or updates it with the current form values. Returns
  // the saved certificate; throws on failure. Shared by Save Draft and Issue
  // (Issue always saves first so what's issued matches what's on screen).
  const saveDraft = async () => {
    if (isUpdatingExisting) {
      const res = await apiRequest("post", `admin/certificate/edit/${activeCertificate._id}`, {
        patientName, fields: fieldValues,
      });
      setActiveCertificate(res?.data);
      return res?.data;
    }
    const res = await apiRequest("post", "admin/certificate/add", {
      patientName, patientMobile, userId,
      templateId: template?._id, fields: fieldValues,
    });
    setActiveCertificate(res?.data);
    return res?.data;
  };

  const handleSaveDraft = async () => {
    if (!patientName.trim()) {
      alert("Enter a patient name first.");
      return;
    }
    setBusy("save");
    try {
      await saveDraft();
    } catch (err) {
      alert("Failed to save certificate: " + (err?.message || "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleGeneratePreview = async () => {
    if (!template && !activeCertificate?.overrideDocxUrl) {
      alert("No template available to preview.");
      return;
    }
    setPreviewLoading(true);
    setPreviewError("");
    try {
      // certificateId takes priority server-side when the cert has a
      // manually-edited override document — see fetchPreviewPdf.
      const url = await fetchPreviewPdf(template?._id, fieldValues, activeCertificate?._id);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = url;
      setPreviewUrl(url);
    } catch (err) {
      setPreviewError(err?.message || "Failed to generate preview.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleIssue = async () => {
    if (!patientName.trim()) {
      alert("Enter a patient name first.");
      return;
    }
    if (!window.confirm("Issue this certificate? Once issued it can't be edited.")) return;

    // Feedback stays on THIS page: a full-screen "Issuing..." overlay while
    // the (slow, server-side) PDF render runs, then a success panel with the
    // PDF links. No auto-opened tab or redirect pulling focus elsewhere.
    setBusy("issue");
    try {
      // Save first (creates the draft if needed) so the issued PDF matches
      // exactly what's in the form.
      const saved = await saveDraft();
      const res = await apiRequest("post", "admin/certificate/issue", { certificateId: saved._id });
      setActiveCertificate(res?.data);
      setJustIssued(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      alert("Failed to issue certificate: " + (err?.message || "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  // --- Manual editing round-trip: download the filled .docx, edit it in
  // Word, upload it back. Preview/Issue then render that file directly. ---

  const handleDownloadEditable = async () => {
    if (!activeCertificate) {
      alert("Save as draft first.");
      return;
    }
    setOverrideBusy(true);
    try {
      const blob = await fetchBlob("admin/certificate/downloadEditable", { certificateId: activeCertificate._id });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeCertificate.certificateNumber}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert("Failed to download editable copy: " + (err?.message || "Please try again."));
    } finally {
      setOverrideBusy(false);
    }
  };

  const handleUploadOverride = async (file) => {
    if (!activeCertificate || !file) return;
    setOverrideBusy(true);
    try {
      const formData = new FormData();
      formData.append("certificateId", activeCertificate._id);
      formData.append("file", file);
      const res = await apiRequest("post", "admin/certificate/uploadOverride", formData, true);
      setActiveCertificate(res?.data);
      setPreviewUrl(null); // stale — force a fresh Preview click to see the edited version
    } catch (err) {
      alert("Failed to upload edited document: " + (err?.message || "Please try again."));
    } finally {
      setOverrideBusy(false);
    }
  };

  const handleDiscardOverride = async () => {
    if (!activeCertificate) return;
    if (!window.confirm("Discard the manually edited document and go back to the template + fields below?")) return;
    setOverrideBusy(true);
    try {
      const res = await apiRequest("post", "admin/certificate/discardOverride", { certificateId: activeCertificate._id });
      setActiveCertificate(res?.data);
      setPreviewUrl(null);
    } catch (err) {
      alert("Failed to discard edited document: " + (err?.message || "Please try again."));
    } finally {
      setOverrideBusy(false);
    }
  };

  if (!certificateId && !incomingTemplate) {
    return (
      <PageShell>
        <div style={{ background: "#fff", borderRadius: "16px", border: "1px solid #e5e7eb", padding: "40px", textAlign: "center" }}>
          <p style={{ color: "#6b7280", marginBottom: "16px" }}>
            This page needs a patient and template to be selected first.
          </p>
          <button onClick={() => navigate("/certificates")} style={primaryBtnStyle}>Back to Certificates</button>
        </div>
      </PageShell>
    );
  }

  if (loading) {
    return (
      <PageShell>
        <p style={{ color: "#9ca3af" }}>Loading...</p>
      </PageShell>
    );
  }

  if (notFound) {
    return (
      <PageShell>
        <div style={{ background: "#fff", borderRadius: "16px", border: "1px solid #e5e7eb", padding: "40px", textAlign: "center" }}>
          <p style={{ color: "#6b7280", marginBottom: "16px" }}>Certificate not found.</p>
          <button onClick={() => navigate("/certificates")} style={primaryBtnStyle}>Back to Certificates</button>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <button onClick={() => navigate("/certificates")} style={backBtnStyle}>
        <ArrowLeft size={16} /> Back to Certificates
      </button>

      {/* Full-screen overlay while issuing — impossible to miss, and blocks
          double-submits during the few-second server-side render. */}
      {busy === "issue" && (
        <div style={overlayStyle}>
          <div style={overlayCardStyle}>
            <Loader2 size={40} className="spin" color="#667eea" />
            <h3 style={{ margin: "16px 0 6px" }}>Issuing certificate...</h3>
            <p style={{ margin: 0, color: "#6b7280", fontSize: "0.9rem" }}>
              Generating the final PDF. This can take a few seconds — please don't close this page.
            </p>
          </div>
        </div>
      )}

      {/* Success panel */}
      {justIssued && activeCertificate?.status === "Issued" && (
        <div style={successPanelStyle}>
          <CheckCircle2 size={36} color="#059669" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: "200px" }}>
            <h3 style={{ margin: "0 0 4px", color: "#065f46" }}>Certificate issued ✓</h3>
            <p style={{ margin: 0, color: "#047857", fontSize: "0.9rem" }}>
              {activeCertificate.certificateNumber} for {activeCertificate.patientName} is ready.
            </p>
          </div>
          {activeCertificate.fileUrl && (
            <>
              <a href={activeCertificate.fileUrl} target="_blank" rel="noreferrer" style={{ ...primaryBtnStyle, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <Eye size={16} /> Open PDF
              </a>
              <a href={toDownloadUrl(activeCertificate.fileUrl, activeCertificate.certificateNumber)} target="_blank" rel="noreferrer" style={{ ...secondaryBtnStyle, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <FileDown size={16} /> Download
              </a>
              <button onClick={() => printPdfUrl(activeCertificate.fileUrl)} style={{ ...secondaryBtnStyle, display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <Printer size={16} /> Print
              </button>
            </>
          )}
          <button onClick={() => navigate("/certificates")} style={secondaryBtnStyle}>Back to Certificates</button>
        </div>
      )}

      {/* Parameters */}
      <div style={{ background: "#fff", borderRadius: "16px", border: "1px solid #e5e7eb", padding: "24px", marginBottom: "24px" }}>
        <h3 style={{ marginTop: 0 }}>
          {activeCertificate ? `Editing ${activeCertificate.certificateNumber}` : `New ${template?.name || "Certificate"}`}
        </h3>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
          <div>
            <label style={labelStyle}>Patient Name</label>
            <input value={patientName} onChange={(e) => setPatientName(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Mobile Number</label>
            <input value={patientMobile} onChange={(e) => setPatientMobile(e.target.value)} style={inputStyle} />
          </div>

          {isOrphanedTemplate && (
            <div style={{ gridColumn: "1 / -1" }}>
              <p style={{ fontSize: "0.85rem", color: "#ca8a04", margin: 0 }}>
                This certificate's original template was deleted — you can still edit its existing fields below, but there's no preview or re-issue available.
              </p>
            </div>
          )}

          {editableVariableKeys.map((key) => (
            <div key={key}>
              <label style={labelStyle}>{humanize(key)}</label>
              <input value={fieldValues[key] || ""} onChange={(e) => handleFieldChange(key, e.target.value)} style={inputStyle} />
            </div>
          ))}
        </div>

        {activeCertificate?.overrideDocxUrl && (
          <div style={{ marginTop: "16px", padding: "12px 16px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px" }}>
            <p style={{ margin: 0, fontSize: "0.85rem", color: "#92400e" }}>
              This certificate uses a manually edited document — the fields above won't change what's issued until you discard it.
            </p>
            <button onClick={handleDiscardOverride} disabled={overrideBusy} style={{ ...secondaryBtnStyle, marginTop: "10px", padding: "6px 14px", fontSize: "0.85rem" }}>
              Discard edited copy
            </button>
          </div>
        )}

        <div style={{ display: "flex", gap: "12px", marginTop: "20px", flexWrap: "wrap" }}>
          <button onClick={handleSaveDraft} disabled={!!busy || isAlreadyIssued} style={btnState(secondaryBtnStyle, !!busy || isAlreadyIssued)}>
            {busy === "save" ? (
              <><Loader2 size={16} className="spin" style={{ marginRight: "6px", verticalAlign: "-3px" }} /> Saving...</>
            ) : isUpdatingExisting ? "Update Draft" : "Save Draft"}
          </button>
          {(template || activeCertificate?.overrideDocxUrl) && (
            <button onClick={handleGeneratePreview} disabled={previewLoading} style={secondaryBtnStyle}>
              {previewLoading ? (
                <><Loader2 size={16} className="spin" style={{ marginRight: "6px", verticalAlign: "-3px" }} /> Generating...</>
              ) : (
                <><Eye size={16} style={{ marginRight: "6px", verticalAlign: "-3px" }} /> Preview</>
              )}
            </button>
          )}
          <button
            onClick={handleIssue}
            disabled={!!busy || isAlreadyIssued || (!template && !activeCertificate?.overrideDocxUrl)}
            style={btnState(primaryBtnStyle, !!busy || isAlreadyIssued || (!template && !activeCertificate?.overrideDocxUrl))}
          >
            {busy === "issue" ? (
              <><Loader2 size={16} className="spin" style={{ marginRight: "6px", verticalAlign: "-3px" }} /> Issuing... (this can take a few seconds)</>
            ) : (
              <><FileDown size={16} style={{ marginRight: "6px", verticalAlign: "-3px" }} />
                {isAlreadyIssued ? "Already Issued" : "Issue Certificate"}</>
            )}
          </button>
        </div>
        <p style={{ fontSize: "0.78rem", color: "#9ca3af", marginTop: "10px", marginBottom: 0 }}>
          Preview and Issue both render straight from your uploaded document — the exact margins, headers/footers and formatting it already has.
        </p>

        {activeCertificate && !isAlreadyIssued && (
          <div style={{ marginTop: "16px", paddingTop: "16px", borderTop: "1px solid #f3f4f6" }}>
            <p style={{ fontSize: "0.85rem", fontWeight: 600, color: "#374151", margin: "0 0 8px" }}>
              Want to edit wording beyond the fields above?
            </p>
            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
              <button onClick={handleDownloadEditable} disabled={overrideBusy} style={secondaryBtnStyle}>
                <FileDown size={16} style={{ marginRight: "6px", verticalAlign: "-3px" }} />
                Download Editable Copy
              </button>
              <label style={{ ...secondaryBtnStyle, display: "inline-flex", alignItems: "center", cursor: overrideBusy ? "not-allowed" : "pointer" }}>
                <Upload size={16} style={{ marginRight: "6px" }} />
                {overrideBusy ? "Working..." : "Upload Edited Version"}
                <input
                  type="file"
                  accept=".docx"
                  disabled={overrideBusy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadOverride(file);
                    e.target.value = "";
                  }}
                  style={{ display: "none" }}
                />
              </label>
            </div>
            <p style={{ fontSize: "0.78rem", color: "#9ca3af", marginTop: "8px", marginBottom: 0 }}>
              Downloads the certificate as a real .docx (fields already filled in). Edit it in Word, then upload it back — Preview and Issue will use your edited version instead of regenerating from the template.
            </p>
          </div>
        )}
      </div>

      {/* True-fidelity preview — the real PDF, not a browser mockup */}
      {previewError && (
        <div style={{ maxWidth: "700px", margin: "0 auto 16px", padding: "12px 16px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", color: "#dc2626", fontSize: "0.85rem" }}>
          {previewError}
        </div>
      )}
      {previewUrl && (
        <div style={{ display: "flex", justifyContent: "center" }}>
          {/* #toolbar=0 hides the browser PDF viewer's toolbar (draw /
              highlight / annotate / rotate / save) — this is a read-only
              preview; the real file is produced by Issue. */}
          <iframe
            title="Certificate preview"
            src={`${previewUrl}#toolbar=0&navpanes=0&view=FitH`}
            style={{ width: "210mm", maxWidth: "100%", height: "297mm", maxHeight: "80vh", border: "1px solid #e5e7eb", borderRadius: "8px", boxShadow: "0 4px 24px rgba(0,0,0,0.1)" }}
          />
        </div>
      )}
      {!previewUrl && template && (
        <p style={{ color: "#9ca3af", textAlign: "center" }}>Click "Preview" above to see the real rendered certificate.</p>
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .spin { animation: spin 0.8s linear infinite; display: inline-block; }
      `}</style>
    </PageShell>
  );
};

const PageShell = ({ children }) => (
  <div style={{ minHeight: "100vh", padding: "30px", margin: "60px 0 0 280px", background: "#f8f9fa", fontFamily: "Inter, sans-serif" }}>
    <div style={{ maxWidth: "900px", margin: "0 auto" }}>{children}</div>
  </div>
);

const labelStyle = { display: "block", fontSize: "0.85rem", fontWeight: 600, marginBottom: "6px" };
const inputStyle = { width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #e5e7eb", boxSizing: "border-box" };
const primaryBtnStyle = { padding: "10px 20px", borderRadius: "10px", border: "none", background: "#667eea", color: "white", fontWeight: 600, cursor: "pointer" };
const secondaryBtnStyle = { padding: "10px 20px", borderRadius: "10px", border: "1px solid #e5e7eb", background: "white", color: "#374151", fontWeight: 600, cursor: "pointer" };
const overlayStyle = {
  position: "fixed", inset: 0, background: "rgba(17,24,39,0.45)", zIndex: 2000,
  display: "flex", alignItems: "center", justifyContent: "center", padding: "20px",
};
const overlayCardStyle = {
  background: "white", borderRadius: "16px", padding: "32px 36px", maxWidth: "380px",
  textAlign: "center", boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
};
const successPanelStyle = {
  display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap",
  background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "16px",
  padding: "20px 24px", marginBottom: "24px",
};

// Disabled buttons look disabled (dimmed, not-allowed cursor) instead of
// silently ignoring the click.
const btnState = (style, disabled) => (disabled ? { ...style, opacity: 0.55, cursor: "not-allowed" } : style);
const backBtnStyle = { display: "inline-flex", alignItems: "center", gap: "8px", padding: "8px 14px", borderRadius: "8px", border: "1px solid #e5e7eb", background: "white", color: "#374151", fontWeight: 600, cursor: "pointer", marginBottom: "20px" };

export default IssueCertificate;
