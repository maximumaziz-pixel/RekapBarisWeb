export async function requestPublicApi(url, options = {}) {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.error || 'Permintaan tidak dapat diproses. Silakan coba kembali.');
  }
  return result;
}

export async function openMidtransSnap(token, clientKey, isProduction, callbacks) {
  const scriptUrl = isProduction
    ? 'https://app.midtrans.com/snap/snap.js'
    : 'https://app.sandbox.midtrans.com/snap/snap.js';
  const scriptId = 'midtrans-snap-script';
  let script = document.getElementById(scriptId);

  if (script && script.dataset.url !== scriptUrl) {
    script.remove();
    script = null;
  }

  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.src = scriptUrl;
    script.dataset.url = scriptUrl;
    script.dataset.clientKey = clientKey;
    script.async = true;
    document.body.appendChild(script);
  }

  if (!window.snap) {
    await new Promise((resolve, reject) => {
      script.addEventListener('load', resolve, { once: true });
      script.addEventListener('error', () => reject(new Error('Layanan pembayaran Midtrans tidak dapat dimuat.')), { once: true });
    });
  }

  if (!window.snap?.pay) throw new Error('Layanan pembayaran Midtrans tidak tersedia.');
  window.snap.pay(token, callbacks);
}

export function formatPublicPrice(amount = 0) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPublicDate(value) {
  if (!value) return 'Jadwal Belum Ditentukan';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Jadwal Belum Ditentukan';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}
