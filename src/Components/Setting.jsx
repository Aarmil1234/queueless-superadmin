import React, { useState } from "react";
import { ShieldCheck, FileStack, Building2, Stethoscope, Receipt } from "lucide-react";
import AbhaSettings from "./settings/AbhaSettings";
import CertificateTemplates from "./CertificateTemplates";
import DepartmentSettings from "./settings/DepartmentSettings";
import DoctorSettings from "./settings/DoctorSettings";
import ChargeMasterSettings from "./settings/ChargeMasterSettings";

// Order matters here — this is the order the tabs render in.
// Appointment duration is per doctor (Doctors tab), not a hospital setting —
// slots, booking and the live queue all use each doctor's averageAppointmentTime.
const CATEGORIES = [
  { key: "doctors", label: "Doctors", description: "Doctors and their appointment duration", icon: Stethoscope, color: "#8b5cf6" },
  { key: "abha", label: "ABHA", description: "Ayushman Bharat integration", icon: ShieldCheck, color: "#10b981" },
  { key: "certificate", label: "Certificate", description: "Templates for issuing certificates", icon: FileStack, color: "#f59e0b" },
  { key: "department", label: "Department", description: "Manage hospital departments", icon: Building2, color: "#06b6d4" },
  { key: "charges", label: "Charges", description: "Manage standard billing charges", icon: Receipt, color: "#ec4899" },
];

const Setting = () => {
  const [activeKey, setActiveKey] = useState(CATEGORIES[0].key);

  return (
    <div style={{
      padding: '30px',
      background: '#f8f9fa',
      minHeight: '100vh',
      marginLeft: '280px',
      marginTop: '80px',
      fontFamily: 'Inter, sans-serif'
    }}>
      <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: '#1f2937', margin: '0 0 24px 0' }}>Settings</h1>

      {/* Horizontal tabs — scrolls sideways on narrow screens */}
      <div
        role="tablist"
        aria-label="Settings sections"
        style={{
          display: 'flex', gap: '4px', overflowX: 'auto',
          background: 'white', borderRadius: '14px', border: '1px solid #f3f4f6',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)', padding: '6px', marginBottom: '24px',
        }}
      >
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isActive = cat.key === activeKey;
          return (
            <button
              key={cat.key}
              role="tab"
              aria-selected={isActive}
              title={cat.description}
              onClick={() => setActiveKey(cat.key)}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0,
                padding: '10px 16px', border: 'none', borderRadius: '10px', cursor: 'pointer',
                background: isActive ? `${cat.color}14` : 'transparent',
                color: isActive ? cat.color : '#4b5563',
                fontWeight: isActive ? 700 : 600, fontSize: '0.9rem', whiteSpace: 'nowrap',
                boxShadow: isActive ? `inset 0 -2px 0 ${cat.color}` : 'none',
              }}
            >
              <Icon size={17} />
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Active panel */}
      <div>
        {activeKey === "abha" && <AbhaSettings />}
        {activeKey === "certificate" && <CertificateTemplates />}
        {activeKey === "doctors" && <DoctorSettings />}
        {activeKey === "department" && <DepartmentSettings />}
        {activeKey === "charges" && <ChargeMasterSettings />}
      </div>
    </div>
  );
};

export default Setting;
