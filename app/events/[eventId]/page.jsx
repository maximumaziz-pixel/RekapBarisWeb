import EventDetails from './EventDetails.jsx';

export default async function EventDetailPage({ params }) {
  const { eventId } = await params;
  return <EventDetails eventId={eventId} />;
}
