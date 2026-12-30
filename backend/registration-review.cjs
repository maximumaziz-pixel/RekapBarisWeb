const { whatsappRecipient } = require("./phone.cjs");

function registrationSnapshotMembers(roster) {
  if (Array.isArray(roster)) return roster;
  return roster && typeof roster === "object" && Array.isArray(roster.members)
    ? roster.members
    : [];
}

function registrationRejection(roster) {
  if (!roster || typeof roster !== "object" || Array.isArray(roster)) return null;
  const reason = typeof roster.rejectionReason === "string" ? roster.rejectionReason : "";
  const type = roster.rejectionType === "REGISTRATION" || roster.rejectionType === "REREGISTRATION"
    ? roster.rejectionType
    : null;
  return reason && type ? { reason, type } : null;
}

function registrationRosterWithRejection(members, previousRoster, rejection) {
  const previousRejection = registrationRejection(previousRoster);
  const currentRejection = rejection || previousRejection;
  if (!currentRejection) return members;
  return {
    members,
    rejectionReason: currentRejection.reason,
    rejectionType: currentRejection.type
  };
}

function reRegistrationTransitionError(currentStatus, requestedStatus, reason = "") {
  if (requestedStatus === "REJECTED" && String(reason).trim().length < 10) {
    return { status: 400, message: "Alasan penolakan minimal 10 karakter." };
  }
  if (currentStatus === "PENDING") return null;
  if (currentStatus === "APPROVED" && ["APPROVED", "REJECTED"].includes(requestedStatus)) return null;
  if (currentStatus === "REJECTED" && requestedStatus === "APPROVED") return null;
  if (requestedStatus === "REJECTED") {
    return { status: 409, message: "Tidak ada pengajuan daftar ulang yang dapat ditolak." };
  }
  return null;
}

function registrationRevisionWhatsAppUrl(phone, { teamName, eventName, reason }) {
  const normalized = whatsappRecipient(phone);
  if (!normalized) return "";
  const message = [
    `Halo, berkas daftar ulang tim ${teamName || "peserta"} untuk event ${eventName || "event"} perlu diperbaiki.`,
    `Alasan: ${String(reason || "").trim()}`
  ].join("\n");
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

module.exports = {
  reRegistrationTransitionError,
  registrationRejection,
  registrationRosterWithRejection,
  registrationSnapshotMembers,
  registrationRevisionWhatsAppUrl
};
