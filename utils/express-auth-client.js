export async function logoutWithExpress() {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
  });

  if (!response.ok) {
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : null;
    throw new Error(payload?.error || `Logout gagal (HTTP ${response.status}).`);
  }
}
