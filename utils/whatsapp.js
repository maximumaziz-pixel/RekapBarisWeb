import axios from 'axios';
import { normalizeIndonesianPhone } from './phone.js';

const FONNTE_SEND_URL = 'https://api.fonnte.com/send';

export async function sendWhatsAppMessage({ to, message }) {
  const token = process.env.FONNTE_TOKEN;
  if (!token) {
    const error = new Error('WhatsApp delivery is not configured.');
    error.code = 'WHATSAPP_NOT_CONFIGURED';
    throw error;
  }
  if (typeof message !== 'string' || !message.trim()) {
    throw new TypeError('Pesan WhatsApp tidak boleh kosong.');
  }

  const target = normalizeIndonesianPhone(to);

  try {
    const result = await axios.post(
      FONNTE_SEND_URL,
      { target, message },
      { headers: { Authorization: token }, timeout: 10000 },
    );

    if (result.data?.status === false) {
      const error = new Error('WhatsApp provider rejected the message.');
      error.code = 'WHATSAPP_DELIVERY_FAILED';
      throw error;
    }
    return result.data;
  } catch (cause) {
    if (cause.code === 'WHATSAPP_DELIVERY_FAILED') throw cause;
    const error = new Error('WhatsApp delivery failed.');
    error.code = 'WHATSAPP_DELIVERY_FAILED';
    throw error;
  }
}

export function sendPasswordResetWhatsApp({ to, token }) {
  return sendWhatsAppMessage({
    to,
    message: `Kode reset password Rekap Baris Anda: ${token}. Kode berlaku selama 15 menit. Jangan bagikan kode ini kepada siapa pun.`,
  });
}

export function sendAccountNotificationWhatsApp({ to, message }) {
  return sendWhatsAppMessage({ to, message });
}