const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildManualVoteDecisionMessage,
  buildManualVoteWhatsAppUrl,
  isPublicVoteCounted,
  normalizeDecisionWhatsAppPhone,
  publicVoteWhere,
  totalPublicVoteQuantity,
  validateManualVoteApproval,
  validateManualVoteRejectionReason
} = require("../backend/manual-vote-decisions.cjs");

test("pending and rejected manual votes never contribute to public totals or leaderboard quantities", () => {
  const payments = [
    { type: "VOTE", status: "PENDING", quantity: 7 },
    { type: "VOTE", status: "CANCELLED", quantity: 4 },
    { type: "TICKET", status: "SETTLED", quantity: 90 },
    { type: "VOTE", status: "SETTLED", quantity: 2 }
  ];

  assert.equal(totalPublicVoteQuantity(payments), 2);
  assert.deepEqual(publicVoteWhere({ eventId: "event-1" }), {
    eventId: "event-1",
    type: "VOTE",
    status: "SETTLED"
  });
  assert.equal(isPublicVoteCounted(payments[0]), false);
  assert.equal(isPublicVoteCounted(payments[1]), false);
});

test("partial approval counts only approved quantity and requires an in-range amount and reason", () => {
  const decision = validateManualVoteApproval({
    requestedQuantity: 7,
    quantity: 3,
    decision: "PARTIAL",
    reason: "Nominal transfer hanya sesuai untuk tiga vote."
  });

  assert.deepEqual(decision, {
    decision: "PARTIAL",
    approvedQuantity: 3,
    reason: "Nominal transfer hanya sesuai untuk tiga vote."
  });
  assert.equal(totalPublicVoteQuantity([
    { type: "VOTE", status: "SETTLED", quantity: decision.approvedQuantity },
    { type: "VOTE", status: "PENDING", quantity: 7 }
  ]), 3);
  assert.throws(() => validateManualVoteApproval({
    requestedQuantity: 7,
    quantity: 7,
    decision: "PARTIAL",
    reason: "Alasan"
  }), RangeError);
  assert.throws(() => validateManualVoteApproval({
    requestedQuantity: 7,
    quantity: 3,
    decision: "PARTIAL",
    reason: " "
  }), RangeError);
});

test("manual vote decision WhatsApp message and link use Indonesian international phone format", () => {
  const message = buildManualVoteDecisionMessage({
    decision: "PARTIAL",
    buyerName: "Azis",
    eventName: "Festival",
    teamName: "SMP Negeri",
    requestedQuantity: 5,
    approvedQuantity: 2,
    reason: "Nominal transfer sesuai untuk dua vote."
  });

  assert.match(message, /Vote Disetujui Sebagian/);
  assert.match(message, /Jumlah vote diminta: 5/);
  assert.match(message, /Jumlah vote disetujui: 2/);
  assert.equal(normalizeDecisionWhatsAppPhone("+62 812-3456-7890"), "6281234567890");
  assert.equal(buildManualVoteWhatsAppUrl("0812 3456 7890", message), `https://wa.me/6281234567890?text=${encodeURIComponent(message)}`);
});

test("manual vote rejection reason cannot be blank", () => {
  assert.throws(() => validateManualVoteRejectionReason(" \n "), RangeError);
  assert.equal(validateManualVoteRejectionReason("Bukti transfer tidak terbaca"), "Bukti transfer tidak terbaca");
});
