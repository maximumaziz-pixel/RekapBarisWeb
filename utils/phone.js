export function normalizeIndonesianPhone(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new TypeError('Nomor telepon harus berupa teks atau angka.');
  }

  let digits = String(value).trim().replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('62')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = digits.slice(1);

  if (!/^8\d{8,12}$/.test(digits)) {
    throw new Error('Nomor telepon Indonesia tidak valid.');
  }

  return `62${digits}`;
}

export function getIndonesianPhoneLookupVariants(value) {
  const international = normalizeIndonesianPhone(value);
  const national = international.slice(2);

  return [...new Set([
    international,
    `0${national}`,
    national,
    `+${international}`,
    `00${international}`,
  ])];
}