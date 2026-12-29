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

function validateManualVoteQuantity(quantity) {
  const normalized = Number(quantity);
  if (!Number.isSafeInteger(normalized) || normalized < 1 || normalized > 1000) {
    throw new RangeError("Jumlah vote harus berupa bilangan bulat antara 1 dan 1000.");
  }
  return normalized;
}

function validateManualVoteApproval({ requestedQuantity, quantity, decision, reason }) {
  const requested = Number(requestedQuantity);
  const approved = validateManualVoteQuantity(quantity === undefined ? requested : quantity);
  if (!Number.isSafeInteger(requested) || requested < 1 || requested > 1000) {
    throw new RangeError("Jumlah vote yang diminta harus berupa bilangan bulat antara 1 dan 1000.");
  }
  const normalizedDecision = decision === "PARTIAL"
    ? "CUSTOM"
    : decision || (approved === requested ? "FULL" : "CUSTOM");
  if (normalizedDecision === "FULL" && approved !== requested) {
    throw new RangeError("ACC Penuh harus menyetujui seluruh jumlah vote yang diajukan.");
  }
  if (normalizedDecision === "CUSTOM" && !String(reason || "").trim()) {
    throw new RangeError("ACC Custom memerlukan alasan yang wajib diisi.");
  }
  if (!["FULL", "CUSTOM"].includes(normalizedDecision)) {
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
  validateManualVoteQuantity,
  validateManualVoteRejectionReason
};
