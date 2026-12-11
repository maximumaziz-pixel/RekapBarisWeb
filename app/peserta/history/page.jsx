'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CalendarDays, ChevronDown, MapPin, Trophy, Users } from 'lucide-react';
import AssessmentHistory from '../assessment-history/[eventSlug]/[registrationId]/AssessmentHistory.jsx';
import { formatEventCompetitionDates } from '../../../src/utils/eventDates.js';

const statusNames = { PENDING: 'Menunggu verifikasi', APPROVED: 'Terdaftar', REJECTED: 'Ditolak' };

function historyHref(registration) {
  const params = new URLSearchParams({
    eventId: registration.event.id,
    tierId: registration.scoringTierId || '',
    registrationId: registration.id,
  });
  return `/peserta/history?${params.toString()}`;
}

function groupRegistrations(registrations) {
  const groups = new Map();
  for (const registration of registrations) {
    const eventId = registration.event?.id || registration.event?.name || 'event';
    if (!groups.has(eventId)) {
      groups.set(eventId, {
        id: eventId,
        name: registration.event?.name || 'Event',
        posterUrl: registration.event?.posterUrl,
        startsAt: registration.event?.startsAt,
        competitionDateRange: registration.event?.competitionDateRange,
        tiers: registration.event?.tiers || [],
        location: registration.event?.location,
        tiers: new Map(),
      });
    }
    const event = groups.get(eventId);
    const tierId = registration.scoringTierId || `name:${registration.scoringTierName || 'unknown'}`;
    if (!event.tiers.has(tierId)) {
      event.tiers.set(tierId, {
        id: tierId,
        name: registration.scoringTierName || 'Tingkat belum ditentukan',
        teams: [],
      });
    }
    event.tiers.get(tierId).teams.push(registration);
  }
  return [...groups.values()];
}

export default function ParticipantHistoryPage() {
  const [registrations, setRegistrations] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState({});
  const [selection, setSelection] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const eventId = params.get('eventId');
    if (eventId) {
      setSelection({
        eventId,
        tierId: params.get('tierId') || '',
        registrationId: params.get('registrationId') || '',
      });
    }

    let active = true;
    fetch('/api/participant/registrations', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Riwayat nilai tidak dapat dimuat.');
        if (active) setRegistrations(result.registrations || []);
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const events = useMemo(() => groupRegistrations(registrations), [registrations]);
  const selectedEvent = events.find((event) => event.id === selection?.eventId);
  const tiers = selectedEvent ? [...selectedEvent.tiers.values()] : [];
  const selectedTier = tiers.find((tier) => tier.id === selection?.tierId) || tiers[0];
  const teams = selectedTier?.teams || [];
  const selectedRegistration = selection?.registrationId
    ? teams.find((team) => team.id === selection.registrationId)
    : null;

  function chooseTier(tier) {
    setSelection({ eventId: selectedEvent.id, tierId: tier.id, registrationId: '' });
  }

  function chooseTeam(registration) {
    setSelection({ eventId: selectedEvent.id, tierId: selectedTier.id, registrationId: registration.id });
  }

  if (loading) return <section className="participant-page participant-history-page">
    <div className="participant-loading"><span className="loader-orbit" />Memuat riwayat nilai...</div>
  </section>;

  if (selection) {
    if (!selectedEvent) return <section className="participant-page participant-history-page">
      <Link className="participant-back-link" href="/peserta/dashboard"><ArrowLeft size={15} />Kembali ke Dashboard</Link>
      <div className="participant-alert" role="alert">{error || 'Event pada riwayat nilai tidak ditemukan.'}</div>
    </section>;

    return <section className="participant-page participant-history-page participant-history-selection">
      <Link className="participant-back-link" href="/peserta/dashboard"><ArrowLeft size={15} />Kembali ke Dashboard</Link>
      {error && <div className="participant-alert" role="status">Daftar tim tidak dapat diperbarui. Menampilkan data terakhir yang tersedia.</div>}
      <header className="participant-history-title">
        <span className="participant-eyebrow">HASIL PENILAIAN EVENT</span>
        <h1>{selectedEvent.name}</h1>
        <p><CalendarDays size={14} />{formatEventCompetitionDates(selectedEvent)}<MapPin size={14} />{selectedEvent.location || 'Lokasi segera diumumkan'}</p>
      </header>
      {!selectedRegistration && <section className="participant-history-selection-panel">
        <div className="participant-history-step-heading"><span>01</span><div><h2>Tingkatan yang diikuti</h2><p>Pilih tingkatan untuk melihat pasukan dan hasilnya.</p></div></div>
        <div className="participant-history-tier-tabs" role="tablist" aria-label="Pilih tingkatan">
          {tiers.map((tier) => <button
            type="button"
            role="tab"
            aria-selected={selectedTier?.id === tier.id}
            className={selectedTier?.id === tier.id ? 'is-selected' : ''}
            key={tier.id}
            onClick={() => chooseTier(tier)}
          >{tier.name}<small>{tier.teams.length} {tier.teams.length === 1 ? 'tim' : 'tim'}</small></button>)}
        </div>
        {selectedTier && !selectedRegistration && <>
          <div className="participant-history-step-heading participant-history-team-heading"><span>02</span><div><h2>Pasukan terdaftar</h2><p>Pilih pasukan untuk melihat rekap nilai juri.</p></div></div>
          <div className="participant-history-team-selector">
            {teams.map((registration) => <button
              type="button"
              key={registration.id}
              className={`participant-history-team-option${selectedRegistration?.id === registration.id ? ' is-selected' : ''}`}
              aria-pressed={selectedRegistration?.id === registration.id}
              onClick={() => chooseTeam(registration)}
            >
              <span className="participant-history-team-icon"><Users size={18} /></span>
              <strong>{registration.teamName || registration.participantName}</strong>
              <small>{statusNames[registration.status] || registration.status}</small>
            </button>)}
          </div>
        </>}
      </section>}
      {selectedRegistration && <button className="participant-back-link" type="button" onClick={() => setSelection((current) => current && ({ ...current, registrationId: '' }))}>
        <ArrowLeft size={15} />Kembali ke daftar pasukan
      </button>}
      {selectedRegistration?.status === 'APPROVED'
        ? <section className="participant-history-score-workspace">
          <div className="participant-history-selected-heading">
            <span className="participant-history-selected-icon"><Trophy size={20} /></span>
            <div><span className="participant-eyebrow">RINGKASAN NILAI EVENT</span><h2>{selectedRegistration.teamName || selectedRegistration.participantName}</h2><p>{selectedTier?.name} · Detail penilaian juri dalam mode lihat</p></div>
          </div>
          <AssessmentHistory registrationId={selectedRegistration.id} embedded />
        </section>
        : selectedRegistration
          ? <div className="participant-history-pending-panel"><Trophy size={19} /><div><strong>Nilai belum tersedia</strong><p>Rekap akan dapat dilihat setelah pendaftaran pasukan disetujui penyelenggara.</p></div></div>
          : !selectedRegistration && !teams.length
            ? <div className="participant-panel participant-empty">Belum ada pasukan pada tingkatan ini.</div>
            : null}
    </section>;
  }

  return <section className="participant-page participant-history-page">
    <div className="participant-page-heading"><div><span className="participant-eyebrow">HASIL PENILAIAN</span><h1>Riwayat Nilai</h1><p>Pilih event untuk membuka tingkatan, pasukan, dan rincian nilai juri.</p></div></div>
    {error && <div className="participant-alert" role="alert">{error}</div>}
    {!events.length
      ? <div className="participant-panel participant-empty"><Trophy size={22} /><p>Riwayat nilai akan muncul setelah tim Anda terdaftar pada event.</p></div>
      : <div className="participant-history-events">{events.map((event) => {
        const eventRegistrations = [...event.tiers.values()].flatMap((tier) => tier.teams);
        const firstApproved = eventRegistrations.find((registration) => registration.status === 'APPROVED');
        return <article className="participant-history-event" key={event.id}>
          <header>{event.posterUrl ? <img src={event.posterUrl} alt="" /> : <span className="participant-history-poster"><Trophy size={20} /></span>}<div><span className="participant-eyebrow">EVENT</span><h2>{event.name}</h2></div></header>
          {[...event.tiers.values()].map((tier) => {
            const key = `${event.id}:${tier.id}`;
            const isOpen = expanded[key] !== false;
            return <section className="participant-history-tier" key={key}>
              <button type="button" aria-expanded={isOpen} onClick={() => setExpanded((current) => ({ ...current, [key]: !isOpen }))}>
                <span><CalendarDays size={15} />Tingkatan · {tier.name}</span><ChevronDown size={16} />
              </button>
              {isOpen && <div className="participant-history-teams">{tier.teams.map((registration) => <div className="participant-history-team" key={registration.id}>
                <div><strong>{registration.teamName || registration.participantName}</strong><span className={`participant-status status-${registration.status.toLowerCase()}`}>{statusNames[registration.status] || registration.status}</span></div>
                {registration.status === 'APPROVED'
                  ? <Link className="participant-button participant-button-small" href={historyHref(registration)}>Lihat Rekap Nilai<Trophy size={14} /></Link>
                  : <span className="participant-history-pending">Rekap nilai tersedia setelah pendaftaran disetujui.</span>}
              </div>)}</div>}
            </section>;
          })}
          {firstApproved && <Link className="participant-history-open-event" href={historyHref(firstApproved)}>Buka halaman nilai event<ArrowRight size={15} /></Link>}
        </article>;
      })}</div>}
  </section>;
}
