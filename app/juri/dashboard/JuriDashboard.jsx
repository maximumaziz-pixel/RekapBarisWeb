'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarDays, CheckCircle2, ClipboardList, Clock3, GraduationCap, MapPin, RefreshCw,
  Send, Trophy, Users,
} from 'lucide-react';
import ActionButton from '../../../src/components/ActionButton.jsx';
import EventRowCard from '../../../src/components/EventRowCard.jsx';
import { formatSchoolTeamName } from '../../../src/utils/ranking-awards.js';
import { formatEventCompetitionDates } from '../../../src/utils/eventDates.js';
import {
  markJuriScoreSubmitted,
  readJuriScoreDrafts,
  removeJuriScoreDraft,
} from '../score-drafts.js';

export default function JuriDashboard({ events }) {
  const router = useRouter();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [drafts, setDrafts] = useState({});
  const [recentlyScored, setRecentlyScored] = useState(() => new Set());
  const [sendingDraft, setSendingDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [isOnline, setIsOnline] = useState(true);
  const [participantFilter, setParticipantFilter] = useState('all');

  function readDrafts() {
    setDrafts(readJuriScoreDrafts(window.localStorage, events));
  }

  useEffect(() => {
    readDrafts();
    setIsOnline(window.navigator.onLine);
    window.addEventListener('storage', readDrafts);
    window.addEventListener('juri-draft-updated', readDrafts);
    const updateNetworkStatus = () => setIsOnline(window.navigator.onLine);
    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', updateNetworkStatus);
    const markSubmitted = (event) => {
      const { eventId, participantId, tierId } = event.detail || {};
      if (!eventId || !participantId) return;
      setRecentlyScored((current) => new Set(current).add(`${eventId}:${participantId}:${tierId || 'default'}`));
    };
    window.addEventListener('juri-score-submitted', markSubmitted);
    return () => {
      window.removeEventListener('storage', readDrafts);
      window.removeEventListener('juri-draft-updated', readDrafts);
      window.removeEventListener('online', updateNetworkStatus);
      window.removeEventListener('offline', updateNetworkStatus);
      window.removeEventListener('juri-score-submitted', markSubmitted);
    };
  }, []);

  const selectedEvent = events.find((event) => event.id === selectedEventId);
  const participantCount = events.reduce((total, event) => total + event.participants.length, 0);
  const scoredCount = events.reduce((total, event) => total + event.participants.filter((participant) => (
    participant.scored || recentlyScored.has(`${event.id}:${participant.id}:${participant.phaseTierId || participant.tierId || 'default'}`)
  )).length, 0);
  const participantsWithStatus = (selectedEvent?.participants || []).map((participant) => {
    const tierId = participant.phaseTierId || participant.tierId || 'default';
    const draftKey = `${selectedEvent.id}:${participant.id}:${tierId}`;
    return {
      participant,
      scored: participant.scored || recentlyScored.has(draftKey),
      hasDraft: Boolean(drafts[draftKey]),
    };
  });
  const participantFilterCounts = {
    all: participantsWithStatus.length,
    unscored: participantsWithStatus.filter(({ scored }) => !scored).length,
    draft: participantsWithStatus.filter(({ hasDraft }) => hasDraft).length,
    submitted: participantsWithStatus.filter(({ scored }) => scored).length,
  };
  const visibleParticipants = participantsWithStatus
    .filter(({ scored, hasDraft }) => participantFilter === 'all'
      || (participantFilter === 'unscored' && !scored)
      || (participantFilter === 'draft' && hasDraft)
      || (participantFilter === 'submitted' && scored))
    .map(({ participant }) => participant);

  async function openScoring(event, participant) {
    const tierId = participant.phaseTierId || participant.tierId || 'default';
    router.push(`/juri/scoring/${encodeURIComponent(event.id)}/${encodeURIComponent(participant.id)}?tierId=${encodeURIComponent(tierId)}`);
  }

  async function sendDraft(event, participant, draft) {
    const tierId = draft.tierId || participant.phaseTierId || participant.tierId || 'default';
    const key = `${event.id}:${participant.id}:${tierId}`;
    setSendingDraft(key);
    setNotice('');
    try {
      const response = await fetch('/api/juri/score', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: event.id,
          participantId: participant.id,
          tierId,
          scores: draft.scores,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Draft penilaian tidak dapat dikirim.');
      try {
        markJuriScoreSubmitted(window.localStorage, event.id, participant.id, tierId);
      } catch (storageError) {
        console.error('Status submission tersimpan, tetapi draft lokal lama tidak dapat ditandai.', storageError);
      }
      removeJuriScoreDraft(window.localStorage, event.id, participant.id, tierId, draft.legacyKey);
      setRecentlyScored((current) => new Set(current).add(key));
      readDrafts();
      setNotice(result.message || 'Draft berhasil dikirim ke server.');
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Draft penilaian tidak dapat dikirim.');
    } finally {
      setSendingDraft('');
    }
  }

  return <section className="participant-page juri-dashboard">
    <div className="juri-overview">
      <article className="hud-card"><span><Trophy size={18} /></span><div><small>Event Ditugaskan</small><strong className="font-mono tabular-nums">{events.length}</strong></div></article>
      <article className="hud-card"><span><Users size={18} /></span><div><small>Total Peserta</small><strong className="font-mono tabular-nums">{participantCount}</strong></div></article>
      <article className="hud-card"><span><CheckCircle2 size={18} /></span><div><small>Sudah Dinilai</small><strong className="font-mono tabular-nums">{scoredCount} / {participantCount}</strong></div></article>
      <article className="hud-card"><span><Clock3 size={18} /></span><div><small>Belum Dinilai</small><strong className="font-mono tabular-nums">{Math.max(0, participantCount - scoredCount)}</strong></div></article>
    </div>

    <section id="penugasan" className="juri-dashboard-section" aria-labelledby="juri-events-title">
      <div className="juri-dashboard-section-heading flex flex-wrap items-center justify-between gap-3 mb-5">
        <div><span className="participant-eyebrow">PENUGASAN</span><h2 id="juri-events-title">Pilih Event untuk Dinilai</h2></div>
        <span>{events.length} event</span>
      </div>
      {events.length ? <div className="event-row-list">
        {events.map((event) => {
          const scored = event.participants.filter((participant) => (
            participant.scored || recentlyScored.has(`${event.id}:${participant.id}:${participant.phaseTierId || participant.tierId || 'default'}`)
          )).length;
          const isSelected = selectedEventId === event.id;
          return <EventRowCard
            key={event.id}
            className={`juri-event-card${isSelected ? ' is-selected' : ''}`}
            status="Event ditugaskan"
            statusTone="active"
            title={event.name}
            metadata={[
              <><MapPin size={14} />{event.institution || 'Penyelenggara'}</>,
              <><CalendarDays size={14} />{formatEventCompetitionDates(event)}</>,
              <><ClipboardList size={14} /><span className="juri-event-assigned-categories">
                {(event.assignedCategories || []).length
                  ? event.assignedCategories.map((label) => <span className="juri-event-assigned-category" key={label}>{label}</span>)
                  : <span>Materi belum tersedia</span>}
              </span></>,
            ]}
            metrics={[{ label: 'peserta dinilai', value: `${scored}/${event.participants.length}` }]}
            actions={<ActionButton variant="secondary" size="md" className="event-row-cta" type="button" onClick={() => { setSelectedEventId(isSelected ? '' : event.id); setParticipantFilter('all'); }}>
              {isSelected ? 'Tutup Peserta' : 'Lihat Peserta'}
            </ActionButton>}
          />;
        })}
      </div> : <div className="participant-empty"><p>Belum ada event aktif yang ditugaskan kepada Anda.</p></div>}
    </section>

    {selectedEvent && <section className="juri-participant-section" aria-labelledby="juri-participants-title">
      <div className="juri-dashboard-section-heading flex flex-wrap items-center justify-between gap-3 mb-5">
        <div><span className="participant-eyebrow">DAFTAR PESERTA</span><h2 id="juri-participants-title">{selectedEvent.name}</h2></div>
        <span>{visibleParticipants.length} dari {selectedEvent.participants.length} peserta</span>
      </div>
      <div className="member-dashboard-tabs admin-menu-tabs" role="tablist" aria-label="Filter status peserta">
        {[
          ['all', 'Semua'],
          ['unscored', 'Belum Dinilai'],
          ['draft', 'Draft'],
          ['submitted', 'Terkirim'],
        ].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={participantFilter === id} className={participantFilter === id ? 'is-active' : ''} onClick={() => setParticipantFilter(id)}>
          {label}<span className="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] dark:bg-white/10">{participantFilterCounts[id]}</span>
        </button>)}
      </div>
      <div className="juri-participant-list">
        {visibleParticipants.map((participant) => {
          const tierId = participant.phaseTierId || participant.tierId || 'default';
          const draftKey = `${selectedEvent.id}:${participant.id}:${tierId}`;
          const draft = drafts[draftKey];
          const busy = sendingDraft === draftKey;
          const scored = participant.scored || recentlyScored.has(draftKey);
          return <article className="juri-participant-row" key={`${participant.id}:${tierId}`}>
            <span className="juri-participant-number font-mono tabular-nums">{participant.number}</span>
            {participant.logoUrl
              ? <img className="juri-participant-logo" src={participant.logoUrl} alt="" decoding="async" loading="lazy" />
              : <span className="juri-participant-logo juri-participant-logo-fallback">{(participant.teamName || 'P').slice(0, 1).toLocaleUpperCase('id-ID')}</span>}
            <div className="juri-participant-info">
              <button
                className="juri-participant-name-link"
                type="button"
                disabled={!participant.scoringReady}
                onClick={() => openScoring(selectedEvent, participant)}
              >{formatSchoolTeamName({ teamName: participant.teamName, institution: participant.schoolOrigin }) || 'Nama sekolah/tim belum tersedia'}</button>
              <small>{participant.tierName}</small>
              {!participant.scoringReady && participant.scoringReadinessIssue
                && <small className="juri-scoring-readiness-issue" role="status">{participant.scoringReadinessIssue}</small>}
            </div>
            <div className="juri-participant-score">
              <span className={`juri-score-status ${scored ? 'is-scored' : 'is-unscored'}`}>
                {scored ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}
                {scored ? 'Sudah Dinilai' : 'Belum Dinilai'}
              </span>
              <small>Jumlah nilai tersimpan: <strong className="font-mono tabular-nums">{participant.totalScore}</strong></small>
            </div>
            <div className="juri-participant-actions">
              {draft && <span className="juri-draft-status"><RefreshCw size={13} />Draft belum terkirim</span>}
              {draft
                ? <ActionButton variant="accent" size="md" className="juri-input-score !h-12 !min-h-12 !rounded-full !px-4" type="button" disabled={busy || !isOnline} loading={busy} onClick={() => sendDraft(selectedEvent, participant, draft)}>
                  <Send size={15} />
                  {busy ? 'Mengirim...' : 'Kirim Ulang'}
                </ActionButton>
                : <ActionButton variant="primary" size="md" className="juri-input-score !h-12 !min-h-12 !rounded-full !px-4" type="button" disabled={!participant.scoringReady} onClick={() => openScoring(selectedEvent, participant)}>
                  <GraduationCap size={15} />{scored ? 'Ubah Nilai' : 'Input Nilai'}
                </ActionButton>}
            </div>
          </article>;
        })}
        {!selectedEvent.participants.length
          ? <div className="participant-empty"><p>Belum ada peserta atau pleton pada event ini.</p></div>
          : !visibleParticipants.length && <div className="participant-empty"><p>Tidak ada peserta pada filter status ini.</p></div>}
      </div>
      {notice && <div className={notice.includes('gagal') || notice.includes('tidak dapat') ? 'participant-alert' : 'participant-success'} role="status">{notice}</div>}
    </section>}
  </section>;
}
