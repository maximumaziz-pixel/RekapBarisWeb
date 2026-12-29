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
  validateManualVoteQuantity,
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

test("manual vote quantity accepts integers 1 through 1000 and rejects invalid bounds", () => {
  assert.equal(validateManualVoteQuantity(1), 1);
  assert.equal(validateManualVoteQuantity(20), 20);
  assert.equal(validateManualVoteQuantity(1000), 1000);
  assert.throws(() => validateManualVoteQuantity(0), RangeError);
  assert.throws(() => validateManualVoteQuantity(1001), RangeError);
  assert.throws(() => validateManualVoteQuantity(1.5), RangeError);
});

test("ACC Custom may approve more than requested and only approved quantity is counted", () => {
  const decision = validateManualVoteApproval({
    requestedQuantity: 10,
    quantity: 20,
    decision: "CUSTOM",
    reason: "Mutasi masuk sesuai untuk 20 vote."
  });
  assert.deepEqual(decision, {
    decision: "CUSTOM",
    approvedQuantity: 20,
    reason: "Mutasi masuk sesuai untuk 20 vote."
  });
  assert.equal(totalPublicVoteQuantity([
    { type: "VOTE", status: "SETTLED", quantity: decision.approvedQuantity },
    { type: "VOTE", status: "PENDING", quantity: 10 }
  ]), 20);
});

test("ACC Custom may approve less than requested and requires a non-empty reason", () => {
  const decision = validateManualVoteApproval({
    requestedQuantity: 10,
    quantity: 3,
    decision: "CUSTOM",
    reason: "Nominal mutasi sesuai untuk tiga vote."
  });
  assert.equal(decision.approvedQuantity, 3);
  assert.equal(decision.decision, "CUSTOM");
  assert.throws(() => validateManualVoteApproval({
    requestedQuantity: 10,
    quantity: 3,
    decision: "CUSTOM",
    reason: " "
  }), RangeError);
  assert.throws(() => validateManualVoteApproval({
    requestedQuantity: 10,
    quantity: 1001,
    decision: "CUSTOM",
    reason: "Alasan valid"
  }), RangeError);
});

test("ACC Custom WhatsApp messages distinguish increased and reduced quantities", () => {
  const details = {
    decision: "CUSTOM",
    buyerName: "Azis",
    eventName: "Festival",
    teamName: "SMP Negeri",
    requestedQuantity: 10,
    reason: "Jumlah disesuaikan dengan mutasi."
  };
  const increased = buildManualVoteDecisionMessage({ ...details, approvedQuantity: 20 });
  assert.match(increased, /Vote Disesuaikan \(ACC Custom\)/);
  assert.match(increased, /Jumlah vote diminta: 10/);
  assert.match(increased, /Jumlah vote disetujui: 20/);
  assert.match(increased, /Alasan: Jumlah disesuaikan dengan mutasi/);

  const decreased = buildManualVoteDecisionMessage({ ...details, approvedQuantity: 3 });
  assert.match(decreased, /Vote Disesuaikan Sebagian \(ACC Custom, sesuai mutasi\)/);
  assert.match(decreased, /Jumlah vote disetujui: 3/);

  assert.equal(normalizeDecisionWhatsAppPhone("+62 812-3456-7890"), "6281234567890");
  assert.equal(buildManualVoteWhatsAppUrl("0812 3456 7890", increased), `https://wa.me/6281234567890?text=${encodeURIComponent(increased)}`);
});

test("manual vote rejection reason cannot be blank", () => {
  assert.throws(() => validateManualVoteRejectionReason(" \n "), RangeError);
  assert.equal(validateManualVoteRejectionReason("Bukti transfer tidak terbaca"), "Bukti transfer tidak terbaca");
});
