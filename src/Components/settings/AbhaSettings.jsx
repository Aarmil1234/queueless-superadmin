import React, { useState, useEffect } from "react";
import { ShieldCheck } from "lucide-react";
import { apiRequest } from "../../reusable";

const AbhaSettings = () => {
  const [hospitalId, setHospitalId] = useState(null);
  const [abdmEnabled, setAbdmEnabled] = useState(false);
  const [abdmHfrId, setAbdmHfrId] = useState("");
  const [abdmEnvironment, setAbdmEnvironment] = useState("sandbox");
  const [abdmSaving, setAbdmSaving] = useState(false);

  useEffect(() => {
    const hospitalCookie = document.cookie
      .split("; ")
      .find((row) => row.startsWith("hospitalId="))
      ?.split("=")[1];
    setHospitalId(hospitalCookie);

    if (hospitalCookie) {
      apiRequest("post", "admin/abdm/settings/get", { hospitalId: hospitalCookie })
        .then((res) => {
          setAbdmEnabled(!!res?.data?.enabled);
          setAbdmHfrId(res?.data?.hfrId || "");
          setAbdmEnvironment(res?.data?.environment || "sandbox");
        })
        .catch((err) => console.error("Error loading ABDM settings:", err));
    }
  }, []);

  const handleAbdmToggle = async (nextEnabled) => {
    setAbdmSaving(true);
    try {
      await apiRequest("post", "admin/abdm/settings/update", {
        hospitalId, enabled: nextEnabled, hfrId: abdmHfrId, environment: abdmEnvironment,
      });
      setAbdmEnabled(nextEnabled);
    } catch (err) {
      alert("Failed to update ABHA integration setting: " + (err.message || "Please try again."));
    } finally {
      setAbdmSaving(false);
    }
  };

  const handleAbdmDetailsSave = async () => {
    setAbdmSaving(true);
    try {
      await apiRequest("post", "admin/abdm/settings/update", {
        hospitalId, enabled: abdmEnabled, hfrId: abdmHfrId, environment: abdmEnvironment,
      });
      alert("ABHA integration details saved.");
    } catch (err) {
      alert("Failed to save ABHA details: " + (err.message || "Please try again."));
    } finally {
      setAbdmSaving(false);
    }
  };

  return (
    <div style={{
      background: 'white', padding: '32px', borderRadius: '16px',
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)', border: '1px solid #f3f4f6'
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: abdmEnabled ? '24px' : 0, paddingBottom: abdmEnabled ? '20px' : 0,
        borderBottom: abdmEnabled ? '2px solid #f3f4f6' : 'none'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '12px',
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <ShieldCheck size={24} style={{ color: 'white' }} />
          </div>
          <div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: '700', color: '#1f2937', margin: 0 }}>ABHA Integration</h3>
            <p style={{ fontSize: '0.85rem', color: '#6b7280', margin: 0 }}>
              Link patients to India's Ayushman Bharat Health Account (ABDM)
            </p>
          </div>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={abdmEnabled}
            disabled={abdmSaving}
            onChange={(e) => handleAbdmToggle(e.target.checked)}
            style={{ width: '20px', height: '20px', cursor: 'pointer' }}
          />
        </label>
      </div>

      {abdmEnabled && (
        <div>
          <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>
            Environment
          </label>
          <select
            value={abdmEnvironment}
            onChange={(e) => setAbdmEnvironment(e.target.value)}
            style={{ width: '100%', padding: '12px 16px', border: '2px solid #e5e7eb', borderRadius: '10px', fontSize: '1rem', marginBottom: '16px' }}
          >
            <option value="sandbox">Sandbox (testing)</option>
            <option value="production">Production</option>
          </select>

          <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>
            Health Facility Registry (HFR) ID
          </label>
          <input
            type="text"
            placeholder="Required before going to production"
            value={abdmHfrId}
            onChange={(e) => setAbdmHfrId(e.target.value)}
            style={{ width: '100%', padding: '14px 16px', border: '2px solid #e5e7eb', borderRadius: '10px', fontSize: '1rem', marginBottom: '16px' }}
          />

          <button
            onClick={handleAbdmDetailsSave}
            disabled={abdmSaving}
            style={{
              width: '100%', padding: '14px', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: 'white', border: 'none', borderRadius: '10px', fontSize: '1rem', fontWeight: '600',
              cursor: abdmSaving ? 'not-allowed' : 'pointer'
            }}
          >
            {abdmSaving ? 'Saving...' : 'Save ABHA Details'}
          </button>

          <p style={{ fontSize: '0.8rem', color: '#6b7280', marginTop: '12px', marginBottom: 0 }}>
            Patients will be able to link their ABHA ID once this hospital is registered on the Health Facility Registry and sandbox credentials are configured.
          </p>
        </div>
      )}
    </div>
  );
};

export default AbhaSettings;
