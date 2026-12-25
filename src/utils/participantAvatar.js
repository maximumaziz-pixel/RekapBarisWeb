export function getParticipantAvatar(participant) {
  return participant?.profilePhotoUrl
    || participant?.avatarUrl
    || participant?.image
    || participant?.logoUrl
    || participant?.teamLogoUrl
    || "";
}
