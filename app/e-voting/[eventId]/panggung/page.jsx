import EVotingPage from '../../../../src/views/EVotingPage.jsx';

export default async function VotingStagePage({ params }) {
  const { eventId } = await params;
  return <EVotingPage key={`${eventId}-panggung`} initialEventId={eventId} initialTab="panggung" />;
}
