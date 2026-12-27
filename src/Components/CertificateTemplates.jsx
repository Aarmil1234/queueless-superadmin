import React, { useState, useEffect } from "react";
import { FileStack, Plus, Pencil, Trash2, Upload, X, FileText } from "lucide-react";
import { apiRequest } from "../reusable";

const CertificateTemplates = () => {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null); // null = creating
  const [name, setName] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchTemplates();
  }, []);

  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const res = await apiRequest("get", "admin/certificate/templates");
      setTemplates(res?.data?.templates || []);
    } catch (err) {
      console.error("Error fetching certificate templates:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingTemplate(null);
    setName("");
    setFile(null);
    setError("");
    setShowModal(true);
  };

  const openEditModal = (tpl) => {
    setEditingTemplate(tpl);
    setName(tpl.name);
    setFile(null);
    setError("");
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError("Template name is required.");
      return;
    }
    if (!editingTemplate && !file) {
      setError("Choose a .docx file.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("name", name);
      if (file) formData.append("file", file);

      if (editingTemplate) {
        await apiRequest("post", `admin/certificate/template/edit/${editingTemplate._id}`, formData, true);
      } else {
        await apiRequest("post", "admin/certificate/template/add", formData, true);
      }
      setShowModal(false);
      fetchTemplates();
    } catch (err) {
      setError(err?.message || "Failed to save template. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (tpl) => {
    if (!window.confirm(`Delete the "${tpl.name}" template? Certificates already issued from it are not affected.`)) {
      return;
    }
    try {
      await apiRequest("post", `admin/certificate/template/delete/${tpl._id}`);
      fetchTemplates();
    } catch (err) {
      alert("Failed to delete template: " + (err?.message || "Please try again."));
    }
  };

  return (
    <div style={{
      background: "white",
      padding: "32px",
      borderRadius: "16px",
      boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)",
      border: "1px solid #f3f4f6",
    }}>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: "20px", paddingBottom: "20px", borderBottom: "2px solid #f3f4f6",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{
            width: "48px", height: "48px", borderRadius: "12px",
            background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <FileStack size={24} style={{ color: "white" }} />
          </div>
          <div>
            <h3 style={{ fontSize: "1.2rem", fontWeight: "700", color: "#1f2937", margin: 0 }}>Certificate Templates</h3>
            <p style={{ fontSize: "0.85rem", color: "#6b7280", margin: 0 }}>
              Upload a .docx and mark fillable spots with <code>{"{{likeThis}}"}</code> — your document's own formatting, margins and headers/footers are used exactly as-is.
            </p>
          </div>
        </div>
        <button
          onClick={openAddModal}
          style={{
            display: "flex", alignItems: "center", gap: "8px", padding: "10px 18px",
            background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", color: "white",
            border: "none", borderRadius: "10px", fontWeight: "600", cursor: "pointer", fontSize: "0.9rem",
          }}
        >
          <Plus size={18} /> Add Template
        </button>
      </div>

      {loading ? (
        <p style={{ color: "#9ca3af" }}>Loading templates...</p>
      ) : templates.length === 0 ? (
        <p style={{ color: "#9ca3af", textAlign: "center", padding: "24px 0" }}>
          No certificate templates yet. Click "Add Template" to upload your first one.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {templates.map((tpl) => (
            <div key={tpl._id} style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "14px 18px", border: "1px solid #e5e7eb", borderRadius: "12px",
            }}>
              <div>
                <p style={{ margin: 0, fontWeight: "600", color: "#1f2937" }}>{tpl.name}</p>
                <p style={{ margin: 0, fontSize: "0.8rem", color: "#6b7280" }}>
                  {tpl.variables?.length
                    ? `Variables: ${tpl.variables.join(", ")}`
                    : "No variables detected"}
                </p>
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <a href={tpl.docxUrl} target="_blank" rel="noreferrer" style={iconBtnStyle} title="View uploaded document">
                  <FileText size={16} />
                </a>
                <button onClick={() => openEditModal(tpl)} style={iconBtnStyle} title="Edit">
                  <Pencil size={16} />
                </button>
                <button onClick={() => handleDelete(tpl)} style={{ ...iconBtnStyle, color: "#ef4444" }} title="Delete">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div style={overlayStyle} onClick={() => !busy && setShowModal(false)}>
          <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "700" }}>
                {editingTemplate ? "Edit Template" : "Add Template"}
              </h3>
              <button onClick={() => setShowModal(false)} style={{ background: "none", border: "none", cursor: "pointer" }}>
                <X size={20} />
              </button>
            </div>

            {error && (
              <div style={{
                marginBottom: "16px", padding: "12px 16px", background: "#fef2f2",
                border: "1px solid #fecaca", borderRadius: "8px", color: "#dc2626", fontSize: "0.85rem",
              }}>
                {error}
              </div>
            )}

            <label style={labelStyle}>Template Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} placeholder="e.g. Medical Certificate" />

            <label style={labelStyle}>
              {editingTemplate ? "Replace .docx (optional)" : ".docx file"}
            </label>
            <label style={uploadBtnStyle}>
              <Upload size={16} /> {file ? file.name : "Choose .docx file"}
              <input
                type="file"
                accept=".docx"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                style={{ display: "none" }}
              />
            </label>
            {editingTemplate && !file && (
              <p style={{ fontSize: "0.78rem", color: "#9ca3af", marginTop: "6px" }}>
                Leave empty to keep the current document (<a href={editingTemplate.docxUrl} target="_blank" rel="noreferrer">view it</a>) and only change the name.
              </p>
            )}
            <p style={{ fontSize: "0.78rem", color: "#9ca3af", marginTop: "6px", marginBottom: "20px" }}>
              The document is stored and used exactly as uploaded — margins, headers/footers and fonts included.
              Type <code>{"{{variableName}}"}</code> anywhere in the document (in Word) to mark a fillable spot; variables are detected automatically on save.
            </p>

            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
              <button onClick={() => setShowModal(false)} style={secondaryBtnStyle} disabled={busy}>Cancel</button>
              <button onClick={handleSave} style={primaryBtnStyle} disabled={busy}>
                {busy ? "Saving..." : "Save Template"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const labelStyle = { display: "block", fontSize: "0.85rem", fontWeight: "600", color: "#374151", marginTop: "14px", marginBottom: "6px" };
const inputStyle = { width: "100%", padding: "12px 14px", border: "2px solid #e5e7eb", borderRadius: "10px", fontSize: "0.95rem", boxSizing: "border-box", fontFamily: "Inter, sans-serif" };
const primaryBtnStyle = { padding: "10px 20px", borderRadius: "10px", border: "none", background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", color: "white", fontWeight: "600", cursor: "pointer" };
const secondaryBtnStyle = { padding: "10px 20px", borderRadius: "10px", border: "1px solid #e5e7eb", background: "white", color: "#374151", fontWeight: "600", cursor: "pointer" };
const iconBtnStyle = { width: "34px", height: "34px", borderRadius: "8px", border: "1px solid #e5e7eb", background: "white", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "#374151", textDecoration: "none" };
const uploadBtnStyle = { display: "inline-flex", alignItems: "center", gap: "8px", padding: "10px 16px", border: "2px dashed #c7d2fe", borderRadius: "10px", background: "#f5f7ff", color: "#4f46e5", fontWeight: "600", fontSize: "0.88rem", cursor: "pointer" };
const overlayStyle = { position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000 };
const modalStyle = { background: "white", borderRadius: "16px", padding: "28px", width: "min(560px, 92vw)", maxHeight: "90vh", overflowY: "auto" };

export default CertificateTemplates;
