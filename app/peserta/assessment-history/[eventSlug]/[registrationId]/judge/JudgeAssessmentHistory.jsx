'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import ReadOnlyJudgeAssessment from '@/components/ReadOnlyJudgeAssessment.jsx';
import { isCriterionAssignedToCategories } from '@/utils/scoring-assignment.js';

export default function JudgeAssessmentHistory({ registrationId, categoryId, judgeId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`/api/participant/assessment-history/${encodeURIComponent(registrationId)}`, {
      credentials: 'include',
      cache: 'no-store',
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Detail penilaian tidak dapat dimuat.');
      if (active) {
        setData(result);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Detail penilaian tidak dapat dimuat.');
    });
    return () => { active = false; };
  }, [registrationId]);

  if (error) return <section className="participant-page participant-assessment-page">
    <Link className="participant-back-link" href="/peserta/registrations?tab=history"><ArrowLeft size={15} />Kembali ke rekap nilai</Link>
    <div className="participant-alert" role="alert">{error}</div>
  </section>;
  if (!data) return <section className="participant-page participant-assessment-page">
    <div className="participant-loading"><span className="loader-orbit" />Memuat form penilaian juri...</div>
  </section>;

  const assessment = data.assessment;
  const configuration = assessment.configuration || {};
  const categories = configuration.categories || [];
  const criteria = (assessment.participant?.scores || []).filter((item) => item.categoryId === categoryId);
  const category = categories.find((item) => item.id === categoryId)
    || (assessment.categories || []).find((item) => item.id === categoryId);
  const judgeHasScore = (judge) => criteria.some((criterion) => (criterion.judgeScores || []).some((score) => (
    (judge.id && score.judgeId === judge.id)
    || (!score.judgeId && score.label === (judge.label || judge.name))
  )));
  const judge = (configuration.judges || []).find((item) => (
    (item.id || item.label || item.name) === judgeId
    && (criteria.some((criterion) => isCriterionAssignedToCategories(
      criterion,
      new Set(item.categoryIds || []),
      categories
    )) || judgeHasScore(item))
  )) || criteria.flatMap((item) => item.judgeScores || []).find((item) => (
    (item.judgeId && item.judgeId === judgeId)
    || (!item.judgeId && item.label === judgeId)
  ));
  if (!category || !judge) return <section className="participant-page participant-assessment-page">
    <Link className="participant-back-link" href="/peserta/registrations?tab=history"><ArrowLeft size={15} />Kembali ke rekap nilai</Link>
    <div className="participant-alert" role="alert">Unsur penilaian atau juri yang diminta tidak ditemukan.</div>
  </section>;

  const backParams = new URLSearchParams({
    tab: 'history',
    eventId: data.event.id,
    tierId: data.assessment.tier?.id || '',
    registrationId: data.registration.id,
    categoryId,
    judgeId,
  });
  return <section className="participant-page participant-assessment-page">
    <ReadOnlyJudgeAssessment
      assessment={data.assessment}
      registration={data.registration}
      event={data.event}
      category={category}
      judge={judge.judgeId && !judge.id ? { ...judge, id: judge.judgeId } : judge}
      backHref={`/peserta/registrations?${backParams}`}
    />
  </section>;
}
