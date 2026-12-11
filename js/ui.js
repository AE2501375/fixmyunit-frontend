// Helpers shared by every page: labels, badges, navbar, toasts, form errors,
// theme preference cookie and the WebSocket connection.
const STATUS_LABEL = { open: 'Open', in_progress: 'In progress', done: 'Done', cancelled: 'Cancelled' };
const STATUS_CLASS = { open: 'text-bg-primary', in_progress: 'text-bg-warning', done: 'text-bg-success', cancelled: 'text-bg-secondary' };
const CATEGORY_LABEL = { plumbing: 'Plumbing', electricity: 'Electricity', appliances: 'Appliances', heating_cooling: 'Heating & cooling', other: 'Other' };
const PRIORITY_LABEL = { low: 'Low', medium: 'Medium', high: 'High' };
const PRIORITY_CLASS = { low: 'text-bg-light border', medium: 'text-bg-info', high: 'text-bg-danger' };

const statusBadge = (s) => `<span class="badge ${STATUS_CLASS[s]}">${STATUS_LABEL[s]}</span>`;
const priorityBadge = (p) => `<span class="badge ${PRIORITY_CLASS[p]}">${PRIORITY_LABEL[p]}</span>`;
const formatDate = (iso) => (iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '-');

function optionsHtml(labels, selected) {
  return Object.entries(labels)
    .map(([value, label]) => `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`)
    .join('');
}

// ---------- toast messages ----------
function showToast(message, type = 'success') {
  let box = document.getElementById('toastBox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toastBox';
    box.className = 'toast-container position-fixed bottom-0 end-0 p-3';
    document.body.appendChild(box);
  }
  const toast = document.createElement('div');
  toast.className = `toast align-items-center text-bg-${type} border-0`;
  toast.setAttribute('role', 'alert');
  toast.innerHTML = '<div class="d-flex"><div class="toast-body"></div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button></div>';
  toast.querySelector('.toast-body').textContent = message;
  box.appendChild(toast);
  const instance = new bootstrap.Toast(toast, { delay: 5000 });
  toast.addEventListener('hidden.bs.toast', () => toast.remove());
  instance.show();
}

// ---------- form errors from the server ----------
function clearFormErrors(form) {
  form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  const box = form.querySelector('.form-error');
  if (box) { box.textContent = ''; box.classList.add('d-none'); }
}

// Puts each server validation message under its input; other errors go in the alert box.
function showFormErrors(form, err) {
  const box = form.querySelector('.form-error');
  let shown = 0;
  for (const detail of err.details || []) {
    const input = form.querySelector(`[name="${detail.field}"]`);
    if (!input) continue;
    input.classList.add('is-invalid');
    const feedback = input.parentElement.querySelector('.invalid-feedback');
    if (feedback) feedback.textContent = detail.message;
    shown += 1;
  }
  if (box && (shown === 0 || err.code !== 'VALIDATION_ERROR')) {
    box.textContent = err.message;
    box.classList.remove('d-none');
  }
}

// Disables a button while a request is running so it cannot be clicked twice.
async function withBusy(button, work) {
  button.disabled = true;
  try { return await work(); } finally { button.disabled = false; }
}

// ---------- theme (kept in the HttpOnly preferences cookie on the server) ----------
let preferences = { theme: 'light', statusFilter: 'all', lastVisitAt: null };

async function loadPreferences() {
  try { preferences = await api('GET', '/preferences'); } catch { /* defaults are fine */ }
  document.documentElement.setAttribute('data-bs-theme', preferences.theme);
  return preferences;
}

async function savePreference(change) {
  Object.assign(preferences, change);
  try { await api('PUT', '/preferences', change); } catch { /* not critical */ }
}

async function toggleTheme() {
  const theme = preferences.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-bs-theme', theme);
  await savePreference({ theme });
}

// ---------- login state and navbar ----------
// Returns the logged-in user, or sends the visitor to the login page.
async function requireLogin(role) {
  try {
    const user = await api('GET', '/users/me');
    if (role && user.role !== role) {
      window.location.replace(user.role === 'admin' ? 'admin.html' : 'resident.html');
      return null;
    }
    return user;
  } catch (err) {
    window.location.replace(err.code === 'SESSION_EXPIRED' ? 'login.html?expired=1' : 'login.html');
    return null;
  }
}

function renderNavbar(user) {
  const home = user.role === 'admin' ? 'admin.html' : 'resident.html';
  document.getElementById('navbar').innerHTML = `
    <nav class="navbar navbar-expand fmu-navbar navbar-dark">
      <div class="container">
        <a class="navbar-brand fw-bold" href="${home}">Fix<span>My</span>Unit</a>
        <div class="d-flex align-items-center gap-2">
          <button class="btn btn-sm btn-outline-light" id="themeBtn" type="button">Theme</button>
          <div class="dropdown">
            <button class="btn btn-sm btn-outline-light dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false">${esc(user.fullName)}</button>
            <ul class="dropdown-menu dropdown-menu-end">
              <li><a class="dropdown-item" href="${home}">Dashboard</a></li>
              <li><a class="dropdown-item" href="profile.html">My profile</a></li>
              <li><hr class="dropdown-divider"></li>
              <li><button class="dropdown-item" id="logoutBtn" type="button">Log out</button></li>
            </ul>
          </div>
        </div>
      </div>
    </nav>`;
  document.getElementById('themeBtn').addEventListener('click', toggleTheme);
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try { await api('POST', '/auth/logout'); } finally { window.location.replace('login.html'); }
  });
}

function renderFooter() {
  const footer = document.getElementById('footer');
  if (!footer) return;
  const last = preferences.lastVisitAt ? `Last visit: ${formatDate(preferences.lastVisitAt)}` : 'Welcome!';
  footer.innerHTML = `<div class="container py-3 text-body-secondary border-top">FixMyUnit - KH5041CMD coursework. ${esc(last)}</div>`;
}

// ---------- WebSocket (real-time notifications) ----------
// Reconnects after a short pause unless the page is closing or the login ended.
function connectNotifications(onMessage) {
  let closing = false;
  window.addEventListener('beforeunload', () => { closing = true; });

  function open() {
    const socket = new WebSocket(WS_URL);
    socket.onmessage = (event) => {
      try { onMessage(JSON.parse(event.data)); } catch { /* ignore bad data */ }
    };
    socket.onclose = () => { if (!closing) setTimeout(open, 5000); };
  }
  open();
}

// Pagination buttons. Calls goTo(page) when one is pressed.
function renderPagination(container, pagination, goTo) {
  if (!pagination || pagination.totalPages <= 1) { container.innerHTML = ''; return; }
  container.innerHTML = `
    <nav class="d-flex justify-content-between align-items-center mt-3" aria-label="Pages">
      <button class="btn btn-sm btn-outline-secondary" data-page="${pagination.page - 1}" ${pagination.page <= 1 ? 'disabled' : ''}>Previous</button>
      <span class="small text-body-secondary">Page ${pagination.page} of ${pagination.totalPages} (${pagination.totalItems} items)</span>
      <button class="btn btn-sm btn-outline-secondary" data-page="${pagination.page + 1}" ${pagination.page >= pagination.totalPages ? 'disabled' : ''}>Next</button>
    </nav>`;
  container.querySelectorAll('button[data-page]').forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.page))));
}
