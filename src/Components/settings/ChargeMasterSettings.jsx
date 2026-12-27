import React, { useState, useEffect } from "react";
import { Table, Button, Modal, Form, Spinner, Badge } from "react-bootstrap";
import { apiRequest } from "../../reusable";

const CATEGORIES = ["Consultation", "Procedure", "Lab", "Room", "Pharmacy", "Other"];

// Moved here from Billing.jsx's "Manage Charges" modal — pricing/catalog
// setup belongs with the rest of this hospital's configuration, not mixed
// into the day-to-day billing page. Billing.jsx still fetches the charge
// list itself (read-only) to populate the Create Bill line-item picker.
const ChargeMasterSettings = () => {
  const [hospitalId, setHospitalId] = useState(null);
  const [charges, setCharges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);

  const emptyForm = { name: "", category: "Consultation", amount: "" };
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    const hospitalCookie = document.cookie
      .split("; ")
      .find((row) => row.startsWith("hospitalId="))
      ?.split("=")[1];
    setHospitalId(hospitalCookie);
    if (hospitalCookie) {
      fetchCharges(hospitalCookie);
    } else {
      setLoading(false);
    }
  }, []);

  const fetchCharges = async (hid) => {
    try {
      setLoading(true);
      const res = await apiRequest("post", "admin/billing/charges/list", { hospitalId: hid });
      setCharges(res?.data?.charges || []);
    } catch (err) {
      console.error("Error fetching charges:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    setFormData(emptyForm);
    setIsEditMode(false);
    setShowModal(true);
  };

  const openEditModal = (charge) => {
    setFormData({ chargeId: charge._id, name: charge.name, category: charge.category, amount: charge.amount });
    setIsEditMode(true);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditMode) {
        await apiRequest("post", `admin/billing/charges/edit/${formData.chargeId}`, {
          name: formData.name, category: formData.category, amount: formData.amount,
        });
      } else {
        await apiRequest("post", "admin/billing/charges/add", { ...formData, hospitalId });
      }
      setShowModal(false);
      fetchCharges(hospitalId);
    } catch (err) {
      alert("Failed to save charge: " + (err.message || "Please try again."));
    }
  };

  const handleDelete = async (charge) => {
    if (!window.confirm(`Remove charge "${charge.name}"?`)) return;
    try {
      await apiRequest("post", `admin/billing/charges/delete/${charge._id}`, {});
      fetchCharges(hospitalId);
    } catch (err) {
      alert("Failed to remove charge: " + (err.message || "Please try again."));
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <h3 style={{ margin: 0 }}>Charges</h3>
        <Button variant="primary" onClick={openAddModal}>
          ➕ Add Charge
        </Button>
      </div>

      <div style={{ background: "#fff", borderRadius: "16px", overflow: "hidden", border: "1px solid #f3f4f6", boxShadow: "0 2px 8px rgba(0,0,0,0.05)" }}>
        {loading ? (
          <div style={{ textAlign: "center", padding: "60px" }}>
            <Spinner animation="border" />
          </div>
        ) : (
          <Table striped bordered hover className="mb-0 qs-table">
            <thead style={{ background: "#f8fafc" }}>
              <tr>
                <th>Name</th>
                <th>Category</th>
                <th>Amount</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {charges.length ? (
                charges.map((charge) => (
                  <tr key={charge._id}>
                    <td>{charge.name}</td>
                    <td><Badge bg="secondary">{charge.category}</Badge></td>
                    <td>₹{charge.amount}</td>
                    <td>
                      <Button size="sm" variant="warning" onClick={() => openEditModal(charge)} style={{ marginRight: "8px" }}>
                        ✏️ Edit
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => handleDelete(charge)}>
                        🗑 Remove
                      </Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" style={{ textAlign: "center", padding: "40px" }}>
                    No charges added yet
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
        )}
      </div>

      <Modal show={showModal} onHide={() => setShowModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>{isEditMode ? "Edit Charge" : "Add Charge"}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form onSubmit={handleSubmit}>
            <Form.Control
              name="name"
              type="text"
              placeholder="Charge name (e.g. Consultation Fee)"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />

            <Form.Select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              className="mt-3"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </Form.Select>

            <Form.Control
              type="number"
              min="0"
              placeholder="Amount"
              value={formData.amount}
              onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
              required
              className="mt-3"
            />

            <Button type="submit" variant="primary" style={{ width: "100%", marginTop: "20px" }}>
              {isEditMode ? "Update Charge" : "Add Charge"}
            </Button>
          </Form>
        </Modal.Body>
      </Modal>
    </div>
  );
};

export default ChargeMasterSettings;
