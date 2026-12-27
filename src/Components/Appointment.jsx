import React, { useEffect, useRef, useState } from "react";
import {
  Calendar,
  Clock,
  User,
  Phone,
  AlertCircle,
  Edit3,
  FileText,
  Plus,
  Filter,
  Search,
  Download,
  X,
  CheckCircle,
  XCircle,
  Stethoscope,
  Activity
} from "lucide-react";
import { apiRequest, readDepartmentId } from "../reusable";
import { ClinicalNoteForm, ClinicalNoteCard, InfoCard, fetchPatientMedicines, EMPTY_MEDICINE_HISTORY } from "./ClinicalNoteForm";
import Pagination from "./Pagination";
import useDebouncedValue from "../hooks/useDebouncedValue";
import usePagedList from "../hooks/usePagedList";
import moment from "moment";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

// A doctor's department id — specializationId comes back populated ({ _id, name }).
const doctorDepartmentId = (doc) => String(doc?.specializationId?._id || doc?.specializationId || "");

const Appointments = () => {
  const [hospitalId, setHospitalId] = useState(null);
  const [departmentId, setDepartmentId] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState(""); // 'reschedule', 'details', 'create'
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [rescheduleTime, setRescheduleTime] = useState({ hours: "", minutes: "", period: "AM" });
  const [comment, setComment] = useState("");
  const [dateFilter, setDateFilter] = useState('today');
  // Department filter for the list — starts on the sidebar's department (the
  // page remounts when that changes); changing it here stays on this page.
  const [listDepartmentId, setListDepartmentId] = useState(readDepartmentId);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isDetailsEditMode, setIsDetailsEditMode] = useState(false);
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [medicineHistory, setMedicineHistory] = useState(EMPTY_MEDICINE_HISTORY);
  const [availableSlots, setAvailableSlots] = useState([]);
const [slotsLoading, setSlotsLoading] = useState(false);
  // 'open' | 'fully_booked' | 'holiday' | 'closed' for the chosen doctor + date.
  const [slotsDayStatus, setSlotsDayStatus] = useState(null);
  const [newAppointment, setNewAppointment] = useState({
  doctorId: "",
  name: "",
  date: "",
  timeSlot: "",
  disease: "",
  mobileNumber: "",
  isEmergency: false,
});
  // date -> 'open' | 'fully_booked' | 'holiday' | 'closed', for the
  // selected doctor's booking calendar below.
  const [monthAvailability, setMonthAvailability] = useState({});

  // Booking form: only the doctors assigned to the chosen department.
  const departmentDoctors = newAppointment.departmentId
    ? doctors.filter((d) => doctorDepartmentId(d) === newAppointment.departmentId)
    : doctors;


  useEffect(() => {
    const hospitalCookie =
      localStorage.getItem("hospitalId") ||
      document.cookie
        .split("; ")
        .find((r) => r.startsWith("hospitalId="))
        ?.split("=")[1];

    // Set by the sidebar's department switcher; absent (most hospitals)
    // means every call below is unfiltered, same as before this feature.
    const departmentCookie = document.cookie
      .split("; ")
      .find((r) => r.startsWith("departmentId="))
      ?.split("=")[1];

    if (hospitalCookie) {
      setHospitalId(hospitalCookie);
      setDepartmentId(departmentCookie || null);
      // Every doctor — the booking form's own Department picker narrows the
      // list. (Pre-filtering by the sidebar's department here hid other
      // departments' doctors even under "All departments".)
      fetchDoctors(hospitalCookie);
      // For the booking form's Department picker (filters the doctor list).
      apiRequest("post", "admin/department/list", { hospitalId: hospitalCookie }, false)
        .then((res) => setDepartments(res?.data?.departments || []))
        .catch((err) => console.error("Failed to fetch departments:", err));
    } else {
      console.warn("⚠️ No hospitalId found — cannot fetch doctors");
    }
  }, []);

  // Server-side pagination + search (see hooks/usePagedList). The list
  // loads once the hospital is known and whenever the date filter, search
  // or page changes; a new filter/search starts again from page 1.
  const debouncedSearch = useDebouncedValue(searchTerm);
  const list = usePagedList(
    async ({ page, limit }) => {
      const result = await apiRequest(
        'post',
        'admin/getappointmentswithdetails',
        {
          dateFilter,
          hospitalId,
          ...(listDepartmentId ? { departmentId: listDepartmentId } : {}),
          page,
          limit,
          search: debouncedSearch.trim() || undefined,
        },
        false
      );
      return { rows: result.data || [], totalRecords: result.pagination?.totalRecords || 0 };
    },
    { filtersKey: `${dateFilter}|${debouncedSearch}|${listDepartmentId}`, enabled: !!hospitalId, cacheKey: "appointments" }
  );
  const appointments = list.rows;
  // Kept under its old name — every action below (check-in, reschedule,
  // cancel, move to IPD…) calls it to refresh the current page.
  const appointmentListApiCall = list.reload;

  // Booking form time slots for the chosen doctor + date. Whenever either
  // changes, the old doctor's slots are cleared at once (never shown under
  // the new doctor) and only the latest request's answer is applied — when
  // staff switch doctors quickly, a slower earlier response can't overwrite
  // the current doctor's slots.
  const slotsRequestRef = useRef(0);
  useEffect(() => {
    const { doctorId, date } = newAppointment;
    const requestId = ++slotsRequestRef.current;
    setAvailableSlots([]);
    setSlotsDayStatus(null);

    if (!doctorId || !date) {
      setSlotsLoading(false);
      return;
    }
    setSlotsLoading(true);

    apiRequest("post", "admin/getSlotsDetails", {
      doctorId,
      // A plain 'YYYY-MM-DD' — the availability engine parses that format strictly.
      date,
      // So the server drops hours already passed in the clinic's timezone.
      tzOffsetMinutes: new Date().getTimezoneOffset(),
    }, false)
      .then((response) => {
        if (requestId !== slotsRequestRef.current) return; // superseded
        const slots = response?.status === 200 ? response?.data?.availableSlots || [] : [];
        // Belt-and-braces: never offer an hour that has already ended today.
        const isToday = date === moment().format("YYYY-MM-DD");
        const nowHHmm = moment().format("HH:mm");
        const upcoming = isToday
          ? slots.filter((s) => !s.endTime || s.endTime > nowHHmm || s.endTime === "00:00")
          : slots;
        setAvailableSlots(upcoming);
        setSlotsDayStatus(response?.data?.dayStatus || null);
        // Drop a previously picked hour that this doctor/date doesn't offer.
        setNewAppointment((prev) =>
          prev.timeSlot && !upcoming.some((s) => s.startTime === prev.timeSlot && s.available !== false)
            ? { ...prev, timeSlot: "" }
            : prev
        );
      })
      .catch((error) => {
        if (requestId !== slotsRequestRef.current) return;
        console.error("❌ Error fetching slots:", error);
        setAvailableSlots([]);
      })
      .finally(() => {
        if (requestId === slotsRequestRef.current) setSlotsLoading(false);
      });
  }, [newAppointment.doctorId, newAppointment.date]); // eslint-disable-line react-hooks/exhaustive-deps

  // Drives the red/available calendar in the booking modal — refetched
  // whenever the chosen doctor or the viewed month changes. Same
  // latest-request-wins guard as the slots above.
  const monthRequestRef = useRef(0);
  const fetchMonthAvailability = async (doctorId, monthDate) => {
    const requestId = ++monthRequestRef.current;
    if (!doctorId) {
      setMonthAvailability({});
      return;
    }
    try {
      const month = moment(monthDate).format("YYYY-MM");
      const response = await apiRequest("post", "admin/doctor/monthAvailability", { doctorId, month }, false);
      if (requestId !== monthRequestRef.current) return; // superseded
      const byDate = {};
      (response?.data || []).forEach((d) => { byDate[d.date] = d.status; });
      setMonthAvailability(byDate);
    } catch (error) {
      if (requestId !== monthRequestRef.current) return;
      console.error("Error fetching month availability:", error);
      setMonthAvailability({});
    }
  };

  useEffect(() => {
    // Clear the previous doctor's colours straight away.
    setMonthAvailability({});
    fetchMonthAvailability(newAppointment.doctorId, newAppointment.date || new Date());
  }, [newAppointment.doctorId]); // eslint-disable-line react-hooks/exhaustive-deps


  const fetchDoctors = async (hospitalId, departmentId) => {
    try {
      if (!hospitalId) {
        console.warn("⚠️ No hospitalId provided to fetchDoctors");
        return;
      }


      const response = await apiRequest(
        "post",
        "admin/getdoctors",
        // limit 0 = every doctor (the API defaults to the first 10 only).
        departmentId ? { hospitalId, specializationId: departmentId, limit: 0 } : { hospitalId, limit: 0 },
        false
      );


      let doctorList = [];

      if (Array.isArray(response.data)) {
        doctorList = response.data;
      } else if (Array.isArray(response.data?.data)) {
        doctorList = response.data.data;
      } else if (Array.isArray(response.data?.doctors)) {
        doctorList = response.data.doctors;
      } else if (Array.isArray(response.doctors)) {
        doctorList = response.doctors;
      } else if (Array.isArray(response.result)) {
        doctorList = response.result;
      } else if (response.data?.success && Array.isArray(response.data?.result)) {
        doctorList = response.data.result;
      } else {
        console.error("❌ Unexpected doctor API format:", response);
      }

      if (!doctorList.length) {
        console.warn("⚠️ No doctors found in API response");
      } else {
      }

      setDoctors(doctorList);
    } catch (err) {
      console.error("💥 Error fetching doctors:", err);
    }
  };


  const openModal = (type, appointment = null) => {
  setModalType(type);
  setSelectedAppointment(appointment);

  // New booking starts on the department picked in the sidebar switcher, if any.
  if (type === "create") {
    setNewAppointment((prev) => ({ ...prev, departmentId: departmentId || "" }));
  }

  if (type === "details") {
    const alreadyFilled =
      appointment.chiefComplaints ||
      appointment.probableDiagnosis ||
      appointment.prescriptionList ||
      appointment.prescriptions?.length ||
      appointment.labInvestigations ||
      appointment.labReportNotes ||
      appointment.labReportFile ||
      appointment.advice ||
      appointment.doctorRemarks;

    setIsDetailsEditMode(!alreadyFilled ? true : false); // if empty → open form

    setMedicineHistory(EMPTY_MEDICINE_HISTORY);
    fetchPatientMedicines(appointment.appointmentId).then(setMedicineHistory);
  }

  setShowModal(true);
};


  const handleMoveToIpd = async (appointmentId) => {
    if (!window.confirm("Are you sure you want to move this appointment to IPD?")) return;

    try {
      const payload = { appointmentId };
      const response = await apiRequest("post", "admin/ipd/moveToIpd", payload, false);

      if (response.status === 200 || response.data?.success) {
        alert("Appointment moved to IPD successfully!");
        appointmentListApiCall();
      } else {
        alert(response.data?.message || "Failed to move appointment to IPD.");
      }
    } catch (error) {
      console.error("Error moving to IPD:", error);
      alert("Something went wrong while moving appointment to IPD.");
    }
  };

  // Double-confirm, non-destructive cancellation: the appointment stays
  // visible everywhere afterward, tagged "Cancelled" (see the Status
  // column) — it's never actually removed. Freeing the slot for another
  // patient happens automatically on the backend.
  const handleCancelAppointment = async (appointmentId) => {
    if (!window.confirm("Cancel this appointment?")) return;
    if (!window.confirm("This will notify the patient and free the slot for another booking — confirm cancellation?")) return;

    try {
      const response = await apiRequest("post", "admin/cancelappointment", { appointmentId }, false);
      if (response.status === 200 || response.data?.success) {
        appointmentListApiCall();
      } else {
        alert(response.message || "Failed to cancel appointment.");
      }
    } catch (error) {
      console.error("Error cancelling appointment:", error);
      alert("Something went wrong while cancelling the appointment.");
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setModalType("");
    setSelectedAppointment(null);
    setRescheduleTime({ hours: "", minutes: "", period: "AM" });
    setComment("");
    setNewAppointment({ name: "", date: "", time: "", disease: "", mobileNumber: "" });
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    const timeString = rescheduleTime.hours + ":" + rescheduleTime.minutes + " " + rescheduleTime.period;
    selectedAppointment['appointmentTime'] = moment(timeString, 'h:mm A').format('HH:mm:ss');

    delete selectedAppointment['_id'];
    delete selectedAppointment['delete'];
    delete selectedAppointment['disease'];
    delete selectedAppointment['duration'];
    delete selectedAppointment['isEmergency'];

    await apiRequest('post', 'admin/editappointmentdetails', selectedAppointment, false);
    alert(`Appointment rescheduled successfully!`);
    closeModal();
    appointmentListApiCall();
  };

  const handleInOutClick = async (appointmentDetailId, type) => {
    try {
      if (!appointmentDetailId) {
        alert("Appointment Detail ID missing!");
        return;
      }

      const now = moment().format("HH:mm");
      const field = type === "in" ? "inTime" : "outTime";

      // Show the time immediately instead of waiting for the save and a full
      // list reload; it is rolled back below if the server rejects it.
      const setTime = (value) =>
        list.updateRows((rows) =>
          rows.map((row) => (row.appointmentDetailId === appointmentDetailId ? { ...row, [field]: value } : row))
        );
      setTime(now);

      const payload = {
        appointmentId: appointmentDetailId,
        type,
        time: now,
      };

      try {
        const data = await apiRequest(
          "POST",
          "admin/updateappointmenttimebytype",
          payload
        );
        if (!data?.success) throw new Error("Failed to update time");
        alert(type === "in" ? `Checked in at ${now}` : `Checked out at ${now}`);
        appointmentListApiCall(); // quiet background sync with the server's copy
      } catch (error) {
        setTime("");
        throw error;
      }
    } catch (error) {
      console.error("⛔ Check-In/Out Error:", error);
      alert("Failed to update time");
    }
  };

  // Values come from the shared ClinicalNoteForm (same form as IPD rounds),
  // mapped onto the appointment-detail field names the backend stores.
  const handleDetailsSubmit = async (values, file) => {
    const finalFormData = new FormData();
    finalFormData.append("appointmentId", selectedAppointment.appointmentId);
    finalFormData.append("labReportNotes", values.labReport || "");
    finalFormData.append("chiefComplaints", values.complaints || "");
    finalFormData.append("labInvestigations", values.labInvestigations || "");
    finalFormData.append("advice", values.advice || "");
    finalFormData.append("doctorRemarks", values.remarks || "");
    finalFormData.append("prescriptions", JSON.stringify(values.prescriptions));
    // Suggested follow-up date; "" clears it. probableDiagnosis is
    // deliberately not sent: the form has no such field, and omitting it
    // leaves any value already stored on older appointments untouched.
    finalFormData.append("nextAppointmentDate", values.nextAppointmentDate || "");
    if (file) finalFormData.append("labReportFile", file);

    setDetailsSaving(true);
    try {
      const response = await apiRequest("patch", "admin/editappointmentdetailsv2", finalFormData, true);
      if (response.status === 200) {
        setIsDetailsEditMode(false);
        alert(response.message || "Details submitted successfully!");
        closeModal();
        appointmentListApiCall();
      } else {
        alert(response.message || "Error submitting details");
      }
    } catch (error) {
      console.error("❌ Error submitting details:", error);
      alert(error?.message || "Failed to submit details. Please try again.");
    } finally {
      setDetailsSaving(false);
    }
  };

  const handleCreateAppointment = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      if (!hospitalId) {
        alert("Hospital ID not found. Please login again.");
        return setIsLoading(false);
      }
      // The date picker isn't a native form input, so HTML5 `required`
      // doesn't cover it — check explicitly for non-emergency bookings.
      if (!newAppointment.isEmergency && (!newAppointment.date || !newAppointment.timeSlot)) {
        alert("Please select an appointment date and time slot.");
        return setIsLoading(false);
      }

      const appointmentToAdd = {
        hospitalId: hospitalId,
        // Informational only — the server always derives the authoritative
        // departmentId from the chosen doctor, never trusts this value.
        departmentId: departmentId || undefined,
        doctorId: newAppointment.doctorId,
        fullName: newAppointment.name,
        mobilenumber: newAppointment.mobileNumber,
        disease: newAppointment.disease,
        // Emergency bookings bypass date/time selection entirely on the
        // server — only sent at all for non-emergency bookings.
        isEmergency: !!newAppointment.isEmergency,
        ...(newAppointment.isEmergency
          ? {}
          : { appointmentDate: newAppointment.date, appointmentTime: newAppointment.timeSlot }),
        // So the server judges "already started" by the clinic's clock.
        tzOffsetMinutes: new Date().getTimezoneOffset(),
      };


      const result = await apiRequest(
        "post",
        "admin/addappointment",
        appointmentToAdd,
        false
      );


      if (result.status === 200) {
        alert("Appointment created successfully!");
        closeModal();
        appointmentListApiCall();
      } else {
        alert(result.message || "Failed to create appointment.");
      }
    } catch (error) {
      console.error("Error creating appointment:", error);
      alert("Something went wrong while creating the appointment.");
    } finally {
      setIsLoading(false);
    }
  };

  const departmentNames = new Map(departments.map((d) => [String(d._id), d.name]));
  const departmentNameOf = (appointment) => {
    if (appointment.departmentId) return departmentNames.get(String(appointment.departmentId)) || "";
    const doc = doctors.find((d) => d._id === String(appointment.doctorId));
    return doc ? doc.specializationId?.name || departmentNames.get(doctorDepartmentId(doc)) || "" : "";
  };

  const sortedAppointments = appointments
  .flatMap((appointment) =>
    appointment.appointmentDetails.map((details) => ({
      appointmentId: appointment._id,
      appointmentDetailId: details._id,

      fullName: appointment.fullName || appointment.user?.[0]?.fullName || "Unknown",
      mobileNumber: appointment.mobileNumber || appointment.user?.[0]?.mobileNumber || "",
      hospitalName: appointment.hospital?.[0]?.name || "",
      // Saved department, else (older bookings) the doctor's current one.
      departmentName: departmentNameOf(appointment),
      doctorName: (Array.isArray(appointment.doctor) ? appointment.doctor[0]?.name : appointment.doctor?.name)
        || doctors.find((d) => d._id === String(appointment.doctorId))?.name || "",

      appointmentDate: details.appointmentDate,
      appointmentTime: details.appointmentTime,
      disease: details.disease,
      isEmergency: details.isEmergency || false,
      inTime: details.inTime || "",
      outTime: details.outTime || "",
      status: details.status || "Ongoing",

      chiefComplaints: details.chiefComplaints || "",
      probableDiagnosis: details.probableDiagnosis || "",
      prescriptionList: details.prescriptionList || "",
      prescriptions: details.prescriptions || [],
      labInvestigations: details.labInvestigations || "",
      labReportNotes: details.labReportNotes || "",
      advice: details.advice || "",
      doctorRemarks: details.doctorRemarks || "",
      nextAppointmentDate: details.nextAppointmentDate || "",
      // Stored server-side as `labReports` (the uploaded file's URL).
      labReportFile: details.labReports || "",
    }))
  )
  // The server already returns this page sorted by date/time and filtered
  // by the search box — only re-flattened here, nothing to sort or filter.
  ;



  return (
    <div style={{
      padding: '30px',
      background: '#f8f9fa',
      minHeight: '100vh',
      marginLeft: '280px',
      marginTop: '80px',
      fontFamily: 'Inter, sans-serif'
    }}>
      {/* Booking-calendar day coloring (react-datepicker's dayClassName hook) */}
      <style>{`
        .day-fully-booked { background-color: #fee2e2 !important; color: #dc2626 !important; pointer-events: none; }
        .day-closed { background-color: #f3f4f6 !important; color: #9ca3af !important; text-decoration: line-through; pointer-events: none; }
        .appointment-datepicker-wrapper { width: 100%; }
      `}</style>
      {/* Header */}
      <div style={{
        background: 'white',
        padding: '24px',
        borderRadius: '16px',
        marginBottom: '24px',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
        border: '1px solid #f3f4f6'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px'
        }}>
          <div>
            <h1 style={{
              fontSize: '1.75rem',
              fontWeight: '700',
              color: '#1f2937',
              margin: '0 0 8px 0',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              <Calendar size={28} style={{ color: '#667eea' }} />
              Appointments Management
            </h1>
            <p style={{
              fontSize: '0.9rem',
              color: '#6b7280',
              margin: 0
            }}>Manage and track all patient appointments</p>
          </div>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              style={{
                padding: '10px 16px',
                border: '2px solid #e5e7eb',
                borderRadius: '10px',
                fontSize: '0.9rem',
                fontWeight: '500',
                cursor: 'pointer',
                background: 'white'
              }}
            >
              <option value="all">All Appointments</option>
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
            </select>

            {/* {departments.length > 0 && ( */}
              <select
                value={listDepartmentId}
                onChange={(e) => setListDepartmentId(e.target.value)}
                aria-label="Department"
                style={{
                  padding: '10px 16px',
                  border: `2px solid ${listDepartmentId ? '#667eea' : '#e5e7eb'}`,
                  borderRadius: '10px',
                  fontSize: '0.9rem',
                  fontWeight: '500',
                  cursor: 'pointer',
                  background: listDepartmentId ? '#eef2ff' : 'white',
                  color: '#1f2937'
                }}
              >
                <option value="">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept._id} value={dept._id}>{dept.name}</option>
                ))}
              </select>
            {/* )} */}

            <button
              onClick={() => openModal('create')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 20px',
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                color: 'white',
                border: 'none',
                borderRadius: '10px',
                fontSize: '0.9rem',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: 'none'
              }}
            >
              <Plus size={18} />
              New Appointment
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div style={{ marginTop: '20px', position: 'relative', maxWidth: '400px' }}>
          <Search size={18} style={{
            position: 'absolute',
            left: '14px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: '#9ca3af'
          }} />
          <input
            type="text"
            placeholder="Search by patient name or disease..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 14px 10px 42px',
              border: '2px solid #e5e7eb',
              borderRadius: '10px',
              fontSize: '0.9rem',
              fontFamily: 'Inter, sans-serif'
            }}
          />
        </div>
      </div>

      {/* Appointments Table */}
      <div style={{
        background: 'white',
        borderRadius: '16px',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
        border: '1px solid #f3f4f6',
        overflow: 'hidden'
      }}>
        {/* Full spinner only on the first load — paging keeps the current
            rows visible and just dims the pagination bar. */}
        {list.loading && sortedAppointments.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px' }}>
            <div style={{
              width: '50px',
              height: '50px',
              border: '4px solid #f3f4f6',
              borderTop: '4px solid #667eea',
              borderRadius: '50%',
              animation: 'spin 1s linear infinite',
              margin: '0 auto'
            }}></div>
            <p style={{ marginTop: '20px', color: '#6b7280' }}>Loading appointments...</p>
          </div>
        ) : sortedAppointments.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px' }}>
            <Calendar size={48} style={{ color: '#d1d5db', marginBottom: '16px' }} />
            <p style={{ fontSize: '1.1rem', color: '#6b7280', margin: 0 }}>No appointments found</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="qs-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead style={{ background: '#f9fafb' }}>
                <tr>
                  <th style={thStyle}>#</th>
                  <th style={thStyle}>Patient</th>
                  <th style={thStyle}>Department</th>
                  <th style={thStyle}>Date & Time</th>
                  <th style={thStyle}>Disease</th>
                  <th style={thStyle}>In Time</th>
                  <th style={thStyle}>Out Time</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedAppointments.map((apt, index) => (
                  <tr key={apt._id} style={{
                    borderBottom: '1px solid #f3f4f6',
                    transition: 'background 0.2s'
                  }}>
                    <td style={tdStyle}>{(list.page - 1) * list.pageSize + index + 1}</td>
                    <td style={tdStyle}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '32px',
                          height: '32px',
                          flexShrink: 0,
                          fontSize: '0.85rem',
                          borderRadius: '8px',
                          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'white',
                          fontWeight: '600'
                        }}>
                          {apt.fullName?.charAt(0) || 'P'}
                        </div>
                        <span style={{ fontWeight: '600', color: '#1f2937' }}>{apt.fullName}</span>
                      </div>
                    </td>
                    <td style={tdStyle}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-start' }}>
                        {apt.departmentName ? (
                          <span style={{
                            padding: '3px 10px',
                            background: '#ecfeff',
                            color: '#0e7490',
                            borderRadius: '6px',
                            fontSize: '0.8rem',
                            fontWeight: '600',
                            textTransform: 'capitalize'
                          }}>{apt.departmentName}</span>
                        ) : (
                          <span style={{ color: '#9ca3af', fontSize: '0.85rem' }}>—</span>
                        )}
                        {apt.doctorName && (
                          <span style={{ fontSize: '0.8rem', color: '#6b7280' }}>{apt.doctorName}</span>
                        )}
                      </div>
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                        <span style={{ fontWeight: '500' }}>{moment(apt.appointmentDate).format('DD MMM YYYY')}</span>
                        <span style={{ fontSize: '0.8rem', color: '#6b7280' }}>{apt.appointmentTime}</span>
                      </div>
                    </td>
                    <td style={tdStyle}>
                      <span style={{
                        padding: '4px 12px',
                        background: '#fef3c7',
                        color: '#92400e',
                        borderRadius: '6px',
                        fontSize: '0.85rem',
                        fontWeight: '500'
                      }}>{apt.disease}</span>
                    </td>
                    <td style={tdStyle}>
                      {apt.inTime ? (
                        <span style={{ color: '#059669', fontWeight: '500' }}>{apt.inTime}</span>
                      ) : (
                        <button
                          onClick={() => handleInOutClick(apt.appointmentDetailId, "in")}
                          style={{ ...inOutBtnStyle, background: '#10b981', cursor: 'pointer' }}
                        >
                          Check In
                        </button>
                      )}
                    </td>
                    <td style={tdStyle}>
                      {apt.outTime ? (
                        <span style={{ color: '#dc2626', fontWeight: '500' }}>{apt.outTime}</span>
                      ) : (
                        <button
                          onClick={() => handleInOutClick(apt.appointmentDetailId, "out")}
                          disabled={!apt.inTime}
                          style={{
                            ...inOutBtnStyle,
                            background: apt.inTime ? '#ef4444' : '#e5e7eb',
                            color: apt.inTime ? 'white' : '#9ca3af',
                            cursor: apt.inTime ? 'pointer' : 'not-allowed'
                          }}
                        >
                          Check Out
                        </button>
                      )}
                    </td>
                    <td style={tdStyle}>
                      {apt.status === 'Cancelled' ? (
                        <span style={{
                          padding: '3px 10px', whiteSpace: 'nowrap',
                          background: '#f3f4f6',
                          color: '#6b7280',
                          borderRadius: '6px',
                          fontSize: '0.85rem',
                          fontWeight: '600',
                          textDecoration: 'line-through'
                        }}>
                          Cancelled
                        </span>
                      ) : apt.isEmergency ? (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '3px 10px', whiteSpace: 'nowrap',
                          background: '#fee2e2',
                          color: '#dc2626',
                          borderRadius: '6px',
                          fontSize: '0.85rem',
                          fontWeight: '600'
                        }}>
                          <AlertCircle size={14} />
                          Emergency
                        </span>
                      ) : (
                        <span style={{
                          padding: '3px 10px', whiteSpace: 'nowrap',
                          background: '#d1fae5',
                          color: '#059669',
                          borderRadius: '6px',
                          fontSize: '0.85rem',
                          fontWeight: '600'
                        }}>
                          Regular
                        </span>
                      )}
                    </td>
                    <td style={tdStyle}>
                      {/* One row of icons — no wrapping onto a second line. */}
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'nowrap' }}>
                        <button
                          onClick={() => openModal('reschedule', apt)}
                          style={actionBtnStyle}
                          title="Reschedule"
                        >
                          <Clock size={16} />
                        </button>
                        <button
                          onClick={() => openModal('details', apt)}
                          style={actionBtnStyle}
                          title="View Details"
                        >
                          <FileText size={16} />
                        </button>
                        <button
                          onClick={() => handleMoveToIpd(apt.appointmentId)}
                          style={{
                            ...actionBtnStyle,
                            background: '#dbeafe',
                            color: '#2563eb'
                          }}
                          title="Move to IPD"
                        >
                          <Download size={16} />
                        </button>
                        {apt.status !== 'Cancelled' && (
                          <button
                            onClick={() => handleCancelAppointment(apt.appointmentId)}
                            style={{
                              ...actionBtnStyle,
                              background: '#fee2e2',
                              color: '#dc2626'
                            }}
                            title="Cancel Appointment"
                          >
                            <XCircle size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.totalRecords > 0 && (
          <Pagination
            page={list.page}
            limit={list.pageSize}
            totalRecords={list.totalRecords}
            onPageChange={list.setPage}
            onLimitChange={list.setPageSize}
            loading={list.loading}
            label="appointments"
          />
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div style={{
            background: 'white',
            borderRadius: '16px',
            maxWidth: modalType === 'details' ? '900px' : '600px',
            width: '100%',
            maxHeight: '90vh',
            overflow: 'auto',
            boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '24px',
              borderBottom: '2px solid #f3f4f6',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              color: 'white',
              borderRadius: '16px 16px 0 0'
            }}>
              <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: '700' }}>
                {modalType === 'create' && '➕ Create New Appointment'}
                {modalType === 'reschedule' && '⏰ Reschedule Appointment'}
                {modalType === 'details' && '🧾 Appointment Patient Details'}
              </h3>
              <button
                onClick={closeModal}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'white',
                  cursor: 'pointer',
                  padding: '8px'
                }}
              >
                <X size={24} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '24px' }}>
              {modalType === 'create' && (
                <form onSubmit={handleCreateAppointment}>
                  {departments.length > 0 && (
                    <FormGroup label="Select Department">
                      <select
                        value={newAppointment.departmentId || ""}
                        onChange={(e) => {
                          const nextDept = e.target.value;
                          // Keep the chosen doctor only if they belong to the new department.
                          const keepDoctor = !nextDept || doctors.some(
                            (d) => d._id === newAppointment.doctorId && doctorDepartmentId(d) === nextDept
                          );
                          setNewAppointment({
                            ...newAppointment,
                            departmentId: nextDept,
                            ...(keepDoctor ? {} : { doctorId: "", date: "", timeSlot: "" }),
                          });
                        }}
                        style={inputStyle}
                      >
                        <option value="">All departments</option>
                        {departments.map((dept) => (
                          <option key={dept._id} value={dept._id}>{dept.name}</option>
                        ))}
                      </select>
                    </FormGroup>
                  )}

                  <FormGroup label="Select Doctor">
                    <select
                      value={newAppointment.doctorId || ""}
                      onChange={(e) => {
                        const doc = doctors.find((d) => d._id === e.target.value);
                        setNewAppointment({
                          ...newAppointment,
                          doctorId: e.target.value,
                          // The previous doctor's hour is meaningless for the new one;
                          // the date is kept and the new doctor's slots load for it.
                          timeSlot: "",
                          // Picking a doctor first fills in their department.
                          ...(!newAppointment.departmentId && doc && doctorDepartmentId(doc)
                            ? { departmentId: doctorDepartmentId(doc) }
                            : {}),
                        });
                      }}
                      style={inputStyle}
                      required
                    >
                      <option value="">
                        {departmentDoctors.length ? "Select a doctor" : "No doctors in this department"}
                      </option>
                      {departmentDoctors.map((doc) => (
                        <option key={doc._id} value={doc._id}>
                          {doc.fullName || doc.name}
                          {!newAppointment.departmentId && doc.specializationId?.name ? ` (${doc.specializationId.name})` : ""}
                        </option>
                      ))}
                    </select>
                  </FormGroup>

                  <FormGroup label="Patient Name" icon={<User size={16} />}>
                    <input
                      type="text"
                      placeholder="Enter patient full name"
                      value={newAppointment.name}
                      onChange={(e) => setNewAppointment({ ...newAppointment, name: e.target.value })}
                      style={inputStyle}
                      required
                    />
                  </FormGroup>

                  <FormGroup label="Mobile Number" icon={<Phone size={16} />}>
                    <input
                      type="tel"
                      placeholder="Enter mobile number"
                      value={newAppointment.mobileNumber}
                      onChange={(e) => setNewAppointment({ ...newAppointment, mobileNumber: e.target.value })}
                      style={inputStyle}
                      required
                    />
                  </FormGroup>

                  <FormGroup label="Emergency">
                    <input
                      type="checkbox"
                      checked={newAppointment.isEmergency || false}
                      onChange={(e) => setNewAppointment({ ...newAppointment, isEmergency: e.target.checked, date: "", timeSlot: "" })}
                    /> Mark as emergency (books immediately, skips date/time and slot limits — hospital staff only)
                  </FormGroup>

                  {!newAppointment.isEmergency && (
                    <>
                      <FormGroup label="Appointment Date" icon={<Calendar size={16} />}>
                        <DatePicker
                          selected={newAppointment.date ? moment(newAppointment.date, "YYYY-MM-DD").toDate() : null}
                          onChange={(picked) => {
                            const dateStr = moment(picked).format("YYYY-MM-DD");
                            if (monthAvailability[dateStr] === "fully_booked") {
                              alert("All appointments are booked for this date.");
                              return;
                            }
                            if (monthAvailability[dateStr] === "holiday" || monthAvailability[dateStr] === "closed") {
                              alert("The doctor is not available on this date.");
                              return;
                            }
                            setNewAppointment({ ...newAppointment, date: dateStr, timeSlot: "" });
                          }}
                          onMonthChange={(monthDate) => fetchMonthAvailability(newAppointment.doctorId, monthDate)}
                          dayClassName={(d) => {
                            const dateStr = moment(d).format("YYYY-MM-DD");
                            const status = monthAvailability[dateStr];
                            if (status === "fully_booked") return "day-fully-booked";
                            if (status === "holiday" || status === "closed") return "day-closed";
                            return undefined;
                          }}
                          minDate={new Date()}
                          dateFormat="dd MMM yyyy"
                          placeholderText={newAppointment.doctorId ? "Select a date" : "Select a doctor first"}
                          disabled={!newAppointment.doctorId}
                          className="form-control"
                          wrapperClassName="appointment-datepicker-wrapper"
                        />
                        <p style={{ fontSize: "0.78rem", color: "#6b7280", marginTop: "6px" }}>
                          <span style={{ color: "#dc2626" }}>■</span> Fully booked &nbsp;
                          <span style={{ color: "#9ca3af" }}>■</span> Not available
                        </p>
                      </FormGroup>

                      <FormGroup label="Time Slot">
                        <select
                          value={newAppointment.timeSlot}
                          onChange={(e) =>
                            setNewAppointment({ ...newAppointment, timeSlot: e.target.value })
                          }
                          // Locked while the current doctor's slots load, so a
                          // previous doctor's hour can never be picked.
                          disabled={slotsLoading || !newAppointment.doctorId || !newAppointment.date}
                          style={{ ...inputStyle, opacity: slotsLoading ? 0.7 : 1 }}
                          required
                        >
                          <option value="">
                            {!newAppointment.doctorId
                              ? "Select a doctor first"
                              : !newAppointment.date
                                ? "Select a date first"
                                : slotsLoading
                                  ? "Loading slots..."
                                  : availableSlots.length
                                    ? "Select a time slot"
                                    : "No slots available"}
                          </option>

                          {availableSlots.map((slot, index) => (
                            // Hourly blocks ("8-9 PM"), not individual
                            // averageAppointmentTime-sized slots — the server
                            // assigns the actual fine-grained slot inside
                            // whichever hour gets picked. Full hours are
                            // still listed (disabled) so staff can see the
                            // whole day's shape instead of options silently
                            // disappearing.
                            <option key={index} value={slot.startTime} disabled={slot.available === false}>
                              {slot.timeRange}{slot.available === false ? " (Full)" : ""}
                            </option>
                          ))}
                        </select>

                        {!slotsLoading && newAppointment.doctorId && newAppointment.date && availableSlots.length === 0 && (
                          <p style={{ color: "#dc2626", fontSize: "0.85rem", marginTop: "6px" }}>
                            {slotsDayStatus === "holiday"
                              ? "The doctor is on leave on this date — pick another date."
                              : slotsDayStatus === "closed"
                                ? "The doctor doesn't work on this date — pick another date."
                                : newAppointment.date === moment().format("YYYY-MM-DD")
                                  ? "No more slots left today — pick another date."
                                  : "No slots available for this date."}
                          </p>
                        )}
                        {!slotsLoading && availableSlots.length > 0 && availableSlots.every((s) => s.available === false) && (
                          <p style={{ color: "#dc2626", fontSize: "0.85rem", marginTop: "6px" }}>
                            All hours are fully booked for this date
                          </p>
                        )}
                      </FormGroup>
                    </>
                  )}

                  <FormGroup label="Disease / Complaint" icon={<AlertCircle size={16} />}>
                    <input
                      type="text"
                      placeholder="Enter disease or complaint"
                      value={newAppointment.disease}
                      onChange={(e) => setNewAppointment({ ...newAppointment, disease: e.target.value })}
                      style={inputStyle}
                      required
                    />
                  </FormGroup>

                  <button
                    type="submit"
                    disabled={isLoading}
                    style={{
                      width: "100%",
                      padding: "14px",
                      background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
                      color: "white",
                      border: "none",
                      borderRadius: "10px",
                      fontSize: "1rem",
                      fontWeight: "600",
                      cursor: isLoading ? "not-allowed" : "pointer",
                      marginTop: "10px",
                    }}
                  >
                    {isLoading ? "Creating..." : "Create Appointment"}
                  </button>
                </form>
              )}

              {modalType === 'reschedule' && selectedAppointment && (
                <form onSubmit={handleRescheduleSubmit}>
                  <div style={{ marginBottom: '20px', padding: '16px', background: '#f9fafb', borderRadius: '10px' }}>
                    <p style={{ margin: '0 0 8px 0' }}><strong>Patient:</strong> {selectedAppointment.fullName}</p>
                    <p style={{ margin: 0 }}><strong>Current Time:</strong> {selectedAppointment.appointmentTime}</p>
                  </div>

                  <FormGroup label="New Time">
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <select
                        value={rescheduleTime.hours}
                        onChange={(e) => setRescheduleTime({ ...rescheduleTime, hours: e.target.value })}
                        style={inputStyle}
                        required
                      >
                        <option value="">HH</option>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((hour) => (
                          <option key={hour} value={hour}>{hour}</option>
                        ))}
                      </select>
                      <span style={{ fontSize: '1.5rem', fontWeight: 'bold', alignSelf: 'center' }}>:</span>
                      <select
                        value={rescheduleTime.minutes}
                        onChange={(e) => setRescheduleTime({ ...rescheduleTime, minutes: e.target.value })}
                        style={inputStyle}
                        required
                      >
                        <option value="">MM</option>
                        {Array.from({ length: 60 }, (_, i) => (
                          <option key={i} value={i < 10 ? `0${i}` : i}>{i < 10 ? `0${i}` : i}</option>
                        ))}
                      </select>
                      <select
                        value={rescheduleTime.period}
                        onChange={(e) => setRescheduleTime({ ...rescheduleTime, period: e.target.value })}
                        style={inputStyle}
                        required
                      >
                        <option value="AM">AM</option>
                        <option value="PM">PM</option>
                      </select>
                    </div>
                  </FormGroup>

                  <FormGroup label="Reason for Rescheduling">
                    <textarea
                      rows={3}
                      placeholder="Enter reason..."
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      style={{ ...inputStyle, minHeight: '80px', resize: 'vertical' }}
                      required
                    />
                  </FormGroup>

                  <button
                    type="submit"
                    style={{
                      width: '100%',
                      padding: '14px',
                      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '10px',
                      fontSize: '1rem',
                      fontWeight: '600',
                      cursor: 'pointer',
                      marginTop: '10px'
                    }}
                  >
                    Reschedule Appointment
                  </button>
                </form>
              )}

              {modalType === "details" && selectedAppointment && (
                <>
                  {/* MEDICAL SUMMARY — same layout as the IPD details modal */}
                  <div style={summaryCardStyle}>
                    <h3 style={summaryTitleStyle}>
                      <Stethoscope size={22} style={{ color: "#667eea" }} />
                      Medical Summary
                    </h3>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
                      <InfoCard icon={<User size={20} style={{ color: "#667eea" }} />} label="Patient Name" value={selectedAppointment.fullName} />
                      <InfoCard icon={<Phone size={20} style={{ color: "#667eea" }} />} label="Mobile Number" value={selectedAppointment.mobileNumber} />
                      <InfoCard icon={<Stethoscope size={20} style={{ color: "#667eea" }} />} label="Disease" value={selectedAppointment.disease} />
                      <InfoCard
                        icon={<Activity size={20} style={{ color: "#667eea" }} />}
                        label="Status"
                        value={selectedAppointment.isEmergency ? "Emergency" : selectedAppointment.status}
                        valueColor={selectedAppointment.isEmergency || selectedAppointment.status === "Cancelled" ? "#dc2626" : "#059669"}
                      />
                      <InfoCard icon={<Calendar size={20} style={{ color: "#667eea" }} />} label="Appointment Date" value={selectedAppointment.appointmentDate ? moment(selectedAppointment.appointmentDate).format("DD MMM YYYY") : "—"} />
                      <InfoCard icon={<Clock size={20} style={{ color: "#667eea" }} />} label="Appointment Time" value={selectedAppointment.appointmentTime} />
                    </div>
                  </div>

                  <div style={notesCardStyle}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                      <h4 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                        <FileText size={18} style={{ color: "#667eea" }} /> Consultation Details
                      </h4>
                      {!isDetailsEditMode && (
                        <button onClick={() => setIsDetailsEditMode(true)} style={editDetailsBtnStyle}>
                          <Edit3 size={14} /> Edit Details
                        </button>
                      )}
                    </div>

                    {isDetailsEditMode ? (
                      <ClinicalNoteForm
                        submitLabel="Submit Details"
                        showNextAppointmentDate
                        existingLabReportUrl={selectedAppointment.labReportFile}
                        medicineHistory={medicineHistory}
                        initialValues={{
                          nextAppointmentDate: selectedAppointment.nextAppointmentDate,
                          labReport: selectedAppointment.labReportNotes,
                          complaints: selectedAppointment.chiefComplaints,
                          labInvestigations: selectedAppointment.labInvestigations,
                          advice: selectedAppointment.advice,
                          remarks: selectedAppointment.doctorRemarks,
                          prescriptions: selectedAppointment.prescriptions,
                        }}
                        saving={detailsSaving}
                        onSubmit={handleDetailsSubmit}
                        onCancel={() => setIsDetailsEditMode(false)}
                      />
                    ) : (
                      <ClinicalNoteCard
                        note={{
                          labReport: selectedAppointment.labReportNotes,
                          labReportFile: selectedAppointment.labReportFile,
                          complaints: selectedAppointment.chiefComplaints,
                          probableDiagnosis: selectedAppointment.probableDiagnosis,
                          labInvestigations: selectedAppointment.labInvestigations,
                          advice: selectedAppointment.advice,
                          remarks: selectedAppointment.doctorRemarks,
                          nextAppointmentDate: selectedAppointment.nextAppointmentDate,
                          prescriptions: selectedAppointment.prescriptions,
                          legacyPrescription: selectedAppointment.prescriptionList,
                        }}
                      />
                    )}
                  </div>
                </>
              )}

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

// Helper Components and Styles
const FormGroup = ({ label, icon, children }) => (
  <div style={{ marginBottom: '20px' }}>
    <label style={{
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      fontSize: '0.9rem',
      fontWeight: '600',
      color: '#374151',
      marginBottom: '8px'
    }}>
      {icon && <span style={{ color: '#667eea' }}>{icon}</span>}
      {label}
    </label>
    {children}
  </div>
);

const inputStyle = {
  width: '100%',
  padding: '12px 14px',
  border: '2px solid #e5e7eb',
  borderRadius: '10px',
  fontSize: '0.9rem',
  fontFamily: 'Inter, sans-serif',
  transition: 'all 0.3s ease',
  background: '#f9fafb'
};

const thStyle = {
  padding: '12px',
  textAlign: 'left',
  fontSize: '0.78rem',
  fontWeight: '600',
  color: '#6b7280',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  whiteSpace: 'nowrap',
  borderBottom: '2px solid #f3f4f6'
};

// Compact rows: tight padding, centred vertically.
const tdStyle = {
  padding: '10px 12px',
  fontSize: '0.88rem',
  color: '#374151',
  verticalAlign: 'middle'
};

// Check In / Check Out — one line, never wrapping.
const inOutBtnStyle = {
  padding: '5px 12px',
  border: 'none',
  borderRadius: '6px',
  fontSize: '0.8rem',
  fontWeight: '600',
  whiteSpace: 'nowrap',
  color: 'white'
};

const summaryCardStyle = {
  background: 'white',
  padding: 20,
  borderRadius: 12,
  border: '1px solid #e5e7eb',
  marginBottom: 24,
  boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
};

const summaryTitleStyle = {
  marginBottom: 12,
  fontSize: '1.1rem',
  fontWeight: 700,
  color: '#374151',
  display: 'flex',
  alignItems: 'center',
  gap: 8
};

const notesCardStyle = {
  background: '#f9fafb',
  padding: 20,
  borderRadius: 12,
  border: '1px solid #e5e7eb'
};

const editDetailsBtnStyle = {
  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
  color: 'white',
  padding: '8px 14px',
  borderRadius: 8,
  border: 'none',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontSize: '0.85rem',
  fontWeight: 600
};

const actionBtnStyle = {
  width: '30px',
  height: '30px',
  flexShrink: 0,
  border: 'none',
  background: '#f3f4f6',
  borderRadius: '8px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  color: '#6b7280',
  transition: 'all 0.3s ease'
};

export default Appointments;