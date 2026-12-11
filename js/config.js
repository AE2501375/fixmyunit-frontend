// Where the API lives. When the backend serves this website (the normal setup,
// http(s)://host:5000) the API is on the same origin. When the pages are opened
// with VS Code Live Server (port 5500) the API is the backend on port 5000.
const API_ORIGIN = window.location.port === '5500'
  ? `${window.location.protocol}//${window.location.hostname}:5000`
  : '';

// WebSocket address of the backend: ws:// on http pages, wss:// on https pages.
const WS_URL = (API_ORIGIN || window.location.origin).replace(/^http/, 'ws') + '/ws';

// Escapes text before it is put into HTML, so user-written text such as a
// request description can never run as a script (XSS defence).
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
