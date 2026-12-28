export function sortParticipantsByDisplayNumber(participants = []) {
  return participants
    .map((participant, index) => {
      const rawNumber = participant.scoringNumber;
      const number = rawNumber === null || rawNumber === undefined || rawNumber === ""
        ? null
        : Number(rawNumber);
      return {
        participant,
        index,
        number: Number.isFinite(number) && number > 0 ? number : null
      };
    })
    .sort((left, right) => {
      if (left.number === null && right.number !== null) return 1;
      if (left.number !== null && right.number === null) return -1;
      if (left.number !== null && right.number !== null && left.number !== right.number) {
        return left.number - right.number;
      }
      return left.index - right.index;
    })
    .map(({ participant }) => participant);
}
