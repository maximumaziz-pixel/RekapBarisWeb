import { loadJuriAssignments } from '../assignments.js';
import { JuriAssessmentSelectionPage } from '../JuriAssessmentPages.jsx';

export default async function JuriAssessmentPage({ searchParams }) {
  const [assignments, query] = await Promise.all([loadJuriAssignments(), searchParams]);
  return <JuriAssessmentSelectionPage
    events={assignments.events}
    error={assignments.error}
    selectedEventId={typeof query?.eventId === 'string' ? query.eventId : ''}
  />;
}
