const STAFF_ROLES = new Set(["ADMIN", "TEAM", "TIM_REKAP"]);
const ORGANIZER_ROLES = new Set(["ORGANIZER", "PENYELENGGARA"]);

function isStaffRole(role) {
  return STAFF_ROLES.has(role);
}

function isOrganizerRole(role) {
  return ORGANIZER_ROLES.has(role);
}

module.exports = { isOrganizerRole, isStaffRole };
