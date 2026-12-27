import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button, Card, Form, Modal, Spinner } from "react-bootstrap";
import { ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { apiRequest } from "../reusable";
import toast from "../toast";

const MAX_BYTES = 5 * 1024 * 1024;

// Superadmin: banners shown in the patient app's home carousel.
// Backed by admin/bannerView, admin/bannerSave and admin/bannerDelete.
const Banners = () => {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // null = closed, {} = new, banner = edit
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest("POST", "admin/bannerView", {});
      setBanners(res.data || []);
    } catch (err) {
      toast.error(err.message || "Could not load banners");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const confirmDelete = async () => {
    setDeleteBusy(true);
    try {
      await apiRequest("POST", "admin/bannerDelete", { bannerId: deleting._id });
      toast.success("Banner deleted");
      setDeleting(null);
      load();
    } catch (err) {
      toast.error(err.message || "Failed to delete banner");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", padding: "30px", margin: "60px 0 0 280px", background: "#f8f9fa" }}>
      <div style={{ maxWidth: "1400px", margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
          <h1>Banners</h1>
          <Button variant="primary" onClick={() => setEditing({})} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Plus size={18} /> Add Banner
          </Button>
        </div>
        <p style={{ color: "#64748b", marginBottom: "24px" }}>
          Images shown in the banner carousel on the patient app's home screen.
        </p>

        {loading && !banners.length ? (
          <div style={{ textAlign: "center", padding: "60px" }}><Spinner animation="border" /></div>
        ) : !banners.length ? (
          <Card style={{ borderRadius: 20, border: 0, boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
            <Card.Body style={{ textAlign: "center", padding: "60px 20px", color: "#64748b" }}>
              <ImagePlus size={36} style={{ marginBottom: 12 }} />
              <h5 style={{ color: "#0f172a" }}>No banners yet</h5>
              <p>Add one and it appears in the patient app.</p>
              <Button variant="primary" onClick={() => setEditing({})}>Add Banner</Button>
            </Card.Body>
          </Card>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
              gap: 20,
              opacity: loading ? 0.6 : 1,
              transition: "opacity .2s",
            }}
          >
            {banners.map((b) => (
              <Card key={b._id} style={{ borderRadius: 16, border: 0, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
                <div style={{ aspectRatio: "2 / 1", background: "#e2e8f0" }}>
                  {b.image && (
                    <img src={b.image} alt={b.title || "Banner"} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  )}
                </div>
                <Card.Body style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {b.title || <span style={{ color: "#94a3b8", fontWeight: 400 }}>Untitled</span>}
                    </div>
                    <div style={{ fontSize: 12, color: "#64748b" }}>
                      Added {b.create ? new Date(b.create).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"}
                    </div>
                  </div>
                  <Button size="sm" variant="outline-secondary" title="Edit banner" onClick={() => setEditing(b)}>
                    <Pencil size={15} />
                  </Button>
                  <Button size="sm" variant="outline-danger" title="Delete banner" onClick={() => setDeleting(b)}>
                    <Trash2 size={15} />
                  </Button>
                </Card.Body>
              </Card>
            ))}
          </div>
        )}
      </div>

      {editing && (
        <BannerFormModal banner={editing._id ? editing : null} onClose={() => setEditing(null)} onSaved={load} />
      )}

      <Modal show={Boolean(deleting)} onHide={() => !deleteBusy && setDeleting(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Delete banner?</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          "{deleting?.title || "Untitled"}" will be removed from the patient app.
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setDeleting(null)} disabled={deleteBusy}>Cancel</Button>
          <Button variant="danger" onClick={confirmDelete} disabled={deleteBusy}>
            {deleteBusy ? <Spinner animation="border" size="sm" /> : "Delete"}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

const BannerFormModal = ({ banner, onClose, onSaved }) => {
  const isEdit = Boolean(banner);
  const fileRef = useRef(null);
  const [title, setTitle] = useState(banner?.title || "");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(banner?.image || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => () => { if (preview.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (f) => {
    if (!f) return;
    if (!/^image\/(png|jpe?g)$/.test(f.type)) { setError("Use a JPG or PNG image."); return; }
    if (f.size > MAX_BYTES) { setError("Image must be under 5 MB."); return; }
    setError("");
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!isEdit && !file) { setError("Choose a banner image."); return; }
    setSaving(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("title", title.trim());
      if (isEdit) fd.append("bannerId", banner._id);
      if (file) fd.append("images", file);
      await apiRequest("POST", "admin/bannerSave", fd, true);
      toast.success(isEdit ? "Banner updated" : "Banner added");
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err.message || "Failed to save banner");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal show onHide={() => !saving && onClose()} centered size="lg">
      <Modal.Header closeButton>
        <Modal.Title>{isEdit ? "Edit Banner" : "Add Banner"}</Modal.Title>
      </Modal.Header>
      <Form onSubmit={submit} noValidate>
        <Modal.Body>
          {error && <div className="alert alert-danger py-2">{error}</div>}

          <div
            role="button"
            tabIndex={0}
            onClick={() => fileRef.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
            style={{
              position: "relative",
              aspectRatio: "2 / 1",
              border: "2px dashed #cbd5e1",
              borderRadius: 12,
              background: "#f8fafc",
              overflow: "hidden",
              cursor: "pointer",
            }}
          >
            {preview ? (
              <>
                <img src={preview} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <span style={{ position: "absolute", right: 10, bottom: 10, background: "rgba(0,0,0,.6)", color: "#fff", fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 6 }}>
                  Click to change
                </span>
              </>
            ) : (
              <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, color: "#64748b" }}>
                <ImagePlus size={30} />
                <div style={{ fontWeight: 600, color: "#0f172a" }}>Choose banner image</div>
                <div style={{ fontSize: 12 }}>JPG or PNG, up to 5 MB · about 2:1 (e.g. 1200 × 600)</div>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg"
              hidden
              onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }}
            />
          </div>

          <Form.Group className="mt-3">
            <Form.Label>Title <span style={{ color: "#94a3b8" }}>(optional)</span></Form.Label>
            <Form.Control
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder="e.g. Free health check-up camp"
            />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={saving}>
            {saving ? <Spinner animation="border" size="sm" /> : isEdit ? "Save Changes" : "Add Banner"}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default Banners;
