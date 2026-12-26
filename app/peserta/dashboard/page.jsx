'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { io } from 'socket.io-client';
import { ArrowRight, CalendarDays, Eye, MapPin, Plus, Trophy } from 'lucide-react';
import IconButton from '../../../src/components/IconButton.jsx';
import ParticipantAvatar from '../../../src/components/ParticipantAvatar.jsx';
import { formatEventCompetitionDates } from '../../../src/utils/eventDates.js';
import { startVisiblePolling } from '../../../src/utils/visible-polling.js';

function assessmentHref(event, registration) {
  const params = new URLSearchParams({
    eventId: event.id,
    tierId: registration.scoringTierId || '',
    registrationId: registration.id,
  });
  params.set('tab', 'history');
  return `/peserta/registrations?${params.toString()}`;
}

function groupByEvent(registrations) {
  const groups = new Map();
  for (const registration of registrations) {
    const eventId = registration.event?.id;
    if (!eventId) continue;
    if (!groups.has(eventId)) {
      groups.set(eventId, { event: registration.event, registrations: [] });
    }
    groups.get(eventId).registrations.push(registration);
  }
  return [...groups.values()];
}

export default function ParticipantDashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [selectedQrRegistration, setSelectedQrRegistration] = useState(null);
  const loadRef = useRef(() => {});
  useEffect(() => {
    let active = true;
    let inFlight = false;
    const loadDashboard = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch('/api/participant/dashboard', { credentials: 'include', cache: 'no-store' });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Dashboard tidak dapat dimuat.');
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
    loadRef.current = loadDashboard;
    loadDashboard();
    const stopPolling = startVisiblePolling({
      documentRef: document,
      windowRef: window,
      intervalMs: 15000,
      task: loadDashboard,
    });
    return () => {
      active = false;
      stopPolling();
    };
  }, []);

  // Poin 5: dengarkan sinyal real-time Socket.IO dari backend Express. Begitu juri
  // menyimpan nilai, rekap peserta langsung diperbarui tanpa refresh manual.
  useEffect(() => {
    const socket = io({ path: '/socket.io', withCredentials: true, transports: ['websocket', 'polling'] });
    const onScoringUpdate = () => { loadRef.current(); };
    socket.on('scoring:master-updated', onScoringUpdate);
    socket.on('scoring:configuration-updated', onScoringUpdate);
    return () => {
      socket.off('scoring:master-updated', onScoringUpdate);
      socket.off('scoring:configuration-updated', onScoringUpdate);
      socket.close();
    };
  }, []);

  useEffect(() => {
    if (!selectedQrRegistration) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSelectedQrRegistration(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedQrRegistration]);

  const events = useMemo(() => groupByEvent(data?.registrations || []), [data]);

  if (error && !data) return <div className="participant-page participant-dashboard-page"><div className="participant-alert" role="alert">{error}</div></div>;
  if (!data) return <div className="participant-page participant-dashboard-page"><div className="participant-loading"><span className="loader-orbit" />Memuat dashboard peserta...</div></div>;

  return <section className="participant-dashboard-page">
    {error && <div className="participant-alert participant-dashboard-refresh" role="status">Pembaruan terbaru belum dapat dimuat. Menampilkan data terakhir yang tersedia.</div>}
    <div className="participant-dashboard-content">
      <header className="participant-dashboard-title !flex !flex-wrap !items-center !justify-between !gap-3 !mb-5 !text-left">
        <div><span className="participant-eyebrow">PORTAL PESERTA</span><h1>Dashboard</h1></div>
        <Link className="participant-button participant-button-gold" href="/peserta/events">Jelajahi Event<ArrowRight size={14} /></Link>
      </header>
      <div className="participant-joined-heading">
        <span><Trophy size={17} /></span>
        <div><h2>Event yang Diikuti</h2><p>{events.length} event terdaftar</p></div>
      </div>
      {events.length ? <div className="participant-joined-grid !grid-cols-1 !gap-3 md:!grid-cols-2 md:!gap-4 lg:!gap-6">
        {events.map(({ event, registrations }) => {
          return <article className="participant-joined-card event-card-consistent hud-card !rounded-2xl !border-slate-200/80 dark:!border-white/10" key={event.id}>
            <div className="participant-joined-copy">
              <span className="participant-eyebrow">{event.institution || 'Event Paskibra'}</span>
              <h2>{event.name}</h2>
              <span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span>
              <span><MapPin size={14} />{event.location || 'Lokasi segera diumumkan'}</span>
              <div className="participant-joined-teams divide-y divide-slate-100 dark:divide-white/10">
                {registrations.map((registration) => <div className="participant-joined-team" key={registration.id}>
                  <ParticipantAvatar
                    participant={registration}
                    name={registration.institution || registration.teamName || registration.participantName}
                    alt={`Foto ${registration.institution || registration.teamName || registration.participantName || 'peserta'}`}
                    className="participant-joined-team-avatar"
                  />
                  <strong>{registration.institution || registration.teamName || registration.participantName || 'Nama sekolah belum tersedia'}</strong>
                  {(registration.status === 'REJECTED' || (registration.status === 'APPROVED' && registration.reRegistrationStatus === 'REJECTED')) && <div className="participant-registration-rejection-alert" role="alert">
                    <strong>Berkas ditolak — perlu diperbaiki</strong>
                    <p>{registration.status === 'REJECTED'
                      ? registration.registrationRejectionReason || 'Admin meminta berkas pendaftaran diperbaiki.'
                      : registration.reRegistrationRejectionReason || 'Admin meminta berkas daftar ulang diperbaiki.'}</p>
                    <Link className="participant-registration-reupload-button" href={`/peserta/registrations/${encodeURIComponent(registration.id)}`}>
                      Upload Ulang Berkas<ArrowRight size={14} />
                    </Link>
                  </div>}
                  {registration.checkInQrReady === true && <span className="participant-reregistration-qr">
                    <button
                      className="participant-qr-trigger"
                      type="button"
                      aria-label="Perbesar QR Daftar Ulang"
                      onClick={() => setSelectedQrRegistration(registration)}
                    >
                      <img src={`/api/participant/registrations/${encodeURIComponent(registration.id)}/qr`} alt="" decoding="async" loading="lazy" />
                    </button>
                    <span><strong>QR Daftar Ulang</strong><small>Terverifikasi</small></span>
                    <small className="participant-qr-hint">Ketuk untuk memperbesar</small>
                  </span>}
                  {registration.status !== 'APPROVED' && <span className="participant-joined-qr-pending">QR Daftar Ulang tersedia setelah pendaftaran disetujui.</span>}
                  {registration.status === 'APPROVED' && registration.documentsComplete !== true && <div className="participant-joined-documents-incomplete">
                    <strong>Berkas Belum Lengkap</strong>
                    <small>Masih kurang: {(registration.missingRequirements || ['Logo / Foto Pasukan', 'Data Personil']).join(', ')}.</small>
                    <Link href={`/peserta/registrations/${encodeURIComponent(registration.id)}`}>Lengkapi Berkas<ArrowRight size={14} /></Link>
                  </div>}
                  {registration.status === 'APPROVED' && registration.documentsComplete === true && registration.checkInQrReady !== true && <div className="participant-joined-qr-pending">
                    Berkas sudah lengkap. QR Daftar Ulang akan tersedia setelah diverifikasi.
                    <Link href={`/peserta/registrations/${encodeURIComponent(registration.id)}`}>Lihat Status Daftar Ulang<ArrowRight size={14} /></Link>
                  </div>}
                  {registration.status === 'APPROVED'
                    ? <IconButton
                      icon={Eye}
                      label={`Lihat penilaian ${event.name} untuk ${registration.teamName || registration.participantName}`}
                      href={assessmentHref(event, registration)}
                      variant="view"
                      className="participant-joined-score-button"
                    />
                    : <span className="participant-joined-action participant-joined-action-disabled" aria-disabled="true">
                      Penilaian tersedia setelah pendaftaran disetujui
                    </span>}
                </div>)}
              </div>
              <Link className="participant-joined-action participant-joined-action-primary participant-joined-add-team" href={`/peserta/events?eventId=${encodeURIComponent(event.id)}`}>
                <Plus size={15} />Tambahkan Tim Baru
              </Link>
            </div>
          </article>;
        })}
      </div> : <div className="participant-empty participant-panel participant-dashboard-empty hud-card rounded-2xl border border-slate-200/80 p-4 dark:border-white/10 md:p-5 lg:p-6">
        <span className="participant-dashboard-empty-icon"><Trophy size={23} /></span>
        <h2>Belum ada event yang diikuti</h2>
        <p className="line-clamp-2">Daftar event untuk mendaftarkan pasukan dan mulai mengikuti rangkaian perlombaan.</p>
        <Link className="participant-button" href="/peserta/events">Jelajahi Daftar Event<ArrowRight size={14} /></Link>
      </div>}
    </div>
    {selectedQrRegistration && <div
      className="participant-qr-lightbox"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setSelectedQrRegistration(null);
      }}
    >
      <section className="participant-qr-lightbox-card" role="dialog" aria-modal="true" aria-labelledby="participant-qr-lightbox-title">
        <h2 id="participant-qr-lightbox-title">{selectedQrRegistration.institution || selectedQrRegistration.teamName || selectedQrRegistration.participantName || 'Nama sekolah belum tersedia'}</h2>
        <p>QR Daftar Ulang</p>
        <img
          className="participant-qr-lightbox-image"
          src={`/api/participant/registrations/${encodeURIComponent(selectedQrRegistration.id)}/qr`}
          alt={`QR Daftar Ulang ${selectedQrRegistration.institution || selectedQrRegistration.teamName || selectedQrRegistration.participantName || ''}`}
        />
        <button className="participant-qr-lightbox-close" type="button" onClick={() => setSelectedQrRegistration(null)}>Tutup</button>
      </section>
    </div>}
  </section>;
}
