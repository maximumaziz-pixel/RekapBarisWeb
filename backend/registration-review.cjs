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

module.exports = {
  registrationRejection,
  registrationRosterWithRejection,
  registrationSnapshotMembers
};
