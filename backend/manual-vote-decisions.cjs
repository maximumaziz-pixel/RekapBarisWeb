const { normalizeIndonesianCheckoutPhone } = require("./phone.cjs");
const { buildManualVoteDecisionMessage } = require("./whatsapp.cjs");

function publicVoteWhere(where = {}) {
  return { ...where, type: "VOTE", status: "SETTLED" };
}

function isPublicVoteCounted(payment) {
  return payment?.type === "VOTE" && payment.status === "SETTLED";
}

function totalPublicVoteQuantity(payments) {
  return payments.reduce((total, payment) => (
    total + (isPublicVoteCounted(payment) ? Number(payment.quantity) || 0 : 0)
  ), 0);
}

function validateManualVoteApproval({ requestedQuantity, quantity, decision, reason }) {
  const requested = Number(requestedQuantity);
  const approved = quantity === undefined ? requested : Number(quantity);
  const normalizedDecision = decision || (approved === requested ? "FULL" : "PARTIAL");
  if (!Number.isSafeInteger(requested) || requested < 1
    || !Number.isSafeInteger(approved) || approved < 1 || approved > requested) {
    throw new RangeError("Jumlah vote yang disetujui harus 1 hingga jumlah yang diajukan.");
  }
  if (normalizedDecision === "FULL" && approved !== requested) {
    throw new RangeError("ACC Penuh harus menyetujui seluruh jumlah vote yang diajukan.");
  }
  if (normalizedDecision === "PARTIAL" && (approved >= requested || !String(reason || "").trim())) {
    throw new RangeError("ACC Sebagian memerlukan jumlah lebih kecil dari pengajuan dan alasan yang wajib diisi.");
  }
  if (!["FULL", "PARTIAL"].includes(normalizedDecision)) {
    throw new RangeError("Jenis keputusan vote tidak valid.");
  }
  return { decision: normalizedDecision, approvedQuantity: approved, reason: String(reason || "").trim() };
}

function validateManualVoteRejectionReason(reason) {
  const normalized = String(reason || "").trim();
  if (!normalized) throw new RangeError("Alasan penolakan wajib diisi.");
  return normalized;
}

function normalizeDecisionWhatsAppPhone(phone) {
  return normalizeIndonesianCheckoutPhone(String(phone || "").trim());
}

function buildManualVoteWhatsAppUrl(phone, message) {
  const normalizedPhone = normalizeDecisionWhatsAppPhone(phone);
  if (!normalizedPhone) return "";
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}

module.exports = {
  buildManualVoteDecisionMessage,
  buildManualVoteWhatsAppUrl,
  isPublicVoteCounted,
  normalizeDecisionWhatsAppPhone,
  publicVoteWhere,
  totalPublicVoteQuantity,
  validateManualVoteApproval,
  validateManualVoteRejectionReason
};
