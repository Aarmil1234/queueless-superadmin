import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import moment from 'moment';
import { apiRequest, readDepartmentId } from '../reusable';
import {
  Users,
  Calendar,
  Activity,
  Search,
  Clock as ClockIcon,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  LineChart,
  Line
} from 'recharts';

const EMPTY_STATS = {
  totalPatients: 0,
  todaysAppointments: 0,
  ongoingTreatments: 0,
  admittedIpdPatients: 0,
  diseaseData: [],
  cityData: [],
  weeklyData: [],
  recentPatients: [],
};

// Last stats loaded this session, per hospital + sidebar department — shown
// instantly when the dashboard is reopened while fresh numbers load behind them.
let statsCache = null; // { scopeKey, stats }
const readScopeKey = () =>
  `${document.cookie.split('; ').find((row) => row.startsWith('hospitalId='))?.split('=')[1] || ''}|${readDepartmentId()}`;

const Dashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(() =>
    statsCache?.scopeKey === readScopeKey() ? statsCache.stats : EMPTY_STATS
  );
  const [searchTerm, setSearchTerm] = useState('');

  // Everything on this page comes from one small server-computed response
  // (admin/dashboard/stats). It used to download every appointment and IPD
  // record, in two back-to-back requests, and crunch them in the browser.
  const fetchStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest(
        'post',
        'admin/dashboard/stats',
        // lets the server use the clinic's local dates for "today" / last 7 days
        { tzOffsetMinutes: new Date().getTimezoneOffset(), departmentId: readDepartmentId() || undefined },
        false
      );
      const fresh = { ...EMPTY_STATS, ...(res?.data || {}) };
      statsCache = { scopeKey: readScopeKey(), stats: fresh };
      setStats(fresh);
    } catch (err) {
      console.error('Failed to load dashboard data', err);
      setError('Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  // --- Filtered recent patients by search ---
  const filteredRecent = useMemo(() => {
    const rows = stats.recentPatients || [];
    if (!searchTerm) return rows;
    const q = searchTerm.toLowerCase();
    return rows.filter(r => (r.name || '').toLowerCase().includes(q) || (r.condition || '').toLowerCase().includes(q));
  }, [stats.recentPatients, searchTerm]);

  // --- Small helper for chart colors ---
  const palette = ['#3b82f6', '#ef4444', '#f59e0b', '#10b981', '#8b5cf6', '#06b6d4', '#f97316'];

  return (
    <div style={{ padding: '30px', margin: '60px 0 0 280px', background: '#f8f9fa', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 28, margin: 0 }}>Dashboard Overview</h1>
          <p style={{ margin: 0, color: '#6b7280' }}>Your end-to-end Data</p>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button
            onClick={fetchStats}
            disabled={loading}
            title="Refresh"
            style={{ padding: '10px 16px', borderRadius: 10, border: '1px solid #e5e7eb', background: 'white', display: 'flex', gap: 8, alignItems: 'center' }}
          >
            <RefreshCw size={16} className={loading ? 'spin' : undefined} /> Refresh
          </button>
          <button
            onClick={() => navigate('/appointment')}
            style={{ padding: '10px 16px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#667eea,#764ba2)', color: 'white', display: 'flex', gap: 8, alignItems: 'center' }}
          >
            <Calendar size={16} /> Schedule Appointment
          </button>
        </div>
      </div>

      {loading && !stats.recentPatients.length ? (
        // Skeleton in the page's own shape instead of a bare "Loading…" line
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 20, marginBottom: 24 }}>
            {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 132 }} />)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 20 }}>
            <div className="skeleton" style={{ height: 320 }} />
            <div className="skeleton" style={{ height: 320 }} />
          </div>
        </div>
      ) : error ? (
        <div style={{ padding: 20, borderRadius: 12, background: '#fef2f2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {error}
          <button onClick={fetchStats} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #fecaca', background: 'white', color: '#dc2626', fontWeight: 600 }}>Try again</button>
        </div>
      ) : (
        <>
          {/* Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 20, marginBottom: 24 }}>
            <StatCard title="Total Patients" value={stats.totalPatients} icon={Users} bg="#eff6ff" color="#3b82f6" onClick={() => navigate('/patients')} />
            <StatCard title="Appointments Today" value={stats.todaysAppointments} icon={Calendar} bg="#f5f3ff" color="#8b5cf6" onClick={() => navigate('/appointment')} />
            <StatCard title="Active Treatments" value={stats.ongoingTreatments} icon={Activity} bg="#ecfdf5" color="#10b981" onClick={() => navigate('/appointment')} />
            <StatCard title="IPD Patients" value={stats.admittedIpdPatients} icon={Activity} bg="#fff1f2" color="#ef4444" onClick={() => navigate('/ipd')} />
          </div>

          {/* Charts */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 20, marginBottom: 24 }}>
            <div style={{ background: 'white', padding: 20, borderRadius: 12 }}>
              <h3 style={{ margin: 0 }}>Disease Distribution</h3>
              <p style={{ margin: '6px 0 12px', color: '#6b7280' }}>Breakdown by disease</p>
              <div style={{ height: 250 }}>
                {stats.diseaseData.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={stats.diseaseData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} isAnimationActive={false}>
                        {stats.diseaseData.map((entry, idx) => (
                          <Cell key={`cell-${idx}`} fill={palette[idx % palette.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : <EmptyChart />}
              </div>
            </div>

            <div style={{ background: 'white', padding: 20, borderRadius: 12 }}>
              <h3 style={{ margin: 0 }}>Patients by City</h3>
              <p style={{ margin: '6px 0 12px', color: '#6b7280' }}>Geographic distribution</p>
              <div style={{ height: 250 }}>
                {stats.cityData.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.cityData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="name" stroke="#6b7280" />
                      <YAxis stroke="#6b7280" allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="patients" radius={[8, 8, 0, 0]} isAnimationActive={false}>
                        {stats.cityData.map((entry, idx) => (
                          <Cell key={`c-${idx}`} fill={palette[idx % palette.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : <EmptyChart />}
              </div>
            </div>

            <div style={{ gridColumn: '1 / -1', background: 'white', padding: 20, borderRadius: 12 }}>
              <h3 style={{ margin: 0 }}>Weekly Appointments</h3>
              <p style={{ margin: '6px 0 12px', color: '#6b7280' }}>Last 7 days</p>
              <div style={{ height: 250 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stats.weeklyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="day" stroke="#6b7280" />
                    <YAxis stroke="#6b7280" allowDecimals={false} />
                    <Tooltip labelFormatter={(label, payload) => payload?.[0]?.payload?.date ? moment(payload[0].payload.date).format('ddd, D MMM') : label} />
                    <Line type="monotone" dataKey="appointments" stroke="#667eea" strokeWidth={3} dot={{ r: 4 }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Recent patients */}
          <div style={{ background: 'white', padding: 20, borderRadius: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0 }}>Recent Patients</h3>
                <p style={{ margin: 0, color: '#6b7280' }}>Most recent patient records</p>
              </div>
              <div style={{ position: 'relative', width: 280 }}>
                <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }} />
                <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search patients..." style={{ width: '100%', padding: '10px 12px 10px 40px', borderRadius: 8, border: '1px solid #e5e7eb' }} />
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="qs-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <th style={{ textAlign: 'left', padding: 12, color: '#6b7280' }}>Patient</th>
                    <th style={{ textAlign: 'left', padding: 12, color: '#6b7280' }}>Condition</th>
                    <th style={{ textAlign: 'left', padding: 12, color: '#6b7280' }}>Status</th>
                    <th style={{ textAlign: 'left', padding: 12, color: '#6b7280' }}>Last Visit</th>
                    <th style={{ textAlign: 'left', padding: 12, color: '#6b7280' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecent.length === 0 ? (
                    <tr><td colSpan="5" style={{ padding: 32, textAlign: 'center', color: '#9ca3af' }}>
                      {searchTerm ? 'No recent patients match your search.' : 'No patients yet.'}
                    </td></tr>
                  ) : filteredRecent.map(p => (
                    <tr key={p.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <div style={{ width: 40, height: 40, borderRadius: 8, background: 'linear-gradient(135deg,#667eea,#764ba2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>{(p.name || '').charAt(0)}</div>
                          <div style={{ fontWeight: 600 }}>{p.name}</div>
                        </div>
                      </td>
                      <td style={{ padding: 12, color: '#6b7280' }}>{p.condition}</td>
                      <td style={{ padding: 12 }}><span style={{ padding: '6px 12px', borderRadius: 20, background: '#f3f4f6' }}>{p.status}</span></td>
                      <td style={{ padding: 12, color: '#6b7280' }}><ClockIcon size={14} style={{ marginRight: 6 }} /> {p.lastVisitAt ? moment(p.lastVisitAt).fromNow() : '-'}</td>
                      <td style={{ padding: 12, textAlign: 'right' }}>
                        <button
                          onClick={() => navigate('/patients')}
                          title="Open in Patients"
                          style={{ border: '1px solid #e5e7eb', background: 'white', borderRadius: 8, padding: '6px 10px', display: 'inline-flex', alignItems: 'center', gap: 4, color: '#374151', fontSize: '0.82rem', fontWeight: 600 }}
                        >
                          View <ChevronRight size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      <style>{`
        @keyframes dash-spin { to { transform: rotate(360deg); } }
        .spin { animation: dash-spin 0.8s linear infinite; }
      `}</style>
    </div>
  );
};

const EmptyChart = () => (
  <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: '#9ca3af', fontSize: '0.9rem' }}>
    No data yet
  </div>
);

function StatCard({ title, value, icon: Icon, bg, color, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ textAlign: 'left', width: '100%', background: 'white', padding: 18, borderRadius: 12, border: '1px solid #f3f4f6', cursor: 'pointer' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ width: 56, height: 56, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: bg }}>
          {Icon && <Icon size={22} style={{ color: color }} />}
        </div>
        <ChevronRight size={18} style={{ color: '#cbd5e1' }} />
      </div>
      <div>
        <div style={{ fontSize: 28, fontWeight: 700, color: '#1f2937' }}>{value}</div>
        <div style={{ color: '#6b7280', fontWeight: 600 }}>{title}</div>
      </div>
    </button>
  );
}

export default Dashboard;
