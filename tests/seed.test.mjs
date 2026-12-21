import assert from 'node:assert/strict';
import test from 'node:test';
import { seedAccount } from '../prisma/seed.js';

test('seed refuses to modify an existing account or password', async () => {
  let updateCalled = false;
  let createCalled = false;
  const existing = { id: 'existing-user', username: 'admin', email: 'admin@example.com', role: 'ADMIN' };
  const prisma = {
    user: {
      findUnique: async () => existing,
      update: async () => { updateCalled = true; },
      create: async () => { createCalled = true; },
    },
  };

  await assert.rejects(
    seedAccount(prisma, {
      username: 'admin',
      email: 'admin@example.com',
      name: 'Seed Admin',
      role: 'ADMIN',
      passwordHash: 'new-password-hash',
    }),
    /Seed tidak mengubah akun atau password/,
  );
  assert.equal(updateCalled, false);
  assert.equal(createCalled, false);
});

test('seed creates a missing account without updating any account', async () => {
  let created;
  const prisma = {
    user: {
      findUnique: async () => null,
      update: async () => assert.fail('Seed must not update existing accounts'),
      create: async ({ data }) => { created = data; },
    },
  };
  await seedAccount(prisma, {
    username: 'new-admin',
    email: 'new-admin@example.com',
    name: 'New Admin',
    role: 'ADMIN',
    passwordHash: 'new-password-hash',
  });
  assert.equal(created.username, 'new-admin');
  assert.equal(created.passwordHash, 'new-password-hash');
  assert.equal(created.isSuperAdmin, false);
});

test('seed assigns the Super Admin database flag only when explicitly configured', async () => {
  let created;
  const prisma = {
    user: {
      findUnique: async () => null,
      create: async ({ data }) => { created = data; },
    },
  };
  await seedAccount(prisma, {
    username: 'admin',
    email: 'admin@example.com',
    name: 'Super Admin',
    role: 'ADMIN',
    passwordHash: 'new-password-hash',
    isSuperAdmin: true,
  });
  assert.equal(created.isSuperAdmin, true);
});
