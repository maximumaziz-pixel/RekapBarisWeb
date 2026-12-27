'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CalendarDays, CheckCircle2, Clock3, ClipboardList, GraduationCap, LoaderCircle, MapPin, RefreshCw, Send, UsersRound, Wifi, WifiOff } from 'lucide-react';
import IconButton from '../../src/components/IconButton.jsx';
import { formatEventCompetitionDates } from '../../src/utils/eventDates.js';
import { formatSchoolTeamName } from '../../src/utils/ranking-awards.js';
import { getJuriAssignmentTierId } from './assignment-utils.js';
import useJuriAssignments from './useJuriAssignments.js';

function AssignmentStatus({ isOnline, loadingDrafts, draftCount }) {
  return <div className="juri-assessment-status">
    <span className={`juri-connection-status${isOnline ? ' is-online' : ' is-offline'}`} role="status">
      {isOnline ? <Wifi size={15} aria-hidden="true" /> : <WifiOff size={15} aria-hidden="true" />}
      {isOnline ? 'Online' : 'Offline'}
    </span>
    <span>{loadingDrafts ? 'Memuat draft lokal...' : `${draftCount} draft lokal`}</span>
  </div>;
}

function ParticipantLogo({ url, name }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return <span className="juri-participant-logo juri-participant-logo-fallback">
      {(name || 'P').trim().slice(0, 1).toLocaleUpperCase('id-ID')}
    </span>;
  }
  return <img
    className="juri-participant-logo"
    src={url}
    alt=""
    decoding="async"
    loading="lazy"
    onError={() => setFailed(true)}
  />;
}

export function JuriAssessmentSelectionPage({ events, error, selectedEventId = '' }) {
  const { isOnline, loadingDrafts, progress } = useJuriAssignments(events);
  const selectedEvent = events.find((event) => event.id === selectedEventId);
  const selectedProgress = progress.perEvent.find(({ event }) => event.id === selectedEvent?.id);

  return <section className="participant-page juri-dashboard juri-assessment-page">
    <header className="juri-assessment-heading">
      <div>
        <p className="juri-assessment-step">Langkah 1{selectedEvent ? ' selesai' : ''} · Langkah 2</p>
        <h1>{selectedEvent ? 'Pilih tingkatan' : 'Pilih event penilaian'}</h1>
      </div>
      <AssignmentStatus isOnline={isOnline} loadingDrafts={loadingDrafts} draftCount={progress.draftCount} />
    </header>
    {error && <p className="participant-alert" role="alert">{error}</p>}
    {!error && selectedEventId && !selectedEvent && <p className="participant-alert" role="status">Event yang dipilih tidak ditemukan atau tidak lagi ditugaskan kepada Anda.</p>}
    {!selectedEvent && events.length > 0 && <div className="juri-selection-grid" aria-label="Event yang ditugaskan">
      {progress.perEvent.map(({ event, scored, total, remaining }) => <Link
        className="juri-selection-card"
        href={`/juri/penilaian?eventId=${encodeURIComponent(event.id)}`}
        key={event.id}
      >
        <span className="juri-selection-card-step"><CalendarDays size={15} />Langkah 1 · Event</span>
        <strong>{event.name}</strong>
        <span><MapPin size={14} />{event.institution || 'Penyelenggara'} · {formatEventCompetitionDates(event)}</span>
        <span><ClipboardList size={14} />{(event.assignedCategories || []).join(', ') || 'Materi belum tersedia'}</span>
        <span className="juri-selection-card-progress">{scored}/{total} peserta dinilai · {remaining} tersisa</span>
      </Link>)}
    </div>}
    {selectedEvent && <div className="juri-tier-selection">
      <Link href="/juri/penilaian" className="juri-compact-back"><ArrowLeft size={15} />Pilih event lain</Link>
      <div className="juri-selected-event-summary">
        <span>EVENT TERPILIH</span><strong>{selectedEvent.name}</strong>
        <small>{selectedEvent.institution || 'Penyelenggara'}</small>
      </div>
      <div className="juri-tier-selection-grid">
        {(selectedEvent.tiers || []).map((tier) => {
          const count = selectedProgress?.participants.filter(({ participant }) => participant.phaseTierId === tier.id).length || 0;
          return <Link
            href={`/juri/penilaian/peserta?eventId=${encodeURIComponent(selectedEvent.id)}&tierId=${encodeURIComponent(tier.id)}`}
            className="juri-tier-selection-card"
            key={tier.id}
          >
            <span>Langkah 2 · Tingkatan</span>
            <strong>{tier.name}</strong>
            <small>{count} peserta · {tier.system === 'GRAND_FINAL' ? 'Grand Final' : 'Penilaian'}</small>
            <span className="juri-tier-selection-action"><UsersRound size={15} />Pilih peserta</span>
          </Link>;
        })}
      </div>
      {!(selectedEvent.tiers || []).length && <div className="participant-empty"><p>Belum ada tingkatan penilaian pada event ini.</p></div>}
    </div>}
    {!error && !events.length && <div className="participant-empty"><p>Belum ada event aktif yang ditugaskan kepada Anda.</p></div>}
  </section>;
}

export function JuriParticipantsPage({ events, error, selectedEventId = '', selectedTierId = '' }) {
  const router = useRouter();
  const [filter, setFilter] = useState('all');
  const {
    drafts, isOnline, loadingDrafts, notice, progress, sendDraft, sendingDraft,
  } = useJuriAssignments(events);
  const selectedEvent = events.find((event) => event.id === selectedEventId);
  const effectiveEventId = selectedEvent?.id || '';
  const selectedTier = selectedEvent?.tiers?.find((tier) => tier.id === selectedTierId);
  const assignments = progress.perEvent
    .filter(({ event }) => !effectiveEventId || event.id === effectiveEventId)
    .flatMap(({ event, participants }) => participants
      .filter(({ participant }) => !selectedTierId || participant.phaseTierId === selectedTierId)
      .map((assignment) => ({ ...assignment, event })));
  const counts = {
    all: assignments.length,
    unscored: assignments.filter(({ scored }) => !scored).length,
    draft: assignments.filter(({ hasDraft }) => hasDraft).length,
    submitted: assignments.filter(({ scored }) => scored).length,
  };
  const visibleAssignments = assignments.filter(({ scored, hasDraft }) => (
    filter === 'all'
    || (filter === 'unscored' && !scored)
    || (filter === 'draft' && hasDraft)
    || (filter === 'submitted' && scored)
  ));

  const changeEvent = (eventId) => {
    const query = eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
    router.push(`/juri/penilaian/peserta${query}`);
  };
  const changeTier = (tierId) => {
    const query = new URLSearchParams();
    if (selectedEvent) query.set('eventId', selectedEvent.id);
    if (tierId) query.set('tierId', tierId);
    router.push(`/juri/penilaian/peserta${query.size ? `?${query}` : ''}`);
  };

  return <section className="participant-page juri-dashboard juri-assessment-page">
    <header className="juri-assessment-heading">
      <div>
        <Link href={selectedEvent ? `/juri/penilaian?eventId=${encodeURIComponent(selectedEvent.id)}` : '/juri/penilaian'} className="juri-compact-back"><ArrowLeft size={15} />Kembali</Link>
        <h1>{selectedTier ? `Peserta · ${selectedTier.name}` : 'Daftar Peserta'}</h1>
      </div>
      <AssignmentStatus isOnline={isOnline} loadingDrafts={loadingDrafts} draftCount={progress.draftCount} />
    </header>
    {error && <p className="participant-alert" role="alert">{error}</p>}
    {!error && events.length > 1 && <label className="juri-assessment-event-filter">
      <span>Event</span>
      <select value={selectedEvent ? selectedEvent.id : ''} onChange={(event) => changeEvent(event.target.value)}>
        <option value="">Semua Event</option>
        {events.map((event) => <option value={event.id} key={event.id}>{event.name}</option>)}
      </select>
    </label>}
    {!error && selectedEvent && <label className="juri-assessment-tier-filter">
      <span>Tingkatan</span>
      <select value={selectedTier ? selectedTier.id : ''} onChange={(event) => changeTier(event.target.value)}>
        <option value="">Semua tingkatan</option>
        {(selectedEvent.tiers || []).map((tier) => <option value={tier.id} key={tier.id}>{tier.name}</option>)}
      </select>
    </label>}
    {!error && selectedEventId && !selectedEvent && <p className="participant-alert" role="status">Event yang dipilih tidak ditemukan atau tidak lagi ditugaskan kepada Anda.</p>}
    {!error && selectedTierId && !selectedTier && <p className="participant-alert" role="status">Tingkatan yang dipilih tidak ditemukan pada event ini.</p>}
    <div className="member-dashboard-tabs admin-menu-tabs juri-participant-filters" role="tablist" aria-label="Filter status peserta">
      {[
        ['all', 'Semua'],
        ['unscored', 'Belum Dinilai'],
        ['draft', 'Draft'],
        ['submitted', 'Terkirim'],
      ].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={filter === id} className={filter === id ? 'is-active' : ''} onClick={() => setFilter(id)}>
        {label}<span className="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] dark:bg-white/10">{counts[id]}</span>
      </button>)}
    </div>
    <div className="juri-participant-list">
      {visibleAssignments.length > 0 && <div className="juri-participant-list-heading" aria-hidden="true">
        <span>Nomor Tampil</span>
        <span className="juri-participant-avatar-heading">Avatar</span>
        <span>Identitas Tim</span>
        <span>Status Penilaian</span>
        <span>Aksi</span>
      </div>}
      {visibleAssignments.map(({ event, participant, key, scored, hasDraft }) => {
        const tierId = getJuriAssignmentTierId(participant);
        const draft = drafts[key];
        const busy = sendingDraft === key;
        const href = `/juri/scoring/${encodeURIComponent(event.id)}/${encodeURIComponent(participant.id)}?tierId=${encodeURIComponent(tierId)}`;
        return <article className="juri-participant-row" key={key}>
          <span className="juri-participant-number font-mono tabular-nums">{participant.number}</span>
          <ParticipantLogo url={participant.profilePhotoUrl} name={participant.schoolOrigin || participant.teamName} />
          <div className="juri-participant-info">
            <strong>{formatSchoolTeamName({ teamName: participant.teamName, schoolName: participant.schoolOrigin })}</strong>
            <small>{participant.tierName}{selectedEvent ? '' : ` · ${event.name}`}</small>
            {!participant.scoringReady && participant.scoringReadinessIssue
              && <small className="juri-scoring-readiness-issue" role="status">{participant.scoringReadinessIssue}</small>}
          </div>
          <div className="juri-participant-score">
            <span className={`juri-score-status ${scored ? 'is-scored' : 'is-unscored'}`}>
              {scored ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}
              {scored ? 'Sudah Dinilai' : 'Belum Dinilai'}
            </span>
            {typeof participant.savedScoreCount === 'number' && <small>Jumlah nilai tersimpan: <strong className="font-mono tabular-nums">{participant.savedScoreCount}</strong></small>}
          </div>
          <div className="juri-participant-actions">
            {hasDraft && <span className="juri-draft-status"><RefreshCw size={13} />Draft belum terkirim</span>}
            {draft
              ? <IconButton
                icon={busy ? LoaderCircle : Send}
                label={busy
                  ? `Mengirim draft nilai ${formatSchoolTeamName({ teamName: participant.teamName, schoolName: participant.schoolOrigin })}`
                  : `Kirim ulang draft nilai ${formatSchoolTeamName({ teamName: participant.teamName, schoolName: participant.schoolOrigin })}`}
                variant="approve"
                className={`juri-draft-resend-button${busy ? ' is-loading' : ''}`}
                type="button"
                disabled={busy || !isOnline}
                onClick={() => sendDraft(event, participant, draft)}
              />
              : <Link className={`juri-assessment-link is-primary${participant.scoringReady ? '' : ' is-disabled'}`} aria-disabled={!participant.scoringReady} href={href} onClick={(clickEvent) => { if (!participant.scoringReady) clickEvent.preventDefault(); }}>
                <GraduationCap size={15} />{scored ? 'Ubah Nilai' : 'Input Nilai'}
              </Link>}
          </div>
        </article>;
      })}
      {!error && !assignments.length && <div className="participant-empty"><p>Belum ada peserta atau pleton yang ditugaskan kepada Anda.</p></div>}
      {!error && assignments.length > 0 && !visibleAssignments.length && <div className="participant-empty"><p>Tidak ada peserta pada filter status ini.</p></div>}
    </div>
    {notice && <div className={notice.includes('gagal') || notice.includes('tidak dapat') ? 'participant-alert' : 'participant-success'} role="status">{notice}</div>}
  </section>;
}
