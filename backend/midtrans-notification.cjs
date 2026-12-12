const crypto = require("node:crypto");

function verifyNotificationSignature({ orderId, statusCode, grossAmount, signatureKey, serverKey }) {
  if (!serverKey || typeof signatureKey !== "string" || !/^[a-f\d]{128}$/i.test(signatureKey)) return false;
  const expected = crypto.createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex");
  const providedBuffer = Buffer.from(signatureKey.toLowerCase());
  const expectedBuffer = Buffer.from(expected);
  return providedBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(providedBuffer, expectedBuffer);
}

function classifyNotification(transactionStatus, fraudStatus) {
  const status = typeof transactionStatus === "string" ? transactionStatus.toLowerCase() : "";
  const fraud = typeof fraudStatus === "string" ? fraudStatus.toLowerCase() : "";
  if (status === "settlement" || (status === "capture" && fraud === "accept")) {
    return { settled: true, failed: false, status: "SETTLED" };
  }
  if (["deny", "cancel", "expire"].includes(status) ||
      (status === "capture" && fraud === "challenge")) {
    return {
      settled: false,
      failed: true,
      status: status === "expire" ? "EXPIRED" : status === "cancel" ? "CANCELLED" : "FAILED"
    };
  }
  return { settled: false, failed: false, status: null };
}

module.exports = { classifyNotification, verifyNotificationSignature };
