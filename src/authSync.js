// Cross-tab login sharing.
//
// The auth token lives in sessionStorage (see reusable.js), which is scoped to
// a single tab — so a menu link opened with Ctrl/middle-click or "Open in new
// tab" used to land on the login page. On startup a tab without a token asks
// the other open tabs of this panel for theirs over a BroadcastChannel (same
// origin only) and adopts it. Closing every tab still ends the session, since
// nothing is ever written to persistent storage.
//
// Logging out in one tab is broadcast too, so the others don't keep working
// with a token the user meant to discard.

const TOKEN_KEY = 'authToken';
const HANDOFF_TIMEOUT_MS = 300;

const channel = typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('queueless-admin-auth')
  : null;

let pendingHandoff = null;

if (channel) {
  channel.onmessage = ({ data }) => {
    switch (data?.type) {
      case 'request-token': {
        const token = sessionStorage.getItem(TOKEN_KEY);
        if (token) channel.postMessage({ type: 'token', token });
        break;
      }
      case 'token':
        // Only a tab that is still waiting at startup takes a token — an
        // already-running tab never has its login swapped underneath it.
        if (pendingHandoff && data.token) {
          sessionStorage.setItem(TOKEN_KEY, data.token);
          pendingHandoff();
        }
        break;
      case 'logout':
        if (sessionStorage.getItem(TOKEN_KEY)) {
          sessionStorage.removeItem(TOKEN_KEY);
          window.location.assign(data.redirect || '/login');
        }
        break;
      default:
    }
  };
}

// Resolves once this tab has a token, or once no other tab answered in time.
// Awaited before the app first renders so the route guards see the token.
export const receiveTokenFromOtherTabs = () => new Promise((resolve) => {
  if (!channel || sessionStorage.getItem(TOKEN_KEY)) return resolve();
  const timer = setTimeout(() => done(), HANDOFF_TIMEOUT_MS);
  const done = () => {
    clearTimeout(timer);
    pendingHandoff = null;
    resolve();
  };
  pendingHandoff = done;
  channel.postMessage({ type: 'request-token' });
});

export const broadcastLogout = (redirect = '/login') => {
  channel?.postMessage({ type: 'logout', redirect });
};
