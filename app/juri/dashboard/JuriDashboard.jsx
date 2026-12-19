'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarDays, CheckCircle2, Clock3, GraduationCap, MapPin, RefreshCw,
  Send, Trophy, Users,
} from 'lucide-react';
import DashboardWelcomeBanner from '../../../src/components/DashboardWelcomeBanner.jsx';
import { formatSchoolTeamName } from '../../../src/utils/ranking-awards.js';
import { formatEventCompetitionDates } from '../../../src/utils/eventDates.js';
import {
  getJuriScoreDraftKey,
  getJuriScoreDraftContext,
  getJuriScoreSubmissionKey,
  LEGACY_JURI_SCORE_DRAFT_PREFIX,
  JURI_SCORE_DRAFT_PREFIX,
  hasLegacyJuriScoreDraft,
  shouldKeepLegacyJuriDraft,
  shouldReplaceJuriDraft,
} from '../score-drafts.js';

export default function JuriDashboard({ judgeName, judgeImage, events }) {
  const router = useRouter();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [drafts, setDrafts] = useState({});
  const [recentlyScored, setRecentlyScored] = useState(() => new Set());
  const [sendingDraft, setSendingDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [isOnline, setIsOnline] = useState(true);

  function readDrafts() {
    const loadedDrafts = {};
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key?.startsWith(JURI_SCORE_DRAFT_PREFIX)
        && !key?.startsWith(LEGACY_JURI_SCORE_DRAFT_PREFIX)) continue;
      try {
        const draft = JSON.parse(window.localStorage.getItem(key));
        if (draft?.eventId && draft?.participantId && Array.isArray(draft.scores)) {
          const event = events.find((item) => item.id === draft.eventId);
          const regularParticipant = event?.participants.find((participant) => (
            participant.id === draft.participantId
            && event.tiers.find((tier) => tier.id === participant.phaseTierId)?.system !== 'GRAND_FINAL'
          ));
          const draftContext = getJuriScoreDraftContext(
            key,
            draft,
            regularParticipant?.phaseTierId || 'default'
          );
          if (!draftContext) continue;
          const { tierId, hasExplicitTierId } = draftContext;
          if (!hasExplicitTierId && !shouldKeepLegacyJuriDraft(
            window.localStorage,
            draft.eventId,
            draft.participantId,
            tierId
          )) continue;
          const draftKey = getJuriScoreDraftKey(draft.eventId, draft.participantId, tierId);
          const existingDraft = loadedDrafts[draftKey];
          const candidateDraft = {
            ...draft,
            tierId,
            hasExplicitTierId,
            isLegacyKey: draftContext.isLegacyKey,
            ...(draftContext.isLegacyKey ? { legacyKey: key } : {}),
          };
          if (shouldReplaceJuriDraft(existingDraft, candidateDraft)) {
            loadedDrafts[draftKey] = candidateDraft;
          }
        }
      } catch (error) {
        console.error('Draft penilaian tersimpan tidak dapat dibaca.', error);
      }
    }
    setDrafts(loadedDrafts);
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
        if (hasLegacyJuriScoreDraft(window.localStorage, event.id, participant.id)) {
          window.localStorage.setItem(getJuriScoreSubmissionKey(event.id, participant.id, tierId), new Date().toISOString());
        }
      } catch (storageError) {
        console.error('Status submission tersimpan, tetapi draft lokal lama tidak dapat ditandai.', storageError);
      }
      window.localStorage.removeItem(getJuriScoreDraftKey(event.id, participant.id, tierId));
      if (draft.legacyKey) window.localStorage.removeItem(draft.legacyKey);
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
    <DashboardWelcomeBanner
      variant="blue"
      className="hud-card juri-welcome-banner"
      name={judgeName}
      role="Dewan Juri"
      image={judgeImage}
      message="Pilih event yang ditugaskan untuk melihat peserta dan mulai mengisi penilaian."
    />

    <div className="juri-overview">
      <article className="hud-card"><span><Trophy size={18} /></span><div><small>Event Ditugaskan</small><strong className="font-mono tabular-nums">{events.length}</strong></div></article>
      <article className="hud-card"><span><Users size={18} /></span><div><small>Total Peserta</small><strong className="font-mono tabular-nums">{participantCount}</strong></div></article>
      <article className="hud-card"><span><CheckCircle2 size={18} /></span><div><small>Sudah Dinilai</small><strong className="font-mono tabular-nums">{scoredCount} / {participantCount}</strong></div></article>
      <article className="hud-card"><span><Clock3 size={18} /></span><div><small>Belum Dinilai</small><strong className="font-mono tabular-nums">{Math.max(0, participantCount - scoredCount)}</strong></div></article>
    </div>

    <section id="penugasan" className="juri-dashboard-section" aria-labelledby="juri-events-title">
      <div className="juri-dashboard-section-heading">
        <div><span className="participant-eyebrow">PENUGASAN</span><h2 id="juri-events-title">Pilih Event untuk Dinilai</h2></div>
        <span>{events.length} event</span>
      </div>
      {events.length ? <div className="juri-event-cards">
        {events.map((event) => {
          const scored = event.participants.filter((participant) => (
            participant.scored || recentlyScored.has(`${event.id}:${participant.id}:${participant.phaseTierId || participant.tierId || 'default'}`)
          )).length;
          const isSelected = selectedEventId === event.id;
          return <article className={`juri-event-card hud-card${isSelected ? ' is-selected' : ''}`} key={event.id}>
            <span className="juri-event-card-icon"><Trophy size={20} /></span>
            <div className="juri-event-card-copy">
              <strong>{event.name}</strong>
              <span><MapPin size={14} />{event.institution || 'Penyelenggara'}</span>
              <span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span>
              {event.assignedCategories?.length > 0 && <span className="juri-assigned-categories">Materi: {event.assignedCategories.join(', ')}</span>}
            </div>
            <div className="juri-event-card-footer">
              <span>{scored}/{event.participants.length} peserta dinilai</span>
              <button type="button" onClick={() => setSelectedEventId(isSelected ? '' : event.id)}>
                {isSelected ? 'Tutup Peserta' : 'Lihat Peserta'}
              </button>
            </div>
          </article>;
        })}
      </div> : <div className="participant-empty"><p>Belum ada event aktif yang ditugaskan kepada Anda.</p></div>}
    </section>

    {selectedEvent && <section className="juri-participant-section" aria-labelledby="juri-participants-title">
      <div className="juri-dashboard-section-heading">
        <div><span className="participant-eyebrow">DAFTAR PESERTA</span><h2 id="juri-participants-title">{selectedEvent.name}</h2></div>
        <span>{selectedEvent.participants.length} peserta</span>
      </div>
      <div className="juri-participant-list">
        {selectedEvent.participants.map((participant) => {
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
                ? <button className="juri-input-score" type="button" disabled={busy || !isOnline} onClick={() => sendDraft(selectedEvent, participant, draft)}>
                  {busy ? <RefreshCw size={15} className="juri-saving-icon" /> : <Send size={15} />}
                  {busy ? 'Mengirim...' : 'Kirim Ulang'}
                </button>
                : <button className="juri-input-score" type="button" disabled={!participant.scoringReady} onClick={() => openScoring(selectedEvent, participant)}>
                  <GraduationCap size={15} />{scored ? 'Ubah Nilai' : 'Input Nilai'}
                </button>}
            </div>
          </article>;
        })}
        {!selectedEvent.participants.length && <div className="participant-empty"><p>Belum ada peserta atau pleton pada event ini.</p></div>}
      </div>
      {notice && <div className={notice.includes('gagal') || notice.includes('tidak dapat') ? 'participant-alert' : 'participant-success'} role="status">{notice}</div>}
    </section>}
  </section>;
}
