const ACTIVE_ON_REGISTRATION_ROLES = new Set(["PARTICIPANT", "ORGANIZER"]);
const DELETABLE_ACCOUNT_ROLES = new Set([
  "PARTICIPANT",
  "PESERTA",
  "ORGANIZER",
  "PENYELENGGARA",
  "DEWAN_JURI"
]);

const DELETION_BLOCKING_RELATIONS = [
  ["judgeAssignments", "penugasan juri"],
  ["judgedScores", "nilai juri"],
  ["createdScoringFormats", "format penilaian yang dibuat"],
  ["merchOrders", "pesanan merchandise"]
];

function registrationAccountStatus(role) {
  return ACTIVE_ON_REGISTRATION_ROLES.has(role) ? "ACTIVE" : "PENDING";
}

function canDeleteAccountRole(role) {
  return DELETABLE_ACCOUNT_ROLES.has(role);
}

function accountDeletionBlockers(relationCounts = {}) {
  return DELETION_BLOCKING_RELATIONS
    .map(([relation, label]) => {
      const count = Number(relationCounts[relation] || 0);
      return count > 0 ? `${count} ${label}` : null;
    })
    .filter(Boolean);
}

module.exports = {
  accountDeletionBlockers,
  canDeleteAccountRole,
  registrationAccountStatus
};
