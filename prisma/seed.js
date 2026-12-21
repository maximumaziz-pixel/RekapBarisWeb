import 'dotenv/config';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';

const require = createRequire(import.meta.url);
const { hashPassword, isStrongPassword } = require('../backend/auth-password.cjs');
const { createPrismaAdapter } = require('../backend/prisma-adapter.cjs');

const compatibleSeedRoles = {
  ADMIN: ['ADMIN'],
  TIM_REKAP: ['TIM_REKAP', 'TEAM'],
  PARTICIPANT: ['PARTICIPANT', 'PESERTA'],
  ORGANIZER: ['ORGANIZER', 'PENYELENGGARA'],
  DEWAN_JURI: ['DEWAN_JURI'],
};

export const seedAccounts = [
  {
    usernameKey: 'SEED_ADMIN_USER_NAME',
    defaultUsername: 'monkey_d_luffy',
    email: 'admin@rekapbaris.com',
    nameKey: 'SEED_ADMIN_NAME',
    defaultName: 'Super Admin Rekap Baris',
    role: 'ADMIN',
    isSuperAdmin: true,
    passwordKey: 'SEED_ADMIN_PASSWORD',
  },
  ...Array.from({ length: 9 }, (_, index) => {
    const number = index + 1;
    return {
      usernameKey: `SEED_REKAP${number}_USER_NAME`,
      defaultUsername: `rekap${number}`,
      email: `rekap${number}@rekapbaris.com`,
      nameKey: `SEED_REKAP${number}_NAME`,
      defaultName: `Tim Rekap ${number}`,
      role: 'TIM_REKAP',
      passwordKey: `SEED_REKAP${number}_PASSWORD`,
    };
  }),
  ...Array.from({ length: 5 }, (_, index) => {
    const number = index + 1;
    return {
      usernameKey: `SEED_PESERTA${number}_USER_NAME`,
      defaultUsername: `peserta${number}`,
      email: `peserta${number}@rekapbaris.com`,
      nameKey: `SEED_PESERTA${number}_NAME`,
      defaultName: `Peserta ${number}`,
      role: 'PARTICIPANT',
      passwordKey: `SEED_PESERTA${number}_PASSWORD`,
    };
  }),
  ...Array.from({ length: 2 }, (_, index) => {
    const number = index + 1;
    return {
      usernameKey: `SEED_ORGANIZER${number}_USER_NAME`,
      defaultUsername: `organizer${number}`,
      email: `organizer${number}@rekapbaris.com`,
      nameKey: `SEED_ORGANIZER${number}_NAME`,
      defaultName: `Penyelenggara ${number}`,
      role: 'ORGANIZER',
      passwordKey: `SEED_ORGANIZER${number}_PASSWORD`,
    };
  }),
  ...Array.from({ length: 2 }, (_, index) => {
    const number = index + 1;
    return {
      usernameKey: `SEED_JURI${number}_USER_NAME`,
      defaultUsername: `juri${number}`,
      email: `juri${number}@rekapbaris.com`,
      nameKey: `SEED_JURI${number}_NAME`,
      defaultName: `Dewan Juri ${number}`,
      role: 'DEWAN_JURI',
      passwordKey: `SEED_JURI${number}_PASSWORD`,
    };
  }),
];

export function getValidatedSeedAccounts(env = process.env) {
  const passwords = new Set();
  const usernames = new Set();
  const accounts = seedAccounts.map((account) => {
    const username = (env[account.usernameKey] || account.defaultUsername).trim().toLowerCase();
    const name = (env[account.nameKey] || account.defaultName).trim();
    const password = env[account.passwordKey];
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      throw new Error(`${account.usernameKey} harus 3-32 karakter: huruf kecil, angka, titik, garis bawah, atau tanda hubung.`);
    }
    if (usernames.has(username)) {
      throw new Error(`Username ${username} digunakan oleh lebih dari satu akun seed.`);
    }
    usernames.add(username);
    if (!name) {
      throw new Error(`${account.nameKey} tidak boleh kosong.`);
    }
    if (!isStrongPassword(password) || /^(ganti|replace-|change-me)/i.test(password)) {
      throw new Error(
        `Isi ${account.passwordKey} di .env dengan password minimal 8 karakter yang memuat huruf, angka, dan simbol.`,
      );
    }
    if (passwords.has(password)) {
      throw new Error('Gunakan password berbeda untuk setiap akun seed.');
    }
    passwords.add(password);
    return { ...account, username, name, password };
  });
  return accounts;
}

export async function seedAccount(prisma, { username, email, name, role, passwordHash, isSuperAdmin }) {
  const [existingByUsername, existingByEmail] = await Promise.all([
    prisma.user.findUnique({ where: { username } }),
    prisma.user.findUnique({ where: { email } }),
  ]);
  if (existingByUsername && existingByEmail && existingByUsername.id !== existingByEmail.id) {
    throw new Error(
      `Username ${username} dan email ${email} sudah dimiliki dua akun berbeda. Selesaikan konflik akun tersebut sebelum seed.`,
    );
  }
  const existing = existingByEmail || existingByUsername;
  if (existing && !compatibleSeedRoles[role]?.includes(existing.role)) {
    throw new Error(
      `Akun ${username} / ${email} sudah ada dengan role ${existing.role}; seed mengharapkan role ${role}. Periksa akun tersebut sebelum melanjutkan.`,
    );
  }
  if (existing) {
    throw new Error(
      `Akun seed ${username} / ${email} sudah ada. Seed tidak mengubah akun atau password yang sudah tersimpan.`,
    );
  }

  const accountData = {
    username,
    email,
    name,
    password: passwordHash,
    passwordHash,
    role,
    isSuperAdmin: isSuperAdmin === true,
    status: 'ACTIVE',
    isVerified: true,
    isApproved: true,
    approvalStatus: 'APPROVED',
  };

  await prisma.user.create({ data: accountData });
}

export async function runSeed() {
  const accounts = getValidatedSeedAccounts();
  const hashedAccounts = [];
  for (const account of accounts) {
    hashedAccounts.push({
      ...account,
      passwordHash: await hashPassword(account.password),
    });
  }

  const prisma = new PrismaClient({ adapter: createPrismaAdapter() });
  try {
    await prisma.$transaction(async (transaction) => {
      for (const account of hashedAccounts) {
        await seedAccount(transaction, account);
      }
    }, { maxWait: 10000, timeout: 30000 });
    console.log(`Seed berhasil: ${accounts.length} akun default aktif dan terverifikasi.`);
  } catch (error) {
    console.error('Database seed gagal:', error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await runSeed();
  } catch (error) {
    console.error('Validasi seed gagal:', error.message);
    process.exitCode = 1;
  }
}
