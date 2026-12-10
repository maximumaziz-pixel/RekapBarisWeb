import AssessmentHistory from './AssessmentHistory.jsx';

export default async function ParticipantAssessmentHistoryPage({ params }) {
  const { registrationId } = await params;
  return <AssessmentHistory registrationId={registrationId} />;
}
