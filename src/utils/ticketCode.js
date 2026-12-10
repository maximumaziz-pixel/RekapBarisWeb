import { randomInt } from 'node:crypto';

function formatDate(date) {
  const parsedDate = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new TypeError('Tanggal kode tiket tidak valid.');
  }
  return parsedDate.toISOString().slice(0, 10).replaceAll('-', '');
}

function randomSixDigits() {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export async function generateUniqueTicketCode(prisma, {
  date = new Date(),
  maxAttempts = 1000,
  reservedCodes = new Set(),
  randomSuffix = randomSixDigits,
} = {}) {
  if (!prisma?.ticket || typeof prisma.ticket.findFirst !== 'function') {
    throw new TypeError('Klien Prisma dengan model Ticket wajib diberikan.');
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts harus berupa bilangan bulat positif.');
  }
  if (!(reservedCodes instanceof Set)) {
    throw new TypeError('reservedCodes harus berupa Set.');
  }

  const datePart = formatDate(date);
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const suffix = String(randomSuffix());
    if (!/^\d{6}$/.test(suffix)) {
      throw new TypeError('Generator kode tiket harus menghasilkan tepat 6 digit.');
    }

    const ticketCode = `RKB-${datePart}-${suffix}`;
    if (reservedCodes.has(ticketCode)) continue;

    const existing = await prisma.ticket.findFirst({
      where: { OR: [{ ticketCode }, { code: ticketCode }] },
      select: { id: true },
    });
    if (!existing) {
      reservedCodes.add(ticketCode);
      return ticketCode;
    }
  }

  throw new Error(`Tidak dapat membuat kode tiket unik setelah ${maxAttempts} percobaan.`);
}
