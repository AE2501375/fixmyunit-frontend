const form = document.getElementById('signupForm');

(async () => {
  await loadPreferences();
  renderFooter();
})();

function fieldError(input, message) {
  input.classList.add('is-invalid');
  input.parentElement.querySelector('.invalid-feedback').textContent = message;
}

// Same rules as the server (the server is the one that really enforces them).
function passwordProblem(password) {
  if (password.length < 12) return 'Use at least 12 characters.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Include at least one letter and one number.';
  return null;
}

// Live hint while typing.
form.password.addEventListener('input', () => {
  const hint = document.getElementById('passwordHint');
  const problem = passwordProblem(form.password.value);
  hint.textContent = problem || 'Looks good.';
  hint.className = `form-text ${problem ? '' : 'text-success'}`;
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(form);

  const fullName = form.fullName.value.trim();
  const email = form.email.value.trim();
  const password = form.password.value;

  let ok = true;
  if (fullName.length < 2) { fieldError(form.fullName, 'Enter your full name.'); ok = false; }
  if (!/^\S+@\S+\.\S+$/.test(email)) { fieldError(form.email, 'Enter a valid email address.'); ok = false; }
  const problem = passwordProblem(password);
  if (problem) { fieldError(form.password, problem); ok = false; }
  if (password !== form.confirm.value) { fieldError(form.confirm, 'The passwords do not match.'); ok = false; }
  if (!ok) return;

  await withBusy(form.querySelector('button[type=submit]'), async () => {
    try {
      await api('POST', '/auth/signup', { fullName, email, password });
      // Sign-up does not log you in, so log in right away with the same details.
      const user = await api('POST', '/auth/login', { email, password });
      window.location.replace(user.role === 'admin' ? 'admin.html' : 'resident.html');
    } catch (err) {
      showFormErrors(form, err);
    }
  });
});
