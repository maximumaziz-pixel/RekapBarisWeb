import { loadJuriAssignments } from '../../assignments.js';
import { JuriParticipantsPage } from '../../JuriAssessmentPages.jsx';

export default async function JuriParticipantsRoute({ searchParams }) {
  const [assignments, query] = await Promise.all([
    loadJuriAssignments(),
    searchParams,
  ]);
  const selectedEventId = typeof query?.eventId === 'string' ? query.eventId : '';
  const selectedTierId = typeof query?.tierId === 'string' ? query.tierId : '';
  return <JuriParticipantsPage
    events={assignments.events}
    error={assignments.error}
    selectedEventId={selectedEventId}
    selectedTierId={selectedTierId}
  />;
}
