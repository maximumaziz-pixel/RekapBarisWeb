import ScoreEntry from './ScoreEntry';

export default async function JuriScorePage({ params }) {
  const { eventId, participantId } = await params;
  return <ScoreEntry eventId={eventId} participantId={participantId} />;
}
