import React, { lazy, Suspense, useEffect, useState } from "react";
import Sidebar from "./Components/Sidebar";
import AdminSidebar from "./Components/AdminSidebar";
import Navbar from "./Components/Navbar";
import PageLoader from "./Components/PageLoader";
import Toaster from "./Components/Toaster";

import {
  BrowserRouter as Router,
  Routes,
  Route,
  useNavigate,
  useLocation,
  Navigate,
} from "react-router-dom";
import { isTokenValid, watchAccountStatus } from "./reusable";
import { pageImports, prefetchPages } from "./routePrefetch";
import "./Scss/Style.scss";
import "bootstrap/dist/css/bootstrap.min.css";
// Design-system layer — after Bootstrap so its globals win.
import "./Scss/theme.scss";

// Each page is its own chunk, downloaded the first time it's opened —
// instead of every page's code (charts, PDF, date picker, transliteration…)
// being part of the initial download before the panel can even render.
// After sign-in the rest are warmed in the background (routePrefetch.js).
const Dashboard = lazy(pageImports.dashboard);
const Setting = lazy(pageImports.setting);
const Appointments = lazy(pageImports.appointments);
const Queue = lazy(pageImports.queue);
const Certificates = lazy(pageImports.certificates);
const IssueCertificate = lazy(pageImports.issueCertificate);
const ClientList = lazy(pageImports.clientList);
const QueuelessRegistrationForm = lazy(pageImports.registration);
const AddDoctor = lazy(pageImports.addDoctor);
const Login = lazy(pageImports.login);
const ForgotPassword = lazy(pageImports.forgotPassword);
const AdminDashboard = lazy(pageImports.adminDashboard);
const UnknownPage = lazy(pageImports.unknown);
const IPD = lazy(pageImports.ipd);
const Billing = lazy(pageImports.billing);
const TrioTyping = lazy(pageImports.guj);
const Profile = lazy(pageImports.profile);
const Banners = lazy(pageImports.banners);

const clearLoginCookies = () => {
  document.cookie = "hospitalId=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax; Secure";
  document.cookie = "role=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax; Secure";
};

// The login cookie (hospitalId/role) carries its own 7-day expiry, separate
// from the JWT. A browser that logged in days ago — or in a different session
// entirely — can still have that cookie sitting around after the token itself
// expired or was cleared. Gate on both: only trust the cookie when there's
// also a currently-valid token.
//
// Read fresh on every render rather than copied into state by an effect: an
// effect runs only AFTER the render, so right after sign-in the first render
// of "/" still saw the old logged-out state and its <Navigate to="/login">
// could fire first, bouncing a successful login back to the login page.
const readAuth = () => {
  if (!isTokenValid()) return { hospitalId: null, role: null, stale: true };
  const cookies = document.cookie.split("; ").reduce((acc, cookie) => {
    const [key, value] = cookie.split("=");
    acc[key] = value;
    return acc;
  }, {});
  return { hospitalId: cookies.hospitalId || null, role: cookies.role || null, stale: false };
};

const AppRoutes = () => {
  const [collapsed, setCollapsed] = useState(false);
  // Bumped by the sidebar's department switcher: remounts the open page so
  // it re-reads the departmentId cookie, without a full browser reload.
  const [departmentVersion, setDepartmentVersion] = useState(0);
  const location = useLocation();
  const { hospitalId, role, stale } = readAuth();

  useEffect(() => {
    // Self-heal: drop orphaned login cookies (no valid token behind them) so
    // a stale hospitalId can't be read by the hospital-scoped components.
    if (stale) {
      clearLoginCookies();
      sessionStorage.removeItem("authToken");
    }
  }, [stale, location.pathname]);

  useEffect(() => {
    const onDepartmentChange = () => setDepartmentVersion((v) => v + 1);
    window.addEventListener("qs:departmentchange", onDepartmentChange);
    return () => window.removeEventListener("qs:departmentchange", onDepartmentChange);
  }, []);

  useEffect(() => {
    if (hospitalId || role === "admin") prefetchPages(role === "admin");
  }, [hospitalId, role]);

  // Logs a hospital admin out within a minute of the superadmin deactivating
  // the hospital, even if the panel is just sitting open.
  useEffect(() => {
    if (hospitalId && role !== "admin") return watchAccountStatus();
  }, [hospitalId, role]);

  // ✅ Hide Navbar + Sidebar for login, admin-login, forgot-password, or any 404 route
  const hideSidebarAndNavbar =
    location.pathname === "/login" ||
    location.pathname === "/admin-login" ||
    location.pathname === "/forgot-password" ||
    location.pathname === "/admin-forgot-password" ||
    location.pathname === "/404";

  const isAdmin = role === "admin";
  // Mirrors the check the "/" route already used — a valid hospital login
  // (hospitalId cookie, backed by a live token per readAuth above) or a
  // valid superadmin login. Reused below so every protected
  // route redirects to /login instead of rendering for a logged-out visitor
  // who just typed the URL directly.
  const isAuthed = Boolean(hospitalId) || isAdmin;

  return (
    <div className="admin-panel">
      {/* ✅ Show Sidebar only if not hidden */}
      {!hideSidebarAndNavbar &&
        (isAdmin ? (
          <AdminSidebar collapsed={collapsed} />
        ) : (
          <Sidebar collapsed={collapsed} />
        ))}

      <div className={`main-content ${collapsed ? "collapsed" : ""}`}>
        {!hideSidebarAndNavbar && <Navbar collapsed={collapsed} />}
        <Suspense fallback={<PageLoader bare={hideSidebarAndNavbar} />}>
        {/* Keyed by route so each page plays the entrance animation. */}
        <div key={`${location.pathname}|${departmentVersion}`} className="page-enter">
        <Routes>
          <Route
            path="/"
            element={isAuthed ? <Dashboard /> : <Navigate to="/login" />}
          />
          <Route path="/appointment" element={isAuthed ? <Appointments /> : <Navigate to="/login" />} />
          <Route path="/queue" element={isAuthed ? <Queue /> : <Navigate to="/login" />} />
          <Route path="/certificates" element={isAuthed ? <Certificates /> : <Navigate to="/login" />} />
          <Route path="/certificates/issue" element={isAuthed ? <IssueCertificate /> : <Navigate to="/login" />} />
          <Route path="/patients" element={isAuthed ? <ClientList /> : <Navigate to="/login" />} />
          <Route path="/settings" element={isAuthed ? <Setting /> : <Navigate to="/login" />} />
          <Route path="/payment" element={isAuthed ? <Billing /> : <Navigate to="/login" />} />
            <Route path="/ipd" element={isAuthed ? <IPD /> : <Navigate to="/login" />} />
            <Route path="/guj" element={isAuthed ? <TrioTyping /> : <Navigate to="/login" />} />
            <Route path="/profile" element={isAuthed ? <Profile /> : <Navigate to="/login" />} />


          {isAdmin && (
            <>
              <Route
                path="/hosregistration"
                element={<QueuelessRegistrationForm />}
              />
              <Route path="/add-doctor" element={<AddDoctor />} />
              <Route path="/admin-dashboard" element={<AdminDashboard />} />
              <Route path="/banners" element={<Banners />} />
            </>
          )}

          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          {/* One sign-in page for hospitals and superadmins now — old links redirect. */}
          <Route path="/admin-login" element={<Navigate to="/login" replace />} />
          <Route path="/admin-forgot-password" element={<Navigate to="/forgot-password" replace />} />

          {/* ✅ Redirect all unknown routes to /404 */}
          <Route path="/404" element={<UnknownPage />} />
          <Route path="*" element={<Navigate to="/404" />} />
        </Routes>
        </div>
        </Suspense>
      </div>
    </div>
  );
};

const App = () => (
  <Router>
    <AppRoutes />
    {/* Global toasts — outside the routes so they survive page changes. */}
    <Toaster />
  </Router>
);

export default App;
