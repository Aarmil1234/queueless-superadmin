import React, { useId, useState } from "react";
import moment from "moment";
import Sanscript from "sanscript";
import { Eraser, Plus, RotateCcw, Trash2 } from "lucide-react";
import { apiRequest } from "../reusable";

// Shared "Lab Report & Prescription" form + read-only card, used by both the
// IPD round entries (IPD.jsx) and OPD appointment details (Appointment.jsx)
// so the two stay identical.

const TIMINGS = ["morning", "afternoon", "evening", "night"];

const emptyPrescription = () => ({ medicineName: "", timing: [], mealInstruction: "", days: "" });

// English → no transliteration. Hindi/Gujarati: convert the last word
// (ITRANS → native script) only when a space is typed.
const transliterate = (value, lang) => {
    if (lang === "en" || !value.endsWith(" ")) return value;

    const words = value.trim().split(" ");
    const lastWord = words.pop();
    const script = lang === "hi" ? "devanagari" : "gujarati";
    const converted = Sanscript.t(lastWord, "itrans", script);

    return words.join(" ") + (words.length ? " " : "") + converted + " ";
};

export const EMPTY_MEDICINE_HISTORY = { medicines: [], lastPrescription: [] };

// What the patient behind this appointment was prescribed before (OPD +
// IPD), for ClinicalNoteForm's medicineHistory:
//   medicines        — distinct medicines with their most recent settings
//   lastPrescription — the rows of the most recent prescription
// A convenience only — any failure just means no suggestions.
export const fetchPatientMedicines = async (appointmentId) => {
    if (!appointmentId) return EMPTY_MEDICINE_HISTORY;
    try {
        const res = await apiRequest("post", "admin/patientMedicines", { appointmentId }, false);
        return {
            medicines: Array.isArray(res?.data?.medicines) ? res.data.medicines : [],
            lastPrescription: Array.isArray(res?.data?.lastPrescription) ? res.data.lastPrescription : [],
        };
    } catch (err) {
        console.error("Failed to fetch patient medicines:", err);
        return EMPTY_MEDICINE_HISTORY;
    }
};

const describeSettings = (p) =>
    [
        p.timing?.length ? p.timing.join(", ") : "",
        p.mealInstruction ? `${p.mealInstruction} meal` : "",
        p.days ? `${p.days} days` : "",
    ].filter(Boolean).join(" · ");

const isBlankRow = (p) => !p.medicineName.trim() && !p.timing.length && !p.mealInstruction && !p.days;

export const ClinicalNoteForm = ({
    title = "Add Lab Report & Prescription",
    initialValues = {},
    doctors,
    doctorId,
    onDoctorChange,
    showDateTime = false,
    // OPD only: the doctor's suggested follow-up date (nextAppointmentDate).
    showNextAppointmentDate = false,
    existingLabReportUrl,
    // From fetchPatientMedicines — powers name suggestions, auto-filling a
    // picked medicine's previous settings, and "Repeat Previous Prescription".
    medicineHistory = EMPTY_MEDICINE_HISTORY,
    saving = false,
    submitLabel = "Save",
    onSubmit,
    onCancel,
}) => {
    const medicineListId = useId();
    const [lang, setLang] = useState("en");
    const [file, setFile] = useState(null);
    const [form, setForm] = useState(() => ({
        date: moment().format("YYYY-MM-DD"),
        time: moment().format("HH:mm"),
        labReport: "",
        complaints: "",
        labInvestigations: "",
        advice: "",
        remarks: "",
        ...initialValues,
        // Stored as a full date; the date input needs YYYY-MM-DD.
        nextAppointmentDate: initialValues.nextAppointmentDate
            ? moment(initialValues.nextAppointmentDate).format("YYYY-MM-DD")
            : "",
        prescriptions: initialValues.prescriptions?.length
            ? initialValues.prescriptions.map((p) => ({
                ...emptyPrescription(),
                ...p,
                timing: Array.isArray(p.timing) ? p.timing : [],
            }))
            : [emptyPrescription()],
    }));

    const setField = (field, value) => setForm((f) => ({ ...f, [field]: value }));
    const textHandler = (field) => (e) => setField(field, transliterate(e.target.value, lang));

    const updatePrescription = (index, field, value) =>
        setForm((f) => ({
            ...f,
            prescriptions: f.prescriptions.map((p, i) => (i === index ? { ...p, [field]: value } : p)),
        }));

    const toggleTiming = (index, time) =>
        setForm((f) => ({
            ...f,
            prescriptions: f.prescriptions.map((p, i) =>
                i !== index
                    ? p
                    : { ...p, timing: p.timing.includes(time) ? p.timing.filter((t) => t !== time) : [...p.timing, time] }
            ),
        }));

    // Typing/picking a medicine name. When it matches one this patient had
    // before and the row's settings are still untouched, pre-fill the
    // timing/meal/days it was last prescribed with — staff can still edit.
    const changeMedicineName = (index, rawValue) => {
        const value = transliterate(rawValue, lang);
        const previous = medicineHistory.medicines.find(
            (m) => m.medicineName.toLowerCase() === value.trim().toLowerCase()
        );
        setForm((f) => ({
            ...f,
            prescriptions: f.prescriptions.map((p, i) => {
                if (i !== index) return p;
                const untouched = !p.timing.length && !p.mealInstruction && !p.days;
                return previous && untouched
                    ? { ...p, medicineName: value, timing: [...previous.timing], mealInstruction: previous.mealInstruction, days: previous.days }
                    : { ...p, medicineName: value };
            }),
        }));
    };

    // Adds every medicine from the patient's most recent prescription that
    // isn't already in the form, filling blank rows first.
    const repeatPreviousPrescription = () =>
        setForm((f) => {
            const kept = f.prescriptions.filter((p) => !isBlankRow(p));
            const have = new Set(kept.map((p) => p.medicineName.trim().toLowerCase()));
            const toAdd = medicineHistory.lastPrescription
                .filter((p) => !have.has(p.medicineName.toLowerCase()))
                .map((p) => ({ ...emptyPrescription(), ...p, timing: [...(p.timing || [])] }));
            const prescriptions = [...kept, ...toAdd];
            return { ...f, prescriptions: prescriptions.length ? prescriptions : [emptyPrescription()] };
        });

    const hasPrescriptionInput = form.prescriptions.some((p) => !isBlankRow(p));

    const clearPrescriptions = () => {
        if (!window.confirm("Clear all medicines from this prescription?")) return;
        setForm((f) => ({ ...f, prescriptions: [emptyPrescription()] }));
    };

    const addPrescriptionRow = () =>
        setForm((f) => ({ ...f, prescriptions: [...f.prescriptions, emptyPrescription()] }));

    const removePrescriptionRow = (index) =>
        setForm((f) => ({
            ...f,
            prescriptions: f.prescriptions.length > 1 ? f.prescriptions.filter((_, i) => i !== index) : [emptyPrescription()],
        }));

    const handleSubmit = (e) => {
        e.preventDefault();
        onSubmit(
            { ...form, prescriptions: form.prescriptions.filter((p) => p.medicineName.trim()) },
            file
        );
    };

    const textArea = (field, placeholder) => (
        <textarea
            placeholder={placeholder}
            value={form[field]}
            onChange={textHandler(field)}
            style={{ ...inputFieldStyle, width: "100%", marginBottom: 12, minHeight: 80 }}
        />
    );

    return (
        <form onSubmit={handleSubmit}>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                <button type="button" style={langBtnStyle(lang === "en")} onClick={() => setLang("en")}>English</button>
                <button type="button" style={langBtnStyle(lang === "hi")} onClick={() => setLang("hi")}>Hindi</button>
                <button type="button" style={langBtnStyle(lang === "gu")} onClick={() => setLang("gu")}>Gujarati</button>
            </div>

            <div style={addFormStyle}>
                <h5 style={{ margin: "0 0 12px 0", fontWeight: 600 }}>{title}</h5>

                {doctors && (
                    <select
                        value={doctorId || ""}
                        onChange={(e) => onDoctorChange?.(e.target.value)}
                        style={{ ...inputFieldStyle, width: "100%", marginBottom: 12 }}
                    >
                        <option value="">Select Doctor on Round</option>
                        {doctors.map((doc) => (
                            <option key={doc._id} value={doc._id}>
                                {doc.name}{doc.specializationId?.name ? ` (${doc.specializationId.name})` : ""}
                            </option>
                        ))}
                    </select>
                )}

                {showDateTime && (
                    <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
                        <input type="date" value={form.date} onChange={(e) => setField("date", e.target.value)} style={inputFieldStyle} />
                        <input type="time" value={form.time} onChange={(e) => setField("time", e.target.value)} style={inputFieldStyle} />
                    </div>
                )}

                <input
                    type="text"
                    placeholder="Lab Report"
                    value={form.labReport}
                    onChange={textHandler("labReport")}
                    style={{ ...inputFieldStyle, width: "100%", marginBottom: 12 }}
                />

                {/* Upload Lab Report */}
                <div style={{ marginBottom: 12 }}>
                    <label style={fieldLabelStyle}>Upload Lab Report</label>
                    <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                        style={{ ...inputFieldStyle, width: "100%" }}
                    />
                    {existingLabReportUrl && (
                        <p style={{ margin: "6px 0 0", fontSize: "0.85rem", color: "#6b7280" }}>
                            Current report:{" "}
                            <a href={existingLabReportUrl} target="_blank" rel="noopener noreferrer" style={linkStyle}>
                                View
                            </a>{" "}
                            (choosing a new file replaces it)
                        </p>
                    )}
                </div>

                {textArea("complaints", "Complaints")}
                {textArea("labInvestigations", "Lab Investigations")}
                {textArea("advice", "Advice")}
                {textArea("remarks", "Remarks")}

                {showNextAppointmentDate && (
                    <div style={{ marginBottom: 16 }}>
                        <label style={fieldLabelStyle}>Suggested Next Appointment</label>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                            <input
                                type="date"
                                min={moment().format("YYYY-MM-DD")}
                                value={form.nextAppointmentDate}
                                onChange={(e) => setField("nextAppointmentDate", e.target.value)}
                                style={inputFieldStyle}
                            />
                            {[["1 week", 7], ["2 weeks", 14], ["1 month", 30]].map(([label, days]) => (
                                <button
                                    key={days}
                                    type="button"
                                    onClick={() => setField("nextAppointmentDate", moment().add(days, "days").format("YYYY-MM-DD"))}
                                    style={chipBtnStyle}
                                >
                                    +{label}
                                </button>
                            ))}
                            {form.nextAppointmentDate && (
                                <button type="button" onClick={() => setField("nextAppointmentDate", "")} style={{ ...chipBtnStyle, color: "#dc2626" }}>
                                    Clear
                                </button>
                            )}
                        </div>
                    </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
                    <h4 style={{ margin: 0 }}>Prescriptions</h4>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {medicineHistory.lastPrescription.length > 0 && (
                            <button
                                type="button"
                                onClick={repeatPreviousPrescription}
                                style={repeatBtnStyle}
                                title={medicineHistory.lastPrescription.map((p) => p.medicineName).join(", ")}
                            >
                                <RotateCcw size={14} /> Repeat Previous Prescription ({medicineHistory.lastPrescription.length})
                            </button>
                        )}
                        {hasPrescriptionInput && (
                            <button type="button" onClick={clearPrescriptions} style={clearBtnStyle}>
                                <Eraser size={14} /> Clear Prescription
                            </button>
                        )}
                    </div>
                </div>



                {/* label = last-used settings, shown next to the name in the dropdown */}
                <datalist id={medicineListId}>
                    {medicineHistory.medicines.map((m) => (
                        <option key={m.medicineName} value={m.medicineName} label={describeSettings(m)} />
                    ))}
                </datalist>

                {form.prescriptions.map((p, i) => (
                    <div key={i} style={{ border: "1px solid #e5e7eb", padding: 12, borderRadius: 8, marginBottom: 12 }}>
                        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                            <input
                                type="text"
                                placeholder="Medicine Name"
                                list={medicineListId}
                                autoComplete="off"
                                value={p.medicineName}
                                onChange={(e) => changeMedicineName(i, e.target.value)}
                                style={{ ...inputFieldStyle, flex: 1 }}
                            />
                            <button type="button" onClick={() => removePrescriptionRow(i)} style={removeBtnStyle} title="Remove medicine">
                                <Trash2 size={16} />
                            </button>
                        </div>

                        <div style={{ marginBottom: 12 }}>
                            {TIMINGS.map((t) => (
                                <label key={t} style={{ marginRight: 12, textTransform: "capitalize" }}>
                                    <input type="checkbox" checked={p.timing.includes(t)} onChange={() => toggleTiming(i, t)} /> {t}
                                </label>
                            ))}
                        </div>

                        <div style={{ marginBottom: 12 }}>
                            <label style={{ marginRight: 12 }}>
                                <input
                                    type="radio"
                                    name={`meal${i}`}
                                    checked={p.mealInstruction === "after"}
                                    onChange={() => updatePrescription(i, "mealInstruction", "after")}
                                /> After Meal
                            </label>
                            <label>
                                <input
                                    type="radio"
                                    name={`meal${i}`}
                                    checked={p.mealInstruction === "before"}
                                    onChange={() => updatePrescription(i, "mealInstruction", "before")}
                                /> Before Meal
                            </label>
                        </div>

                        <input
                            type="number"
                            min="0"
                            placeholder="Number of days"
                            value={p.days}
                            onChange={(e) => updatePrescription(i, "days", e.target.value)}
                            style={{ ...inputFieldStyle, width: "100%" }}
                        />
                    </div>
                ))}

                <button type="button" onClick={addPrescriptionRow} style={rowBtnStyle}>
                    <Plus size={14} /> Add Medicine
                </button>

                <div style={{ display: "flex", gap: 10, marginTop: 15 }}>
                    <button type="submit" disabled={saving} style={{ ...saveBtnStyle, opacity: saving ? 0.7 : 1 }}>
                        {saving ? "Saving..." : submitLabel}
                    </button>
                    {onCancel && (
                        <button type="button" onClick={onCancel} style={cancelBtnStyle}>Cancel</button>
                    )}
                </div>
            </div>
        </form>
    );
};

// Read-only rendering of one saved entry. `header` is optional extra content
// above the fields (IPD shows the round's date/doctor there).
export const ClinicalNoteCard = ({ note, header }) => {
    const prescriptions = Array.isArray(note.prescriptions) ? note.prescriptions : [];
    const isEmpty =
        !note.labReport && !note.labReportFile && !note.complaints && !note.probableDiagnosis &&
        !note.labInvestigations && !note.advice && !note.remarks && !prescriptions.length &&
        !note.legacyPrescription && !note.nextAppointmentDate && !(note.instructions || []).length;

    return (
        <div style={instructionItemStyle}>
            {header}

            {(note.instructions || []).map((i, ii) => (
                <p key={ii} style={{ marginBottom: 8 }}>📝 {i.description}</p>
            ))}

            {isEmpty && <p style={{ margin: 0, color: "#6b7280" }}>No details added yet.</p>}

            {note.labReport && <p><b>Lab Report:</b> {note.labReport}</p>}
            {note.labReportFile && (
                <p>
                    <b>Lab Report File:</b>{" "}
                    <a href={note.labReportFile} target="_blank" rel="noopener noreferrer" style={linkStyle}>View Report</a>
                </p>
            )}
            {note.complaints && <p><b>Complaints:</b> {note.complaints}</p>}
            {note.probableDiagnosis && <p><b>Probable Diagnosis:</b> {note.probableDiagnosis}</p>}
            {note.labInvestigations && <p><b>Lab Investigations:</b> {note.labInvestigations}</p>}
            {note.advice && <p><b>Advice:</b> {note.advice}</p>}
            {note.remarks && <p><b>Remarks:</b> {note.remarks}</p>}
            {note.nextAppointmentDate && (
                <p><b>Next Appointment:</b> {moment(note.nextAppointmentDate).format("DD MMM YYYY")}</p>
            )}

            {prescriptions.length > 0 ? (
                <div style={{ marginTop: 10 }}>
                    <b>Prescriptions:</b>
                    <ul>
                        {prescriptions.map((p, i) => (
                            <li key={i}>
                                💊 <b>{p.medicineName}</b><br />
                                {p.timing?.length > 0 && <>⏱ Timing: {p.timing.join(", ")}<br /></>}
                                {p.mealInstruction && <>🍽 Meal: {p.mealInstruction}<br /></>}
                                {p.days && <>📅 Duration: {p.days} days</>}
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                note.legacyPrescription && (
                    <p style={{ whiteSpace: "pre-line" }}><b>Prescription:</b> {note.legacyPrescription}</p>
                )
            )}
        </div>
    );
};

export const InfoCard = ({ icon, label, value, valueColor = "#1f2937" }) => (
    <div style={{ background: "white", padding: "16px", borderRadius: 10, border: "1px solid #e5e7eb" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            {icon}
            <span style={{ fontSize: "0.8rem", color: "#6b7280", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.5px" }}>
                {label}
            </span>
        </div>
        <p style={{ margin: 0, fontSize: "1rem", fontWeight: 600, color: valueColor }}>{value || "—"}</p>
    </div>
);

/* Styles */
const addFormStyle = {
    background: "white",
    padding: 20,
    borderRadius: 10,
    marginBottom: 20,
    border: "2px solid #667eea",
};

const inputFieldStyle = {
    padding: "10px 12px",
    border: "2px solid #e5e7eb",
    borderRadius: 8,
    fontSize: "0.9rem",
    fontFamily: "Inter, sans-serif",
};

const fieldLabelStyle = {
    display: "block",
    fontSize: "0.85rem",
    fontWeight: 600,
    color: "#374151",
    marginBottom: 6,
};

const linkStyle = { color: "#3b82f6", textDecoration: "underline" };

const rowBtnStyle = {
    background: "#e5e7eb",
    padding: "10px 16px",
    borderRadius: 8,
    cursor: "pointer",
    border: "none",
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: "0.9rem",
    fontWeight: 500,
    color: "#374151",
};

const repeatBtnStyle = {
    background: "#eef2ff",
    color: "#4f46e5",
    border: "2px solid #c7d2fe",
    padding: "6px 12px",
    borderRadius: 8,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: "0.85rem",
    fontWeight: 600,
};

const chipBtnStyle = {
    background: "#f3f4f6",
    color: "#374151",
    border: "1px solid #e5e7eb",
    padding: "6px 10px",
    borderRadius: 999,
    cursor: "pointer",
    fontSize: "0.8rem",
    fontWeight: 600,
};

const clearBtnStyle = {
    ...repeatBtnStyle,
    background: "#fef2f2",
    color: "#dc2626",
    border: "2px solid #fecaca",
};

const removeBtnStyle = {
    background: "#fee2e2",
    color: "#dc2626",
    border: "none",
    borderRadius: 8,
    padding: "0 12px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
};

const saveBtnStyle = {
    background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
    color: "white",
    padding: "10px 20px",
    borderRadius: 8,
    border: "none",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: "0.9rem",
    fontWeight: 600,
};

const cancelBtnStyle = {
    background: "#fee2e2",
    color: "#dc2626",
    padding: "10px 16px",
    borderRadius: 8,
    border: "none",
    cursor: "pointer",
    fontSize: "0.9rem",
    fontWeight: 500,
};

const instructionItemStyle = {
    background: "white",
    padding: 16,
    borderRadius: 10,
    marginBottom: 12,
    border: "1px solid #e5e7eb",
    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
};

const langBtnStyle = (active) => ({
    padding: "8px 14px",
    borderRadius: 8,
    border: active ? "2px solid #667eea" : "2px solid #e5e7eb",
    background: active ? "#eef2ff" : "white",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: "0.85rem",
    color: "#1f2937",
});
