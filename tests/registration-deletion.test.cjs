const test = require("node:test");
const assert = require("node:assert/strict");
const { registrationReceiptDeletionError } = require("../backend/registration-deletion.cjs");

test("active registration with an issued receipt cannot be deleted", () => {
  assert.deepEqual(registrationReceiptDeletionError({
    withdrawn: false,
    receiptNumber: "KWT/RB/2026/EVENT/000001",
    receiptIssuedAt: new Date("2026-12-30T00:00:00.000Z")
  }), {
    status: 409,
    message: "Peserta aktif sudah memiliki kuitansi terbit. Hanya peserta yang mengundurkan diri yang dapat dihapus."
  });
});

test("withdrawn registration can be deleted even when its receipt was issued", () => {
  assert.equal(registrationReceiptDeletionError({
    withdrawn: true,
    receiptNumber: "KWT/RB/2026/EVENT/000001",
    receiptIssuedAt: new Date("2026-12-30T00:00:00.000Z")
  }), null);
});
