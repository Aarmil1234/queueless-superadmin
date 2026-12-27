import React from "react";
import { Button, Form } from "react-bootstrap";
import { Plus, Trash2 } from "lucide-react";

const DAYS = [
  { key: "monday", label: "Monday" },
  { key: "tuesday", label: "Tuesday" },
  { key: "wednesday", label: "Wednesday" },
  { key: "thursday", label: "Thursday" },
  { key: "friday", label: "Friday" },
  { key: "saturday", label: "Saturday" },
  { key: "sunday", label: "Sunday" },
];

// Default shown for a brand-new doctor — Mon-Fri 9-5, closed weekends —
// matches the backend's own fallback (setDoctorWorkingHour in
// app/helper/appointmentHelper.js) so a doctor added without ever touching
// this editor still ends up with the same sensible default either way.
export const DEFAULT_WORKING_HOURS = DAYS.reduce((acc, { key }) => {
  const isWeekday = key !== "saturday" && key !== "sunday";
  acc[key] = { isAvailable: isWeekday, shifts: isWeekday ? [{ start: "09:00", end: "17:00" }] : [] };
  return acc;
}, {});

// Controlled editor for a doctor's recurring weekly availability: each day
// is either closed, or has one or more independent shifts (e.g. 09:00-13:00
// and 15:00-17:00) rather than one window with a break carved out of it —
// matches how a doctor actually describes their day.
const WorkingHoursEditor = ({ value, onChange }) => {
  const workingHours = value || DEFAULT_WORKING_HOURS;

  const updateDay = (dayKey, patch) => {
    onChange({ ...workingHours, [dayKey]: { ...workingHours[dayKey], ...patch } });
  };

  const toggleAvailable = (dayKey) => {
    const day = workingHours[dayKey] || { isAvailable: false, shifts: [] };
    const nowAvailable = !day.isAvailable;
    updateDay(dayKey, {
      isAvailable: nowAvailable,
      shifts: nowAvailable && day.shifts.length === 0 ? [{ start: "09:00", end: "17:00" }] : day.shifts,
    });
  };

  const addShift = (dayKey) => {
    const day = workingHours[dayKey] || { isAvailable: true, shifts: [] };
    updateDay(dayKey, { shifts: [...day.shifts, { start: "09:00", end: "17:00" }] });
  };

  const removeShift = (dayKey, index) => {
    const day = workingHours[dayKey];
    updateDay(dayKey, { shifts: day.shifts.filter((_, i) => i !== index) });
  };

  const updateShift = (dayKey, index, field, time) => {
    const day = workingHours[dayKey];
    const shifts = day.shifts.map((s, i) => (i === index ? { ...s, [field]: time } : s));
    updateDay(dayKey, { shifts });
  };

  return (
    <div>
      {DAYS.map(({ key, label }) => {
        const day = workingHours[key] || { isAvailable: false, shifts: [] };
        return (
          <div key={key} style={{ borderBottom: "1px solid #f3f4f6", padding: "10px 0" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Form.Check
                type="switch"
                id={`avail-${key}`}
                label={<strong>{label}</strong>}
                checked={day.isAvailable}
                onChange={() => toggleAvailable(key)}
              />
              {day.isAvailable && (
                <Button size="sm" variant="outline-primary" onClick={() => addShift(key)}>
                  <Plus size={14} /> Add shift
                </Button>
              )}
            </div>

            {!day.isAvailable && (
              <p style={{ margin: "4px 0 0 44px", color: "#9ca3af", fontSize: "0.85rem" }}>Closed</p>
            )}

            {day.isAvailable && day.shifts.map((shift, idx) => (
              <div key={idx} style={{ display: "flex", alignItems: "center", gap: "8px", margin: "8px 0 0 44px" }}>
                <Form.Control
                  type="time"
                  value={shift.start}
                  onChange={(e) => updateShift(key, idx, "start", e.target.value)}
                  style={{ maxWidth: "140px" }}
                />
                <span>to</span>
                <Form.Control
                  type="time"
                  value={shift.end}
                  onChange={(e) => updateShift(key, idx, "end", e.target.value)}
                  style={{ maxWidth: "140px" }}
                />
                <Button size="sm" variant="outline-danger" onClick={() => removeShift(key, idx)}>
                  <Trash2 size={14} />
                </Button>
              </div>
            ))}

            {day.isAvailable && day.shifts.length === 0 && (
              <p style={{ margin: "4px 0 0 44px", color: "#dc2626", fontSize: "0.85rem" }}>
                No shifts added — doctor won't have any bookable slots this day.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default WorkingHoursEditor;
