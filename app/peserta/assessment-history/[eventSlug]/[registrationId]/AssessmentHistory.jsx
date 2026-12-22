'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronDown, Clock3, ClipboardList, Download, Medal, Megaphone, Mic, ShieldAlert, Shirt, Sparkles, Trophy } from 'lucide-react';
import HudRadialGauge from '../../../../../src/components/HudRadialGauge.jsx';
import JuriScoreTable from '../../../../../src/components/JuriScoreTable.jsx';
import { filterCriteriaForJudge } from '../../../../../src/utils/scoring-assignment.js';
import { dedupeParticipantRankings } from '../../../../../src/utils/participant-rankings.js';
import { startVisiblePolling } from '../../../../../src/utils/visible-polling.js';

function number(value) {
  return value === null || value === undefined ? '—' : Number(value).toLocaleString('id-ID', { maximumFractionDigits: 1 });
}

export default function AssessmentHistory({ registrationId, embedded = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [voiceNotes, setVoiceNotes] = useState([]);
  const [voiceNotesError, setVoiceNotesError] = useState('');
  const [expiredVoiceNotes, setExpiredVoiceNotes] = useState({});
  const [expanded, setExpanded] = useState({});
  const [selectedJudgeByCategory, setSelectedJudgeByCategory] = useState({});
  const [cardLayout, setCardLayout] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 599px)');
    const updateLayout = () => setCardLayout(mediaQuery.matches);
    updateLayout();
    mediaQuery.addEventListener('change', updateLayout);
    return () => mediaQuery.removeEventListener('change', updateLayout);
  }, []);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let voiceNotesInFlight = false;
    const loadVoiceNotes = async () => {
      if (voiceNotesInFlight) return;
      voiceNotesInFlight = true;
      try {
        const response = await fetch(`/api/participant/registrations/${encodeURIComponent(registrationId)}/voice-notes`, {
          credentials: 'include',
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Voice note koreksian tidak dapat dimuat.');
        if (active) {
          setVoiceNotes(Array.isArray(result.voiceNotes) ? result.voiceNotes : []);
          setVoiceNotesError('');
        }
      } catch (requestError) {
        if (active) setVoiceNotesError(requestError.message || 'Voice note koreksian tidak dapat dimuat.');
      } finally {
        voiceNotesInFlight = false;
      }
    };
    const loadAssessment = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch(`/api/participant/assessment-history/${encodeURIComponent(registrationId)}`, {
          credentials: 'include',
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Riwayat nilai tidak dapat dimuat.');
        if (active) {
          setData(result);
          setError('');
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        inFlight = false;
      }
    };
    loadAssessment();
    loadVoiceNotes();
    const stopPolling = startVisiblePolling({
      documentRef: document,
      windowRef: window,
      intervalMs: 15000,
      task: async () => {
        await Promise.all([loadAssessment(), loadVoiceNotes()]);
      },
    });
    return () => {
      active = false;
      stopPolling();
    };
  }, [registrationId]);

  if (error && !data) return <section className={`participant-page participant-assessment-page${embedded ? ' participant-assessment-embedded' : ''}`}>
    {!embedded && <Link className="participant-back-link" href="/peserta/dashboard"><ArrowLeft size={15} />Kembali ke Dashboard</Link>}
    <div className="participant-alert" role="alert">{error}</div>
  </section>;
  if (!data) return <div className={`participant-page participant-assessment-page${embedded ? ' participant-assessment-embedded' : ''}`}><div className="participant-loading"><span className="loader-orbit" />Memuat riwayat nilai...</div></div>;

  const { assessment, registration, event } = data;
  const configuration = assessment.configuration || {};
  const configuredCategories = configuration.categories || [];
  const categories = [
    ...configuredCategories,
    ...(assessment.categories || []).filter((category) => !configuredCategories.some((item) => item.id === category.id))
  ];
  const judges = assessment.judges || configuration.judges || [];
  const formulas = configuration.settings?.scoreFormula?.formulas || [];
  const penalties = assessment.participant.penalties || [];
  const rank = assessment.overall;
  const maxScore = assessment.participant.scores.reduce((sum, item) => (
    sum + item.maxScore * item.expected * item.weight
  ), 0);
  const percent = maxScore > 0 && rank?.total != null ? Math.min(100, (rank.total / maxScore) * 100) : null;
  const participantRankingPublished = assessment.participantRankingPublished === true;
  const rankings = participantRankingPublished ? dedupeParticipantRankings(assessment.rankings) : [];
  const overallRanking = rankings.find((item) => item.kind === 'overall');
  const categoryRankings = rankings.filter((item) => item.kind === 'category');
  const awardRankings = rankings.filter((item) => item.kind === 'award');
  const voiceNotesByJudge = [...voiceNotes.reduce((groups, voiceNote) => {
    const key = voiceNote.judgeId || voiceNote.judgeLabel;
    const group = groups.get(key) || { name: voiceNote.judgeName, notes: [] };
    group.notes.push(voiceNote);
    groups.set(key, group);
    return groups;
  }, new Map()).values()];
  const formulaScore = (formula) => {
    if (formula.type === 'Nilai Akhir') return rank?.total ?? null;
    const rankedTotal = rankings.find((item) => item.name === formula.type)?.participant?.rankingTotal;
    if (rankedTotal !== null && rankedTotal !== undefined) return rankedTotal;
    if (!Array.isArray(formula.terms) || !formula.terms.length) return null;
    return formula.terms.reduce((sum, term) => {
      const value = term.kind === 'penalty' && term.value === 'total'
        ? assessment.participant.penaltyTotal || 0
        : term.kind === 'category'
          ? assessment.participant.categoryTotals.find((item) => item.id === term.value)?.total || 0
          : 0;
      return sum + (term.kind === 'penalty' ? -value : value);
    }, 0);
  };
  const formulaIcon = (type) => {
    const label = String(type || '').toLocaleLowerCase('id-ID');
    if (label.includes('pbb')) return Medal;
    if (label.includes('varfor')) return Sparkles;
    if (label.includes('danton')) return Megaphone;
    if (label.includes('kostum')) return Shirt;
    return Trophy;
  };
  const formulaTermLabel = (term) => term.kind === 'category'
    ? categories.find((category) => category.id === term.value)?.name || 'Unsur nilai'
    : term.kind === 'penalty' ? 'Total pinalti' : term.label || term.value || 'Nilai';

  return <section className={`participant-page participant-assessment-page${embedded ? ' participant-assessment-embedded' : ''}`}>
    {!embedded && <Link className="participant-back-link" href="/peserta/dashboard"><ArrowLeft size={15} />Kembali ke Dashboard</Link>}
    {error && <div className="participant-alert" role="status">Pembaruan nilai belum dapat dimuat. Menampilkan data terakhir yang tersedia.</div>}
    {!embedded && <header className="participant-assessment-title hud-card">
      <h1>{event.name}</h1>
      <span>{registration.teamName || registration.participantName} · {assessment.tier.name}</span>
      <span className={`participant-score-state${assessment.participant.complete ? ' is-complete' : ''}`}>{assessment.participant.complete ? 'Penilaian selesai' : 'Penilaian berlangsung'}</span>
    </header>}
    <section className="participant-performance-summary participant-assessment-summary hud-card">
      <div className="participant-performance-meta">
        <article className="hud-card"><span><Clock3 size={15} /> Waktu tampil</span><strong>{assessment.participant.performanceTime || 'Belum dicatat'}</strong></article>
        <article className="participant-performance-display-number hud-card"><span><ClipboardList size={15} /> Nomor tampil</span><strong>{registration.scoringNumber || '—'}</strong></article>
      </div>
      <div className="participant-performance-progress hud-card">
        <strong className="participant-performance-gauge-title">Nilai Akhir</strong>
        <HudRadialGauge
          score={number(rank?.total)}
          progress={percent || 0}
          percent={percent === null ? 'PERSENTASE BELUM ADA' : `${percent.toFixed(1)}%`}
        />
        <span className="participant-performance-percent">dari nilai maksimal {number(maxScore)}</span>
      </div>
      <div className="participant-performance-penalties hud-card hud-card-danger">
        <article><span><ShieldAlert size={16} /> Total pinalti</span><strong>−{number(assessment.participant.penaltyTotal || 0)}</strong></article>
        {penalties.length
          ? <ul>{penalties.map((penalty) => <li key={penalty.id}><span>{penalty.name} × {penalty.quantity}</span><strong>−{number(penalty.total)}</strong></li>)}</ul>
          : <small>Tidak ada pinalti tercatat.</small>}
      </div>
    </section>
    <section className="participant-score-type-grid" aria-label="Ringkasan jenis nilai">
      {formulas.length ? formulas.map((formula) => {
        const FormulaIcon = formulaIcon(formula.type);
        return <article className="participant-score-type-card hud-card" key={formula.id || formula.type}>
          <span className="participant-score-type-icon"><FormulaIcon size={17} /></span><div><small>{formula.type}</small><strong>{number(formulaScore(formula))}</strong></div>
        </article>;
      }) : <article className="participant-score-type-card hud-card">
        <span className="participant-score-type-icon"><Trophy size={17} /></span><div><small>Nilai Akhir</small><strong>{number(rank?.total)}</strong></div>
      </article>}
    </section>
    <div className="participant-assessment-stats">
      <article className="hud-card"><strong>{judges.length}</strong><span>Juri Menilai</span></article>
      <article className="hud-card"><strong>{assessment.participant.scores.filter((score) => score.submitted > 0).length}</strong><span>Materi Dinilai</span></article>
      <article className="hud-card"><strong>{assessment.participant.scores.length}</strong><span>Total Materi</span></article>
    </div>
    <section className="participant-assessment-context">
      <div className="participant-assessment-formulas hud-card"><h4>Jenis Nilai & Rumus</h4>
        {formulas.length ? formulas.map((formula) => <p key={formula.id || formula.type}><strong>{formula.type}</strong><span>{formula.terms?.length
          ? formula.terms.map((term, index) => `${index ? ` ${term.operator || (term.kind === 'penalty' ? '−' : '+')} ` : ''}${formulaTermLabel(term)}`).join('')
          : 'Belum ada komponen rumus yang diatur'}</span></p>)
          : <p><strong>Rumus event</strong><span>Mengikuti konfigurasi nilai penyelenggara.</span></p>}
      </div>
      <div className="participant-assessment-performance hud-card"><h4>Penalti & Waktu Tampil</h4>
        <p><span>Waktu tampil</span><strong>{assessment.participant.performanceTime || 'Belum dicatat'}</strong></p>
        {penalties.length ? penalties.map((penalty) => <p key={penalty.id}><span>{penalty.name} × {penalty.quantity}</span><strong>−{number(penalty.total)}</strong></p>)
          : <p><span>Pinalti</span><strong>Tidak ada</strong></p>}
        <p className="participant-assessment-penalty-total"><span>Total pinalti</span><strong>−{number(assessment.participant.penaltyTotal || 0)}</strong></p>
      </div>
    </section>
    <section className="participant-ranking-card hud-card" aria-label="Peringkat sementara">
      <header className="participant-ranking-card-header">
        <span className="participant-ranking-card-icon"><Trophy size={19} /></span>
        <div><h2>Peringkat Sementara</h2><p>{participantRankingPublished ? 'Peringkat tingkatan ini telah dibuka oleh panitia.' : 'Posisi peringkat belum ditampilkan.'}</p></div>
        <span className={`participant-ranking-status${participantRankingPublished ? ' is-open' : ''}`}>{participantRankingPublished ? 'Terbuka' : 'Tertutup'}</span>
      </header>
      {participantRankingPublished
        ? <>
          <div className={`participant-ranking-hero${overallRanking?.participant?.rank === 1 ? ' is-first' : ''}`}>
            <div><small>NILAI AKHIR KESELURUHAN</small><strong>{number(rank?.total)}</strong></div>
            <span className={`participant-ranking-badge${overallRanking?.participant?.rank === 1 ? ' is-first' : ''}`}>
              {overallRanking?.participant?.rank != null ? `#${overallRanking.participant.rank}` : 'Belum berperingkat'}
            </span>
          </div>
          {categoryRankings.length > 0 && <section className="participant-ranking-section">
            <h3>Peringkat Kategori</h3>
            <div className="participant-ranking-grid">
              {categoryRankings.map((item) => <article className="participant-ranking-item" key={item.id}>
                <span>{item.name}</span><strong className={`participant-ranking-badge${item.participant.rank === 1 ? ' is-first' : ''}`}>#{item.participant.rank}</strong>
              </article>)}
            </div>
          </section>}
          {awardRankings.length > 0 && <section className="participant-ranking-section">
            <h3>Kategori Terbaik / Penghargaan</h3>
            <div className="participant-ranking-grid">
              {awardRankings.map((item) => <article className="participant-ranking-item" key={item.id}>
                <span>{item.name}</span><strong className={`participant-ranking-badge${item.participant.rank === 1 ? ' is-first' : ''}`}>#{item.participant.rank}</strong>
              </article>)}
            </div>
          </section>}
        </>
        : <p className="participant-ranking-closed">Peringkat sementara sedang ditutup oleh panitia. Rincian nilai juri tetap dapat Anda lihat di atas.</p>}
    </section>
    <div className="participant-ranking-list">
      {categories.map((category) => {
        const criteria = assessment.participant.scores.filter((score) => score.categoryId === category.id);
        const total = assessment.participant.categoryTotals.find((item) => item.id === category.id)?.total;
        const isOpen = expanded[category.id] !== false;
        const tableCategory = (assessment.categories || []).find((item) => item.id === category.id);
        const fields = tableCategory?.fields || [];
        const categoryJudges = judges.filter((judge) => filterCriteriaForJudge(fields, judge, categories).length > 0);
        const activeJudge = categoryJudges.find((judge) => (
          (judge.judgeId || judge.id || judge.label) === selectedJudgeByCategory[category.id]
        )) || categoryJudges[0];
        const activeJudgeIdentity = activeJudge?.judgeId || activeJudge?.id || activeJudge?.label;
        const judgeFields = activeJudge ? filterCriteriaForJudge(fields, activeJudge, categories) : [];
        const values = Object.fromEntries(judgeFields
          .filter((field) => activeJudge?.scores?.[field.id] !== undefined)
          .map((field) => [field.id, String(activeJudge.scores[field.id])]));
        const reasons = activeJudge?.zeroReasons || {};
        const judgeTotal = judgeFields.reduce((sum, field) => (
          sum + (Number(values[field.id]) || 0) * (Number(field.weight) || 0)
        ), 0);
        return <section className="participant-ranking-category hud-card" key={category.id}>
          <button type="button" onClick={() => setExpanded((current) => ({ ...current, [category.id]: !isOpen }))} aria-expanded={isOpen}>
            <span className="participant-ranking-icon"><Trophy size={15} /></span><span><strong>{category.name}</strong><small>{categoryJudges.length} juri · {criteria.length} materi</small></span><strong className="participant-ranking-total">{number(total)}</strong><ChevronDown size={16} />
          </button>
          {isOpen && <div className="participant-ranking-details">
            <div className="participant-ranking-overall"><span>{registration.teamName || registration.participantName}</span><strong>{number(total)} poin</strong></div>
            {categoryJudges.length > 1 && <div className="juri-score-judge-tabs" role="tablist" aria-label={`Pilih juri untuk ${category.name}`}>
              {categoryJudges.map((judge) => {
                const judgeId = judge.judgeId || judge.id || judge.label;
                const label = judge.label || judge.name || "Juri";
                const assignedFields = filterCriteriaForJudge(fields, judge, categories);
                const assignedCount = assignedFields.length;
                const filledCount = assignedFields.filter((field) => judge.scores?.[field.id] !== undefined).length;
                return <button
                  type="button"
                  role="tab"
                  aria-selected={judgeId === activeJudgeIdentity}
                  className={judgeId === activeJudgeIdentity ? "is-active" : ""}
                  key={judgeId}
                  onClick={() => setSelectedJudgeByCategory((current) => ({ ...current, [category.id]: judgeId }))}
                ><strong>{label}</strong><small>{assignedCount} item tugas · {filledCount}/{assignedCount || fields.length} terisi</small></button>;
              })}
            </div>}
            {activeJudge && <div className="participant-judge-form">
              <div className="participant-ranking-overall">
                <span>Form juri · {activeJudge.label || activeJudge.name || "Juri"}</span>
                <strong>{number(judgeTotal)} poin</strong>
              </div>
              {judgeFields.length
                ? <JuriScoreTable
                  categories={[{ ...(tableCategory || { id: category.id, name: category.name }), fields: judgeFields }]}
                  scoreColumnCount={assessment.scoreColumnCount || 1}
                  scoreColumnLabels={assessment.scoreColumnLabels || []}
                  values={values}
                  reasons={reasons}
                  readOnly
                  showSubtotals
                  subtotalLabel={categoryJudges.length > 1
                    ? `Subtotal ${category.name} · ${activeJudge.label || activeJudge.name || "Juri"}`
                    : undefined}
                  cardLayout={cardLayout}
                  forceDesktopTable
                />
                : <p className="participant-empty">Belum ada materi penilaian untuk unsur ini.</p>}
            </div>}
            {!categoryJudges.length && criteria.map((criterion) => <div className="participant-ranking-criterion" key={criterion.criterionId}>
              <span>{criterion.name}</span><strong>{number(criterion.total)}</strong>
            </div>)}
          </div>}
        </section>;
      })}
      {!categories.length && <div className="participant-panel participant-empty">Format penilaian event ini belum tersedia.</div>}
    </div>
    <section className="participant-voice-notes hud-card" aria-labelledby="participant-voice-notes-title">
      <header><span><Mic size={17} /></span><div><h2 id="participant-voice-notes-title">Koreksian Voice Note Dewan Juri</h2><p>Rekaman dikelompokkan berdasarkan juri dan tersedia selama 7 hari.</p></div></header>
      {voiceNotesError && <p className="participant-voice-notes-error" role="status">{voiceNotesError}</p>}
      {voiceNotesByJudge.length
        ? voiceNotesByJudge.map((group, index) => <section className="participant-voice-note-judge" key={group.notes[0]?.judgeId || group.name || index}>
          <h3>{group.name || 'Dewan Juri'}</h3>
          {group.notes.map((voiceNote) => {
            const expiresAt = new Date(voiceNote.expiresAt);
            const daysLeft = Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / 86400000));
            const audioUrl = `/api/participant/voice-notes/${encodeURIComponent(voiceNote.id)}/audio`;
            const expired = expiredVoiceNotes[voiceNote.id] || expiresAt.getTime() <= Date.now();
            return <article className="participant-voice-note-item" key={voiceNote.id}>
              <div><strong>{voiceNote.categoryLabel || voiceNote.judgeLabel || 'Koreksian penilaian'}</strong>
                <span>Direkam {new Date(voiceNote.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                <small>{daysLeft > 0 ? `Dihapus otomatis dalam ${daysLeft} hari` : 'Akan dihapus otomatis dalam waktu dekat'}</small>
              </div>
              {expired
                ? <p className="participant-voice-note-expired">Audio tidak tersedia. Voice note dihapus otomatis setelah 7 hari.</p>
                : <audio controls preload="none" src={audioUrl} onError={() => setExpiredVoiceNotes((current) => ({ ...current, [voiceNote.id]: true }))}>Browser tidak mendukung pemutar audio.</audio>}
              {!expired && <a className="participant-outline-button" href={`${audioUrl}?download=1`}><Download size={15} />Download</a>}
            </article>;
          })}
        </section>)
        : <p className="participant-voice-notes-empty">Belum ada voice note koreksian. Rekaman yang kedaluwarsa akan terhapus otomatis setelah 7 hari dan tidak lagi ditampilkan.</p>}
      <small className="participant-voice-notes-retention">Rekaman yang melewati masa aktif dihapus dari server; unduh jika ingin menyimpannya.</small>
    </section>
  </section>;
}
