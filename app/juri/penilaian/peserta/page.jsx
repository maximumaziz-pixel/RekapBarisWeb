import { loadJuriAssignments } from '../../assignments.js';
import { JuriParticipantsPage } from '../../JuriAssessmentPages.jsx';

export default async function JuriParticipantsRoute({ searchParams }) {
  const [assignments, query] = await Promise.all([
    loadJuriAssignments(),
    searchParams,
  ]);
  const selectedEventId = typeof query?.eventId === 'string' ? query.eventId : '';
  return <JuriParticipantsPage
    events={assignments.events}
    error={assignments.error}
    selectedEventId={selectedEventId}
  />;
}
