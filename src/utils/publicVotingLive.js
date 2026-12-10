export function orderVotingParticipants(participants = []) {
  const hasStandings = participants.some((participant) => Number(participant.votes) > 0);

  return [...participants].sort((left, right) => {
    const leftVotes = Number(left.votes) || 0;
    const rightVotes = Number(right.votes) || 0;
    if (hasStandings && leftVotes !== rightVotes) return rightVotes - leftVotes;

    const leftNumber = left.number ?? left.scoringNumber ?? Number.MAX_SAFE_INTEGER;
    const rightNumber = right.number ?? right.scoringNumber ?? Number.MAX_SAFE_INTEGER;
    return leftNumber - rightNumber
      || (left.teamName || left.name || '').localeCompare(right.teamName || right.name || '', 'id');
  });
}

export function orderTicketParticipants(participants = []) {
  const hasStandings = participants.some((participant) => Number(participant.ticketsSold) > 0);

  return [...participants].sort((left, right) => {
    const leftTickets = Number(left.ticketsSold) || 0;
    const rightTickets = Number(right.ticketsSold) || 0;
    if (hasStandings && leftTickets !== rightTickets) return rightTickets - leftTickets;

    const leftNumber = left.number ?? left.scoringNumber ?? Number.MAX_SAFE_INTEGER;
    const rightNumber = right.number ?? right.scoringNumber ?? Number.MAX_SAFE_INTEGER;
    return leftNumber - rightNumber
      || (left.teamName || left.name || '').localeCompare(right.teamName || right.name || '', 'id');
  });
}

export function announceVoteSuccess({ participantName, supporterName, supportMessage, quantity = 1, own = false }) {
  if (typeof window === 'undefined') return;

  const playSound = () => {
    try {
    const audio = new window.Audio('/audio/sadbor.mp3');
    audio.volume = 0.65;
    const playback = audio.play();
    playback?.catch(() => {});
    } catch {
      // Audio playback can be blocked by browser autoplay settings.
    }
  };

  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    playSound();
    return;
  }

  const teamName = participantName || 'pasukan pilihan';
  const supporter = supporterName || (own ? 'Pendukung' : 'Penonton');
  const message = `${supporter} memberikan ${quantity} vote untuk ${teamName}.${supportMessage ? ` Pesan dukungan: ${supportMessage}` : own ? ' Terima kasih atas dukungannya.' : ''}`;
  const utterance = new window.SpeechSynthesisUtterance(message);
  utterance.lang = 'id-ID';
  utterance.onend = playSound;
  utterance.onerror = playSound;
  const indonesianVoice = (window.speechSynthesis.getVoices?.() || [])
    .find((voice) => voice.lang?.toLowerCase().startsWith('id'));
  if (indonesianVoice) utterance.voice = indonesianVoice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}
