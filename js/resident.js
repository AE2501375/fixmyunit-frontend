const requestForm = document.getElementById('requestForm');
const editForm = document.getElementById('editForm');
const editModal = new bootstrap.Modal(document.getElementById('editModal'));
const statusFilter = document.getElementById('statusFilter');

let user;
let page = 1;
let editingId = null;
const loadedRequests = new Map();

async function loadRequests() {
  const list = document.getElementById('requestList');
  try {
    const data = await api('GET', `/requests${queryString({
      status: statusFilter.value === 'all' ? '' : statusFilter.value, page, pageSize: 8,
    })}`);
    loadedRequests.clear();
    data.items.forEach((r) => loadedRequests.set(r.id, r));

    list.innerHTML = data.items.length
      ? data.items.map(requestCard).join('')
      : '<div class="text-center text-body-secondary py-5">No requests here yet.</div>';
    renderPagination(document.getElementById('requestPages'), data.pagination, (p) => { page = p; loadRequests(); });
  } catch (err) {
    handleError(err);
  }
}

function readBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('The photo could not be read.'));
    reader.readAsDataURL(file);
  });
}

function requestCard(r) {
  const canChange = r.status === 'open';
  return `
    <div class="card request-card status-${r.status} mb-3">
      <div class="card-body">
        <div class="d-flex justify-content-between flex-wrap gap-2">
          <div>
            <strong>#${r.id} &middot; ${esc(CATEGORY_LABEL[r.category])}</strong>
            <span class="text-body-secondary small ms-2">Unit ${esc(r.unit.unitNumber)}</span>
          </div>
          <div class="d-flex gap-1">${priorityBadge(r.priority)} ${statusBadge(r.status)}</div>
        </div>
        <p class="description-text my-2">${esc(r.description)}</p>
        ${r.hasPhoto ? `<img class="request-photo mb-2" src="${API_ORIGIN}/api/requests/${r.id}/photo" alt="Photo of the problem in request ${r.id}">` : ''}
        <div class="small text-body-secondary">
          Reported ${formatDate(r.createdAt)}
          ${r.technician ? ` &middot; Technician: ${esc(r.technician.fullName)}` : ''}
          ${r.closedAt ? ` &middot; Closed ${formatDate(r.closedAt)}` : ''}
        </div>
        ${canChange ? `
          <div class="mt-3 d-flex gap-2">
            <button class="btn btn-sm btn-outline-primary" data-edit="${r.id}" type="button">Edit</button>
            <button class="btn btn-sm btn-outline-danger" data-cancel="${r.id}" type="button">Cancel request</button>
          </div>` : ''}
      </div>
    </div>`;
}

document.getElementById('requestList').addEventListener('click', async (event) => {
  const editId = event.target.dataset.edit;
  const cancelId = event.target.dataset.cancel;

  if (editId) {
    const r = loadedRequests.get(Number(editId));
    editingId = r.id;
    clearFormErrors(editForm);
    editForm.category.value = r.category;
    editForm.priority.value = r.priority;
    editForm.description.value = r.description;
    editModal.show();
  }

  if (cancelId && window.confirm('Cancel this request? This cannot be undone.')) {
    try {
      await api('POST', `/requests/${cancelId}/cancel`);
      showToast('Request cancelled.');
      loadRequests();
    } catch (err) {
      handleError(err);
    }
  }
});

requestForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(requestForm);
  if (requestForm.description.value.trim().length < 10) {
    requestForm.description.classList.add('is-invalid');
    requestForm.description.parentElement.querySelector('.invalid-feedback').textContent = 'Please describe the problem in at least 10 characters.';
    return;
  }
  const file = requestForm.photo.files[0];
  if (file && (file.size > 2 * 1024 * 1024 || !['image/png', 'image/jpeg'].includes(file.type))) {
    requestForm.photo.classList.add('is-invalid');
    requestForm.photo.parentElement.querySelector('.invalid-feedback').textContent = 'Choose a PNG or JPEG photo up to 2 MB.';
    return;
  }
  await withBusy(requestForm.querySelector('button[type=submit]'), async () => {
    try {
      const created = await api('POST', '/requests', {
        category: requestForm.category.value,
        priority: requestForm.priority.value,
        description: requestForm.description.value.trim(),
      });
      if (file) await api('PUT', `/requests/${created.id}/photo`, { data: await readBase64(file) });
      requestForm.description.value = '';
      requestForm.photo.value = '';
      showToast('Request sent to the building manager.');
      page = 1;
      loadRequests();
    } catch (err) {
      showFormErrors(requestForm, err);
    }
  });
});

editForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(editForm);
  await withBusy(editForm.querySelector('button[type=submit]'), async () => {
    try {
      await api('PATCH', `/requests/${editingId}`, {
        category: editForm.category.value,
        priority: editForm.priority.value,
        description: editForm.description.value.trim(),
      });
      editModal.hide();
      showToast('Request updated.');
      loadRequests();
    } catch (err) {
      showFormErrors(editForm, err);
    }
  });
});

statusFilter.addEventListener('change', () => {
  page = 1;
  savePreference({ statusFilter: statusFilter.value });
  loadRequests();
});

async function loadNotifications() {
  try {
    const data = await api('GET', '/notifications?pageSize=30');
    const badge = document.getElementById('unreadBadge');
    badge.textContent = data.unreadCount;
    badge.classList.toggle('d-none', data.unreadCount === 0);

    document.getElementById('notificationList').innerHTML = data.items.length
      ? data.items.map((n) => `
          <div class="card mb-2 ${n.isRead ? '' : 'notification-unread clickable'}" ${n.isRead ? '' : `data-read="${n.id}"`}>
            <div class="card-body py-2">
              <div>${esc(n.message)} ${statusBadge(n.statusAfter)}</div>
              ${n.note ? `<div class="small description-text">Note from the manager: ${esc(n.note)}</div>` : ''}
              <div class="small text-body-secondary">${formatDate(n.createdAt)}${n.isRead ? '' : ' &middot; click to mark as read'}</div>
            </div>
          </div>`).join('')
      : '<div class="text-center text-body-secondary py-5">No notifications yet.</div>';
  } catch (err) {
    handleError(err);
  }
}

document.getElementById('notificationList').addEventListener('click', async (event) => {
  const card = event.target.closest('[data-read]');
  if (!card) return;
  try {
    await api('PATCH', `/notifications/${card.dataset.read}/read`);
    loadNotifications();
  } catch (err) {
    handleError(err);
  }
});

document.getElementById('readAllBtn').addEventListener('click', async () => {
  try {
    await api('POST', '/notifications/read-all');
    loadNotifications();
  } catch (err) {
    handleError(err);
  }
});

function handleError(err) {
  if (err.status === 401) window.location.replace('login.html?expired=1');
  else showToast(err.message, 'danger');
}

(async () => {
  await loadPreferences();
  user = await requireLogin('resident');
  if (!user) return;
  renderNavbar(user);
  renderFooter();

  requestForm.category.innerHTML = optionsHtml(CATEGORY_LABEL);
  requestForm.priority.innerHTML = optionsHtml(PRIORITY_LABEL, 'medium');
  editForm.category.innerHTML = optionsHtml(CATEGORY_LABEL);
  editForm.priority.innerHTML = optionsHtml(PRIORITY_LABEL);
  statusFilter.innerHTML += Object.entries(STATUS_LABEL).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  statusFilter.value = preferences.statusFilter;

  if (user.unit) {
    document.getElementById('unitLabel').textContent = `Unit ${user.unit.unitNumber}`;
  } else {
    document.getElementById('noUnitNote').classList.remove('d-none');
    requestForm.querySelectorAll('select, textarea, button').forEach((el) => { el.disabled = true; });
  }

  loadRequests();
  loadNotifications();

  connectNotifications((message) => {
    if (message.event !== 'notification:new') return;
    showToast(message.data.message, 'info');
    loadNotifications();
    loadRequests();
  });
})();
