const rolesWithoutAccountApproval = new Set([
  "PARTICIPANT",
  "PESERTA",
  "ORGANIZER",
  "PENYELENGGARA",
  "EVENT_STAFF"
]);

function isAccountActiveForSession(user) {
  if (!user || user.status !== "ACTIVE" || user.approvalStatus === "REJECTED") return false;
  if (rolesWithoutAccountApproval.has(user.role)) return true;
  return user.isVerified === true
    && user.isApproved === true
    && user.approvalStatus === "APPROVED";
}

module.exports = { isAccountActiveForSession };
