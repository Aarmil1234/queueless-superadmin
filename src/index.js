import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import "bootstrap/dist/css/bootstrap.min.css";
import toast from './toast';
import { receiveTokenFromOtherTabs } from './authSync';

// Every alert(...) in the panel becomes a non-blocking toast (tone inferred
// from the wording) instead of a native dialog that freezes the page until
// it's clicked. window.confirm() is deliberately left native — those are
// real yes/no questions that must wait for an answer.
window.alert = (message) => toast.auto(message);

// Set by apiRequest when a request came back 401 and it redirected here.
const sessionExpiredNotice = sessionStorage.getItem('sessionExpiredNotice');
if (sessionExpiredNotice) {
  sessionStorage.removeItem('sessionExpiredNotice');
  if (sessionExpiredNotice === 'disabled') {
    toast.error('Your hospital account has been deactivated. Please contact the administrator.');
  } else if (sessionExpiredNotice === 'queueless') {
    toast.error('Queueless software is not enabled for your hospital. Please contact the administrator.');
  } else {
    toast.warning('Your session has expired. Please log in again.');
  }
}


// A freshly opened tab has an empty sessionStorage — pick up the login from
// another open tab first, so the route guards don't bounce it to /login.
receiveTokenFromOtherTabs().then(() => {
  const root = ReactDOM.createRoot(document.getElementById('root'));
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
