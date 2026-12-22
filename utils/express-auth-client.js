export async function logoutWithExpress() {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
  });

  if (!response.ok) {
    const contentType = response.headers.get('content-type') || '';
    let payload = null;
    if (contentType.toLowerCase().includes('application/json')) {
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
    }
    throw new Error(payload?.error || `Logout gagal (HTTP ${response.status}).`);
  }
}
