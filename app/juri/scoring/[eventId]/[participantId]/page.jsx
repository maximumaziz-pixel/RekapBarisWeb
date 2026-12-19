import ScoreEntry from './ScoreEntry';

export default async function JuriScorePage({ params, searchParams }) {
  const { eventId, participantId } = await params;
  const query = await searchParams;
  const tierId = typeof query.tierId === 'string' && query.tierId ? query.tierId : undefined;
  return <ScoreEntry
    key={`${eventId}:${participantId}:${tierId || 'default'}`}
    eventId={eventId}
    participantId={participantId}
    tierId={tierId}
  />;
}
