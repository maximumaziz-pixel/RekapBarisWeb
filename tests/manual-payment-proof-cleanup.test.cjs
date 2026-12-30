const test = require("node:test");
const assert = require("node:assert/strict");
const {
  cleanupExpiredManualPaymentProofs,
  resolveProofPath
} = require("../backend/manual-payment-proof-cleanup.cjs");

const now = new Date("2026-12-28T00:00:00.000Z");
const metadata = (fields = {}) => `QRIS_MANUAL:${JSON.stringify({
  paymentMode: "QRIS_MANUAL",
  proofKey: "abcd-1234.jpg",
  ...fields
})}`;

function createPrisma(payments) {
  const updates = [];
  const queries = [];
  return {
    updates,
    queries,
    payment: {
      async findMany(args) {
        queries.push(args);
        const { cursor } = args;
        if (cursor) return [];
        return payments;
      },
      async update({ where, data }) {
        updates.push({ id: where.id, data });
        const row = payments.find((payment) => payment.id === where.id);
        row.supportMessage = data.supportMessage;
        return row;
      }
    }
  };
}

test("pending manual payments are never included in cleanup targets", async () => {
  const pending = {
    id: "pending",
    orderId: "qris_manual_pending",
    type: "VOTE",
    status: "PENDING",
    settledAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    supportMessage: metadata()
  };
  const prisma = createPrisma([pending]);
  await cleanupExpiredManualPaymentProofs({
    prisma,
    directories: { vote: "C:\\private\\vote", ticket: "C:\\private\\ticket" },
    now
  });
  assert.equal(prisma.updates.length, 0);
  assert.deepEqual(prisma.queries[0].where.status.in, ["SETTLED", "CANCELLED"]);
  assert.equal(pending.status, "PENDING");
});

test("old final-status rows without a decision timestamp keep their proof", async () => {
  const payment = {
    id: "missing-decision-time",
    orderId: "qris_manual_missing_decision_time",
    type: "VOTE",
    status: "CANCELLED",
    settledAt: null,
    createdAt: new Date("2026-10-01T00:00:00.000Z"),
    supportMessage: metadata()
  };
  const prisma = createPrisma([payment]);
  await cleanupExpiredManualPaymentProofs({
    prisma,
    directories: { vote: "C:\\private\\vote", ticket: "C:\\private\\ticket" },
    now
  });
  assert.equal(prisma.updates.length, 0);
  assert.match(payment.supportMessage, /abcd-1234\.jpg/);
});

test("approved proofs decided 19 minutes and 29 days ago remain available", async () => {
  const payments = [
    { id: "nineteen-minutes", decidedAt: new Date(now.getTime() - 19 * 60 * 1000) },
    { id: "twenty-nine-days", decidedAt: new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000) }
  ].map(({ id, decidedAt }) => ({
    id,
    orderId: `qris_manual_${id}`,
    type: "VOTE",
    status: "SETTLED",
    settledAt: decidedAt,
    createdAt: decidedAt,
    supportMessage: metadata({ approvedAt: decidedAt.toISOString() })
  }));
  const prisma = createPrisma(payments);
  const result = await cleanupExpiredManualPaymentProofs({
    prisma,
    directories: { vote: "C:\\private\\vote", ticket: "C:\\private\\ticket" },
    now
  });
  assert.equal(prisma.updates.length, 0);
  assert.equal(result.files, 0);
  for (const payment of payments) assert.match(payment.supportMessage, /abcd-1234\.jpg/);
});

test("expired inline proof data is cleared without deleting or changing its payment", async () => {
  const inlineImage = `data:image/jpeg;base64,${"A".repeat(1400)}`;
  const payment = {
    id: "expired-inline",
    orderId: "qris_manual_inline",
    type: "VOTE",
    status: "SETTLED",
    settledAt: new Date("2026-11-01T00:00:00.000Z"),
    createdAt: new Date("2026-11-01T00:00:00.000Z"),
    supportMessage: metadata({ proofKey: "", proofImage: inlineImage, approvedAt: "2026-11-01T00:00:00.000Z" })
  };
  const prisma = createPrisma([payment]);
  const result = await cleanupExpiredManualPaymentProofs({
    prisma,
    directories: { vote: "C:\\private\\vote", ticket: "C:\\private\\ticket" },
    now
  });
  const savedMetadata = JSON.parse(payment.supportMessage.slice("QRIS_MANUAL:".length));
  assert.equal(savedMetadata.proofImage, "");
  assert.ok(savedMetadata.proofPurgedAt);
  assert.equal(payment.status, "SETTLED");
  assert.equal(payment.orderId, "qris_manual_inline");
  assert.equal(result.inlineProofs, 1);
});

test("final manual payments exactly 30 days old lose only their proof metadata", async () => {
  const payment = {
    id: "expired",
    orderId: "qris_manual_ticket_expired",
    type: "TICKET",
    status: "CANCELLED",
    settledAt: null,
    createdAt: new Date("2026-11-28T00:00:00.000Z"),
    supportMessage: metadata({ paymentMode: "QRIS_MANUAL_TICKET", rejectedAt: "2026-11-28T00:00:00.000Z" })
  };
  const prisma = createPrisma([payment]);
  const unlinked = [];
  const result = await cleanupExpiredManualPaymentProofs({
    prisma,
    directories: { vote: "C:\\private\\vote", ticket: "C:\\private\\ticket" },
    now,
    fileSystem: {
      async stat() { return { size: 2048 }; },
      async unlink(filePath) { unlinked.push(filePath); }
    }
  });
  const savedMetadata = JSON.parse(payment.supportMessage.slice("QRIS_MANUAL:".length));
  assert.equal(unlinked.length, 1);
  assert.equal(savedMetadata.proofKey, "");
  assert.ok(savedMetadata.proofPurgedAt);
  assert.equal(payment.status, "CANCELLED");
  assert.equal(payment.orderId, "qris_manual_ticket_expired");
  assert.equal(result.files, 1);
  assert.equal(result.bytesFreed, 2048);
});

test("proof path resolution rejects traversal outside the private directory", () => {
  assert.equal(resolveProofPath("C:\\private\\vote", "..\\secret.jpg"), null);
});
