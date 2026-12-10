import { PrismaClient } from '@prisma/client';
import type { PrismaPg } from '@prisma/adapter-pg';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createPrismaAdapter } = require('../backend/prisma-adapter.cjs') as {
  createPrismaAdapter: () => PrismaPg;
};
const { createReadRetryExtension } = require('../backend/prisma-retry.cjs') as {
  createReadRetryExtension: () => object;
};

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient = globalForPrisma.prisma
  ?? new PrismaClient({ adapter: createPrismaAdapter() }).$extends(createReadRetryExtension()) as PrismaClient;

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
