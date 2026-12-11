// Building manager dashboard: requests, units, residents, technicians, security log.
const NEXT_STATUS = { open: 'in_progress', in_progress: 'done' }; // same workflow the server enforces
const EVENT_LABEL = {
  signup: 'Sign up', login_success: 'Login OK', login_failure: 'Login failed', login_locked: 'Account locked',
  logout: 'Logout', session_expired: 'Session expired', access_denied: 'Access denied', rate_limited: 'Rate limited',
};

let units = [];
let technicians = [];
const pages = { requests: 1, residents: 1, security: 1 };

const $ = (id) => document.getElementById(id);
const modal = (id) => bootstrap.Modal.getOrCreateInstance($(id));
const optionList = (labels) => Object.entries(labels).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');

function handleError(err) {
  if (err.status === 401) window.location.replace('login.html?expired=1');
  else showToast(err.message, 'danger');
}

// Runs an action, shows a message and refreshes the list.
async function act(work, message, refresh) {
  try {
    await work();
    if (message) showToast(message);
    if (refresh) await refresh();
  } catch (err) {
    handleError(err);
  }
}

// ======================= requests =======================
async function loadRequests() {
  try {
    const data = await api('GET', `/requests${queryString({
      status: $('fStatus').value, category: $('fCategory').value, priority: $('fPriority').value,
      page: pages.requests, pageSize: 10,
    })}`);
    $('requestTable').innerHTML = `
      <thead><tr><th>#</th><th>Unit</th><th>Resident</th><th>Category</th><th>Priority</th><th>Status</th><th>Technician</th><th>Reported</th></tr></thead>
      <tbody>${data.items.length ? data.items.map((r) => `
        <tr class="clickable" data-request="${r.id}">
          <td>${r.id}</td><td>${esc(r.unit.unitNumber)}</td>
          <td>${esc(r.resident.fullName)}</td><td>${esc(CATEGORY_LABEL[r.category])}</td>
          <td>${priorityBadge(r.priority)}</td><td>${statusBadge(r.status)}</td>
          <td>${r.technician ? esc(r.technician.fullName) : '-'}</td><td>${formatDate(r.createdAt)}</td>
        </tr>`).join('') : '<tr><td colspan="8" class="text-center text-body-secondary py-4">No requests match.</td></tr>'}</tbody>`;
    renderPagination($('requestPages'), data.pagination, (p) => { pages.requests = p; loadRequests(); });
  } catch (err) {
    handleError(err);
  }
}

$('requestTable').addEventListener('click', (event) => {
  const row = event.target.closest('[data-request]');
  if (row) openRequest(Number(row.dataset.request));
});

['fStatus', 'fCategory', 'fPriority'].forEach((id) => $(id).addEventListener('change', () => { pages.requests = 1; loadRequests(); }));

async function openRequest(id) {
  try {
    const [r, activity] = await Promise.all([api('GET', `/requests/${id}`), api('GET', `/requests/${id}/activity`)]);
    $('requestModalTitle').textContent = `Request #${r.id} - Unit ${r.unit.unitNumber}`;

    const open = r.status === 'open' || r.status === 'in_progress';
    const next = NEXT_STATUS[r.status];
    const choices = technicians.filter((t) => t.isActive || t.id === r.technician?.id);

    $('requestModalBody').innerHTML = `
      <div class="d-flex gap-2 mb-2 flex-wrap">${priorityBadge(r.priority)} ${statusBadge(r.status)}
        <span class="text-body-secondary small">${esc(CATEGORY_LABEL[r.category])} &middot; ${esc(r.resident.fullName)} &middot; ${formatDate(r.createdAt)}</span></div>
      <p class="description-text">${esc(r.description)}</p>
      <hr>
      ${open ? `
        <form id="statusForm" class="mb-3" novalidate>
          <h3 class="h6">Update status</h3>
          <div class="alert alert-danger d-none form-error" role="alert"></div>
          <div class="mb-2">
            <label class="form-label" for="statusNote">Note for the resident (optional)</label>
            <textarea class="form-control" id="statusNote" name="note" rows="2" maxlength="500"></textarea>
            <div class="invalid-feedback"></div>
          </div>
          <button class="btn btn-fmu" type="submit">Move to ${esc(STATUS_LABEL[next])}</button>
        </form>
        <div class="mb-3">
          <h3 class="h6">Technician</h3>
          <div class="input-group">
            <select class="form-select" id="techSelect" aria-label="Technician">
              <option value="">Not assigned</option>
              ${choices.map((t) => `<option value="${t.id}"${t.id === r.technician?.id ? ' selected' : ''}>${esc(t.fullName)} (${esc(CATEGORY_LABEL[t.specialty] || 'General')})</option>`).join('')}
            </select>
            <button class="btn btn-outline-primary" id="saveTechBtn" type="button">Save</button>
          </div>
        </div>` : '<p class="text-body-secondary">This request is closed, so its status can no longer change.</p>'}
      <h3 class="h6">Activity log</h3>
      <ul class="list-group list-group-flush">
        ${activity.items.map((a) => `
          <li class="list-group-item px-0">
            <strong>${esc(a.action.replaceAll('_', ' '))}</strong> by ${esc(a.actor.fullName)}
            ${a.oldValue || a.newValue ? `<span class="text-body-secondary">(${esc(a.oldValue ?? '-')} &rarr; ${esc(a.newValue ?? '-')})</span>` : ''}
            ${a.note ? `<div class="description-text small">${esc(a.note)}</div>` : ''}
            <div class="small text-body-secondary">${formatDate(a.createdAt)}</div>
          </li>`).join('')}
      </ul>`;

    if (open) {
      const form = $('statusForm');
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearFormErrors(form);
        await withBusy(form.querySelector('button'), async () => {
          try {
            await api('PATCH', `/requests/${id}/status`, { status: next, note: form.note.value.trim() || undefined });
            showToast('Status updated. The resident was notified.');
            loadRequests();
            openRequest(id);
          } catch (err) {
            showFormErrors(form, err);
          }
        });
      });
      $('saveTechBtn').addEventListener('click', () => act(
        () => api('PUT', `/requests/${id}/technician`, { technicianId: $('techSelect').value ? Number($('techSelect').value) : null }),
        'Technician saved.',
        async () => { await loadRequests(); await openRequest(id); },
      ));
    }
    modal('requestModal').show();
  } catch (err) {
    handleError(err);
  }
}

// ======================= units =======================
async function loadUnits() {
  try {
    units = (await api('GET', '/units')).items;
    $('unitTable').innerHTML = `
      <thead><tr><th>Unit</th><th>Floor</th><th class="text-end">Actions</th></tr></thead>
      <tbody>${units.length ? units.map((u) => `
        <tr><td>${esc(u.unitNumber)}</td><td>${u.floor ?? '-'}</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-primary" data-edit-unit="${u.id}" type="button">Edit</button>
          <button class="btn btn-sm btn-outline-danger" data-delete-unit="${u.id}" type="button">Delete</button>
        </td></tr>`).join('') : '<tr><td colspan="3" class="text-center text-body-secondary py-4">No units yet.</td></tr>'}</tbody>`;
    fillUnitFilter();
  } catch (err) {
    handleError(err);
  }
}

const unitForm = $('unitForm');
let editingUnit = null;

$('addUnitBtn').addEventListener('click', () => {
  editingUnit = null;
  unitForm.reset();
  clearFormErrors(unitForm);
  $('unitModalTitle').textContent = 'Add unit';
  modal('unitModal').show();
});

$('unitTable').addEventListener('click', (event) => {
  const editId = event.target.dataset.editUnit;
  const deleteId = event.target.dataset.deleteUnit;
  if (editId) {
    const unit = units.find((u) => u.id === Number(editId));
    editingUnit = unit.id;
    clearFormErrors(unitForm);
    unitForm.unitNumber.value = unit.unitNumber;
    unitForm.floor.value = unit.floor ?? '';
    $('unitModalTitle').textContent = `Edit unit ${unit.unitNumber}`;
    modal('unitModal').show();
  }
  if (deleteId && window.confirm('Delete this unit? It must have no residents and no unfinished requests.')) {
    act(() => api('DELETE', `/units/${deleteId}`), 'Unit deleted.', loadUnits);
  }
});

unitForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(unitForm);
  const body = { unitNumber: unitForm.unitNumber.value.trim(), floor: unitForm.floor.value === '' ? null : Number(unitForm.floor.value) };
  await withBusy(unitForm.querySelector('button[type=submit]'), async () => {
    try {
      await (editingUnit ? api('PATCH', `/units/${editingUnit}`, body) : api('POST', '/units', body));
      modal('unitModal').hide();
      showToast('Unit saved.');
      loadUnits();
    } catch (err) {
      showFormErrors(unitForm, err);
    }
  });
});

// ======================= residents =======================
function fillUnitFilter() {
  const select = $('residentUnitFilter');
  const current = select.value;
  select.innerHTML = `<option value="">All residents</option><option value="none">Without a unit</option>
    ${units.map((u) => `<option value="${u.id}">Unit ${esc(u.unitNumber)}</option>`).join('')}`;
  select.value = current;
}

async function loadResidents() {
  try {
    if (units.length === 0) units = (await api('GET', '/units')).items;
    fillUnitFilter();
    const filter = $('residentUnitFilter').value;
    const data = await api('GET', `/residents${queryString({
      search: $('residentSearch').value.trim(),
      unassigned: filter === 'none' ? 'true' : '',
      unitId: filter && filter !== 'none' ? filter : '',
      page: pages.residents, pageSize: 10,
    })}`);
    $('residentTable').innerHTML = `
      <thead><tr><th>Name</th><th>Email</th><th>Unit</th><th>Open requests</th><th class="text-end">Actions</th></tr></thead>
      <tbody>${data.items.length ? data.items.map((r) => `
        <tr>
          <td>${esc(r.fullName)}</td><td>${esc(r.email)}</td>
          <td><select class="form-select form-select-sm" data-assign="${r.id}" aria-label="Unit of ${esc(r.fullName)}">
            <option value="">No unit</option>
            ${units.map((u) => `<option value="${u.id}"${u.id === r.unit?.id ? ' selected' : ''}>${esc(u.unitNumber)}</option>`).join('')}
          </select></td>
          <td>${r.openRequests ?? 0}</td>
          <td class="text-end">
            <button class="btn btn-sm btn-outline-primary" data-edit-resident="${r.id}" data-name="${esc(r.fullName)}" type="button">Edit</button>
            <button class="btn btn-sm btn-outline-danger" data-delete-resident="${r.id}" type="button">Delete</button>
          </td>
        </tr>`).join('') : '<tr><td colspan="5" class="text-center text-body-secondary py-4">No residents found.</td></tr>'}</tbody>`;
    renderPagination($('residentPages'), data.pagination, (p) => { pages.residents = p; loadResidents(); });
  } catch (err) {
    handleError(err);
  }
}

let searchTimer;
$('residentSearch').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { pages.residents = 1; loadResidents(); }, 300); // wait until typing pauses
});
$('residentUnitFilter').addEventListener('change', () => { pages.residents = 1; loadResidents(); });

const residentForm = $('residentForm');
let editingResident = null;

$('residentTable').addEventListener('change', (event) => {
  const id = event.target.dataset.assign;
  if (!id) return;
  act(
    () => api('PUT', `/residents/${id}/unit`, { unitId: event.target.value ? Number(event.target.value) : null }),
    'Unit assigned.',
    loadResidents,
  );
});

$('residentTable').addEventListener('click', (event) => {
  const editId = event.target.dataset.editResident;
  const deleteId = event.target.dataset.deleteResident;
  if (editId) {
    editingResident = editId;
    clearFormErrors(residentForm);
    residentForm.fullName.value = event.target.dataset.name;
    modal('residentModal').show();
  }
  if (deleteId && window.confirm('Delete this resident? They will be logged out and cannot log in again. Their old requests stay in the history.')) {
    act(() => api('DELETE', `/residents/${deleteId}`), 'Resident deleted.', loadResidents);
  }
});

residentForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(residentForm);
  await withBusy(residentForm.querySelector('button[type=submit]'), async () => {
    try {
      await api('PATCH', `/residents/${editingResident}`, { fullName: residentForm.fullName.value.trim() });
      modal('residentModal').hide();
      showToast('Resident saved.');
      loadResidents();
    } catch (err) {
      showFormErrors(residentForm, err);
    }
  });
});

// ======================= technicians =======================
async function loadTechnicians() {
  try {
    technicians = (await api('GET', '/technicians')).items;
    $('techTable').innerHTML = `
      <thead><tr><th>Name</th><th>Phone</th><th>Specialty</th><th>Status</th><th class="text-end">Actions</th></tr></thead>
      <tbody>${technicians.length ? technicians.map((t) => `
        <tr><td>${esc(t.fullName)}</td><td>${esc(t.phone ?? '-')}</td><td>${esc(CATEGORY_LABEL[t.specialty] ?? '-')}</td>
        <td>${t.isActive ? '<span class="badge text-bg-success">Active</span>' : '<span class="badge text-bg-secondary">Inactive</span>'}</td>
        <td class="text-end"><button class="btn btn-sm btn-outline-primary" data-edit-tech="${t.id}" type="button">Edit</button></td></tr>`).join('')
        : '<tr><td colspan="5" class="text-center text-body-secondary py-4">No technicians yet.</td></tr>'}</tbody>`;
  } catch (err) {
    handleError(err);
  }
}

const techForm = $('techForm');
let editingTech = null;

$('addTechBtn').addEventListener('click', () => {
  editingTech = null;
  techForm.reset();
  clearFormErrors(techForm);
  $('techActiveRow').classList.add('d-none');
  $('techModalTitle').textContent = 'Add technician';
  modal('techModal').show();
});

$('techTable').addEventListener('click', (event) => {
  const id = event.target.dataset.editTech;
  if (!id) return;
  const tech = technicians.find((t) => t.id === Number(id));
  editingTech = tech.id;
  clearFormErrors(techForm);
  techForm.fullName.value = tech.fullName;
  techForm.phone.value = tech.phone ?? '';
  techForm.specialty.value = tech.specialty ?? 'other';
  techForm.isActive.checked = tech.isActive;
  $('techActiveRow').classList.remove('d-none');
  $('techModalTitle').textContent = `Edit ${tech.fullName}`;
  modal('techModal').show();
});

techForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(techForm);
  const body = { fullName: techForm.fullName.value.trim(), specialty: techForm.specialty.value };
  if (editingTech) {
    body.phone = techForm.phone.value.trim() || null;
    body.isActive = techForm.isActive.checked;
  } else if (techForm.phone.value.trim()) {
    body.phone = techForm.phone.value.trim();
  }
  await withBusy(techForm.querySelector('button[type=submit]'), async () => {
    try {
      await (editingTech ? api('PATCH', `/technicians/${editingTech}`, body) : api('POST', '/technicians', body));
      modal('techModal').hide();
      showToast('Technician saved.');
      loadTechnicians();
    } catch (err) {
      showFormErrors(techForm, err);
    }
  });
});

// ======================= security log =======================
async function loadSecurity() {
  try {
    const data = await api('GET', `/admin/auth-events${queryString({ eventType: $('eventFilter').value, page: pages.security, pageSize: 20 })}`);
    $('eventTable').innerHTML = `
      <thead><tr><th>Time</th><th>Event</th><th>Email</th><th>Reason</th><th>IP</th><th>Path</th></tr></thead>
      <tbody>${data.items.map((e) => `
        <tr><td>${formatDate(e.createdAt)}</td><td>${esc(EVENT_LABEL[e.eventType] ?? e.eventType)}</td>
        <td>${esc(e.email ?? '-')}</td><td>${esc(e.reason ?? '-')}</td><td>${esc(e.ip)}</td><td>${esc(e.path ?? '-')}</td></tr>`).join('')}</tbody>`;
    renderPagination($('eventPages'), data.pagination, (p) => { pages.security = p; loadSecurity(); });
  } catch (err) {
    handleError(err);
  }
}
$('eventFilter').addEventListener('change', () => { pages.security = 1; loadSecurity(); });

// ======================= start =======================
const loaders = { requests: loadRequests, units: loadUnits, residents: loadResidents, technicians: loadTechnicians, security: loadSecurity };

// Refresh a tab's data every time it is opened.
$('adminTabs').addEventListener('shown.bs.tab', (event) => loaders[event.target.dataset.load]());

(async () => {
  await loadPreferences();
  const user = await requireLogin('admin');
  if (!user) return;
  renderNavbar(user);
  renderFooter();

  $('fStatus').innerHTML += optionList(STATUS_LABEL);
  $('fCategory').innerHTML += optionList(CATEGORY_LABEL);
  $('fPriority').innerHTML += optionList(PRIORITY_LABEL);
  $('eventFilter').innerHTML += optionList(EVENT_LABEL);
  $('techSpecialty').innerHTML = optionsHtml(CATEGORY_LABEL, 'other');

  // Units and technicians are needed by several tabs, so load them first.
  await Promise.all([loadUnits(), loadTechnicians()]);
  loadRequests();
})();
