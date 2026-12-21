export function getAdminWhatsAppNumber() {
  return process.env.NEXT_PUBLIC_ADMIN_WHATSAPP || process.env.VITE_ADMIN_WHATSAPP || '';
}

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

export function catalogInquiryMessage(entry) {
  const title = String(entry?.title ?? entry?.name ?? 'Layanan katalog').trim();
  const price = String(entry?.priceText ?? '').trim() || 'Belum dicantumkan';
  const description = [entry?.description, entry?.priceNote]
    .map((value) => String(value ?? '').trim())
    .filter(Boolean)
    .join(' — ') || 'Tidak ada keterangan tambahan.';

  return [
    'Halo Admin Rekap Baris, saya tertarik dan ingin mempelajari lebih lanjut mengenai layanan berikut:',
    `• Layanan: ${title}`,
    `• Harga: ${price}`,
    `• Keterangan: ${description}`,
    'Mohon informasi detail dan ketersediaannya untuk event kami. Terima kasih.',
  ].join('\n');
}
