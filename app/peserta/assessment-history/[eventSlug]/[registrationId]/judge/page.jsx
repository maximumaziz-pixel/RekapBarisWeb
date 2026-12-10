import JudgeAssessmentHistory from "./JudgeAssessmentHistory.jsx";

export default async function ParticipantJudgeAssessmentPage({ params, searchParams }) {
  const { registrationId } = await params;
  const { categoryId = "", judgeId = "" } = await searchParams;
  return <JudgeAssessmentHistory
    registrationId={registrationId}
    categoryId={categoryId}
    judgeId={judgeId}
  />;
}
