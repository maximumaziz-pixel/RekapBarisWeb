export function getJuriAssignmentTierId(participant) {
  return participant.phaseTierId || participant.tierId || 'default';
}

export function hasSavedJuriScore(assignment) {
  return Boolean(assignment?.scored || Number(assignment?.participant?.savedScoreCount) > 0);
}

export function getJuriAssignmentKey(eventId, participant, tierId = getJuriAssignmentTierId(participant)) {
  return `${eventId}:${participant.id}:${tierId}`;
}

export function getJuriAssignmentProgress(events, recentlyScored = new Set(), drafts = {}) {
  const perEvent = events.map((event) => {
    const participants = event.participants.map((participant) => {
      const key = getJuriAssignmentKey(event.id, participant);
      return {
        participant,
        key,
        scored: Boolean(participant.scored || recentlyScored.has(key)),
        hasDraft: Boolean(drafts[key]),
      };
    });
    const scored = participants.filter((assignment) => assignment.scored).length;
    return {
      event,
      participants,
      scored,
      total: participants.length,
      remaining: Math.max(0, participants.length - scored),
    };
  });
  const totalParticipants = perEvent.reduce((total, item) => total + item.total, 0);
  const scoredParticipants = perEvent.reduce((total, item) => total + item.scored, 0);
  return {
    perEvent,
    totalParticipants,
    scoredParticipants,
    remainingParticipants: Math.max(0, totalParticipants - scoredParticipants),
    draftCount: Object.keys(drafts).length,
  };
}
