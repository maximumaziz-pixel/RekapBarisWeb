const path = require("node:path");

const MANUAL_PAYMENT_PREFIX = "QRIS_MANUAL:";
const RETENTION_DAYS = 30;
const DEFAULT_BATCH_SIZE = 200;

function parseMetadata(value) {
  if (typeof value !== "string" || !value.startsWith(MANUAL_PAYMENT_PREFIX)) return null;
  try {
    return JSON.parse(value.slice(MANUAL_PAYMENT_PREFIX.length));
  } catch {
    return null;
  }
}

function decisionDate(payment, metadata) {
  const value = metadata?.verifiedAt
    || metadata?.decidedAt
    || metadata?.decisionAt
    || (payment.status === "SETTLED" ? metadata?.approvedAt || payment.settledAt : metadata?.rejectedAt);
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
}

function inlineProofByteLength(value) {
  if (typeof value !== "string") return 0;
  const encoded = value.startsWith("data:image/") ? value.slice(value.indexOf(",") + 1) : value;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length < 1024) return 0;
  return Math.floor(encoded.length * 3 / 4);
}

function resolveProofPath(directory, proofKey) {
  if (typeof proofKey !== "string" || !/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(proofKey)) return null;
  const resolvedDirectory = path.resolve(directory);
  const resolvedFile = path.resolve(resolvedDirectory, proofKey);
  return resolvedFile.startsWith(`${resolvedDirectory}${path.sep}`) ? resolvedFile : null;
}

async function cleanupExpiredManualPaymentProofs({
  prisma,
  directories,
  now = new Date(),
  retentionDays = RETENTION_DAYS,
  fileSystem = require("node:fs/promises"),
  batchSize = DEFAULT_BATCH_SIZE
}) {
  const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
  const summary = { scanned: 0, files: 0, inlineProofs: 0, bytesFreed: 0 };
  let cursor;

  while (true) {
    const payments = await prisma.payment.findMany({
      where: {
        type: { in: ["VOTE", "TICKET"] },
        status: { in: ["SETTLED", "CANCELLED"] },
        supportMessage: { startsWith: MANUAL_PAYMENT_PREFIX },
        OR: [
          { orderId: { startsWith: "qris_manual_" } },
          { orderId: { startsWith: "qris_manual_ticket_" } }
        ]
      },
      select: {
        id: true,
        orderId: true,
        type: true,
        status: true,
        supportMessage: true,
        settledAt: true,
        createdAt: true
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: batchSize,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
    });
    if (!payments.length) break;
    cursor = payments[payments.length - 1].id;

    for (const payment of payments) {
      summary.scanned += 1;
      if (!["SETTLED", "CANCELLED"].includes(payment.status)) continue;
      const metadata = parseMetadata(payment.supportMessage);
      const expectedMode = payment.type === "VOTE" ? "QRIS_MANUAL" : "QRIS_MANUAL_TICKET";
      const hasFinalDecision = payment.status === "SETTLED"
        ? Boolean(metadata?.approvedAt || metadata?.decisionAt || metadata?.decidedAt || metadata?.verifiedAt || payment.settledAt)
        : Boolean(metadata?.rejectedAt || metadata?.decisionAt || metadata?.decidedAt || metadata?.verifiedAt);
      if (!metadata || metadata.paymentMode !== expectedMode || metadata.proofPurgedAt || !hasFinalDecision) continue;
      const decidedAt = decisionDate(payment, metadata);
      if (!decidedAt || decidedAt > cutoff) continue;

      const nextMetadata = { ...metadata };
      let changed = false;
      let freedBytes = 0;
      if (metadata.proofKey) {
        const directory = payment.type === "VOTE" ? directories.vote : directories.ticket;
        const proofPath = resolveProofPath(directory, metadata.proofKey);
        if (!proofPath) {
          console.error(`Skipped invalid manual payment proof path for payment ${payment.id}.`);
          continue;
        }
        try {
          const stats = await fileSystem.stat(proofPath);
          freedBytes += stats.size || 0;
        } catch (error) {
          if (error.code !== "ENOENT") {
            console.error(`Could not inspect manual payment proof for ${payment.id}:`, error.message);
            continue;
          }
        }
        try {
          await fileSystem.unlink(proofPath);
          summary.files += 1;
        } catch (error) {
          if (error.code !== "ENOENT") {
            console.error(`Could not remove manual payment proof for ${payment.id}:`, error.message);
            continue;
          }
        }
        nextMetadata.proofKey = "";
        changed = true;
      }

      for (const [key, value] of Object.entries(nextMetadata)) {
        if (!/proof|image/i.test(key) || typeof value !== "string") continue;
        const bytes = inlineProofByteLength(value);
        if (!bytes) continue;
        nextMetadata[key] = "";
        freedBytes += bytes;
        summary.inlineProofs += 1;
        changed = true;
      }
      if (!changed) continue;

      nextMetadata.proofPurgedAt = now.toISOString();
      nextMetadata.proofPurgedBytes = freedBytes;
      await prisma.payment.update({
        where: { id: payment.id },
        data: { supportMessage: `${MANUAL_PAYMENT_PREFIX}${JSON.stringify(nextMetadata)}` }
      });
      summary.bytesFreed += freedBytes;
    }
    if (payments.length < batchSize) break;
  }

  return summary;
}

module.exports = {
  cleanupExpiredManualPaymentProofs,
  decisionDate,
  resolveProofPath
};
