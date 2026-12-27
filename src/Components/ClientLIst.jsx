import React, { useEffect, useState } from "react";
import { 
  Users, 
  Search, 
  Calendar,
  Clock,
  FileText,
  Filter,
  Download,
  Eye,
  Phone,
  Mail,
  MapPin,
  Activity,
  ShieldCheck
} from "lucide-react";
import { apiRequest, readDepartmentId } from "../reusable";
import moment from "moment";
import Pagination from "./Pagination";
import useDebouncedValue from "../hooks/useDebouncedValue";
import usePagedList from "../hooks/usePagedList";
import { ClinicalNoteCard } from "./ClinicalNoteForm";
import DateRangeFilter, { EMPTY_DATE_RANGE, dateRangeKey, dateRangeParams } from "./DateRangeFilter";

const recordBadgeStyle = (background, color) => ({
  padding: '3px 10px',
  background,
  color,
  borderRadius: '6px',
  fontSize: '0.75rem',
  fontWeight: 700,
});

const ClientList = () => {
  const [hospitalId, setHospitalId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [dateRange, setDateRange] = useState(EMPTY_DATE_RANGE);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);

  // ABHA linking (ABDM M1)
  const [abhaMode, setAbhaMode] = useState(null); // null | 'link' | 'create' | 'verify'
  const [abhaNumberInput, setAbhaNumberInput] = useState("");
  const [abhaAddressInput, setAbhaAddressInput] = useState("");
  const [aadhaarInput, setAadhaarInput] = useState("");
  const [abhaTxnId, setAbhaTxnId] = useState("");
  const [abhaOtpInput, setAbhaOtpInput] = useState("");
  const [abhaBusy, setAbhaBusy] = useState(false);
  // ABHA login/lookup (fetch an existing ABHA's profile via OTP)
  const [abhaLoginHint, setAbhaLoginHint] = useState("abha-number");
  const [abhaLoginIdInput, setAbhaLoginIdInput] = useState("");
  const [abhaLoginTxnId, setAbhaLoginTxnId] = useState("");
  const [abhaLoginOtpInput, setAbhaLoginOtpInput] = useState("");
  const [abhaLoginTToken, setAbhaLoginTToken] = useState("");
  const [abhaLoginAccounts, setAbhaLoginAccounts] = useState([]);
  // Care context linking (push a consultation onto the patient's ABHA)
  const [linkingCareContextId, setLinkingCareContextId] = useState(null);
  // Whether this hospital has ABHA turned on in Settings — every ABHA UI
  // element below is gated on this, same per-component fetch pattern
  // AbhaSettings.jsx itself uses (no shared context exists in this app).
  const [abhaEnabled, setAbhaEnabled] = useState(false);

  useEffect(() => {
    const hospitalCookie = document.cookie
      .split("; ")
      .find(row => row.startsWith("hospitalId="))
      ?.split("=")[1];
    setHospitalId(hospitalCookie);

    if (hospitalCookie) {
      apiRequest("post", "admin/abdm/settings/get", { hospitalId: hospitalCookie })
        .then((res) => setAbhaEnabled(!!res?.data?.enabled))
        .catch((err) => {
          console.error("Failed to fetch ABHA setting:", err.message);
          setAbhaEnabled(false);
        });
    }
  }, []);

  // Patients are grouped (by mobile number), searched, date-filtered and
  // paginated server-side (admin/patients/list) — this page used to
  // download every appointment and do all of that in the browser.
  const [summary, setSummary] = useState({ totalPatients: 0, totalAppointments: 0 });
  const debouncedSearch = useDebouncedValue(searchTerm);
  const patientQuery = {
    search: debouncedSearch.trim() || undefined,
    departmentId: readDepartmentId() || undefined,
    ...dateRangeParams(dateRange),
  };
  const patientList = usePagedList(
    async ({ page, limit }) => {
      const res = await apiRequest("post", "admin/patients/list", { hospitalId, ...patientQuery, page, limit }, false);
      const data = res?.data || {};
      setSummary({ totalPatients: data.totalPatients || 0, totalAppointments: data.totalAppointments || 0 });
      return { rows: data.patients || [], totalRecords: res?.pagination?.totalRecords || 0 };
    },
    { filtersKey: `${debouncedSearch}|${dateRangeKey(dateRange)}`, enabled: !!hospitalId, cacheKey: "patients" }
  );
  const patientsArray = patientList.rows;
  const isLoading = patientList.loading;

  // Past medical records (OPD notes + IPD rounds: prescriptions, lab reports,
  // advice, suggested next appointment), loaded when a patient is opened.
  const [records, setRecords] = useState({ loading: false, items: [], suggestedNext: null, error: null });
  const latestRecordsRequest = React.useRef(0);

  const loadPatientRecords = async (patient) => {
    const requestId = ++latestRecordsRequest.current;
    setRecords({ loading: true, items: [], suggestedNext: null, error: null });
    try {
      const res = await apiRequest("post", "admin/patients/records", {
        hospitalId, mobileNumber: patient.phone, userId: patient.userId || undefined,
      }, false);
      if (requestId !== latestRecordsRequest.current) return; // another patient was opened
      setRecords({
        loading: false,
        items: res?.data?.records || [],
        suggestedNext: res?.data?.suggestedNextAppointmentDate || null,
        error: null,
      });
    } catch (err) {
      if (requestId !== latestRecordsRequest.current) return;
      setRecords({ loading: false, items: [], suggestedNext: null, error: err?.message || "Could not load medical records." });
    }
  };

  const viewPatientDetails = (patient) => {
    setSelectedPatient(patient);
    setShowDetailsModal(true);
    loadPatientRecords(patient);
    setAbhaMode(null);
    setAbhaNumberInput("");
    setAbhaAddressInput("");
    setAadhaarInput("");
    setAbhaTxnId("");
    setAbhaOtpInput("");
  };

  const handleLinkExistingAbha = async () => {
    if (!abhaNumberInput && !abhaAddressInput) {
      alert("Enter an ABHA number or ABHA address.");
      return;
    }
    setAbhaBusy(true);
    try {
      const res = await apiRequest("post", "admin/abha/linkExisting", {
        hospitalId, userId: selectedPatient.userId,
        abhaNumber: abhaNumberInput, abhaAddress: abhaAddressInput,
      });
      setSelectedPatient((prev) => ({ ...prev, abhaNumber: res?.data?.abhaNumber, abhaAddress: res?.data?.abhaAddress }));
      setAbhaMode(null);
      alert("ABHA linked successfully.");
    } catch (err) {
      alert("Failed to link ABHA: " + (err.message || "Please try again."));
    } finally {
      setAbhaBusy(false);
    }
  };

  const handleRequestAadhaarOtp = async () => {
    if (!/^\d{12}$/.test(aadhaarInput)) {
      alert("Enter a valid 12-digit Aadhaar number.");
      return;
    }
    setAbhaBusy(true);
    try {
      const res = await apiRequest("post", "admin/abha/requestAadhaarOtp", { hospitalId, aadhaarNumber: aadhaarInput });
      setAbhaTxnId(res?.data?.txnId || "");
      setAbhaMode("verify");
    } catch (err) {
      alert("Failed to request OTP: " + (err.message || "Please try again."));
    } finally {
      setAbhaBusy(false);
    }
  };

  const handleVerifyAadhaarOtp = async () => {
    if (!abhaOtpInput) {
      alert("Enter the OTP sent to the Aadhaar-registered mobile number.");
      return;
    }
    setAbhaBusy(true);
    try {
      const res = await apiRequest("post", "admin/abha/verifyAadhaarOtp", {
        hospitalId, userId: selectedPatient.userId, txnId: abhaTxnId, otp: abhaOtpInput,
      });
      setSelectedPatient((prev) => ({ ...prev, abhaNumber: res?.data?.abhaNumber, abhaAddress: res?.data?.abhaAddress }));
      setAbhaMode(null);
      alert("ABHA created and linked successfully.");
    } catch (err) {
      alert("Failed to verify OTP / complete enrollment: " + (err.message || "Please try again."));
    } finally {
      setAbhaBusy(false);
    }
  };

  const handleUnlinkAbha = async () => {
    if (!window.confirm("Unlink this patient's ABHA ID?")) return;
    setAbhaBusy(true);
    try {
      await apiRequest("post", "admin/abha/unlink", { hospitalId, userId: selectedPatient.userId });
      setSelectedPatient((prev) => ({ ...prev, abhaNumber: null, abhaAddress: null }));
    } catch (err) {
      alert("Failed to unlink ABHA: " + (err.message || "Please try again."));
    } finally {
      setAbhaBusy(false);
    }
  };

  // ---- ABHA lookup via login (fetch an existing ABHA by Aadhaar/mobile/ABHA number) ----

  const handleRequestLoginOtp = async () => {
    if (!abhaLoginIdInput) {
      alert("Enter a value to look up.");
      return;
    }
    setAbhaBusy(true);
    try {
      const res = await apiRequest("post", "admin/abha/login/requestOtp", {
        hospitalId, loginHint: abhaLoginHint, loginId: abhaLoginIdInput,
      });
      setAbhaLoginTxnId(res?.data?.txnId || "");
      setAbhaMode("loginVerify");
    } catch (err) {
      alert("Failed to request OTP: " + (err.message || "Please try again."));
    } finally {
      setAbhaBusy(false);
    }
  };

  const handleVerifyLoginOtp = async () => {
    if (!abhaLoginOtpInput) {
      alert("Enter the OTP.");
      return;
    }
    setAbhaBusy(true);
    try {
      const res = await apiRequest("post", "admin/abha/login/verifyOtp", {
        hospitalId, txnId: abhaLoginTxnId, otp: abhaLoginOtpInput,
      });
      setAbhaLoginTToken(res?.data?.tToken || "");
      const accounts = res?.data?.accounts || [];
      setAbhaLoginAccounts(accounts);
      if (accounts.length === 1) {
        await handleSelectAbhaAccount(accounts[0].ABHANumber || accounts[0].abhaNumber);
      } else {
        setAbhaMode("loginSelect");
      }
    } catch (err) {
      alert("Failed to verify OTP: " + (err.message || "Please try again."));
    } finally {
      setAbhaBusy(false);
    }
  };

  const handleSelectAbhaAccount = async (abhaNumber) => {
    setAbhaBusy(true);
    try {
      const res = await apiRequest("post", "admin/abha/login/selectAccount", {
        hospitalId, userId: selectedPatient.userId, tToken: abhaLoginTToken, abhaNumber,
      });
      setSelectedPatient((prev) => ({ ...prev, abhaNumber: res?.data?.abhaNumber, abhaAddress: res?.data?.abhaAddress }));
      setAbhaMode(null);
      alert("ABHA profile fetched and linked successfully.");
    } catch (err) {
      alert("Failed to fetch profile: " + (err.message || "Please try again."));
    } finally {
      setAbhaBusy(false);
    }
  };

  // ---- Care context linking (push a consultation onto the patient's ABHA) ----

  const handlePushCareContext = async (appointmentDetailId) => {
    setLinkingCareContextId(appointmentDetailId);
    try {
      await apiRequest("post", "admin/abha/careContext/link", { hospitalId, appointmentDetailId });
      setSelectedPatient((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) =>
          a.appointmentDetailId === appointmentDetailId || a._id === appointmentDetailId
            ? { ...a, careContextLinkedAt: new Date().toISOString() }
            : a
        ),
      }));
      alert("Pushed to the patient's ABHA successfully.");
    } catch (err) {
      alert("Failed to push to ABHA: " + (err.message || "Please try again."));
    } finally {
      setLinkingCareContextId(null);
    }
  };

  // Exports EVERY patient matching the current search/date filter — not
  // just the page on screen (the request omits `page`, so it's unpaginated).
  const handleExport = async () => {
    let allPatients = [];
    try {
      const res = await apiRequest("post", "admin/patients/list", { hospitalId, ...patientQuery }, false);
      allPatients = res?.data?.patients || [];
    } catch (err) {
      alert("Failed to export patients: " + (err?.message || "Please try again."));
      return;
    }
    if (allPatients.length === 0) {
      alert("No patients to export.");
      return;
    }

    const headers = ["Name", "Phone", "Email", "Total Visits", "Last Visit", "Next Visit", "Diseases"];
    const escapeCsv = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const rows = allPatients.map((p) => [
      p.name, p.phone, p.email, p.totalVisits, p.lastVisit, p.nextVisit, p.diseases.join("; ")
    ].map(escapeCsv).join(","));

    const csvContent = [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `patients_${moment().format("YYYY-MM-DD")}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{
      padding: '30px',
      background: '#f8f9fa',
      minHeight: '100vh',
      marginLeft: '280px',
      marginTop: '80px',
      fontFamily: 'Inter, sans-serif'
    }}>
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
              <Users size={28} style={{ color: '#667eea' }} />
              Patients Directory
              {/* Total for the current search / date filter */}
              <span
                title={`${summary.totalAppointments} visits`}
                style={{
                  padding: '4px 12px',
                  background: '#eef2ff',
                  color: '#4f46e5',
                  borderRadius: '999px',
                  fontSize: '0.85rem',
                  fontWeight: '700',
                  whiteSpace: 'nowrap'
                }}
              >
                {summary.totalPatients} {summary.totalPatients === 1 ? 'patient' : 'patients'}
              </span>
            </h1>
            <p style={{
              fontSize: '0.9rem',
              color: '#6b7280',
              margin: 0
            }}>Complete list of all registered patients</p>
          </div>
          
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button
              onClick={handleExport}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 20px',
                background: 'white',
                border: '2px solid #e5e7eb',
                borderRadius: '10px',
                fontSize: '0.9rem',
                fontWeight: '600',
                color: '#374151',
                cursor: 'pointer'
              }}
            >
              <Download size={18} />
              Export
            </button>
          </div>
        </div>

        {/* Filters */}
        <div style={{
          marginTop: '20px',
          display: 'flex',
          gap: '12px',
          flexWrap: 'wrap'
        }}>
          <div style={{ position: 'relative', flex: '1', minWidth: '280px' }}>
            <Search size={18} style={{
              position: 'absolute',
              left: '14px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#9ca3af'
            }} />
            <input
              type="text"
              placeholder="Search by patient name..."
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

          <DateRangeFilter value={dateRange} onChange={setDateRange} />
        </div>
      </div>

      {/* Patients Table */}
      {/* Full spinner only on the first load — paging keeps rows visible */}
      {isLoading && patientsArray.length === 0 ? (
        <div style={{
          background: 'white',
          borderRadius: '16px',
          padding: '60px',
          textAlign: 'center',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
          border: '1px solid #f3f4f6'
        }}>
          <div style={{
            width: '50px',
            height: '50px',
            border: '4px solid #f3f4f6',
            borderTop: '4px solid #667eea',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
            margin: '0 auto 20px'
          }}></div>
          <p style={{ color: '#6b7280' }}>Loading patients...</p>
        </div>
      ) : patientsArray.length === 0 ? (

        <div style={{
          background: 'white',
          borderRadius: '16px',
          padding: '60px',
          textAlign: 'center',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
          border: '1px solid #f3f4f6'
        }}>
          <Users size={48} style={{ color: '#d1d5db', marginBottom: '16px' }} />
          <p style={{ fontSize: '1.1rem', color: '#6b7280', margin: 0 }}>No patients found</p>
        </div>
      ) : (
        <div style={{
          background: 'white',
          borderRadius: '16px',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
          border: '1px solid #f3f4f6',
          overflow: 'hidden'
        }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="qs-table" style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.9rem'
            }}>
              <thead>
                <tr style={{
                  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  color: 'white'
                }}>
                  <th style={{
                    padding: '16px 20px',
                    textAlign: 'left',
                    fontWeight: '600',
                    fontSize: '0.9rem'
                  }}>Patient Name</th>
                  <th style={{
                    padding: '16px 20px',
                    textAlign: 'left',
                    fontWeight: '600',
                    fontSize: '0.9rem'
                  }}>Phone</th>
                  <th style={{
                    padding: '16px 20px',
                    textAlign: 'center',
                    fontWeight: '600',
                    fontSize: '0.9rem'
                  }}>Total Visits</th>
                  <th style={{
                    padding: '16px 20px',
                    textAlign: 'left',
                    fontWeight: '600',
                    fontSize: '0.9rem'
                  }}>Last Visit</th>
                  <th style={{
                    padding: '16px 20px',
                    textAlign: 'left',
                    fontWeight: '600',
                    fontSize: '0.9rem'
                  }}>Next Visit</th>
                  <th style={{
                    padding: '16px 20px',
                    textAlign: 'left',
                    fontWeight: '600',
                    fontSize: '0.9rem'
                  }}>Conditions</th>
                  <th style={{
                    padding: '16px 20px',
                    textAlign: 'center',
                    fontWeight: '600',
                    fontSize: '0.9rem'
                  }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {patientsArray.map((patient, index) => (
                  <tr
                    key={patient.id}
                    style={{
                      borderBottom: '1px solid #f3f4f6',
                      transition: 'background 0.2s ease',
                      background: index % 2 === 0 ? 'white' : '#f9fafb'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = '#f3f4f6';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = index % 2 === 0 ? 'white' : '#f9fafb';
                    }}
                  >
                    <td style={{
                      padding: '16px 20px'
                    }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px'
                      }}>
                        <div style={{
                          width: '32px', flexShrink: 0,
                          height: '32px',
                          borderRadius: '8px',
                          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'white',
                          fontSize: '0.85rem',
                          fontWeight: '700',
                          flexShrink: 0
                        }}>
                          {patient.name.charAt(0).toUpperCase()}
                        </div>
                        <span style={{
                          fontWeight: '600',
                          color: '#1f2937'
                        }}>{patient.name}</span>
                      </div>
                    </td>
                    <td style={{
                      padding: '16px 20px',
                      color: '#6b7280'
                    }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}>
                        <Phone size={14} />
                        {patient.phone}
                      </div>
                    </td>
                    <td style={{
                      padding: '16px 20px',
                      textAlign: 'center'
                    }}>
                      <span style={{
                        padding: '4px 12px',
                        background: '#ede9fe',
                        color: '#7c3aed',
                        borderRadius: '20px',
                        fontSize: '0.85rem',
                        fontWeight: '600'
                      }}>
                        {patient.totalVisits}
                      </span>
                    </td>
                    <td style={{
                      padding: '16px 20px',
                      color: '#1f2937',
                      fontWeight: '500'
                    }}>
                      {patient.lastVisit}
                    </td>
                    <td style={{
                      padding: '16px 20px',
                      color: patient.nextVisitAt ? '#059669' : '#9ca3af',
                      fontWeight: '500'
                    }}>
                      {patient.nextVisit || '—'}
                    </td>
                    <td style={{
                      padding: '16px 20px'
                    }}>
                      <div style={{
                        display: 'flex',
                        flexWrap: 'nowrap',
                        gap: '6px'
                      }}>
                        {patient.diseases.slice(0, 2).map((disease, idx) => (
                          <span
                            key={idx}
                            style={{
                              padding: '4px 10px',
                              background: '#fef3c7',
                              color: '#92400e',
                              borderRadius: '6px',
                              fontSize: '0.75rem',
                              fontWeight: '600',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {disease}
                          </span>
                        ))}
                        {patient.diseases.length > 2 && (
                          <span style={{
                            padding: '4px 10px',
                            background: '#f3f4f6',
                            color: '#6b7280',
                            borderRadius: '6px',
                            fontSize: '0.75rem',
                            fontWeight: '600',
                            whiteSpace: 'nowrap'
                          }}>
                            +{patient.diseases.length - 2}
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{
                      padding: '16px 20px',
                      textAlign: 'center'
                    }}>
                      <button
                        onClick={() => viewPatientDetails(patient)}
                        style={{
                          padding: '8px 16px',
                          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                          color: 'white',
                          border: 'none',
                          borderRadius: '8px',
                          fontSize: '0.85rem',
                          fontWeight: '600',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'all 0.3s ease'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.transform = 'translateY(-2px)';
                          e.currentTarget.style.boxShadow = '0 6px 20px rgba(102, 126, 234, 0.4)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = 'translateY(0)';
                          e.currentTarget.style.boxShadow = 'none';
                        }}
                      >
                        <Eye size={16} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={patientList.page}
            limit={patientList.pageSize}
            totalRecords={patientList.totalRecords}
            onPageChange={patientList.setPage}
            onLimitChange={patientList.setPageSize}
            loading={isLoading}
            label="patients"
          />
        </div>
      )}

      {/* Patient Details Modal */}
      {showDetailsModal && selectedPatient && (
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
            maxWidth: '800px',
            width: '100%',
            maxHeight: '90vh',
            overflow: 'auto',
            boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '24px',
              borderBottom: '2px solid #f3f4f6',
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              color: 'white',
              borderRadius: '16px 16px 0 0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{
                margin: 0,
                fontSize: '1.3rem',
                fontWeight: '700',
                display: 'flex',
                alignItems: 'center',
                gap: '10px'
              }}>
                <FileText size={24} />
                Patient History - {selectedPatient.name}
              </h3>
              <button
                onClick={() => setShowDetailsModal(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'white',
                  cursor: 'pointer',
                  fontSize: '1.5rem',
                  padding: '8px',
                  lineHeight: 1
                }}
              >
                ×
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '24px' }}>
              {/* Patient Info Summary */}
              <div style={{
                background: '#f9fafb',
                padding: '20px',
                borderRadius: '12px',
                marginBottom: '24px'
              }}>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '16px'
                }}>
                  <div>
                    <p style={{ margin: '0 0 4px 0', fontSize: '0.85rem', color: '#6b7280' }}>Phone</p>
                    <p style={{ margin: 0, fontWeight: '600', color: '#1f2937' }}>{selectedPatient.phone}</p>
                  </div>
                  <div>
                    <p style={{ margin: '0 0 4px 0', fontSize: '0.85rem', color: '#6b7280' }}>Total Visits</p>
                    <p style={{ margin: 0, fontWeight: '600', color: '#1f2937' }}>{selectedPatient.totalVisits}</p>
                  </div>
                  <div>
                    <p style={{ margin: '0 0 4px 0', fontSize: '0.85rem', color: '#6b7280' }}>Last Visit</p>
                    <p style={{ margin: 0, fontWeight: '600', color: '#1f2937' }}>{selectedPatient.lastVisit}</p>
                  </div>
                  <div>
                    <p style={{ margin: '0 0 4px 0', fontSize: '0.85rem', color: '#6b7280' }}>Next Visit</p>
                    <p style={{ margin: 0, fontWeight: '600', color: selectedPatient.nextVisitAt ? '#059669' : '#1f2937' }}>{selectedPatient.nextVisit || '—'}</p>
                  </div>
                  <div>
                    <p style={{ margin: '0 0 4px 0', fontSize: '0.85rem', color: '#6b7280' }}>Suggested Next Appointment</p>
                    <p style={{ margin: 0, fontWeight: '600', color: records.suggestedNext ? '#7c3aed' : '#1f2937' }}>
                      {records.suggestedNext ? moment(records.suggestedNext).format('DD MMM YYYY') : '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Past Medical Records — every visit's clinical note and IPD
                  round: prescription, lab report (+ file), advice, follow-up. */}
              <h4 style={{ fontSize: '1.1rem', fontWeight: '700', color: '#1f2937', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileText size={18} /> Past Medical Records
                {!records.loading && records.items.length > 0 && (
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#6b7280' }}>({records.items.length})</span>
                )}
              </h4>
              <div style={{ maxHeight: '480px', overflowY: 'auto', marginBottom: '24px' }}>
                {records.loading ? (
                  <p style={{ color: '#6b7280', margin: 0 }}>Loading medical records…</p>
                ) : records.error ? (
                  <p style={{ color: '#dc2626', margin: 0 }}>
                    {records.error}{' '}
                    <button type="button" onClick={() => loadPatientRecords(selectedPatient)} style={{ border: 'none', background: 'none', color: '#4f46e5', fontWeight: 600, cursor: 'pointer' }}>Retry</button>
                  </p>
                ) : records.items.length === 0 ? (
                  <p style={{ color: '#6b7280', margin: 0 }}>No medical records yet.</p>
                ) : (
                  records.items.map((r) => (
                    <ClinicalNoteCard
                      key={`${r.type}-${r._id}`}
                      note={r}
                      header={
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12, marginBottom: 10, flexWrap: 'wrap' }}>
                          <div>
                            <p style={{ margin: '0 0 2px 0', fontWeight: 700, color: '#1f2937' }}>
                              {moment(r.date).format('DD MMM YYYY')}
                              {r.time && <span style={{ fontWeight: 500, color: '#6b7280' }}> · {r.time}</span>}
                            </p>
                            <p style={{ margin: 0, fontSize: '0.85rem', color: '#6b7280' }}>
                              {r.doctorName ? `Dr. ${r.doctorName}` : 'Doctor not recorded'}
                              {r.disease && ` · ${r.disease}`}
                            </p>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <span style={recordBadgeStyle(r.type === 'IPD' ? '#fef3c7' : '#ede9fe', r.type === 'IPD' ? '#92400e' : '#6d28d9')}>{r.type}</span>
                            {r.type === 'OPD' && (
                              <span style={recordBadgeStyle(r.status === 'Cancelled' || r.status === 'NoShow' ? '#fee2e2' : '#f3f4f6', r.status === 'Cancelled' || r.status === 'NoShow' ? '#b91c1c' : '#374151')}>
                                {r.status === 'NoShow' ? 'No-show' : r.status}
                              </span>
                            )}
                          </div>
                        </div>
                      }
                    />
                  ))
                )}
              </div>

              {/* ABHA Health ID — entirely hidden when this hospital has ABHA
                  turned off in Settings, per the user's own requirement that
                  every ABHA-related option vanish (not just be disabled). */}
              {abhaEnabled && (
              <div style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                padding: '20px',
                borderRadius: '12px',
                marginBottom: '24px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                  <ShieldCheck size={18} style={{ color: '#059669' }} />
                  <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: '#1f2937' }}>ABHA Health ID</h4>
                </div>

                {selectedPatient.abhaNumber || selectedPatient.abhaAddress ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      {selectedPatient.abhaNumber && <p style={{ margin: '0 0 4px 0' }}><b>ABHA Number:</b> {selectedPatient.abhaNumber}</p>}
                      {selectedPatient.abhaAddress && <p style={{ margin: 0 }}><b>ABHA Address:</b> {selectedPatient.abhaAddress}</p>}
                    </div>
                    <button onClick={handleUnlinkAbha} disabled={abhaBusy} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#ef4444', color: 'white', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem' }}>
                      Unlink
                    </button>
                  </div>
                ) : abhaMode === null ? (
                  <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                    <button onClick={() => setAbhaMode('login')} style={{ padding: '10px 16px', borderRadius: '8px', border: 'none', background: '#059669', color: 'white', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem' }}>
                      Fetch Existing ABHA
                    </button>
                    <button onClick={() => setAbhaMode('link')} style={{ padding: '10px 16px', borderRadius: '8px', border: '1px solid #059669', background: 'white', color: '#059669', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem' }}>
                      Enter ABHA Manually
                    </button>
                    <button onClick={() => setAbhaMode('create')} style={{ padding: '10px 16px', borderRadius: '8px', border: '1px solid #059669', background: 'white', color: '#059669', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem' }}>
                      Create New ABHA (Aadhaar)
                    </button>
                  </div>
                ) : abhaMode === 'login' ? (
                  <div>
                    <select value={abhaLoginHint} onChange={(e) => setAbhaLoginHint(e.target.value)}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #e5e7eb', marginBottom: '8px' }}>
                      <option value="abha-number">ABHA Number</option>
                      <option value="mobile">Mobile Number</option>
                      <option value="aadhaar">Aadhaar Number</option>
                    </select>
                    <input placeholder="Enter value" value={abhaLoginIdInput} onChange={(e) => setAbhaLoginIdInput(e.target.value)}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #e5e7eb', marginBottom: '12px', boxSizing: 'border-box' }} />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button onClick={() => setAbhaMode(null)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #e5e7eb', background: 'white', cursor: 'pointer' }}>Cancel</button>
                      <button onClick={handleRequestLoginOtp} disabled={abhaBusy} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#059669', color: 'white', fontWeight: 600, cursor: 'pointer' }}>
                        {abhaBusy ? 'Sending...' : 'Send OTP'}
                      </button>
                    </div>
                  </div>
                ) : abhaMode === 'loginVerify' ? (
                  <div>
                    <p style={{ fontSize: '0.85rem', color: '#6b7280', marginBottom: '8px' }}>Enter the OTP to fetch this ABHA's details.</p>
                    <input placeholder="OTP" value={abhaLoginOtpInput} onChange={(e) => setAbhaLoginOtpInput(e.target.value)}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #e5e7eb', marginBottom: '12px', boxSizing: 'border-box' }} />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button onClick={() => setAbhaMode(null)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #e5e7eb', background: 'white', cursor: 'pointer' }}>Cancel</button>
                      <button onClick={handleVerifyLoginOtp} disabled={abhaBusy} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#059669', color: 'white', fontWeight: 600, cursor: 'pointer' }}>
                        {abhaBusy ? 'Verifying...' : 'Verify'}
                      </button>
                    </div>
                  </div>
                ) : abhaMode === 'loginSelect' ? (
                  <div>
                    <p style={{ fontSize: '0.85rem', color: '#6b7280', marginBottom: '8px' }}>Multiple ABHA accounts found — select one:</p>
                    {abhaLoginAccounts.map((acc, i) => (
                      <button key={i} onClick={() => handleSelectAbhaAccount(acc.ABHANumber || acc.abhaNumber)} disabled={abhaBusy}
                        style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px', borderRadius: '8px', border: '1px solid #e5e7eb', background: 'white', marginBottom: '8px', cursor: 'pointer' }}>
                        {acc.name || acc.ABHANumber || acc.abhaNumber} {acc.ABHANumber || acc.abhaNumber}
                      </button>
                    ))}
                    <button onClick={() => setAbhaMode(null)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #e5e7eb', background: 'white', cursor: 'pointer' }}>Cancel</button>
                  </div>
                ) : abhaMode === 'link' ? (
                  <div>
                    <input placeholder="ABHA Number (optional)" value={abhaNumberInput} onChange={(e) => setAbhaNumberInput(e.target.value)}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #e5e7eb', marginBottom: '8px', boxSizing: 'border-box' }} />
                    <input placeholder="ABHA Address (optional, e.g. name@abdm)" value={abhaAddressInput} onChange={(e) => setAbhaAddressInput(e.target.value)}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #e5e7eb', marginBottom: '12px', boxSizing: 'border-box' }} />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button onClick={() => setAbhaMode(null)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #e5e7eb', background: 'white', cursor: 'pointer' }}>Cancel</button>
                      <button onClick={handleLinkExistingAbha} disabled={abhaBusy} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#059669', color: 'white', fontWeight: 600, cursor: 'pointer' }}>
                        {abhaBusy ? 'Linking...' : 'Link ABHA'}
                      </button>
                    </div>
                  </div>
                ) : abhaMode === 'create' ? (
                  <div>
                    <input placeholder="12-digit Aadhaar number" value={aadhaarInput} onChange={(e) => setAadhaarInput(e.target.value)} maxLength={12}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #e5e7eb', marginBottom: '12px', boxSizing: 'border-box' }} />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button onClick={() => setAbhaMode(null)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #e5e7eb', background: 'white', cursor: 'pointer' }}>Cancel</button>
                      <button onClick={handleRequestAadhaarOtp} disabled={abhaBusy} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#059669', color: 'white', fontWeight: 600, cursor: 'pointer' }}>
                        {abhaBusy ? 'Sending...' : 'Send OTP'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p style={{ fontSize: '0.85rem', color: '#6b7280', marginBottom: '8px' }}>Enter the OTP sent to the Aadhaar-registered mobile number.</p>
                    <input placeholder="OTP" value={abhaOtpInput} onChange={(e) => setAbhaOtpInput(e.target.value)}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #e5e7eb', marginBottom: '12px', boxSizing: 'border-box' }} />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button onClick={() => setAbhaMode(null)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #e5e7eb', background: 'white', cursor: 'pointer' }}>Cancel</button>
                      <button onClick={handleVerifyAadhaarOtp} disabled={abhaBusy} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#059669', color: 'white', fontWeight: 600, cursor: 'pointer' }}>
                        {abhaBusy ? 'Verifying...' : 'Verify & Create ABHA'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
              )}

              {/* Appointment History */}
              <h4 style={{
                fontSize: '1.1rem',
                fontWeight: '700',
                color: '#1f2937',
                marginBottom: '16px'
              }}>Appointment History</h4>

              <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                {selectedPatient.appointments.map((apt, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '16px',
                      background: '#f9fafb',
                      borderRadius: '10px',
                      marginBottom: '12px',
                      border: '1px solid #e5e7eb'
                    }}
                  >
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'start',
                      marginBottom: '8px'
                    }}>
                      <div>
                        <p style={{
                          margin: '0 0 4px 0',
                          fontWeight: '600',
                          color: '#1f2937',
                          fontSize: '0.95rem'
                        }}>
                          {moment(apt.appointmentDate).format('DD MMMM YYYY')}
                        </p>
                        <p style={{
                          margin: 0,
                          fontSize: '0.85rem',
                          color: '#6b7280',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}>
                          <Clock size={14} />
                          {apt.appointmentTime}
                        </p>
                      </div>
                      <span style={{
                        padding: '4px 12px',
                        background: '#fef3c7',
                        color: '#92400e',
                        borderRadius: '6px',
                        fontSize: '0.85rem',
                        fontWeight: '600'
                      }}>
                        {apt.disease}
                      </span>
                    </div>

                    {abhaEnabled && (selectedPatient.abhaNumber || selectedPatient.abhaAddress) && (
                      <div style={{ marginTop: '8px' }}>
                        {apt.careContextLinkedAt ? (
                          <span style={{ fontSize: '0.8rem', color: '#059669', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <ShieldCheck size={14} /> Pushed to ABHA
                          </span>
                        ) : (
                          <button
                            onClick={() => handlePushCareContext(apt._id)}
                            disabled={linkingCareContextId === apt._id}
                            style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #059669', background: 'white', color: '#059669', fontWeight: 600, cursor: 'pointer', fontSize: '0.75rem' }}
                          >
                            {linkingCareContextId === apt._id ? 'Pushing...' : 'Push to ABHA'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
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
      `}</style>
    </div>
  );
};

export default ClientList;