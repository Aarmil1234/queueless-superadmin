import React, { useEffect, useState } from "react";
import { apiRequest } from "../reusable";
import moment from "moment";
import { ClinicalNoteForm, ClinicalNoteCard, InfoCard, fetchPatientMedicines, EMPTY_MEDICINE_HISTORY } from "./ClinicalNoteForm";
import Pagination from "./Pagination";
import useDebouncedValue from "../hooks/useDebouncedValue";
import usePagedList from "../hooks/usePagedList";
import DateRangeFilter, { EMPTY_DATE_RANGE, dateRangeKey, dateRangeParams } from "./DateRangeFilter";
import {
    FileText,
    Plus,
    Save,
    X,
    Calendar,
    Clock,
    LogOut,
    User,
    Phone,
    Activity,
    Stethoscope,
    AlertCircle,
    Search,
} from "lucide-react";

const IPD = () => {
    const [selectedPatient, setSelectedPatient] = useState(null);
    const [showModal, setShowModal] = useState(false);

    // Set by the sidebar's department switcher; absent (most hospitals)
    // means the IPD list below is unfiltered, same as before this feature.
    const [departmentId, setDepartmentId] = useState(null);

    // Hospital's doctors, for the "Doctor on round" picker — a department
    // can have multiple doctors, and whoever is actually on round for a
    // given instruction/prescription entry isn't necessarily the doctor
    // who originally admitted the patient.
    const [doctors, setDoctors] = useState([]);
    const [roundDoctorId, setRoundDoctorId] = useState("");



    // instructions and add form state
    const [instructions, setInstructions] = useState([]);
    const [showAddForm, setShowAddForm] = useState(false);
    const [treatmentEntries, setTreatmentEntries] = useState([
        { date: "", time: "", description: "" },
    ]);

    // appointment / patient details from appointment API
    const [patientDetails, setPatientDetails] = useState(null);
    const [saving, setSaving] = useState(false);
    const [medicineHistory, setMedicineHistory] = useState(EMPTY_MEDICINE_HISTORY);

    // Sent as multipart so the optional lab report file can ride along.
    const saveLabReport = async (values, file) => {
        if (!roundDoctorId) {
            alert("Please select which doctor this round/prescription is for.");
            return;
        }

        const fd = new FormData();
        fd.append("ipdId", selectedPatient._id);
        fd.append("doctorId", roundDoctorId);
        if (values.date) {
            fd.append("instructionDate", moment(`${values.date} ${values.time || "00:00"}`, "YYYY-MM-DD HH:mm").format());
        }
        fd.append("labReport", values.labReport);
        fd.append("complaints", values.complaints);
        fd.append("labInvestigations", values.labInvestigations);
        fd.append("advice", values.advice);
        fd.append("remarks", values.remarks);
        fd.append("prescriptions", JSON.stringify(values.prescriptions));
        if (file) fd.append("labReportFile", file);

        setSaving(true);
        try {
            await apiRequest("post", "admin/ipd/addInstructions", fd, true);
            alert("Saved Successfully");
            setShowAddForm(false);
            await fetchInstructions(selectedPatient._id);
            setMedicineHistory(await fetchPatientMedicines(selectedPatient.appointmentId));
        } catch (err) {
            console.error("Failed to save lab report & prescription:", err);
            alert(err?.message || "Failed to save. Please try again.");
        } finally {
            setSaving(false);
        }
    };



    // IPD list — server-side pagination + search by patient name / mobile
    // (see hooks/usePagedList). Waits until the department cookie is read.
    const [listReady, setListReady] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const debouncedSearch = useDebouncedValue(searchTerm);
    const [dateRange, setDateRange] = useState(EMPTY_DATE_RANGE);
    const ipdList = usePagedList(
        async ({ page, limit }) => {
            const params = new URLSearchParams({ page, limit });
            if (departmentId) params.set("departmentId", departmentId);
            if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
            Object.entries(dateRangeParams(dateRange)).forEach(([k, v]) => v !== undefined && params.set(k, v));
            const res = await apiRequest("get", `admin/ipd/getAllIpd?${params}`, {}, false);
            // The backend populates appointmentDetailId (disease etc.), so the
            // whole page comes from this one request — no per-row lookups.
            const rows = (res.data || []).map((p) => ({
                ...p,
                disease: p.appointmentDetailId?.disease || "—",
            }));
            return { rows, totalRecords: res.pagination?.totalRecords || 0 };
        },
        { filtersKey: `${debouncedSearch}|${departmentId}|${dateRangeKey(dateRange)}`, enabled: listReady, cacheKey: "ipd" }
    );
    const ipdPatients = ipdList.rows;
    const isLoading = ipdList.loading;
    // Refreshes the current page (after a discharge).
    const fetchIpdDetails = ipdList.reload;



    // fetch instructions for a given ipd id
    const fetchInstructions = async (ipdId) => {
        try {
            const res = await apiRequest(
                "get",
                `admin/ipd/getAllIpdInstructions/${ipdId}`,
                {},
                false
            );

            const list = Array.isArray(res.data) ? res.data : [];

            const formatted = list.map((item) => {
                let parsedInstructions = [];

                try {
                    parsedInstructions = item.instructions
                        ? JSON.parse(item.instructions)
                        : [];
                } catch {
                    parsedInstructions = [];
                }

                return {
                    _id: item._id,
                    instructionDate: item.instructionDate || item.create,

                    doctorName: item.doctorId?.name || "",
                    doctorDepartment: item.doctorId?.specializationId?.name || "",

                    labReport: item.labReport || "",
                    complaints: item.complaints || "",
                    labInvestigations: item.labInvestigations || "",
                    labReportFile: item.labReportFile || "",
                    advice: item.advice || "",
                    remarks: item.remarks || "",
                    totalDays: item.totalDays || "",
                    prescriptions: item.prescriptions || [],

                    // Parsed inner instructions
                    instructions: parsedInstructions
                };
            });

            // latest first
            formatted.sort(
                (a, b) => moment(b.instructionDate) - moment(a.instructionDate)
            );

            setInstructions(formatted);
        } catch (err) {
            console.error("Failed to fetch instructions:", err);
            setInstructions([]);
        }
    };


    // Appointment/consultation details for the modal, from the record the IPD
    // list already carries (appointmentDetailId is populated server-side).
    const getAppointmentDetails = (p) => {
        const detail = p.appointmentDetailId || {};
        return {
            disease: detail.disease || "—",
            chiefComplaints: detail.chiefComplaints || "—",
            probableDiagnosis: detail.probableDiagnosis || "—",
            doctorRemarks: detail.doctorRemarks || "—",
            nextAppointmentDate: detail.nextAppointmentDate
                ? moment(detail.nextAppointmentDate).format("DD MMM YYYY")
                : "—",
            appointmentDate: detail.appointmentDate
                ? moment(detail.appointmentDate).format("DD MMM YYYY")
                : "—",
            appointmentTime: detail.appointmentTime || "—",
            raw: detail,
        };
    };

    // add more row for instructions form
    const addTreatmentRow = () => {
        setTreatmentEntries((prev) => [...prev, { date: "", time: "", description: "" }]);
    };

    const handleTreatmentChange = (index, field, value) => {
        const updated = [...treatmentEntries];
        updated[index][field] = value;
        setTreatmentEntries(updated);
    };

    // Save instructions to backend
    const handleSaveTreatments = async () => {
        if (!selectedPatient) return;
        setSaving(true);

        try {
            const formattedEntries = treatmentEntries
                .map((t) => {
                    let finalDateTime = null;
                    if (t.date && t.time) {
                        finalDateTime = moment(`${t.date} ${t.time}`, "YYYY-MM-DD HH:mm").format();
                    } else if (t.date && !t.time) {
                        finalDateTime = moment(t.date, "YYYY-MM-DD").startOf("day").format();
                    } else {
                        finalDateTime = null;
                    }

                    if (!t.description?.trim() && !finalDateTime) return null;

                    return {
                        dateTime: finalDateTime,
                        description: t.description,
                    };
                })
                .filter(Boolean);

            if (formattedEntries.length === 0) {
                alert("Please add at least one instruction with description or date/time.");
                setSaving(false);
                return;
            }

            const payload = {
                ipdId: selectedPatient._id,
                instructions: JSON.stringify(formattedEntries),
            };

            await apiRequest("post", "admin/ipd/addInstructions", payload, false);

            alert("Instruction(s) saved successfully!");
            setTreatmentEntries([{ date: "", time: "", description: "" }]);
            setShowAddForm(false);
            await fetchInstructions(selectedPatient._id);
        } catch (err) {
            console.error("Failed to save treatments:", err);
            alert("Error saving instruction(s).");
        } finally {
            setSaving(false);
        }
    };

    const dischargePatient = async () => {
        if (!selectedPatient) return;
        if (!window.confirm("Are you sure you want to discharge this patient?")) return;

        try {
            await apiRequest("post", "admin/ipd/dischargePatient", {
                ipdId: selectedPatient._id,
            });
            alert("Patient discharged successfully!");
            setShowModal(false);
            setSelectedPatient(null);
            setPatientDetails(null);
            fetchIpdDetails();
        } catch (err) {
            console.error("Discharge failed:", err);
            alert("Failed to discharge patient.");
        }
    };

    // open modal handler: fetch appointment details & instructions, then show modal
    // Opens instantly with what the list row already has; instructions and
    // medicine history load in parallel behind it.
    const openPatientModal = (p) => {
        setSelectedPatient(p || null);
        // Default "doctor on round" to the admitting doctor — staff can
        // still change it before saving a round/prescription entry.
        setRoundDoctorId(p?.doctorId?._id || p?.doctorId || "");
        setPatientDetails({ ...p, appointment: getAppointmentDetails(p) });
        setInstructions([]);
        setMedicineHistory(EMPTY_MEDICINE_HISTORY);
        setShowAddForm(false);
        setShowModal(true);

        fetchInstructions(p._id);
        fetchPatientMedicines(p.appointmentId).then(setMedicineHistory);
    };

    const fetchDoctors = async (deptId) => {
        try {
            const hospitalId = document.cookie
                .split("; ")
                .find((row) => row.startsWith("hospitalId="))
                ?.split("=")[1];
            if (!hospitalId) return;

            const res = await apiRequest(
                "post",
                "admin/getdoctors",
                deptId ? { hospitalId, specializationId: deptId } : { hospitalId },
                false
            );
            setDoctors(res?.data?.doctors || []);
        } catch (err) {
            console.error("Failed to fetch doctors:", err);
        }
    };

    useEffect(() => {
        const departmentCookie = document.cookie
            .split("; ")
            .find((row) => row.startsWith("departmentId="))
            ?.split("=")[1];
        setDepartmentId(departmentCookie || null);
        setListReady(true); // the paged list loads once the department is known

        fetchDoctors(departmentCookie);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div
            style={{
                padding: "30px",
                marginLeft: "280px",
                marginTop: "80px",
                background: "#f8f9fa",
                minHeight: "100vh",
            }}
        >
            {/* Header */}
            <div
                style={{
                    background: "white",
                    padding: "24px",
                    borderRadius: "16px",
                    marginBottom: "24px",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
                    border: "1px solid #f3f4f6",
                }}
            >
                <h2
                    style={{
                        fontWeight: "700",
                        fontSize: "1.75rem",
                        color: "#1f2937",
                        margin: "0 0 8px 0",
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                    }}
                >
                    <Activity size={32} style={{ color: "#667eea" }} />
                    In-Patient Department (IPD)
                </h2>
                <p style={{ color: "#6b7280", margin: 0 }}>
                    Manage all patients currently admitted to IPD
                </p>

                {/* Server-side search — covers every page, not just this one */}
                <div style={{ marginTop: "20px", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                    <div style={{ position: "relative", flex: "1 1 280px", maxWidth: "400px" }}>
                        <Search size={18} style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", color: "#9ca3af" }} />
                        <input
                            type="text"
                            placeholder="Search by patient name or mobile..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            style={{ width: "100%", padding: "10px 14px 10px 42px", border: "2px solid #e5e7eb", borderRadius: "10px", fontSize: "0.9rem", fontFamily: "Inter, sans-serif" }}
                        />
                    </div>
                    {/* Filters on the admission date */}
                    <DateRangeFilter value={dateRange} onChange={setDateRange} />
                </div>
            </div>

            {/* Table */}
            <div
                style={{
                    background: "white",
                    borderRadius: "16px",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
                    border: "1px solid #f3f4f6",
                    overflow: "hidden",
                }}
            >
                {/* Full spinner only on the first load — paging keeps rows visible */}
                {isLoading && ipdPatients.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "60px" }}>
                        <div
                            style={{
                                width: "50px",
                                height: "50px",
                                border: "4px solid #f3f4f6",
                                borderTop: "4px solid #667eea",
                                borderRadius: "50%",
                                animation: "spin 1s linear infinite",
                                margin: "0 auto",
                            }}
                        ></div>
                        <p style={{ marginTop: "20px", color: "#6b7280" }}>Loading IPD details...</p>
                    </div>
                ) : ipdPatients.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "60px" }}>
                        <Activity size={48} style={{ color: "#d1d5db", marginBottom: "16px" }} />
                        <p style={{ fontSize: "1.1rem", color: "#6b7280" }}>No IPD records found</p>
                    </div>
                ) : (
                    <div style={{ overflowX: "auto" }}>
                        <table className="qs-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                            <thead style={{ background: "#f9fafb" }}>
                                <tr>
                                    <th style={thStyle}>#</th>
                                    <th style={thStyle}>Patient</th>
                                    <th style={thStyle}>Date of Admission</th>
                                    <th style={thStyle}>Disease</th>
                                    <th style={thStyle}>Mobile</th>
                                    <th style={thStyle}>Status</th>
                                    <th style={thStyle}>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ipdPatients.map((p, i) => (
                                    <tr
                                        key={p._id}
                                        style={{
                                            borderBottom: "1px solid #f3f4f6",
                                            transition: "background 0.2s",
                                        }}
                                    >
                                        <td style={tdStyle}>{(ipdList.page - 1) * ipdList.pageSize + i + 1}</td>
                                        <td style={tdStyle}>
                                            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                                <div
                                                    style={{
                                                        width: "32px", flexShrink: 0,
                                                        height: "32px",
                                                        borderRadius: "8px",
                                                        background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        color: "white",
                                                        fontWeight: "600",
                                                    }}
                                                >
                                                    {p.fullName?.charAt(0) || "P"}
                                                </div>
                                                <span style={{ fontWeight: "600", color: "#1f2937" }}>{p.fullName}</span>
                                            </div>
                                        </td>
                                        <td style={tdStyle}>
                                            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                                                <span style={{ fontWeight: "500" }}>
                                                    {p.ipdAdmissionDate ? moment(p.ipdAdmissionDate).format("DD MMM YYYY") : "—"}
                                                </span>
                                                <span style={{ fontSize: "0.85rem", color: "#6b7280" }}>
                                                    {p.ipdAdmissionDate ? moment(p.ipdAdmissionDate).format("hh:mm A") : "—"}
                                                </span>
                                            </div>
                                        </td>
                                        <td style={tdStyle}>
                                            <span
                                                style={{
                                                    padding: "4px 12px",
                                                    background: "#fef3c7",
                                                    color: "#92400e",
                                                    borderRadius: "6px",
                                                    fontSize: "0.85rem",
                                                    fontWeight: "500",
                                                }}
                                            >
                                                {/* IPD list doesn't include disease — show placeholder */}
                                                {p.disease || "—"}
                                            </span>
                                        </td>
                                        <td style={tdStyle}>{p.mobileNumber || "—"}</td>
                                        <td style={tdStyle}>
                                            <span
                                                style={{
                                                    padding: "6px 12px",
                                                    background: p.ipdStatus === "Admitted" ? "#d1fae5" : "#fee2e2",
                                                    color: p.ipdStatus === "Admitted" ? "#059669" : "#dc2626",
                                                    borderRadius: "6px",
                                                    fontSize: "0.85rem",
                                                    fontWeight: "600",
                                                }}
                                            >
                                                {p.ipdStatus || "—"}
                                            </span>
                                        </td>
                                        <td style={tdStyle}>
                                            <button
                                                style={{
                                                    background: "#667eea",
                                                    color: "white",
                                                    padding: "8px 16px",
                                                    border: "none",
                                                    borderRadius: "8px",
                                                    cursor: "pointer",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: "8px",
                                                    fontWeight: "500",
                                                    fontSize: "0.9rem",
                                                }}
                                                onClick={() => openPatientModal(p)}
                                            >
                                                <FileText size={16} />
                                                View Details
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {ipdList.totalRecords > 0 && (
                    <Pagination
                        page={ipdList.page}
                        limit={ipdList.pageSize}
                        totalRecords={ipdList.totalRecords}
                        onPageChange={ipdList.setPage}
                        onLimitChange={ipdList.setPageSize}
                        loading={isLoading}
                        label="patients"
                    />
                )}
            </div>

            {/* REDESIGNED MODAL */}
            {showModal && selectedPatient && (
                <div style={modalOverlay}>
                    <div style={modalContent}>
                        {/* Header */}
                        <div style={modalHeader}>
                            <div>
                                <h3 style={{ margin: "0 0 4px 0", fontSize: "1.4rem", fontWeight: "700" }}>
                                    IPD Patient Details
                                </h3>
                                <p style={{ margin: 0, fontSize: "0.9rem", opacity: 0.9 }}>{selectedPatient.fullName}</p>
                            </div>

                            <button
                                style={closeButtonStyle}
                                onClick={() => {
                                    setShowModal(false);
                                    setSelectedPatient(null);
                                    setPatientDetails(null);
                                    setInstructions([]);
                                    setShowAddForm(false);
                                }}
                            >
                                <X size={24} />
                            </button>
                        </div>

                        {/* Body */}
                        <div style={{ padding: "24px", overflowY: "auto", flex: 1 }}>
                            {/* MEDICAL SUMMARY SECTION */}
                            <div style={summaryCardStyle}>
                                <h3 style={summaryTitleStyle}>
                                    <Stethoscope size={22} style={{ color: "#667eea" }} />
                                    Medical Summary
                                </h3>

                                <div
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                                        gap: "16px",
                                    }}
                                >
                                    <InfoCard icon={<User size={20} style={{ color: "#667eea" }} />} label="Patient Name" value={selectedPatient.fullName || "—"} />

                                    <InfoCard icon={<Phone size={20} style={{ color: "#667eea" }} />} label="Mobile Number" value={selectedPatient.mobileNumber || "—"} />

                                    <InfoCard icon={<Stethoscope size={20} style={{ color: "#667eea" }} />} label="Disease" value={patientDetails?.appointment?.disease || "—"} />

                                    <InfoCard icon={<Activity size={20} style={{ color: "#667eea" }} />} label="IPD Status" value={selectedPatient.ipdStatus || "—"} valueColor={selectedPatient.ipdStatus === "Admitted" ? "#059669" : "#dc2626"} />

                                    <InfoCard icon={<Calendar size={20} style={{ color: "#667eea" }} />} label="Admission Date" value={selectedPatient.ipdAdmissionDate ? moment(selectedPatient.ipdAdmissionDate).format("DD MMM YYYY") : "—"} />

                                    <InfoCard icon={<Clock size={20} style={{ color: "#667eea" }} />} label="Admission Time" value={selectedPatient.ipdAdmissionDate ? moment(selectedPatient.ipdAdmissionDate).format("hh:mm A") : "—"} />
                                </div>

                            </div>

                            {/* Instructions Section */}
                            <div style={instructionsCardStyle}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                                    <h4 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                                        <FileText size={18} style={{ color: "#667eea" }} /> Treatment Instructions
                                    </h4>

                                    {!showAddForm && (
                                        <div style={{ display: "flex", gap: 8 }}>
                                            <button
                                                onClick={() => fetchInstructions(selectedPatient._id)}
                                                style={refreshBtnStyle}
                                            >
                                                Refresh
                                            </button>

                                            <button
                                                onClick={() => {
                                                    setShowAddForm(true);
                                                    setTreatmentEntries([{ date: "", time: "", description: "" }]);
                                                }}
                                                style={addInstructionBtnStyle}
                                            >
                                                <Plus size={14} /> Add Instruction
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Add Form */}
                                {showAddForm && (
                                    <ClinicalNoteForm
                                        doctors={doctors}
                                        doctorId={roundDoctorId}
                                        onDoctorChange={setRoundDoctorId}
                                        showDateTime
                                        medicineHistory={medicineHistory}
                                        saving={saving}
                                        onSubmit={saveLabReport}
                                        onCancel={() => setShowAddForm(false)}
                                    />
                                )}

                                {/* Instructions list */}
                                <div style={{ maxHeight: 300, overflowY: "auto", marginTop: 8 }}>
                                    {instructions.map((inst, idx) => (
                                        <ClinicalNoteCard
                                            key={inst._id || idx}
                                            note={inst}
                                            header={
                                                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                                                    <div>
                                                        <strong>
                                                            {moment(inst.instructionDate).format("DD MMM YYYY, hh:mm A")}
                                                        </strong>
                                                        {inst.doctorName && (
                                                            <div style={{ fontSize: 12, color: "#6b7280" }}>
                                                                👨‍⚕️ Dr. {inst.doctorName}{inst.doctorDepartment ? ` (${inst.doctorDepartment})` : ""}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <span style={{ fontSize: 12, color: "#6b7280" }}>
                                                        #{idx + 1}
                                                    </span>
                                                </div>
                                            }
                                        />
                                    ))}
                                </div>
                            </div>

                            {/* Discharge Button */}
                            <div style={{ marginTop: 20 }}>
                                {selectedPatient.ipdStatus !== "Discharged" && (
                                    <button onClick={dischargePatient} style={dischargeBtnFullStyle}>
                                        <LogOut size={18} /> Discharge Patient
                                    </button>
                                )}

                            </div>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        table tbody tr:hover {
          background: #f9fafb;
        }
      `}</style>
        </div>
    );
};

/* ----------------------
   Helper Components + Styles
   ---------------------- */

const SummaryRow = ({ label, value }) => (
    <div style={{ marginBottom: 12 }}>
        <p style={{ margin: "0 0 6px 0", fontSize: "0.8rem", color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.5px" }}>
            {label}
        </p>
        <p style={{ margin: 0, fontWeight: 600, color: "#1f2937", lineHeight: 1.5 }}>{value || "—"}</p>
    </div>
);

/* Styles */
const thStyle = {
    textAlign: "left",
    padding: "16px",
    fontSize: "0.85rem",
    color: "#6b7280",
    textTransform: "uppercase",
    fontWeight: "600",
    letterSpacing: "0.5px",
    borderBottom: "2px solid #f3f4f6",
};

const tdStyle = {
    padding: "16px",
    fontSize: "0.9rem",
    color: "#374151",
};

const modalOverlay = {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: "rgba(0,0,0,0.5)",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 9999,
    padding: 20,
};

const modalContent = {
    background: "white",
    borderRadius: 16,
    width: "900px",
    maxWidth: "95%",
    maxHeight: "90vh",
    overflow: "hidden",
    boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
    display: "flex",
    flexDirection: "column",
};

const modalHeader = {
    padding: "24px",
    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    color: "white",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
};

const closeButtonStyle = {
    background: "rgba(255,255,255,0.2)",
    border: "none",
    color: "white",
    cursor: "pointer",
    padding: 8,
    borderRadius: 8,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
};

const summaryCardStyle = {
    background: "white",
    padding: 20,
    borderRadius: 12,
    border: "1px solid #e5e7eb",
    marginBottom: 24,
    boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
};

const summaryTitleStyle = {
    marginBottom: 12,
    fontSize: "1.1rem",
    fontWeight: 700,
    color: "#374151",
    display: "flex",
    alignItems: "center",
    gap: 8,
};

const instructionsCardStyle = {
    background: "#f9fafb",
    padding: 20,
    borderRadius: 12,
    border: "1px solid #e5e7eb",
};

const addInstructionBtnStyle = {
    background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
    color: "white",
    padding: "8px 14px",
    borderRadius: 8,
    border: "none",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: "0.85rem",
    fontWeight: 600,
};

const refreshBtnStyle = {
    background: "white",
    border: "2px solid #e5e7eb",
    padding: "8px 14px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: "0.85rem",
    fontWeight: 500,
    color: "#374151",
};

const dischargeBtnFullStyle = {
    width: "100%",
    marginTop: 24,
    background: "linear-gradient(135deg, #dc2626 0%, #991b1b 100%)",
    color: "white",
    padding: 14,
    borderRadius: 10,
    border: "none",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    fontSize: "1rem",
    fontWeight: 600,
    boxShadow: "none",
};

export default IPD;
