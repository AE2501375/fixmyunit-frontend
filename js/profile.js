const nameForm = document.getElementById('nameForm');
const passwordForm = document.getElementById('passwordForm');
let user;

function showAccount() {
  document.getElementById('accountInfo').innerHTML = `
    <dt class="col-sm-4">Email</dt><dd class="col-sm-8">${esc(user.email)}</dd>
    <dt class="col-sm-4">Role</dt><dd class="col-sm-8">${user.role === 'admin' ? 'Building manager' : 'Resident'}</dd>
    ${user.role === 'resident' ? `<dt class="col-sm-4">Unit</dt><dd class="col-sm-8">${user.unit ? esc(user.unit.unitNumber) : 'Not assigned yet'}</dd>` : ''}`;
  nameForm.fullName.value = user.fullName;
}

(async () => {
  await loadPreferences();
  user = await requireLogin();
  if (!user) return;
  renderNavbar(user);
  renderFooter();
  showAccount();
})();

nameForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(nameForm);
  await withBusy(nameForm.querySelector('button'), async () => {
    try {
      user = await api('PATCH', '/users/me', { fullName: nameForm.fullName.value.trim() });
      renderNavbar(user);
      showAccount();
      showToast('Name saved.');
    } catch (err) {
      showFormErrors(nameForm, err);
    }
  });
});

passwordForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(passwordForm);
  await withBusy(passwordForm.querySelector('button'), async () => {
    try {
      await api('POST', '/users/me/password', {
        currentPassword: passwordForm.currentPassword.value,
        newPassword: passwordForm.newPassword.value,
      });
      passwordForm.reset();
      showToast('Password changed. Other devices were logged out.');
    } catch (err) {
      showFormErrors(passwordForm, err);
    }
  });
});
