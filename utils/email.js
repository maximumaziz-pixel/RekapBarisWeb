import nodemailer from 'nodemailer';

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function createSmtpTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  const port = Number(SMTP_PORT || 587);

  if (!SMTP_HOST || !Number.isInteger(port) || port < 1 || port > 65535) {
    const error = new Error('Email delivery is not configured.');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }
  if ((SMTP_USER && !SMTP_PASS) || (!SMTP_USER && SMTP_PASS)) {
    const error = new Error('SMTP credentials are incomplete.');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    ...(SMTP_USER ? { auth: { user: SMTP_USER, pass: SMTP_PASS } } : {}),
  });
}

async function sendEmail({ to, subject, text, html }) {
  if (typeof to !== 'string' || !to.trim()) {
    throw new TypeError('Alamat email penerima wajib diisi.');
  }

  try {
    const transporter = createSmtpTransport();
    return await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      html,
    });
  } catch (cause) {
    if (cause.code === 'EMAIL_NOT_CONFIGURED') throw cause;
    const error = new Error('Email delivery failed.');
    error.code = 'EMAIL_DELIVERY_FAILED';
    throw error;
  }
}

export function sendPasswordResetEmail({ to, name, resetUrl }) {
  const safeName = escapeHtml(name || 'Peserta');
  const safeUrl = escapeHtml(resetUrl);

  return sendEmail({
    to,
    subject: 'Reset password Rekap Baris',
    text: `Halo ${name || 'Peserta'}, gunakan tautan berikut untuk membuat password baru. Tautan berlaku selama 15 menit: ${resetUrl}`,
    html: `<p>Halo ${safeName},</p><p>Gunakan tautan berikut untuk membuat password baru. Tautan berlaku selama 15 menit.</p><p><a href="${safeUrl}">Reset password</a></p><p>Jika Anda tidak meminta reset password, abaikan email ini.</p>`,
  });
}

export function sendAccountConfirmationEmail({ to, name, confirmationUrl }) {
  const safeName = escapeHtml(name || 'Peserta');
  const safeUrl = escapeHtml(confirmationUrl);

  return sendEmail({
    to,
    subject: 'Konfirmasi akun Rekap Baris',
    text: `Halo ${name || 'Peserta'}, konfirmasi akun Anda melalui tautan berikut: ${confirmationUrl}`,
    html: `<p>Halo ${safeName},</p><p>Konfirmasi akun Rekap Baris melalui tautan berikut:</p><p><a href="${safeUrl}">Konfirmasi akun</a></p>`,
  });
}

export { sendEmail };