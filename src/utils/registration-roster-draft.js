function rosterMemberSignature(member) {
  return [
    member.id || member.draftId || "",
    member.id ? "" : member.draftId || "",
    member.name || "",
    member.nisn || "",
    member.gender || "",
    member.position || "",
    member.draftPhotoKey || ""
  ].join("\u001f");
}

function rosterCompleteness(roster = []) {
  return roster.reduce((total, member) => total
    + Number(Boolean(member.name?.trim()))
    + Number(Boolean(member.nisn?.trim()))
    + Number(Boolean(member.gender))
    + Number(Boolean(member.position))
    + Number(Boolean(member.draftPhotoKey || member.id)), 0);
}

export function shouldOfferLocalRosterRestore(localDraft, serverRoster, serverUpdatedAt) {
  if (!Array.isArray(localDraft?.roster) || localDraft.roster.length === 0
    || localDraft.roster.some((member) => !member || typeof member !== "object" || Array.isArray(member))) return false;
  const localSignatures = localDraft.roster.map(rosterMemberSignature);
  const serverSignatures = (Array.isArray(serverRoster) ? serverRoster : []).map(rosterMemberSignature);
  if (localSignatures.length === serverSignatures.length
    && localSignatures.every((signature, index) => signature === serverSignatures[index])) return false;

  const localUpdatedAt = Date.parse(localDraft.savedAt || "");
  const serverUpdated = Date.parse(serverUpdatedAt || "");
  const localIsNewer = Number.isFinite(localUpdatedAt)
    && (!Number.isFinite(serverUpdated) || localUpdatedAt > serverUpdated);
  return localIsNewer || rosterCompleteness(localDraft.roster) > rosterCompleteness(serverRoster);
}
