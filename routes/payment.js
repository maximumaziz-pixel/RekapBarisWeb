import axios from 'axios';
import { Router } from 'express';
import { normalizeIndonesianCheckoutPhone } from '../backend/phone.cjs';

function numericAmount(value) {
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function customerEmail(value) {
  const email = String(value || '').trim().toLower();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function createPaymentRouter({ prisma }) {
  const router = Router();

  router.post('/checkout', async (request, response, next) => {
    const {
      type,
      amount,
      customerName,
      customerEmail: suppliedEmail,
      phone,
      itemName,
      quantity = 1,
      metadata = {},
    } = request.body || {};

    const normalizedType = String(type || '').toUpper();
    const paymentType = normalizedType === 'TICKET' ? 'TICKET' : normalizedType === 'VOTING' ? 'VOTING' : normalizedType === 'MERCH' ? 'MERCH' : null;
    const transactionAmount = numericAmount(amount);
    const email = suppliedEmail ? customerEmail(suppliedEmail) : null;
    const name = String(customerName || '').trim();
    const phoneNumber = normalizeIndonesianCheckoutPhone(String(phone || ''));
    const quantityValue = Number(quantity);

    if (
      !paymentType ||
      !transactionAmount ||
      (suppliedEmail && !email) ||
      name.length < 2 ||
      name.length > 120 ||
      !String(itemName || '').trim() ||
      !Number.isSafeInteger(quantityValue) ||
      quantityValue < 1 ||
      quantityValue > 10 ||
      (['TICKET', 'VOTING'].includes(paymentType) && !phoneNumber)
    ) {
      return response.status(400).json({
        error: {
          code: 'INVALID_CHECKOUT',
          message: 'Jenis pembayaran, nama, item, jumlah, dan nominal wajib valid; nomor WhatsApp juga wajib untuk tiket dan voting.',
        },
      });
    }

    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    if (!serverKey) {
      return response.status(503).json({
        error: { code: 'MIDTRANS_NOT_CONFIGURED', message: 'MIDTRANS_SERVER_KEY belum dikonfigurasi.' },
      });
    }

    try {
      const transaction = await prisma.transaction.create({
        data: {
          buyerName: name,
          buyerPhone: phoneNumber || String(phone || '').trim(),
          buyerEmail: email,
          type: paymentType,
          amount: transactionAmount,
          paymentStatus: 'PENDING',
          paymentPayload: { itemName, quantity: quantityValue, metadata },
        },
      });

      const midtransBaseUrl = process.env.MIDTRANS_IS_PRODUCTION === 'true'
        ? 'https://app.midtrans.com'
        : 'https://app.sandbox.midtrans.com';
      const authorization = Buffer.from(`${serverKey}:`).toString('base64');
      const unitPrice = Math.round(transactionAmount / quantityValue);

      const result = await axios.post(`${midtransBaseUrl}/snap/v1/transactions`, {
        transaction_details: {
          order_id: transaction.id,
          gross_amount: transactionAmount,
        },
        item_details: [{
          id: `${paymentType.toLower()}-${transaction.id}`,
          price: unitPrice,
          quantity: quantityValue,
          name: String(itemName).slice(0, 50),
        }],
        customer_details: {
          first_name: name.slice(0, 100),
          ...(email ? { email } : {}),
          ...(phoneNumber ? { phone: phoneNumber } : {}),
        },
        enabled_payments: ['qris'],
        callbacks: {
          finish: `${process.env.APP_URL || 'http://localhost:5173'}/payment/finish`,
        },
      }, {
        headers: {
          Authorization: `Basic ${authorization}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        timeout: 15000,
      });

      await prisma.transaction.update({
        where: { id: transaction.id },
        data: { snapToken: result.data.token },
      });

      return response.status(201).json({
        transactionId: transaction.id,
        token: result.data.token,
        redirectUrl: result.data.redirect_url,
      });
    } catch (error) {
      return next(error.response?.status === 401 || error.response?.status === 400
        ? Object.assign(new Error(error.response?.data?.error_messages?.join(', ') || 'Midtrans menolak transaksi.'), { status: 502 })
        : error);
    }
  });

  return router;
}
