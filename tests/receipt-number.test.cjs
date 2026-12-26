const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isReceiptNumberUniqueViolation,
  nextReceiptNumber
} = require("../backend/receipt-number.cjs");

test("receipt numbering uses the maximum existing sequence when numbers have gaps", () => {
  const prefix = "KWT/RB/2026/EVENT-1234/";

  assert.equal(nextReceiptNumber([
    `${prefix}000001`,
    `${prefix}000003`
  ], prefix), `${prefix}000004`);
});

test("receipt-number collision detection only retries its own unique constraint", () => {
  assert.equal(isReceiptNumberUniqueViolation({
    code: "P2002",
    meta: { target: ["receiptNumber"] }
  }), true);
  assert.equal(isReceiptNumberUniqueViolation({
    code: "P2002",
    meta: { target: ["email"] }
  }), false);
});
