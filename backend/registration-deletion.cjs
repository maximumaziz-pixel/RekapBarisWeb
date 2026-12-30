function registrationReceiptDeletionError(registration) {
  const hasReceipt = Boolean(registration?.receiptNumber || registration?.receiptIssuedAt);
  if (!hasReceipt || registration?.withdrawn === true) return null;
  return {
    status: 409,
    message: "Peserta aktif sudah memiliki kuitansi terbit. Hanya peserta yang mengundurkan diri yang dapat dihapus."
  };
}

module.exports = { registrationReceiptDeletionError };
