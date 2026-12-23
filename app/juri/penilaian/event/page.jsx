import { loadJuriAssignments } from '../../assignments.js';
import { JuriEventsPage } from '../../JuriAssessmentPages.jsx';

export default async function JuriEventsRoute() {
  const assignments = await loadJuriAssignments();
  return <JuriEventsPage events={assignments.events} error={assignments.error} />;
}
