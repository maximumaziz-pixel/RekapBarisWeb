const teamMemberPositions = new Set(["DANTON", "PASUKAN", "PELATIH", "MANAJER"]);
const teamMemberGenders = new Set(["LAKI_LAKI", "PEREMPUAN"]);
const allowedFields = new Set(["fullName", "nisn", "gender", "defaultPosition"]);

function parseTeamMemberInput(input, { partial = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const keys = Object.keys(input);
  if (keys.some((key) => !allowedFields.has(key)) || (partial && keys.length === 0)) return null;

  const result = {};
  if (!partial || Object.hasOwn(input, "fullName")) {
    if (typeof input.fullName !== "string") return null;
    const fullName = input.fullName.trim();
    if (fullName.length < 2 || fullName.length > 120) return null;
    result.fullName = fullName;
  }
  if (!partial || Object.hasOwn(input, "defaultPosition")) {
    if (typeof input.defaultPosition !== "string" || !teamMemberPositions.has(input.defaultPosition)) return null;
    result.defaultPosition = input.defaultPosition;
  }
  if (Object.hasOwn(input, "nisn")) {
    if (input.nisn !== null && (typeof input.nisn !== "string" || input.nisn.length > 20 || !/^\d*$/.test(input.nisn))) return null;
    result.nisn = input.nisn?.trim() || null;
  }
  if (Object.hasOwn(input, "gender")) {
    if (input.gender !== null && (typeof input.gender !== "string" || !teamMemberGenders.has(input.gender))) return null;
    result.gender = input.gender;
  }
  return result;
}

function compareTeamMembers(left, right) {
  const positionOrder = { DANTON: 0, PASUKAN: 1, PELATIH: 2, MANAJER: 3 };
  return (positionOrder[left.defaultPosition] ?? 4) - (positionOrder[right.defaultPosition] ?? 4)
    || left.fullName.localeCompare(right.fullName, "id");
}

module.exports = { compareTeamMembers, parseTeamMemberInput, teamMemberPositions };
