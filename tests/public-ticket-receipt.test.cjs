const test = require("node:test");
const assert = require("node:assert/strict");
const { createTicketReceiptToken, isValidTicketReceiptToken } = require("../backend/public-ticket-receipt.cjs");

test("public ticket receipt tokens are bound to a payment and server secret", () => {
  const token = createTicketReceiptToken("payment-123", "test-secret");

  assert.equal(isValidTicketReceiptToken("payment-123", token, "test-secret"), true);
  assert.equal(isValidTicketReceiptToken("payment-456", token, "test-secret"), false);
  assert.equal(isValidTicketReceiptToken("payment-123", token, "other-secret"), false);
  assert.equal(isValidTicketReceiptToken("payment-123", "not-a-token", "test-secret"), false);
});
