// api.js
import axios from 'axios';

// export const liveUrl = 'http://localhost:3000/medicare/';
export const liveUrl = 'https://queueless-lab-e7ep.onrender.com/medicare/';
// export const liveUrl = 'https://medicarenew-0of0.onrender.com/medicare/';

export const apiRequest = async (method, url, data = null, isFormData = false) => {
  try {
    const token = sessionStorage.getItem('authToken');
    const headers = {};

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    // A call with no data (e.g. apiRequest("post", url)) must send NO body
    // at all — not a JSON-serialized `null`. Axios would otherwise turn
    // `data: null` into the literal 4-byte body "null", which Express's
    // strict-mode JSON parser correctly rejects (a bare `null` isn't a JSON
    // object/array), producing a 400 the frontend sees as a misleading
    // "Network Error" (see server.js for the CORS half of that). Only set
    // Content-Type / pass data through when there's actually a body to send.
    const hasBody = isFormData || (data !== null && data !== undefined);
    if (!isFormData && hasBody) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await axios({
      method,
      url: liveUrl + url,
      ...(hasBody ? { data } : {}), // send FormData or JSON directly; omit entirely when there's nothing to send
      headers,
      // A request that never answers used to leave its spinner/button stuck
      // forever. Generous enough for uploads and the slow certificate render.
      timeout: REQUEST_TIMEOUT_MS,
    });

    return response.data;

  } catch (error) {
    console.error('API Request Error:', error.response?.data?.message || error.message);

    // Expired/missing login: pages used to just come up empty with no
    // explanation. End the session cleanly and send the user to log in.
    if (error.response?.status === 401) {
      handleSessionExpired(error.response?.data?.code);
    }

    if (error.code === 'ECONNABORTED') {
      throw new Error('The server took too long to respond. Please check your connection and try again.');
    }
    if (!error.response) {
      throw new Error('Could not reach the server. Please check your internet connection.');
    }
    throw error.response?.data || { message: error.message };
  }
};

const REQUEST_TIMEOUT_MS = 60000;

let sessionExpiredHandled = false;
// `code` is the backend's 401 reason — 'ACCOUNT_DISABLED' when the superadmin
// deactivated this hospital, so the login page can say so instead of
// "session expired".
const handleSessionExpired = (code) => {
  const onAuthPage = /\/(login|admin-login|forgot-password|admin-forgot-password)$/.test(window.location.pathname);
  if (onAuthPage || sessionExpiredHandled) return;
  sessionExpiredHandled = true; // several requests can fail at once — handle it once
  document.cookie = "hospitalId=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax; Secure";
  document.cookie = "role=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax; Secure";
  sessionStorage.removeItem('authToken');
  const notice = code === 'ACCOUNT_DISABLED' ? 'disabled' : code === 'QUEUELESS_DISABLED' ? 'queueless' : '1';
  sessionStorage.setItem('sessionExpiredNotice', notice); // shown as a toast on the login page
  window.location.assign('/login');
};

// An idle panel makes no requests, so it would only notice a deactivation on
// the next click. Ping a cheap authed endpoint periodically and whenever the
// tab regains focus; a 401 from it goes through the normal logout above.
const ACCOUNT_CHECK_INTERVAL_MS = 60000;
export const watchAccountStatus = () => {
  const check = () => {
    if (document.visibilityState !== 'visible' || !isTokenValid()) return;
    apiRequest('post', 'admin/myprofile').catch(() => {});
  };
  const timer = setInterval(check, ACCOUNT_CHECK_INTERVAL_MS);
  document.addEventListener('visibilitychange', check);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
  };
};


// Decodes the authToken's JWT payload (no signature check — the backend
// verifies that on every real API call) purely to read its `exp` claim.
// Used to gate client-side routing so a leftover login cookie — which the
// app sets with its own 7-day expiry, separate from the token — can never
// by itself keep someone "logged in" past the point their token expired or
// was cleared.
//
// The token itself lives in sessionStorage (not localStorage): sessionStorage
// is scoped to a single tab and is gone as soon as that tab closes, so
// closing the app's tab always requires signing in again in a new one —
// even though the hospitalId/role cookies below are longer-lived.
export const isTokenValid = () => {
  const token = sessionStorage.getItem('authToken');
  if (!token) return false;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
};

// Department picked in the sidebar ("" = all departments). Pages send it as
// `departmentId` on their list/stats requests; the sidebar remounts the open
// page when it changes (see App.js), so reading it at request time is enough.
export const readDepartmentId = () =>
  document.cookie.split('; ').find((row) => row.startsWith('departmentId='))?.split('=')[1] || '';

// Called by the sidebar's picker: saves the department and reloads the open
// page for it. A page's own department filter (e.g. Appointments) only starts
// from this value — changing that filter never calls this.
export const writeDepartmentId = (departmentId) => {
  if (departmentId) {
    // Same expiry convention as the hospitalId cookie set at login.
    const expires = new Date();
    expires.setDate(expires.getDate() + 7);
    document.cookie = `departmentId=${departmentId}; expires=${expires.toUTCString()}; path=/; SameSite=Lax; Secure`;
  } else {
    document.cookie = 'departmentId=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax; Secure';
  }
  window.dispatchEvent(new Event('qs:departmentchange'));
};

const convertToFormData = (data) => {
  const formData = new FormData();
  for (const key in data) {
    formData.append(key, data[key]);
  }
  return formData;
};