import React, { useState, useEffect } from "react";
import { Table, Button, Modal, Form, Spinner, Badge } from "react-bootstrap";
import { apiRequest } from "../../reusable";

// A doctor's department id — specializationId comes back populated ({ _id, name }).
const doctorDeptId = (doc) => String(doc?.specializationId?._id || doc?.specializationId || "");

// Moved here from its own top-level page (Components/Departments.jsx) —
// same logic/endpoints, just without the standalone page's own margin/
// padding shell, since this now renders inside the Settings content area.
const DepartmentSettings = () => {
  const [hospitalId, setHospitalId] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [activeDepartment, setActiveDepartment] = useState(null);
  const [selectedDoctorIds, setSelectedDoctorIds] = useState([]);

  const [formData, setFormData] = useState({ name: "", description: "" });

  useEffect(() => {
    const hospitalCookie = document.cookie
      .split("; ")
      .find((row) => row.startsWith("hospitalId="))
      ?.split("=")[1];
    setHospitalId(hospitalCookie);
    if (hospitalCookie) {
      fetchDepartments(hospitalCookie);
      fetchDoctors(hospitalCookie);
    }
  }, []);

  const fetchDepartments = async (hid) => {
    try {
      setLoading(true);
      const res = await apiRequest("post", "admin/department/list", { hospitalId: hid });
      setDepartments(res?.data?.departments || []);
    } catch (err) {
      console.error("Error fetching departments:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchDoctors = async (hid) => {
    try {
      // limit 0 = every doctor (the API defaults to the first 10 only).
      const res = await apiRequest("post", "admin/getdoctors", { hospitalId: hid, limit: 0 });
      setDoctors(res?.data?.doctors || []);
    } catch (err) {
      console.error("Error fetching doctors:", err.message);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const openAddModal = () => {
    setFormData({ name: "", description: "" });
    setIsEditMode(false);
    setShowModal(true);
  };

  const openEditModal = (dept) => {
    setFormData({ name: dept.name, description: dept.description || "" });
    setActiveDepartment(dept);
    setIsEditMode(true);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditMode) {
        await apiRequest("post", `admin/editSpecialization/${activeDepartment._id}`, formData);
      } else {
        await apiRequest("post", "admin/addSpecialization", { ...formData, hospitalId });
      }
      setShowModal(false);
      fetchDepartments(hospitalId);
    } catch (err) {
      alert("Failed to save department: " + (err.message || "Please try again."));
    }
  };

  const handleDelete = async (dept) => {
    if (!window.confirm(`Delete department "${dept.name}"?`)) return;
    try {
      await apiRequest("post", `admin/deleteSpecialization/${dept._id}`, {});
      fetchDepartments(hospitalId);
    } catch (err) {
      alert("Failed to delete: " + (err.message || "Please try again."));
    }
  };

  // Doctors already in the department open ticked; the ticked list is saved
  // as the department's exact list (unticking removes a doctor from it).
  const openAssignModal = (dept) => {
    setActiveDepartment(dept);
    setSelectedDoctorIds(doctors.filter((d) => doctorDeptId(d) === dept._id).map((d) => d._id));
    setShowAssignModal(true);
  };

  const toggleDoctorSelection = (doctorId) => {
    setSelectedDoctorIds((prev) =>
      prev.includes(doctorId) ? prev.filter((id) => id !== doctorId) : [...prev, doctorId]
    );
  };

  const handleAssignDoctors = async () => {
    const before = doctors.filter((d) => doctorDeptId(d) === activeDepartment._id).map((d) => d._id);
    const removed = before.filter((id) => !selectedDoctorIds.includes(id)).length;
    if (removed > 0 && !window.confirm(`Remove ${removed} doctor(s) from "${activeDepartment.name}"?`)) return;
    try {
      await apiRequest("post", "admin/department/assignDoctors", {
        departmentId: activeDepartment._id,
        doctorIds: selectedDoctorIds,
        replace: true,
      });
      alert("Department doctors updated!");
      setShowAssignModal(false);
      fetchDepartments(hospitalId);
      fetchDoctors(hospitalId);
    } catch (err) {
      alert("Failed to assign doctors: " + (err.message || "Please try again."));
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <h3 style={{ margin: 0 }}>Departments</h3>
        <Button variant="primary" onClick={openAddModal}>
          ➕ Add Department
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
                <th>Description</th>
                <th>Head Doctor</th>
                <th>Doctors</th>
                <th>Scope</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {departments.length ? (
                departments.map((dept) => (
                  <tr key={dept._id}>
                    <td>{dept.name}</td>
                    <td>{dept.description || "—"}</td>
                    <td>{dept.headDoctorId?.name || "—"}</td>
                    <td>
                      {(() => {
                        const assigned = doctors.filter((d) => doctorDeptId(d) === dept._id);
                        if (!assigned.length) return <span style={{ color: "#9ca3af" }}>None</span>;
                        return (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                            {assigned.map((d) => (
                              <Badge key={d._id} bg="light" text="dark" style={{ border: "1px solid #e5e7eb", fontWeight: 500 }}>
                                {d.name}
                              </Badge>
                            ))}
                          </div>
                        );
                      })()}
                    </td>
                    <td>
                      {dept.hospitalId ? (
                        <Badge bg="info">This hospital</Badge>
                      ) : (
                        <Badge bg="secondary">Global</Badge>
                      )}
                    </td>
                    <td>
                      <Button size="sm" variant="success" onClick={() => openAssignModal(dept)} style={{ marginRight: "8px" }}>
                        👤 Assign Doctors
                      </Button>
                      {dept.hospitalId && (
                        <>
                          <Button size="sm" variant="warning" onClick={() => openEditModal(dept)} style={{ marginRight: "8px" }}>
                            ✏️ Edit
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => handleDelete(dept)}>
                            🗑 Delete
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: "center", padding: "40px" }}>
                    No departments found
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal show={showModal} onHide={() => setShowModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>{isEditMode ? "Edit Department" : "Add Department"}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form onSubmit={handleSubmit}>
            <Form.Control
              name="name"
              type="text"
              placeholder="Department name"
              value={formData.name}
              onChange={handleChange}
              required
            />
            <Form.Control
              name="description"
              as="textarea"
              placeholder="Description (optional)"
              value={formData.description}
              onChange={handleChange}
              className="mt-3"
            />
            <Button type="submit" variant="primary" style={{ width: "100%", marginTop: "20px" }}>
              {isEditMode ? "Update Department" : "Add Department"}
            </Button>
          </Form>
        </Modal.Body>
      </Modal>

      {/* Assign Doctors Modal */}
      <Modal show={showAssignModal} onHide={() => setShowAssignModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Assign Doctors — {activeDepartment?.name}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {doctors.length === 0 ? (
            <p>No doctors available. Add a doctor first.</p>
          ) : (
            <>
              <p style={{ fontSize: "0.85rem", color: "#6b7280", marginBottom: "12px" }}>
                Ticked doctors belong to this department. Untick to remove a doctor.
              </p>
              {doctors.map((doc) => {
                const otherDept = doctorDeptId(doc) && doctorDeptId(doc) !== activeDepartment?._id
                  ? doc.specializationId?.name || "another department"
                  : null;
                return (
                  <Form.Check
                    key={doc._id}
                    id={`assign-${doc._id}`}
                    type="checkbox"
                    label={
                      <span>
                        {doc.name} <span style={{ color: "#9ca3af" }}>({doc.email})</span>
                        {otherDept && selectedDoctorIds.includes(doc._id) && (
                          <span style={{ color: "#d97706", fontSize: "0.8rem" }}> — will move from {otherDept}</span>
                        )}
                        {otherDept && !selectedDoctorIds.includes(doc._id) && (
                          <span style={{ color: "#9ca3af", fontSize: "0.8rem" }}> — currently in {otherDept}</span>
                        )}
                      </span>
                    }
                    checked={selectedDoctorIds.includes(doc._id)}
                    onChange={() => toggleDoctorSelection(doc._id)}
                    style={{ marginBottom: "6px" }}
                  />
                );
              })}
            </>
          )}
          <Button variant="primary" style={{ width: "100%", marginTop: "20px" }} onClick={handleAssignDoctors}>
            Save Doctors ({selectedDoctorIds.length} selected)
          </Button>
        </Modal.Body>
      </Modal>
    </div>
  );
};

export default DepartmentSettings;
