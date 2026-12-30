function participantNumber(assignment) {
  const rawNumber = assignment?.participant?.number;
  if (rawNumber === null || rawNumber === undefined || rawNumber === '') return Number.POSITIVE_INFINITY;
  const number = Number(rawNumber);
  return Number.isFinite(number) ? number : Number.POSITIVE_INFINITY;
}

function hasSavedScore(assignment) {
  return Boolean(assignment?.scored || Number(assignment?.participant?.savedScoreCount) > 0);
}

export function findJuriOrderJump(assignments, clickedKey) {
  const clicked = assignments.find((assignment) => assignment.key === clickedKey);
  if (!clicked || hasSavedScore(clicked) || clicked.participant?.withdrawn) return null;

  const clickedTierId = clicked.participant.phaseTierId || clicked.participant.tierId || 'default';
  const remaining = assignments
    .filter((assignment) => assignment.event?.id === clicked.event?.id
      && (assignment.participant.phaseTierId || assignment.participant.tierId || 'default') === clickedTierId
      && !assignment.participant.withdrawn
      && !hasSavedScore(assignment))
    .sort((left, right) => participantNumber(left) - participantNumber(right));
  const firstUnscored = remaining[0];

  return firstUnscored && participantNumber(clicked) > participantNumber(firstUnscored)
    ? { clicked, firstUnscored }
    : null;
}
