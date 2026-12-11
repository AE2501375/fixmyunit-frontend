// Landing page: show a dashboard link instead of login buttons for logged-in visitors.
(async () => {
  await loadPreferences();
  renderFooter();
  try {
    const user = await api('GET', '/users/me');
    const dashboard = user.role === 'admin' ? 'admin.html' : 'resident.html';
    document.getElementById('navActions').innerHTML = `<a class="btn btn-sm btn-fmu" href="${dashboard}">Dashboard</a>`;
    document.getElementById('heroActions').innerHTML = `<a class="btn btn-fmu btn-lg" href="${dashboard}">Go to your dashboard</a>`;
  } catch { /* not logged in: keep the default buttons */ }
})();
