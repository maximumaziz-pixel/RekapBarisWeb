export function normalizeAdminWhatsAppNumber(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return '';

  const normalized = digits.startsWith('62')
    ? digits
    : digits.startsWith('0')
      ? `62${digits.slice(1)}`
      : digits.startsWith('8')
        ? `62${digits}`
        : digits;

  return /^628\d{8,11}$/.test(normalized) ? normalized : '';
}

export function adminWhatsAppUrl(value, message = '') {
  const phone = normalizeAdminWhatsAppNumber(value);
  return phone
    ? `https://wa.me/${phone}${message ? `?text=${encodeURIComponent(message)}` : ''}`
    : '';
}
