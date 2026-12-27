// Page code is split per route (React.lazy in App.js), so the first click on
// each menu item used to wait for that page's chunk to download behind a
// skeleton loader. Once the panel has rendered and the browser is idle, warm
// every page's chunk so later clicks open instantly. Calling an import()
// again later is free — webpack hands back the already-loaded module.
export const pageImports = {
  dashboard: () => import("./Components/Dashboard"),
  setting: () => import("./Components/Setting"),
  appointments: () => import("./Components/Appointment"),
  queue: () => import("./Components/Queue"),
  certificates: () => import("./Components/Certificates"),
  issueCertificate: () => import("./Components/IssueCertificate"),
  clientList: () => import("./Components/ClientLIst"),
  registration: () => import("./Login/RegistrationForm"),
  addDoctor: () => import("./Components/AddDoctor"),
  login: () => import("./Login/Login"),
  forgotPassword: () => import("./Login/ForgotPassword"),
  adminDashboard: () => import("./Components/AdminDashboard"),
  unknown: () => import("./UnknownPage.jsx"),
  ipd: () => import("./Components/IPD.jsx"),
  billing: () => import("./Components/Billing.jsx"),
  guj: () => import("./Components/GujType.jsx"),
  profile: () => import("./Components/Profile.jsx"),
  banners: () => import("./Components/Banners.jsx"),
};

// The pages a signed-in user can navigate to, most-used first.
const HOSPITAL_PAGES = ["appointments", "dashboard", "clientList", "ipd", "billing", "certificates", "setting", "profile", "issueCertificate"];
const ADMIN_PAGES = ["adminDashboard", "registration", "addDoctor", "banners"];

const started = new Set(); // per role — a later sign-in may be the other one

export const prefetchPages = (isAdmin) => {
  if (started.has(isAdmin)) return;
  started.add(isAdmin);

  const queue = [...(isAdmin ? ADMIN_PAGES : HOSPITAL_PAGES)];
  const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 200));

  // One chunk at a time, each in an idle slot, so warming never competes
  // with the page's own API requests or with the user's clicks.
  const next = () => {
    const key = queue.shift();
    if (!key) return;
    pageImports[key]().catch(() => {}).finally(() => idle(next));
  };
  idle(next);
};
