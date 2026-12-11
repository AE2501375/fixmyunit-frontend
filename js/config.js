const API_ORIGIN = window.location.port === '5500'
  ? `${window.location.protocol}//${window.location.hostname}:5000`
  : '';

const WS_URL = (API_ORIGIN || window.location.origin).replace(/^http/, 'ws') + '/ws';

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
