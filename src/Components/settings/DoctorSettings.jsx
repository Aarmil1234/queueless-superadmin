import React, { useState, useEffect } from "react";
import { Table, Button, Modal, Form, Spinner, Badge } from "react-bootstrap";
import { apiRequest } from "../../reusable";
import WorkingHoursEditor, { DEFAULT_WORKING_HOURS } from "./WorkingHoursEditor";
import DoctorLeaveManager from "./DoctorLeaveManager";

// Hospital-scoped doctor management, so a hospital no longer needs the
// superadmin's cross-hospital "Add Doctor" tool (/add-doctor, still used by
// superadmin as-is) just to add its own staff. Modeled on
// DepartmentSettings.jsx's scoping pattern, not AddDoctor.jsx's — hospital
// is fixed to the cookie, never a user-chosen dropdown.
const DoctorSettings = () => {
  const [hospitalId, setHospitalId] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [filteredDoctors, setFilteredDoctors] = useState([]);
  const [departmentFilterId, setDepartmentFilterId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [leaveDoctor, setLeaveDoctor] = useState(null); // doctor whose leave calendar is open

  const emptyForm = {
    name: "",
    email: "",
    mobileNumber: "",
    specializationId: "",
    degree: "",
    address: "",
    appointmentCharge: "",
    experience: "",
    age: "",
    gender: "",
    // How many minutes one appointment takes — this is what determines how
    // many patients the doctor can see per hour (e.g. 10 min => 6/hour).
    averageAppointmentTime: 15,
    workingHours: DEFAULT_WORKING_HOURS,
  };
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    const hospitalCookie = document.cookie
      .split("; ")
      .find((row) => row.startsWith("hospitalId="))
      ?.split("=")[1];
    setHospitalId(hospitalCookie);
    if (hospitalCookie) {
      fetchDepartments(hospitalCookie);
      fetchDoctors(hospitalCookie);
    } else {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    applyFilters(doctors, departmentFilterId, searchQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctors, departmentFilterId, searchQuery]);

  const applyFilters = (list, deptId, query) => {
    let result = list;
    if (deptId) {
      result = result.filter((doc) => (doc.specializationId?._id || doc.specializationId) === deptId);
    }
    if (query) {
      const q = query.toLowerCase();
      result = result.filter((doc) => Object.values(doc).join(" ").toLowerCase().includes(q));
    }
    setFilteredDoctors(result);
  };

  const fetchDepartments = async (hid) => {
    try {
      // This hospital's own departments + global ones only — never the
      // unscoped admin/getAllSpecializations AddDoctor.jsx uses, which
      // would offer every other hospital's departments too.
      const res = await apiRequest("post", "admin/department/list", { hospitalId: hid });
      setDepartments(res?.data?.departments || []);
    } catch (err) {
      console.error("Error fetching departments:", err.message);
    }
  };

  const fetchDoctors = async (hid) => {
    try {
      setLoading(true);
      const res = await apiRequest("post", "admin/getdoctors", { hospitalId: hid });
      setDoctors(res?.data?.doctors || []);
    } catch (err) {
      console.error("Error fetching doctors:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const openAddModal = () => {
    setFormData(emptyForm);
    setIsEditMode(false);
    setShowModal(true);
  };

  const openEditModal = (doctor) => {
    setFormData({
      doctorId: doctor._id,
      name: doctor.name || "",
      email: doctor.email || "",
      mobileNumber: doctor.mobileNumber || "",
      specializationId: doctor.specializationId?._id || doctor.specializationId || "",
      degree: doctor.degree || "",
      address: doctor.address || "",
      appointmentCharge: doctor.appointmentCharge || "",
      experience: doctor.experience || "",
      age: doctor.age || "",
      gender: doctor.gender || "",
      averageAppointmentTime: doctor.averageAppointmentTime || 15,
      workingHours: doctor.workingHours || DEFAULT_WORKING_HOURS,
    });
    setIsEditMode(true);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const endpoint = isEditMode ? "admin/updatedoctor" : "admin/adddoctor";
      // hospitalId is never taken from the form — it's always this
      // hospital's own cookie value, same guarantee the backend already
      // enforces server-side via withHospitalScope.
      const payload = { ...formData, hospitalId };
      await apiRequest("post", endpoint, payload);
      setShowModal(false);
      fetchDoctors(hospitalId);
    } catch (err) {
      alert("Failed to save doctor: " + (err.message || "Please try again."));
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "12px" }}>
        <h3 style={{ margin: 0 }}>Doctors</h3>
        <Button variant="primary" onClick={openAddModal}>
          ➕ Add Doctor
        </Button>
      </div>

      <div style={{ display: "flex", gap: "12px", marginBottom: "15px", flexWrap: "wrap" }}>
        <Form.Select
          style={{ maxWidth: "260px" }}
          value={departmentFilterId}
          onChange={(e) => setDepartmentFilterId(e.target.value)}
        >
          <option value="">All Departments</option>
          {departments.map((dept) => (
            <option key={dept._id} value={dept._id}>
              {dept.name}
            </option>
          ))}
        </Form.Select>
        <input
          type="text"
          placeholder="🔍 Search doctors..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{ padding: "6px 16px", borderRadius: "10px", border: "1px solid #ddd", flex: 1, minWidth: "200px" }}
        />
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
                <th>Email</th>
                <th>Mobile</th>
                <th>Department</th>
                <th>Degree</th>
                <th>Charge</th>
                <th>Duration</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredDoctors.length ? (
                filteredDoctors.map((doc) => (
                  <tr key={doc._id}>
                    <td>{doc.name}</td>
                    <td>{doc.email}</td>
                    <td>{doc.mobileNumber}</td>
                    <td>
                      {doc.specializationId?.name ? (
                        <Badge bg="info">{doc.specializationId.name}</Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{doc.degree || "—"}</td>
                    <td>{doc.appointmentCharge || "—"}</td>
                    <td>{doc.averageAppointmentTime || 15} min</td>
                    <td>
                      <Button size="sm" variant="warning" onClick={() => openEditModal(doc)} style={{ marginRight: "8px" }}>
                        ✏️ Edit
                      </Button>
                      <Button size="sm" variant="outline-secondary" onClick={() => setLeaveDoctor(doc)}>
                        🗓 Leave
                      </Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" style={{ textAlign: "center", padding: "40px" }}>
                    No doctors found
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
          <Modal.Title>{isEditMode ? "Edit Doctor" : "Add Doctor"}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form onSubmit={handleSubmit}>
            <Form.Control
              name="name"
              type="text"
              placeholder="Name"
              value={formData.name}
              onChange={handleChange}
              required
            />

            <Form.Control
              name="email"
              type="email"
              placeholder="Email"
              value={formData.email}
              onChange={handleChange}
              required
              className="mt-3"
            />

            <Form.Control
              name="mobileNumber"
              type="text"
              placeholder="Mobile Number"
              value={formData.mobileNumber}
              onChange={handleChange}
              required
              className="mt-3"
            />

            <Form.Select
              name="specializationId"
              value={formData.specializationId}
              onChange={handleChange}
              className="mt-3"
            >
              <option value="">Select Department (optional)</option>
              {departments.map((dept) => (
                <option key={dept._id} value={dept._id}>
                  {dept.name}
                </option>
              ))}
            </Form.Select>

            <Form.Control
              name="degree"
              type="text"
              placeholder="Degree (e.g. MBBS, MD)"
              value={formData.degree}
              onChange={handleChange}
              className="mt-3"
            />

            <Form.Control
              name="address"
              type="text"
              placeholder="Address"
              value={formData.address}
              onChange={handleChange}
              required
              className="mt-3"
            />

            <Form.Control
              name="appointmentCharge"
              type="number"
              placeholder="Appointment Charge"
              value={formData.appointmentCharge}
              onChange={handleChange}
              required
              className="mt-3"
            />

            <Form.Control
              name="experience"
              type="number"
              placeholder="Experience (years)"
              value={formData.experience}
              onChange={handleChange}
              required
              className="mt-3"
            />

            <Form.Group className="mt-3">
              <Form.Label style={{ fontSize: "0.85rem", marginBottom: "2px" }}>
                Appointment duration (minutes) — the length of each of this doctor's booking slots
              </Form.Label>
              <Form.Control
                name="averageAppointmentTime"
                type="number"
                min="5"
                max="120"
                placeholder="e.g. 15"
                value={formData.averageAppointmentTime}
                onChange={handleChange}
                required
              />
            </Form.Group>

            <Form.Control
              name="age"
              type="number"
              placeholder="Age"
              value={formData.age}
              onChange={handleChange}
              required
              className="mt-3"
            />

            <Form.Select
              name="gender"
              value={formData.gender}
              onChange={handleChange}
              required
              className="mt-3"
            >
              <option value="">Select Gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </Form.Select>

            <hr className="mt-4" />
            <h6>Weekly Availability</h6>
            <WorkingHoursEditor
              value={formData.workingHours}
              onChange={(workingHours) => setFormData((prev) => ({ ...prev, workingHours }))}
            />

            <Button type="submit" variant="primary" style={{ width: "100%", marginTop: "20px" }}>
              {isEditMode ? "Update Doctor" : "Add Doctor"}
            </Button>
          </Form>
        </Modal.Body>
      </Modal>

      {/* Doctor leave/holiday calendar */}
      <Modal show={!!leaveDoctor} onHide={() => setLeaveDoctor(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title>Leave Calendar — {leaveDoctor?.name}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {leaveDoctor && <DoctorLeaveManager doctorId={leaveDoctor._id} />}
        </Modal.Body>
      </Modal>
    </div>
  );
};

export default DoctorSettings;
