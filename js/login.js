const form = document.getElementById('loginForm');

(async () => {
  await loadPreferences();
  renderFooter();
  if (new URLSearchParams(window.location.search).has('expired')) {
    document.getElementById('expiredNote').classList.remove('d-none');
  }
  // Already logged in? Go straight to the dashboard.
  try {
    const user = await api('GET', '/users/me');
    window.location.replace(user.role === 'admin' ? 'admin.html' : 'resident.html');
  } catch { /* show the form */ }
})();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(form);

  const email = form.email.value.trim();
  const password = form.password.value;

  // Quick checks in the browser. The server checks everything again.
  if (!email) { form.email.classList.add('is-invalid'); form.email.nextElementSibling.textContent = 'Enter your email.'; return; }
  if (!password) { form.password.classList.add('is-invalid'); form.password.nextElementSibling.textContent = 'Enter your password.'; return; }

  await withBusy(form.querySelector('button[type=submit]'), async () => {
    try {
      const user = await api('POST', '/auth/login', { email, password });
      window.location.replace(user.role === 'admin' ? 'admin.html' : 'resident.html');
    } catch (err) {
      showFormErrors(form, err);
    }
  });
});
