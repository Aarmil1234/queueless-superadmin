import React, { useState, useEffect } from "react";
import { Button, Form, Table, Badge, Spinner } from "react-bootstrap";
import { Trash2 } from "lucide-react";
import moment from "moment";
import { apiRequest } from "../../reusable";

// Date-specific overrides on top of a doctor's recurring weekly schedule —
// a full-day holiday, or altered (custom) hours just for that one date.
// Opened per-doctor from DoctorSettings.jsx.
const DoctorLeaveManager = ({ doctorId }) => {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState("");
  const [type, setType] = useState("full");
  const [customStart, setCustomStart] = useState("09:00");
  const [customEnd, setCustomEnd] = useState("13:00");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const res = await apiRequest("post", "admin/doctor/leave/list", { doctorId });
      setLeaves(res?.data || []);
    } catch (err) {
      console.error("Error fetching doctor leaves:", err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (doctorId) fetchLeaves();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!date) {
      alert("Pick a date first.");
      return;
    }
    try {
      setSaving(true);
      const payload = {
        doctorId,
        date,
        type,
        shifts: type === "custom" ? [{ start: customStart, end: customEnd }] : [],
        reason,
      };
      const res = await apiRequest("post", "admin/doctor/leave/add", payload);
      const cancelledCount = res?.data?.cancelledAppointments || 0;
      if (cancelledCount > 0) {
        alert(`${cancelledCount} existing appointment(s) on this date were cancelled and the patient(s) notified.`);
      }
      setDate("");
      setReason("");
      fetchLeaves();
    } catch (err) {
      alert("Failed to add leave: " + (err.message || "Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (leaveId) => {
    if (!window.confirm("Remove this leave entry? The doctor's normal weekly schedule will apply again for this date.")) return;
    try {
      await apiRequest("post", `admin/doctor/leave/delete/${leaveId}`, {});
      fetchLeaves();
    } catch (err) {
      alert("Failed to remove leave: " + (err.message || "Please try again."));
    }
  };

  return (
    <div>
      <Form onSubmit={handleAdd} style={{ display: "flex", gap: "10px", alignItems: "flex-end", flexWrap: "wrap", marginBottom: "16px" }}>
        <Form.Group>
          <Form.Label style={{ fontSize: "0.8rem" }}>Date</Form.Label>
          <Form.Control type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Form.Group>
        <Form.Group>
          <Form.Label style={{ fontSize: "0.8rem" }}>Type</Form.Label>
          <Form.Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="full">Full day off</option>
            <option value="custom">Custom hours (e.g. half day)</option>
          </Form.Select>
        </Form.Group>
        {type === "custom" && (
          <>
            <Form.Group>
              <Form.Label style={{ fontSize: "0.8rem" }}>From</Form.Label>
              <Form.Control type="time" value={customStart} onChange={(e) => setCustomStart(e.target.value)} />
            </Form.Group>
            <Form.Group>
              <Form.Label style={{ fontSize: "0.8rem" }}>To</Form.Label>
              <Form.Control type="time" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} />
            </Form.Group>
          </>
        )}
        <Form.Group style={{ flex: 1, minWidth: "180px" }}>
          <Form.Label style={{ fontSize: "0.8rem" }}>Reason (optional)</Form.Label>
          <Form.Control type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Personal leave" />
        </Form.Group>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving..." : "Add Leave"}
        </Button>
      </Form>

      {loading ? (
        <div style={{ textAlign: "center", padding: "20px" }}>
          <Spinner animation="border" size="sm" />
        </div>
      ) : (
        <Table striped bordered hover size="sm" className="qs-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Hours</th>
              <th>Reason</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {leaves.length ? (
              leaves.map((leave) => (
                <tr key={leave._id}>
                  <td>{moment(leave.date).format("DD MMM YYYY")}</td>
                  <td>
                    {leave.type === "full" ? (
                      <Badge bg="danger">Full day off</Badge>
                    ) : (
                      <Badge bg="warning" text="dark">Custom hours</Badge>
                    )}
                  </td>
                  <td>{leave.type === "custom" ? leave.shifts.map((s) => `${s.start}-${s.end}`).join(", ") : "—"}</td>
                  <td>{leave.reason || "—"}</td>
                  <td>
                    <Button size="sm" variant="outline-danger" onClick={() => handleDelete(leave._id)}>
                      <Trash2 size={14} />
                    </Button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="5" style={{ textAlign: "center", padding: "20px" }}>No leave entries yet</td>
              </tr>
            )}
          </tbody>
        </Table>
      )}
    </div>
  );
};

export default DoctorLeaveManager;
