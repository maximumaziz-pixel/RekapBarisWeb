import { Router } from 'express';
import {
  createPasswordResetToken,
  hashPassword,
  verifyResetToken,
} from '../utils/auth-password.js';
import { sendPasswordResetEmail } from '../utils/email.js';
import {
  forgotPasswordRateLimit,
  resetPasswordRateLimit,
} from '../middlewares/auth-rate-limit.js';
import {
  getIndonesianPhoneLookupVariants,
  normalizeIndonesianPhone,
} from '../utils/phone.js';
import { sendPasswordResetWhatsApp } from '../utils/whatsapp.js';

const genericForgotResponse = {
  message: 'Jika akun tersedia, instruksi reset password akan dikirim melalui saluran yang dipilih.',
};

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function createResetUrl(email, token) {
  const url = new URL('/reset-password', process.env.APP_URL || 'http://localhost:5173');
  url.searchParams.set('identifier', email);
  url.searchParams.set('token', token);
  return url.toString();
}

function validationError(response, message) {
  return response.status(400).json({ error: { code: 'VALIDATION_ERROR', message } });
}

function invalidToken(response) {
  return response.status(400).json({
    error: { code: 'INVALID_OR_EXPIRED_TOKEN', message: 'Token tidak valid atau sudah kedaluwarsa.' },
  });
}

export function createAuthRouter({ prisma }) {
  if (!prisma?.user) throw new TypeError('Prisma client wajib diberikan ke auth router.');
  const router = Router();

  router.post('/forgot-password', forgotPasswordRateLimit, async (request, response, next) => {
    const { identifier, method } = request.body || {};
    if (typeof identifier !== 'string' || !identifier.trim() || identifier.length > 254) {
      return validationError(response, 'Identifier wajib diisi dan harus valid.');
    }
    if (method !== 'email' && method !== 'whatsapp') {
      return validationError(response, 'Method harus berupa email atau whatsapp.');
    }

    const submittedIdentifier = identifier.trim();
    try {
      let user;
      if (method === 'email') {
        const email = submittedIdentifier.toLowerCase();
        if (!isValidEmail(email)) return validationError(response, 'Alamat email tidak valid.');
        user = await prisma.user.findUnique({ where: { email } });
      } else {
        let phone;
        try {
          phone = normalizeIndonesianPhone(submittedIdentifier);
        } catch {
          return validationError(response, 'Nomor WhatsApp Indonesia tidak valid.');
        }
        user = await prisma.user.findFirst({
          where: { phone: { in: getIndonesianPhoneLookupVariants(phone) } },
        });
      }

      if (!user) return response.status(202).json(genericForgotResponse);

      const { token, tokenHash, expiresAt } = createPasswordResetToken(method);
      await prisma.user.update({
        where: { id: user.id },
        data: { resetToken: tokenHash, resetTokenExpiry: expiresAt },
      });

      try {
        if (method === 'email') {
          await sendPasswordResetEmail({
            to: user.email,
            name: user.name,
            resetUrl: createResetUrl(user.email, token),
          });
        } else {
          await sendPasswordResetWhatsApp({ to: user.phone, token });
        }
      } catch (deliveryError) {
        await prisma.user.updateMany({
          where: { id: user.id, resetToken: tokenHash },
          data: { resetToken: null, resetTokenExpiry: null },
        });
        console.error(`Password reset delivery failed (${method}): ${deliveryError.code || 'DELIVERY_ERROR'}`);
      }

      return response.status(202).json(genericForgotResponse);
    } catch (error) {
      return next(error);
    }
  });

  router.post('/reset-password', resetPasswordRateLimit, async (request, response, next) => {
    const { identifier, token, newPassword } = request.body || {};
    if (typeof identifier !== 'string' || !identifier.trim() || identifier.length > 254) {
      return validationError(response, 'Identifier wajib diisi.');
    }
    if (typeof token !== 'string' || !token.trim()) return validationError(response, 'Token wajib diisi.');
    if (typeof newPassword !== 'string' || newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 72) {
      return validationError(response, 'Password baru harus 8-72 byte.');
    }

    const submittedIdentifier = identifier.trim();
    try {
      let user;
      if (submittedIdentifier.includes('@')) {
        const email = submittedIdentifier.toLowerCase();
        if (!isValidEmail(email)) return validationError(response, 'Identifier tidak valid.');
        user = await prisma.user.findUnique({ where: { email } });
      } else {
        let phoneVariants;
        try {
          phoneVariants = getIndonesianPhoneLookupVariants(submittedIdentifier);
        } catch {
          return validationError(response, 'Identifier tidak valid.');
        }
        user = await prisma.user.findFirst({ where: { phone: { in: phoneVariants } } });
      }

      if (!user?.resetToken || !user.resetTokenExpiry) return invalidToken(response);
      const now = new Date();
      if (user.resetTokenExpiry <= now) {
        await prisma.user.updateMany({
          where: { id: user.id, resetToken: user.resetToken },
          data: { resetToken: null, resetTokenExpiry: null },
        });
        return invalidToken(response);
      }
      if (!verifyResetToken(token, user.resetToken)) return invalidToken(response);

      const updated = await prisma.user.updateMany({
        where: {
          id: user.id,
          resetToken: user.resetToken,
          resetTokenExpiry: { gt: now },
        },
        data: {
          password: await hashPassword(newPassword),
          resetToken: null,
          resetTokenExpiry: null,
        },
      });

      if (updated.count !== 1) return invalidToken(response);
      return response.status(200).json({ message: 'Password berhasil diperbarui.' });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}