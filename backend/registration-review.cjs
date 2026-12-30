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

function registrationReRegistrationCheckpoint(registrationStatus, reregisteredAt, request) {
  const draftOnly = request?.roster?.draftOnly === true;
  const usesRequestRoster = Boolean(request)
    && (draftOnly || ["PENDING", "REJECTED"].includes(request.status));
  const status = registrationStatus !== "APPROVED"
    ? null
    : request?.status === "REJECTED"
      ? "REJECTED"
      : draftOnly
        ? null
        : request?.status === "PENDING"
          ? "PENDING"
          : request?.status === "APPROVED" || reregisteredAt
            ? "APPROVED"
            : null;
  return { status, usesRequestRoster };
}

function registrationCheckpointMembers(snapshot, persistedMembers) {
  const available = [...persistedMembers];
  return registrationSnapshotMembers(snapshot).map((member) => {
    let matchIndex = member.id
      ? available.findIndex((persisted) => persisted.id === member.id)
      : -1;
    if (matchIndex < 0 && member.id) {
      const sameIdentity = (persisted) => persisted.name === member.name
        && (persisted.nisn || "") === (member.nisn || "")
        && persisted.gender === member.gender
        && persisted.position === member.position;
      const candidates = available.map((persisted, index) => ({ persisted, index })).filter(({ persisted }) => sameIdentity(persisted));
      const photoMatch = candidates.find(({ persisted }) => persisted.photoKey === member.photoKey);
      if (photoMatch) matchIndex = photoMatch.index;
      else if (candidates.length === 1) matchIndex = candidates[0].index;
    }
    if (matchIndex < 0) return member;
    const [persisted] = available.splice(matchIndex, 1);
    return { ...member, id: persisted.id, photoKey: persisted.photoKey };
  });
}

function registrationReRegistrationRevisionError(registrationStatus, request, reregisteredAt = null) {
  if (registrationStatus !== "APPROVED") return null;
  if (request?.status === "REJECTED") {
    const rejection = registrationRejection(request.roster);
    if (rejection?.type !== "REREGISTRATION" || rejection.reason.trim().length < 10) {
      return { status: 409, message: "Alasan revisi daftar ulang tidak valid. Hubungi Admin atau Penyelenggara." };
    }
    return null;
  }
  if (reregisteredAt) {
    return { status: 409, message: "Daftar ulang yang sudah disetujui tidak dapat diajukan ulang tanpa permintaan revisi." };
  }
  if (!request) return null;
  if (request.status === "APPROVED" && request.roster?.draftOnly === true) return null;
  return { status: 409, message: "Pengajuan daftar ulang ini tidak sedang menunggu revisi." };
}

function registrationReRegistrationSubmission(registrationStatus, request, members, teamLogoKey, supportingDocumentKey) {
  return {
    status: registrationStatus === "REJECTED" ? "REJECTED" : "PENDING",
    roster: registrationRosterWithRejection(members, request?.roster),
    teamLogoKey,
    supportingDocumentKey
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
  registrationReRegistrationCheckpoint,
  registrationCheckpointMembers,
  registrationReRegistrationRevisionError,
  registrationReRegistrationSubmission,
  reRegistrationTransitionError,
  registrationRejection,
  registrationRosterWithRejection,
  registrationSnapshotMembers,
  registrationRevisionWhatsAppUrl
};
