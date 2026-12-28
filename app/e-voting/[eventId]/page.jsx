import EVotingPage from '../../../src/views/EVotingPage.jsx';

export default async function EventVotingPage({ params }) {
  const { eventId } = await params;
  return <EVotingPage key={`${eventId}-home`} initialEventId={eventId} initialTab="home" />;
}
