// One place that talks to the backend. Every call sends the login cookie
// (credentials: 'include') and exchanges JSON.
class ApiError extends Error {
  constructor(status, error) {
    super(error?.message || 'Something went wrong. Please try again.');
    this.status = status;
    this.code = error?.code || 'UNKNOWN';
    this.details = error?.details || [];
  }
}

async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`${API_ORIGIN}/api${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { code: 'NETWORK', message: 'Cannot reach the server. Check your connection.' });
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error);
  return data;
}

// Turns an object into ?a=1&b=2, leaving out empty values.
function queryString(params) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, value);
  }
  const text = query.toString();
  return text ? `?${text}` : '';
}
