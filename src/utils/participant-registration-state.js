const reRegistrationStatusLabels = {
  PENDING: "Menunggu persetujuan",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak"
};

export function getParticipantRegistrationState(registration) {
  const registrationRejected = registration?.status === "REJECTED";
  const reRegistrationStatus = registration?.reRegistrationStatus;
  const reRegistrationRejected = registration?.status === "APPROVED"
    && reRegistrationStatus === "REJECTED";
  const needsRevision = registrationRejected || reRegistrationRejected;
  const readOnly = !needsRevision && (
    reRegistrationStatus === "PENDING"
    || (reRegistrationStatus === "APPROVED" && Boolean(registration?.reregisteredAt))
  );

  return {
    needsRevision,
    reRegistrationRejected,
    readOnly,
    statusLabel: needsRevision
      ? "Perlu Revisi — Silakan lengkapi & kirim ulang"
      : reRegistrationStatusLabels[reRegistrationStatus] || reRegistrationStatus || "",
    rejectionReason: registrationRejected
      ? registration?.registrationRejectionReason || ""
      : registration?.reRegistrationRejectionReason || ""
  };
}
