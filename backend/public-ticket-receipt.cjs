const crypto = require("node:crypto");

function createTicketReceiptToken(paymentId, secret) {
  return crypto.createHmac("sha256", secret)
    .update(`public-ticket-receipt:${paymentId}`)
    .digest("hex");
}

function isValidTicketReceiptToken(paymentId, token, secret) {
  if (typeof token !== "string" || !/^[a-f\d]{64}$/i.test(token)) return false;
  const expected = Buffer.from(createTicketReceiptToken(paymentId, secret), "hex");
  const provided = Buffer.from(token, "hex");
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

module.exports = { createTicketReceiptToken, isValidTicketReceiptToken };
