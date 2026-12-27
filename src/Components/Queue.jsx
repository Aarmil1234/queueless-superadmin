import React, { useState, useEffect, useCallback } from "react";
import { apiRequest } from "../reusable";
import moment from "moment";

const PRIORITY_COLORS = {
  Emergency: { bg: "#fee2e2", text: "#dc2626" },
  Priority: { bg: "#fef9c3", text: "#ca8a04" },
  Normal: { bg: "#f3f4f6", text: "#6b7280" },
};

const Queue = () => {
  const [hospitalId, setHospitalId] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [queueData, setQueueData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const hospitalCookie = document.cookie
      .split("; ")
      .find((row) => row.startsWith("hospitalId="))
      ?.split("=")[1];
    // Set by the sidebar's department switcher; absent (most hospitals)
    // means the doctor picker below is unfiltered, same as before.
    const departmentCookie = document.cookie
      .split("; ")
      .find((row) => row.startsWith("departmentId="))
      ?.split("=")[1];
    setHospitalId(hospitalCookie);
    if (hospitalCookie) fetchDoctors(hospitalCookie, departmentCookie);
  }, []);

  const fetchDoctors = async (hid, departmentId) => {
    try {
      const res = await apiRequest(
        "post",
        "admin/getdoctors",
        departmentId ? { hospitalId: hid, specializationId: departmentId } : { hospitalId: hid }
      );
      const list = res?.data?.doctors || [];
      setDoctors(list);
      if (list.length > 0) setSelectedDoctorId(list[0]._id);
    } catch (err) {
      console.error("Error fetching doctors:", err.message);
    }
  };

  const fetchQueue = useCallback(async () => {
    if (!selectedDoctorId) return;
    try {
      setLoading(true);
      const res = await apiRequest("post", "admin/queue/today", { doctorId: selectedDoctorId });
      setQueueData(res?.data || null);
    } catch (err) {
      console.error("Error fetching queue:", err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedDoctorId]);

  useEffect(() => {
    fetchQueue();
    const interval = setInterval(fetchQueue, 20000);
    return () => clearInterval(interval);
  }, [fetchQueue]);

  const runAction = async (url, payload, successMsg) => {
    try {
      await apiRequest("post", url, payload);
      if (successMsg) console.log(successMsg);
      fetchQueue();
    } catch (err) {
      alert("Action failed: " + (err.message || "Please try again."));
    }
  };

  const handleCheckIn = (id) => runAction("admin/queue/checkin", { appointmentDetailId: id });
  const handleCallNext = () => runAction("admin/queue/callNext", { doctorId: selectedDoctorId });
  const handleComplete = (id) => runAction("admin/queue/complete", { appointmentDetailId: id });
  const handleNoShow = (id) => runAction("admin/queue/noShow", { appointmentDetailId: id });
  const handlePriority = (id, priority) => runAction("admin/queue/priority", { appointmentDetailId: id, priority });

  const renderPatientName = (entry) => entry.userId?.fullName || "Unknown";
  const renderMobile = (entry) => entry.userId?.mobileNumber || "";

  return (
    <div
      style={{
        minHeight: "100vh",
        padding: "30px",
        margin: "60px 0 0 280px",
        background: "#f8f9fa",
        fontFamily: "Inter, sans-serif",
      }}
    >
      <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h1>Queue</h1>
          <select
            value={selectedDoctorId}
            onChange={(e) => setSelectedDoctorId(e.target.value)}
            style={{ padding: "10px 16px", borderRadius: "10px", border: "1px solid #ddd" }}
          >
            {doctors.map((doc) => (
              <option key={doc._id} value={doc._id}>{doc.name}</option>
            ))}
          </select>
        </div>

        {loading && !queueData && <p>Loading queue...</p>}

        {queueData && (
          <>
            {/* Now Serving banner */}
            <div
              style={{
                background: queueData.nowServing ? "linear-gradient(135deg, #667eea 0%, #764ba2 100%)" : "#fff",
                color: queueData.nowServing ? "white" : "#6b7280",
                borderRadius: "16px",
                padding: "24px",
                marginBottom: "24px",
                border: queueData.nowServing ? "none" : "1px solid #e5e7eb",
              }}
            >
              <div style={{ fontSize: "0.9rem", opacity: 0.8, marginBottom: "4px" }}>Now Serving</div>
              {queueData.nowServing ? (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: "1.5rem", fontWeight: 700 }}>{renderPatientName(queueData.nowServing)}</div>
                    <div style={{ fontSize: "0.9rem" }}>{renderMobile(queueData.nowServing)} · {queueData.nowServing.disease}</div>
                  </div>
                  <button
                    onClick={() => handleComplete(queueData.nowServing._id)}
                    style={{ padding: "10px 20px", borderRadius: "10px", border: "none", background: "white", color: "#667eea", fontWeight: 600, cursor: "pointer" }}
                  >
                    ✅ Complete
                  </button>
                </div>
              ) : (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>No one in consultation</span>
                  <button
                    onClick={handleCallNext}
                    disabled={!queueData.waiting.some((w) => w.status === "CheckedIn")}
                    style={{
                      padding: "10px 20px", borderRadius: "10px", border: "none",
                      background: queueData.waiting.some((w) => w.status === "CheckedIn") ? "#667eea" : "#e5e7eb",
                      color: "white", fontWeight: 600,
                      cursor: queueData.waiting.some((w) => w.status === "CheckedIn") ? "pointer" : "not-allowed",
                    }}
                  >
                    ▶ Call Next
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: "16px", marginBottom: "20px" }}>
              <div style={{ background: "#fff", padding: "16px 24px", borderRadius: "12px", border: "1px solid #e5e7eb" }}>
                <div style={{ fontSize: "1.5rem", fontWeight: 700 }}>{queueData.waiting.length}</div>
                <div style={{ fontSize: "0.85rem", color: "#6b7280" }}>Waiting</div>
              </div>
              <div style={{ background: "#fff", padding: "16px 24px", borderRadius: "12px", border: "1px solid #e5e7eb" }}>
                <div style={{ fontSize: "1.5rem", fontWeight: 700 }}>{queueData.averageConsultationTime}m</div>
                <div style={{ fontSize: "0.85rem", color: "#6b7280" }}>Avg. Consultation</div>
              </div>
              <div style={{ background: "#fff", padding: "16px 24px", borderRadius: "12px", border: "1px solid #e5e7eb" }}>
                <div style={{ fontSize: "1.5rem", fontWeight: 700 }}>{queueData.completed.length}</div>
                <div style={{ fontSize: "0.85rem", color: "#6b7280" }}>Completed Today</div>
              </div>
            </div>

            {/* Waiting list */}
            <div style={{ background: "#fff", borderRadius: "16px", border: "1px solid #e5e7eb", overflow: "hidden" }}>
              <table className="qs-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e5e7eb" }}>
                    <th style={{ padding: "12px 16px", textAlign: "left" }}>#</th>
                    <th style={{ padding: "12px 16px", textAlign: "left" }}>Patient</th>
                    <th style={{ padding: "12px 16px", textAlign: "left" }}>Time</th>
                    <th style={{ padding: "12px 16px", textAlign: "left" }}>Priority</th>
                    <th style={{ padding: "12px 16px", textAlign: "left" }}>Status</th>
                    <th style={{ padding: "12px 16px", textAlign: "left" }}>Expected</th>
                    <th style={{ padding: "12px 16px", textAlign: "left" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {queueData.waiting.length === 0 ? (
                    <tr>
                      <td colSpan="7" style={{ padding: "40px", textAlign: "center", color: "#9ca3af" }}>
                        No patients waiting
                      </td>
                    </tr>
                  ) : (
                    queueData.waiting.map((entry) => {
                      const colors = PRIORITY_COLORS[entry.priority] || PRIORITY_COLORS.Normal;
                      return (
                        <tr key={entry._id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                          <td style={{ padding: "12px 16px" }}>{entry.queueNumber}</td>
                          <td style={{ padding: "12px 16px" }}>
                            <div style={{ fontWeight: 600 }}>{renderPatientName(entry)}</div>
                            <div style={{ fontSize: "0.8rem", color: "#6b7280" }}>{renderMobile(entry)}</div>
                          </td>
                          <td style={{ padding: "12px 16px" }}>{entry.appointmentTime}</td>
                          <td style={{ padding: "12px 16px" }}>
                            <select
                              value={entry.priority}
                              onChange={(e) => handlePriority(entry._id, e.target.value)}
                              style={{
                                padding: "4px 8px", borderRadius: "8px", border: "none",
                                background: colors.bg, color: colors.text, fontWeight: 600,
                              }}
                            >
                              <option value="Normal">Normal</option>
                              <option value="Priority">Priority</option>
                              <option value="Emergency">Emergency</option>
                            </select>
                          </td>
                          <td style={{ padding: "12px 16px" }}>{entry.status}</td>
                          <td style={{ padding: "12px 16px" }}>{entry.expectedStartTime}</td>
                          <td style={{ padding: "12px 16px" }}>
                            {(entry.status === "Booked" || entry.status === "Ongoing") && (
                              <>
                                <button onClick={() => handleCheckIn(entry._id)} style={actionBtnStyle("#10b981")}>Check In</button>
                                <button onClick={() => handleNoShow(entry._id)} style={actionBtnStyle("#ef4444")}>No Show</button>
                              </>
                            )}
                            {entry.status === "CheckedIn" && (
                              <span style={{ fontSize: "0.8rem", color: "#6b7280" }}>Waiting for doctor</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const actionBtnStyle = (color) => ({
  marginRight: "8px",
  padding: "6px 12px",
  borderRadius: "8px",
  border: "none",
  background: color,
  color: "white",
  fontSize: "0.8rem",
  fontWeight: 600,
  cursor: "pointer",
});

export default Queue;
