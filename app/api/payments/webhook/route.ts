import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { prisma } from '../../../../lib/prisma';
import { sendTicketConfirmationWhatsApp, sendVoteConfirmationWhatsApp } from '../../../../backend/whatsapp.cjs';
import { generateUniqueTicketCode } from '../../../../src/utils/ticketCode.js';

export const runtime = 'nodejs';

const notificationClaimTtlMs = 5 * 60 * 1000;

type MidtransPayload = {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
  transaction_status: string;
  fraud_status?: string;
  transaction_id?: string;
  [key: string]: unknown;
};

const transactionStatuses = new Set([
  'settlement', 'capture', 'pending', 'deny', 'cancel', 'expire', 'failure',
  'refund', 'partial_refund', 'chargeback', 'partial_chargeback', 'authorize',
]);

function parseMidtransPayload(value: unknown): MidtransPayload | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const payload = value as Record<string, unknown>;
  const { order_id, status_code, gross_amount, signature_key, transaction_status, fraud_status, transaction_id } = payload;
  if (
    typeof order_id !== 'string' || !order_id || order_id.length > 100 || order_id.trim() !== order_id ||
    typeof status_code !== 'string' || !/^\d{3}$/.test(status_code) ||
    typeof gross_amount !== 'string' || !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(gross_amount) ||
    typeof signature_key !== 'string' || !/^[a-f\d]{128}$/i.test(signature_key) ||
    typeof transaction_status !== 'string' || !transactionStatuses.has(transaction_status.toLowerCase()) ||
    (fraud_status !== undefined && (typeof fraud_status !== 'string' || !['accept', 'challenge'].includes(fraud_status.toLowerCase()))) ||
    (transaction_id !== undefined && (typeof transaction_id !== 'string' || transaction_id.length > 100))
  ) return null;
  return {
    ...payload,
    order_id,
    status_code,
    gross_amount,
    signature_key,
    transaction_status: transaction_status.toLowerCase(),
    ...(typeof fraud_status === 'string' ? { fraud_status: fraud_status.toLowerCase() } : {}),
    ...(typeof transaction_id === 'string' ? { transaction_id } : {}),
  };
}

function validSignature(payload: MidtransPayload, serverKey: string | undefined) {
  if (!serverKey) return false;
  const expected = createHash('sha512')
    .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`)
    .digest('hex');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const receivedBuffer = Buffer.from(payload.signature_key.toLowerCase(), 'utf8');
  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer);
}

function checkoutDetails(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function text(value: unknown) {
  return typeof value === 'string' ? value : '';
}

function positiveQuantity(value: unknown, fallback: number) {
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 10 ? quantity : fallback;
}

function ticketQrUrl(ticketCode: string) {
  const baseUrl = process.env.PUBLIC_APP_URL || process.env.APP_URL || 'https://rekapbaris.com';
  return new URL(`/api/tickets/${encodeURIComponent(ticketCode)}/qr`, baseUrl).toString();
}

async function settleTransaction(payload: MidtransPayload) {
  const transaction = await prisma.transaction.findUnique({
    where: { id: payload.order_id },
    include: { order: true },
  });
  if (!transaction) throw Object.assign(new Error('Transaksi tidak ditemukan.'), { status: 404 });

  const grossAmount = Number(payload.gross_amount);
  if (!Number.isSafeInteger(grossAmount) || grossAmount !== transaction.amount) {
    throw Object.assign(new Error('Nominal notifikasi Midtrans tidak sesuai transaksi.'), { status: 400 });
  }
  if (transaction.paymentStatus === 'PAID' || transaction.paymentStatus === 'SETTLED') return;

  const status = text(payload.transaction_status).toLowerCase();
  const fraudStatus = text(payload.fraud_status).toLowerCase();
  const settled = status === 'settlement' || (status === 'capture' && fraudStatus === 'accept');

  if (settled && transaction.paymentStatus === 'PENDING') {
    const checkout = checkoutDetails(transaction.paymentPayload);
    await prisma.$transaction(async (tx) => {
      const updated = await tx.transaction.updateMany({
        where: { id: transaction.id, paymentStatus: 'PENDING' },
        data: {
          paymentStatus: 'PAID',
          paymentPayload: {
            checkout: checkout as Prisma.InputJsonObject,
            midtrans: payload as Prisma.InputJsonObject,
          },
        },
      });
      if (updated.count !== 1) return;
      if (transaction.orderId) {
        await tx.order.update({ where: { id: transaction.orderId }, data: { status: 'PAID' } });
      }

      if (transaction.type === 'TICKET') {
        const metadata = checkoutDetails(checkout.metadata);
        const eventId = text(metadata.eventId);
        if (!eventId) throw new Error('Data event tidak tersedia pada transaksi tiket.');
        const event = await tx.event.findUnique({
          where: { id: eventId },
          select: { id: true, schedules: { orderBy: { startsAt: 'asc' }, select: { id: true, startsAt: true } } },
        });
        if (!event) throw new Error('Event transaksi tiket tidak ditemukan.');
        const requestedScheduleId = text(metadata.scheduleId);
        const schedule = requestedScheduleId
          ? event.schedules.find((item) => item.id === requestedScheduleId)
          : event.schedules[0];
        if (!schedule) throw new Error('Jadwal tiket tidak tersedia atau tidak cocok dengan event.');

        const quantity = positiveQuantity(checkout.quantity, 1);
        const reservedCodes = new Set<string>();
        const ticketsToCreate = [];
        for (let index = 0; index < quantity; index += 1) {
          const ticketCode = await generateUniqueTicketCode(tx, { reservedCodes });
          ticketsToCreate.push({
            code: ticketCode,
            ticketCode,
            qrCodeUrl: ticketQrUrl(ticketCode),
            orderId: transaction.id,
            eventId: event.id,
            scheduleId: schedule.id,
            qrToken: randomUUID(),
            validDate: schedule.startsAt,
            isUsed: false,
            buyerName: transaction.buyerName,
            buyerPhone: transaction.buyerPhone,
          });
        }
        await tx.ticket.createMany({ data: ticketsToCreate });
      }
    });
  } else if (['deny', 'cancel', 'expire', 'failure'].includes(status) && transaction.paymentStatus === 'PENDING') {
    await prisma.transaction.updateMany({
      where: { id: transaction.id, paymentStatus: 'PENDING' },
      data: {
        paymentStatus: 'EXPIRED',
        paymentPayload: {
          checkout: checkoutDetails(transaction.paymentPayload) as Prisma.InputJsonObject,
          midtrans: payload as Prisma.InputJsonObject,
        },
      },
    });
    if (transaction.orderId) {
      await prisma.order.update({ where: { id: transaction.orderId }, data: { status: 'EXPIRED' } });
    }
  }

  if (!settled || !['TICKET', 'VOTING'].includes(transaction.type)) return;
  await deliverTransactionWhatsApp(transaction.id);
}

async function deliverTransactionWhatsApp(transactionId: string) {
  const now = new Date();
  const staleClaim = new Date(now.getTime() - notificationClaimTtlMs);
  const claim = await prisma.transaction.updateMany({
    where: {
      id: transactionId,
      paymentStatus: 'PAID',
      buyerNotifiedAt: null,
      OR: [{ notificationClaimedAt: null }, { notificationClaimedAt: { lt: staleClaim } }],
    },
    data: { notificationClaimedAt: now },
  });
  if (claim.count !== 1) return;

  try {
    const transaction = await prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        tickets: { where: { status: 'VALID', isRedeemed: false }, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!transaction?.buyerPhone) throw new Error('Nomor WhatsApp pembeli tidak tersedia.');
    const storedPayload = checkoutDetails(transaction.paymentPayload);
    const checkout = checkoutDetails(storedPayload.checkout || storedPayload);
    const metadata = checkoutDetails(checkout.metadata);
    const eventId = text(metadata.eventId);
    if (!eventId) throw new Error('Data event tidak tersedia untuk notifikasi.');
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: {
        name: true,
        startsAt: true,
        schedules: { orderBy: { startsAt: 'asc' }, select: { startsAt: true } },
      },
    });
    if (!event) throw new Error('Event transaksi tidak ditemukan untuk notifikasi.');
    const scheduleDate = event.schedules[0]?.startsAt || event.startsAt;
    const formattedDate = scheduleDate
      ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(scheduleDate)
      : 'Jadwal menyusul';

    if (transaction.type === 'TICKET') {
      if (!transaction.tickets.length) throw new Error('Transaksi lunas tetapi tiket belum diterbitkan.');
      await sendTicketConfirmationWhatsApp({
        phone: transaction.buyerPhone,
        buyerName: transaction.buyerName,
        eventName: event.name,
        eventDate: formattedDate,
        quantity: transaction.tickets.length,
        tickets: transaction.tickets.map((ticket) => ({
          ticketCode: ticket.ticketCode,
          qrCodeUrl: ticket.qrCodeUrl || ticketQrUrl(ticket.ticketCode),
        })),
      });
    } else {
      const registrationId = text(metadata.registrationId) || text(metadata.participantId);
      const registration = registrationId
        ? await prisma.eventRegistration.findFirst({
          where: { id: registrationId, eventId },
          select: { participantName: true, teamName: true },
        })
        : null;
      const participant = !registration && registrationId
        ? await prisma.participant.findFirst({
          where: { id: registrationId, eventId },
          select: { teamName: true },
        })
        : null;
      const participantName = registration?.teamName || registration?.participantName || participant?.teamName;
      if (!participantName) throw new Error('Pasukan yang dipilih tidak ditemukan untuk notifikasi vote.');
      await sendVoteConfirmationWhatsApp({
        phone: transaction.buyerPhone,
        buyerName: transaction.buyerName,
        eventName: event.name,
        participantName,
        quantity: positiveQuantity(checkout.quantity, 1),
      });
    }
    await prisma.transaction.update({
      where: { id: transactionId },
      data: { buyerNotifiedAt: new Date(), notificationClaimedAt: null },
    });
  } catch (error) {
    await prisma.transaction.update({
      where: { id: transactionId },
      data: { notificationClaimedAt: null },
    });
    throw error;
  }
}

export async function POST(request: Request) {
  try {
    let rawPayload: unknown;
    try {
      rawPayload = await request.json();
    } catch {
      return NextResponse.json({ error: { code: 'INVALID_WEBHOOK_PAYLOAD', message: 'Payload webhook tidak valid.' } }, { status: 400 });
    }
    const payload = parseMidtransPayload(rawPayload);
    if (!payload) {
      return NextResponse.json({ error: { code: 'INVALID_WEBHOOK_PAYLOAD', message: 'Payload webhook tidak valid.' } }, { status: 400 });
    }
    if (!validSignature(payload, process.env.MIDTRANS_SERVER_KEY)) {
      return NextResponse.json({ error: { code: 'INVALID_SIGNATURE', message: 'Signature key Midtrans tidak valid.' } }, { status: 401 });
    }
    await settleTransaction(payload);
    return NextResponse.json({ status: 'ok' }, { status: 200 });
  } catch (error) {
    console.error('Gagal memproses webhook Midtrans.', error);
    const status = typeof error === 'object' && error && 'status' in error && typeof error.status === 'number'
      ? error.status
      : 500;
    const message = status < 500 && error instanceof Error ? error.message : 'Webhook tidak dapat diproses.';
    return NextResponse.json({
      error: { code: status === 400 ? 'INVALID_WEBHOOK_PAYLOAD' : status === 404 ? 'TRANSACTION_NOT_FOUND' : 'INTERNAL_SERVER_ERROR', message },
    }, { status });
  }
}
