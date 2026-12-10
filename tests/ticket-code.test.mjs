import test from 'node:test';
import assert from 'node:assert/strict';
import { generateUniqueTicketCode } from '../src/utils/ticketCode.js';

test('ticket codes use the global RKB date and six-digit format', async () => {
  const prisma = { ticket: { findFirst: async () => null } };
  const ticketCode = await generateUniqueTicketCode(prisma, {
    date: new Date('2026-11-06T12:30:00.000Z'),
    randomSuffix: () => '004209',
  });
  assert.equal(ticketCode, 'RKB-20261106-004209');
});

test('ticket code generation retries collisions across legacy and new code columns', async () => {
  const suffixes = ['000001', '000002'];
  const queries = [];
  const prisma = {
    ticket: {
      findFirst: async ({ where }) => {
        queries.push(where);
        return queries.length === 1 ? { id: 'existing-ticket' } : null;
      },
    },
  };
  const ticketCode = await generateUniqueTicketCode(prisma, {
    date: new Date('2026-11-06T00:00:00.000Z'),
    randomSuffix: () => suffixes.shift(),
  });
  assert.equal(ticketCode, 'RKB-20261106-000002');
  assert.equal(queries.length, 2);
  assert.deepEqual(queries[0].OR.map((condition) => Object.keys(condition)[0]), ['ticketCode', 'code']);
});

test('batch reservations prevent duplicate codes before either ticket is stored', async () => {
  const reservedCodes = new Set();
  const prisma = { ticket: { findFirst: async () => null } };
  const first = await generateUniqueTicketCode(prisma, {
    date: new Date('2026-11-06T00:00:00.000Z'),
    reservedCodes,
    randomSuffix: () => '000007',
  });
  const suffixes = ['000007', '000008'];
  const second = await generateUniqueTicketCode(prisma, {
    date: new Date('2026-11-06T00:00:00.000Z'),
    reservedCodes,
    randomSuffix: () => suffixes.shift(),
  });
  assert.equal(first, 'RKB-20261106-000007');
  assert.equal(second, 'RKB-20261106-000008');
});

test('ticket generation reports exhaustion instead of returning a duplicate', async () => {
  const reservedCodes = new Set(['RKB-20261106-000001']);
  const prisma = { ticket: { findFirst: async () => null } };
  await assert.rejects(() => generateUniqueTicketCode(prisma, {
    date: new Date('2026-11-06T00:00:00.000Z'),
    maxAttempts: 1,
    reservedCodes,
    randomSuffix: () => '000001',
  }), /Tidak dapat membuat kode tiket unik/);
});
