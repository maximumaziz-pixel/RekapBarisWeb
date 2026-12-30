function normalizedName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
}

export function findRosterMemberForMaster(masterMember, roster, masterMembers = []) {
  const explicitMatch = roster.find((member) => member.masterMemberId === masterMember.id);
  if (explicitMatch) return explicitMatch;

  if (masterMember.nisn) {
    const matches = roster.filter((member) => member.nisn && member.nisn === masterMember.nisn);
    const matchingMasterMembers = masterMembers.length
      ? masterMembers.filter((member) => member.nisn && member.nisn === masterMember.nisn)
      : [masterMember];
    if (matches.length === 1 && matchingMasterMembers.length === 1) return matches[0];
  }

  const name = normalizedName(masterMember.fullName);
  const masterNameMatches = masterMembers.filter((member) => normalizedName(member.fullName) === name);
  if (masterNameMatches.length !== 1) return null;
  const rosterNameMatches = roster.filter((member) => normalizedName(member.name) === name);
  return rosterNameMatches.length === 1 ? rosterNameMatches[0] : null;
}

export function isMasterMemberSelected(masterMember, roster, masterMembers = []) {
  return Boolean(findRosterMemberForMaster(masterMember, roster, masterMembers));
}

export function snapshotMasterMember(masterMember, existingMember) {
  if (existingMember) {
    return {
      ...existingMember,
      masterMemberId: masterMember.id,
      masterPhotoUrl: masterMember.photoUrl || existingMember.masterPhotoUrl || "",
      syncMasterSnapshot: true
    };
  }
  return {
    id: undefined,
    draftId: `team-${masterMember.id}`,
    masterMemberId: masterMember.id,
    syncMasterSnapshot: true,
    name: masterMember.fullName,
    nisn: masterMember.nisn || "",
    gender: masterMember.gender || "",
    position: masterMember.defaultPosition || "PASUKAN",
    draftPhotoKey: "",
    masterPhotoUrl: masterMember.photoUrl || "",
    photoStatus: "none",
    photoFile: null
  };
}
