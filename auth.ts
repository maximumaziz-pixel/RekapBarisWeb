import { PrismaAdapter } from '@auth/prisma-adapter';
import bcrypt from 'bcryptjs';
import { scrypt, timingSafeEqual } from 'node:crypto';
import NextAuth, { CredentialsSignin } from 'next-auth';
import type { JWT, JWTDecodeParams, JWTEncodeParams } from 'next-auth/jwt';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import { UserRole } from '@prisma/client';
import { decodeSharedSessionToken, encodeSharedSessionToken } from './utils/shared-session-token.js';
import { getIndonesianPhoneLookupVariants } from './utils/phone.js';
import { prisma } from './lib/prisma';

const verificationMessage = 'Akun Anda sedang dalam proses verifikasi oleh Admin';
const sessionMaxAge = 7 * 24 * 60 * 60;
const sessionCookieSecure = process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true';
const rolesWithoutAccountApproval = new Set<UserRole>([
  UserRole.PARTICIPANT,
  UserRole.PESERTA,
  UserRole.ORGANIZER,
  UserRole.PENYELENGGARA,
  UserRole.EVENT_STAFF,
]);

function isAccountActive(user: {
  role: UserRole;
  status: string;
  isVerified: boolean;
  isApproved: boolean;
  approvalStatus: string;
}) {
  if (user.status !== 'ACTIVE' || user.approvalStatus === 'REJECTED') return false;
  if (rolesWithoutAccountApproval.has(user.role)) return true;
  return user.isVerified && user.isApproved && user.approvalStatus === 'APPROVED';
}

async function encodeSession({ token, secret, maxAge }: JWTEncodeParams) {
  return encodeSharedSessionToken(token, secret, maxAge);
}

async function decodeSession({ token, secret }: JWTDecodeParams): Promise<JWT | null> {
  return decodeSharedSessionToken(token, secret) as JWT | null;
}

class VerificationPendingError extends CredentialsSignin {
  code = 'verification_pending';
}

class AccountRejectedError extends CredentialsSignin {
  code = 'account_rejected';
}

async function verifyStoredPassword(password: string, hash: string) {
  if (hash.startsWith('$2')) return bcrypt.compare(password, hash);
  const [algorithm, saltValue, keyValue] = hash.split('$');
  if (algorithm !== 'scrypt' || !saltValue || !keyValue) return false;
  const salt = Buffer.from(saltValue, 'base64url');
  const expectedKey = Buffer.from(keyValue, 'base64url');
  if (salt.length !== 16 || expectedKey.length !== 64) return false;
  const actualKey = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, expectedKey.length, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
  return timingSafeEqual(actualKey, expectedKey);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  secret: process.env.JWT_SECRET,
  session: { strategy: 'jwt', maxAge: sessionMaxAge },
  jwt: { encode: encodeSession, decode: decodeSession },
  cookies: {
    sessionToken: {
      name: 'rb_session',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: sessionCookieSecure,
      },
    },
  },
  pages: { signIn: '/login' },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID ?? process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET ?? process.env.GOOGLE_CLIENT_SECRET,
    }),
    Credentials({
      name: 'Email dan Password',
      credentials: {
        identifier: { label: 'Email atau nomor telepon', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const identifier = String(credentials?.identifier ?? '').trim();
        const password = String(credentials?.password ?? '');
        if (!identifier || !password) return null;

        const user = identifier.includes('@')
          ? await prisma.user.findUnique({ where: { email: identifier.toLowerCase() } })
          : await prisma.user.findFirst({
            where: { phone: { in: getIndonesianPhoneLookupVariants(identifier) } },
          });
        if (!user) return null;
        const storedPassword = user.password ?? user.passwordHash;
        if (!storedPassword || !(await verifyStoredPassword(password, storedPassword))) {
          return null;
        }
        if (user.status === 'REJECTED' || user.approvalStatus === 'REJECTED') {
          throw new AccountRejectedError();
        }
        if (!isAccountActive(user)) {
          throw new VerificationPendingError();
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
          isVerified: user.isVerified,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === 'credentials') {
        const databaseUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { role: true, isVerified: true, isApproved: true, approvalStatus: true, status: true },
        });
        return Boolean(databaseUser && isAccountActive(databaseUser));
      }
      if (!user.email) return false;
      const databaseUser = await prisma.user.findUnique({
        where: { email: user.email.toLowerCase() },
        select: { id: true, role: true, isVerified: true, isApproved: true, approvalStatus: true, status: true },
      });

      if (account?.provider === 'google') {
        if (!profile?.email_verified || !databaseUser) return false;
        if (databaseUser.status === 'REJECTED' || databaseUser.approvalStatus === 'REJECTED') {
          throw new Error('Akun Anda ditolak. Silakan hubungi Admin Rekap Baris.');
        }
        if (!isAccountActive(databaseUser)) {
          throw new Error(verificationMessage);
        }
      }
      return true;
    },
    async jwt({ token, user }) {
      const userId = user?.id ?? String(token.id ?? token.sub ?? '');
      const email = user?.email ?? token.email;
      const databaseUser = userId
        ? await prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true, name: true, role: true, isVerified: true, isApproved: true,
            approvalStatus: true, status: true, authVersion: true, image: true, avatarUrl: true, phone: true, institution: true,
          },
        })
        : email
          ? await prisma.user.findUnique({
            where: { email: String(email).toLowerCase() },
            select: {
              id: true, name: true, role: true, isVerified: true, isApproved: true,
              approvalStatus: true, status: true, authVersion: true, image: true, avatarUrl: true, phone: true, institution: true,
            },
          })
          : null;
      if (!databaseUser
        || !isAccountActive(databaseUser)
        || (typeof token.ver === 'number' && token.ver !== databaseUser.authVersion)) {
        token.accountDisabled = true;
        delete token.id;
        delete token.role;
        delete token.ver;
        token.sub = '';
        token.isVerified = false;
        return token;
      }

      token.accountDisabled = false;
      token.id = databaseUser.id;
      token.sub = databaseUser.id;
      token.name = databaseUser.name;
      token.phone = databaseUser.phone;
      token.institution = databaseUser.institution;
      token.role = databaseUser.role as UserRole;
      token.isVerified = databaseUser.isVerified;
      token.ver = databaseUser.authVersion;
      token.picture = databaseUser.avatarUrl || databaseUser.image || null;
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.accountDisabled ? '' : String(token.id ?? '');
        session.user.name = typeof token.name === 'string' ? token.name : null;
        session.user.phone = typeof token.phone === 'string' ? token.phone : null;
        session.user.institution = typeof token.institution === 'string' ? token.institution : null;
        session.user.role = token.role as UserRole;
        session.user.isVerified = !token.accountDisabled && Boolean(token.isVerified);
        session.user.image = typeof token.picture === 'string' ? token.picture : null;
      }
      return session;
    },
  },
});
