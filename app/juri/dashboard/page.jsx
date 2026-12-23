import JuriDashboard from './JuriDashboard';
import { loadJuriAssignments } from '../assignments.js';

export default async function JuriDashboardPage() {
  const assignments = await loadJuriAssignments();
  return <JuriDashboard user={assignments.user} events={assignments.events} error={assignments.error} />;
}
