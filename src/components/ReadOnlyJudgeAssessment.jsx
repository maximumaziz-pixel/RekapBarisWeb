import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import JuriScoreTable from "./JuriScoreTable.jsx";
import {
  filterCriteriaForJudge,
  findJudgeScore
} from "../utils/scoring-assignment.js";
import ParticipantAvatar from "./ParticipantAvatar.jsx";

const FALLBACK_SCORE_LEVELS = [
  { name: "KS", color: "#e36b6b", columnCount: 1 },
  { name: "K", color: "#e6c94b", columnCount: 2 },
  { name: "C", color: "#91a4f5", columnCount: 2 },
  { name: "B", color: "#7cdb91", columnCount: 2 },
  { name: "BS", color: "#66c957", columnCount: 1 }
];

function expandScoreLevels(levels) {
  const source = Array.isArray(levels) && levels.length ? levels : FALLBACK_SCORE_LEVELS;
  return source.flatMap((level) => Array.from(
    { length: Math.max(0, Math.min(101, Number(level.columnCount) || 1)) },
    () => level
  )).slice(0, 101);
}

function getScoreColumnCount(criterion, category) {
  const scale = category.scoreScales?.[criterion.name];
  if (Number.isInteger(scale?.columnCount) && scale.columnCount > 0) return Math.min(scale.columnCount, 101);
  return Math.min(Math.max(1, criterion.maxScore - criterion.minScore + 1), 8);
}

function formatScore(value) {
  return value === null || value === undefined
    ? "—"
    : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(Number(value) || 0);
}

export default function ReadOnlyJudgeAssessment({
  assessment,
  registration,
  event,
  category,
  judge,
  onBack,
  backHref,
  forceDesktopTable = false
}) {
  const [cardLayout, setCardLayout] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 599px)");
    const updateLayout = () => setCardLayout(mediaQuery.matches);
    updateLayout();
    mediaQuery.addEventListener("change", updateLayout);
    return () => mediaQuery.removeEventListener("change", updateLayout);
  }, []);

  if (!category || !judge) return <section className="juri-score-screen">
    {onBack && <button className="button button-outline" type="button" onClick={onBack}><ArrowLeft size={16} /> Kembali ke rekap</button>}
    {backHref && <a className="button button-outline" href={backHref}><ArrowLeft size={16} /> Kembali ke rekap</a>}
    <div className="form-alert form-alert-error participant-alert" role="alert">Detail penilaian juri tidak ditemukan.</div>
  </section>;

  const judgeLabel = judge?.label || judge?.name || "Juri";
  const levels = expandScoreLevels(assessment?.configuration?.settings?.columnNames?.scoreLevels);
  const categories = assessment?.configuration?.categories || [];
  const assignedScores = filterCriteriaForJudge(assessment?.participant?.scores, judge, categories);
  const scores = assignedScores.filter((item) => item.categoryId === category?.id);
  const scoreColumnCount = Math.max(1, ...assignedScores.map((criterion) => {
    const assignedCategory = categories.find((item) => item.id === criterion.categoryId)
      || (criterion.categoryId === category?.id ? category : null);
    return assignedCategory ? getScoreColumnCount(criterion, assignedCategory) : 1;
  }));
  const values = {};
  const reasons = {};
  const fields = scores.map((criterion) => {
    const savedScore = findJudgeScore(criterion.judgeScores, judge);
    if (savedScore?.value !== null && savedScore?.value !== undefined) values[criterion.criterionId] = String(savedScore.value);
    if (savedScore?.zeroReason) reasons[criterion.criterionId] = savedScore.zeroReason;
    const scale = category.scoreScales?.[criterion.name];
    const minScore = Number.isInteger(scale?.minScore) ? scale.minScore : criterion.minScore;
    const increment = Number.isInteger(scale?.increment) && scale.increment > 0 ? scale.increment : 1;
    const columnCount = getScoreColumnCount(criterion, category);
    return {
      id: criterion.criterionId,
      name: criterion.name,
      weight: criterion.weight,
      scoreColumns: Array.from({ length: scoreColumnCount }, (_, index) => {
        if (index >= columnCount) return null;
        const value = minScore + index * increment;
        if (value < criterion.minScore || value > criterion.maxScore || value === 0) return null;
        const level = levels[index % levels.length];
        return {
          value,
          levelName: typeof level?.name === "string" && level.name ? level.name : `Nilai ${index + 1}`,
          color: typeof level?.color === "string" ? level.color : ""
        };
      })
    };
  });
  const total = scores.reduce((sum, criterion) => {
    const value = findJudgeScore(criterion.judgeScores, judge)?.value;
    return sum + (value ?? 0) * criterion.weight;
  }, 0);
  const categoryJudges = (assessment?.judges || assessment?.configuration?.judges || [])
    .filter((item) => filterCriteriaForJudge(
      (assessment?.participant?.scores || []).filter((score) => score.categoryId === category.id),
      item,
      categories
    ).length > 0);
  const tableCategory = { id: category?.id, name: category?.name || "Penilaian", fields };

  return <section className="juri-score-screen participant-judge-detail-page">
    <div className="juri-score-toolbar">
      {onBack
        ? <button className="button button-outline" type="button" onClick={onBack}><ArrowLeft size={16} /> Kembali ke rekap nilai</button>
        : <a className="button button-outline" href={backHref}><ArrowLeft size={16} /> Kembali ke rekap nilai</a>}
    </div>
    <header className="juri-score-cover hud-card">
      <img className="juri-score-cover-logo" src="/branding/rekap-baris-symbol.png" alt="Rekap Baris" decoding="async" />
      <div className="juri-score-cover-identity">
        <small>{assessment?.configuration?.settings?.columnNames?.headerTitle || "FORM PENILAIAN JURI"} · MODE LIHAT</small>
        <strong>{event?.name || "Event"}</strong>
        <span className="juri-readonly-participant">
          <ParticipantAvatar
            participant={registration}
            name={registration?.institution || registration?.teamName || registration?.participantName}
            alt={`Foto ${registration?.institution || registration?.teamName || registration?.participantName || "peserta"}`}
            className="juri-participant-photo"
          />
          {registration?.institution || registration?.teamName || registration?.participantName || "Nama sekolah belum tersedia"}
        </span>
        <span>Unsur {category.name}</span>
      </div>
      <div className="juri-score-cover-meta"><div><small>JURI</small><strong>{judgeLabel}</strong></div></div>
    </header>
    <div className="juri-score-total hud-card">Total nilai juri: {formatScore(total)}</div>
    <div className="participant-judge-form-caption">Form asli juri · hanya dapat dilihat dan tidak dapat diedit</div>
    {!fields.length
      ? <div className="participant-empty participant-panel">Tidak ada materi penilaian untuk unsur ini.</div>
      : <JuriScoreTable
        categories={[tableCategory]}
        scoreColumnCount={scoreColumnCount}
        scoreColumnLabels={Array.from({ length: scoreColumnCount }, (_, index) => levels[index % levels.length]).map((level, index) => ({
          name: typeof level?.name === "string" && level.name ? level.name : `Nilai ${index + 1}`,
          color: typeof level?.color === "string" ? level.color : ""
        }))}
        values={values}
        reasons={reasons}
        readOnly
        showSubtotals
        subtotalLabel={categoryJudges.length > 1 ? `Subtotal ${category.name} · ${judgeLabel}` : undefined}
        cardLayout={cardLayout}
        forceDesktopTable={forceDesktopTable}
      />}
  </section>;
}
