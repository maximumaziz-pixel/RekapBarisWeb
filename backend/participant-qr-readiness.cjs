const validGenders = new Set(["LAKI_LAKI", "PEREMPUAN"]);
const validPositions = new Set(["KOMANDAN", "DANTON", "PASUKAN", "PELATIH", "MANAJER", "OFFICIAL"]);

function participantRegistrationReadiness({
  registrationStatus,
  reRegistrationStatus,
  teamLogoKey,
  rosterMembers
}) {
  const missingRequirements = [];
  if (typeof teamLogoKey !== "string" || !teamLogoKey.trim()) {
    missingRequirements.push("Logo / Foto Pasukan");
  }

  const members = Array.isArray(rosterMembers) ? rosterMembers : [];
  const hasCompleteRoster = members.length > 0 && members.every((member) => (
    member
    && typeof member.name === "string"
    && member.name.trim().length >= 2
    && validGenders.has(member.gender)
    && validPositions.has(member.position)
    && typeof member.photoKey === "string"
    && member.photoKey.trim().length > 0
  ));
  if (!hasCompleteRoster) missingRequirements.push("Data Personil");

  const documentsComplete = missingRequirements.length === 0;
  return {
    documentsComplete,
    missingRequirements,
    checkInQrReady: documentsComplete
      && registrationStatus === "APPROVED"
      && reRegistrationStatus === "APPROVED"
  };
}

module.exports = { participantRegistrationReadiness };
