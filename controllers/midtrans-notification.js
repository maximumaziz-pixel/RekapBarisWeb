import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';

const STATUS_MAP = {
  settlement: 'PAID',
  capture: 'PAID',
  pending: 'PENDING',
  deny: 'EXPIRED',
  expire: 'EXPIRED',
};

function hasRequiredFields(payload) {
  return ['order_id', 'status_code', 'gross_amount', 'signature_key', 'transaction_status']
    .every((field) => typeof payload?.[field] === 'string' && payload[field].length > 0);
}

export function verifyMidtransSignature(payload, serverKey = process.env.MIDTRANS_SERVER_KEY) {
  if (!serverKey || !hasRequiredFields(payload)) return false;
  const expected = createHash('sha512')
    .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`)
    .digest();

  let received;
  try {
    received = Buffer.from(payload.signature_key, 'hex');
  } catch {
    return false;
  }
  return received.length === expected.length && timingSafeEqual(received, expected);
}

function responseError(response, status, code, message) {
  return response.status(status).json({ error: { code, message } });
}

export function createMidtransNotificationHandler({ prisma }) {
  if (!prisma?.transaction) throw new TypeError('Prisma client wajib diberikan ke Midtrans handler.');

  return async (request, response, next) => {
    const payload = request.body;
    if (!hasRequiredFields(payload)) {
      return responseError(response, 400, 'INVALID_NOTIFICATION', 'Payload notifikasi tidak valid.');
    }
    if (!verifyMidtransSignature(payload)) {
      return responseError(response, 401, 'INVALID_SIGNATURE', 'Signature notifikasi tidak valid.');
    }

    const nextStatus = STATUS_MAP[payload.transaction_status];
    if (!nextStatus) return response.status(200).json({ status: 'ignored' });

    const grossAmount = Number(payload.gross_amount);
    if (!Number.isSafeInteger(grossAmount) || grossAmount < 0) {
      return responseError(response, 400, 'INVALID_AMOUNT', 'Nominal transaksi tidak valid.');
    }

    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const transaction = await prisma.transaction.findUnique({ where: { id: payload.order_id } });
        if (!transaction) {
          return responseError(response, 404, 'TRANSACTION_NOT_FOUND', 'Transaksi tidak ditemukan.');
        }
        if (transaction.amount !== grossAmount) {
          return responseError(response, 400, 'AMOUNT_MISMATCH', 'Nominal notifikasi tidak sesuai transaksi.');
        }

        const currentStatus = String(transaction.paymentStatus).toUpperCase();
        const isAlreadyPaid = currentStatus === 'PAID' || currentStatus === 'SETTLEMENT';
        const isTerminalFailure = ['DENIED', 'EXPIRED', 'DENY', 'EXPIRE'].includes(currentStatus);
        const targetStatus = (isAlreadyPaid && nextStatus !== 'PAID')
          || (isTerminalFailure && nextStatus === 'PENDING')
          ? transaction.paymentStatus
          : nextStatus;
        const updated = await prisma.transaction.updateMany({
          where: { id: transaction.id, paymentStatus: transaction.paymentStatus },
          data: { paymentStatus: targetStatus, paymentPayload: payload },
        });

        if (updated.count === 1) return response.status(200).json({ status: targetStatus.toLowerCase() });
      }
      return responseError(response, 409, 'TRANSACTION_UPDATE_CONFLICT', 'Status transaksi berubah; ulangi notifikasi.');
    } catch (error) {
      return next(error);
    }
  };
}

export function createMidtransNotificationRouter({ prisma }) {
  const router = Router();
  router.post('/notification', createMidtransNotificationHandler({ prisma }));
  router.post('/webhook', async (request, response, next) => {
    const payload = request.body || {};
    const required = ['transaction_status', 'order_id', 'fraud_status', 'status_code', 'gross_amount', 'signature_key'];
    if (!required.every((field) => payload[field] !== undefined && payload[field] !== null && payload[field] !== '')) {
      return responseError(response, 400, 'INVALID_WEBHOOK_PAYLOAD', 'Payload webhook Midtrans tidak lengkap.');
    }
    if (!verifyMidtransSignature(payload)) {
      return responseError(response, 401, 'INVALID_SIGNATURE', 'Signature key Midtrans tidak valid.');
    }

    try {
      const transaction = await prisma.transaction.findUnique({
        where: { id: String(payload.order_id) },
        include: { order: true },
      });
      if (!transaction) {
        return responseError(response, 404, 'TRANSACTION_NOT_FOUND', 'Transaksi tidak ditemukan.');
      }

      const status = String(payload.transaction_status).toLower();
      const fraudStatus = String(payload.fraud_status || '').toLower();
      const shouldMarkPaid = ['settlement'].includes(status)
        || (status === 'capture' && (!fraudStatus || fraudStatus === 'accept'));

      if (shouldMarkPaid) {
        await prisma.$transaction([
          prisma.transaction.update({
            where: { id: transaction.id },
            data: { paymentStatus: 'PAID', paymentPayload: payload },
          }),
          ...(transaction.orderId
            ? [prisma.order.update({
                where: { id: transaction.orderId },
                data: { status: 'PAID' },
              })]
            : transaction.order
              ? [prisma.order.update({
                  where: { id: transaction.order.id },
                  data: { status: 'PAID' },
                })]
              : []),
        ]);
      } else if (['deny', 'cancel', 'expire', 'failure'].includes(status)) {
        await prisma.transaction.update({
          where: { id: transaction.id },
          data: { paymentStatus: 'EXPIRED', paymentPayload: payload },
        });
      }

      return response.status(200).json({ status: 'ok' });
    } catch (error) {
      return next(error);
    }
  });
  return router;
}