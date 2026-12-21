'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { io } from 'socket.io-client';
import { ArrowRight, CalendarDays, MapPin, Plus, Trophy } from 'lucide-react';
import DashboardWelcomeBanner from '../../../src/components/DashboardWelcomeBanner.jsx';
import { formatEventCompetitionDates } from '../../../src/utils/eventDates.js';

const statusLabel = { PENDING: 'Menunggu verifikasi', APPROVED: 'Terdaftar', REJECTED: 'Ditolak' };

function assessmentHref(event, registration) {
  const params = new URLSearchParams({
    eventId: event.id,
    tierId: registration.scoringTierId || '',
    registrationId: registration.id,
  });
  return `/peserta/history?${params.toString()}`;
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
    const refresh = window.setInterval(loadDashboard, 15000);
    return () => {
      active = false;
      window.clearInterval(refresh);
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

  const events = useMemo(() => groupByEvent(data?.registrations || []), [data]);

  if (error && !data) return <div className="participant-page participant-dashboard-page"><div className="participant-alert" role="alert">{error}</div></div>;
  if (!data) return <div className="participant-page participant-dashboard-page"><div className="participant-loading"><span className="loader-orbit" />Memuat dashboard peserta...</div></div>;

  const { profile } = data;
  return <section className="participant-dashboard-page">
    <DashboardWelcomeBanner
      variant="blue"
      name={profile?.name || 'Peserta'}
      role="Peserta"
      image={profile?.image}
      message="Latihan hari ini adalah pencapaian berikutnya. Nikmati setiap prosesnya!"
    />
    {error && <div className="participant-alert participant-dashboard-refresh" role="status">Pembaruan terbaru belum dapat dimuat. Menampilkan data terakhir yang tersedia.</div>}
    <div className="participant-dashboard-content">
      <header className="participant-dashboard-title !flex !flex-wrap !items-center !justify-between !gap-3 !mb-5 !text-left">
        <div><span className="participant-eyebrow">PORTAL PESERTA</span><h1>Dashboard</h1></div>
        <Link className="participant-button" href="/peserta/events">Jelajahi Event<ArrowRight size={14} /></Link>
      </header>
      <div className="participant-joined-heading flex-wrap !justify-between gap-3">
        <span><Trophy size={17} /></span>
        <div><h2>Event yang Diikuti</h2><p>{events.length} event terdaftar</p></div>
      </div>
      {events.length ? <div className="participant-joined-grid !grid-cols-1 !gap-3 md:!grid-cols-2 md:!gap-4 lg:!gap-6">
        {events.map(({ event, registrations }) => {
          const approved = registrations.filter((registration) => registration.status === 'APPROVED');
          const status = approved.length ? 'APPROVED' : registrations[0]?.status || 'PENDING';
          const firstApproved = approved[0];
          return <article className="participant-joined-card event-card-consistent hud-card !rounded-2xl !border-slate-200/80 dark:!border-white/10" key={event.id}>
            <div className="participant-joined-art !h-28 md:!h-40">
              {event.posterUrl
                ? <img src={event.posterUrl} alt={`Poster ${event.name}`} decoding="async" loading="lazy" />
                : <div className="participant-joined-placeholder"><Trophy size={30} /><span>REKAP BARIS</span></div>}
              <span className={`participant-status status-${status.toLowerCase()}`}>{statusLabel[status] || status}</span>
              <span className="participant-joined-count">{registrations.length} tim</span>
            </div>
            <div className="participant-joined-copy">
              <span className="participant-eyebrow">{event.institution || 'Event Paskibra'}</span>
              <h2>{event.name}</h2>
              <span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span>
              <span><MapPin size={14} />{event.location || 'Lokasi segera diumumkan'}</span>
              <div className="participant-joined-teams divide-y divide-slate-100 dark:divide-white/10">
                {registrations.map((registration) => <span key={registration.id}>
                  <Link href={assessmentHref(event, registration)}>{registration.teamName || registration.participantName}</Link>
                  <small>{registration.scoringTierName || 'Tingkat belum ditentukan'}</small>
                  {registration.reRegistrationStatus === 'APPROVED' && <span className="participant-reregistration-qr">
                    <img src={`/api/participant/registrations/${encodeURIComponent(registration.id)}/qr`} alt={`QR daftar ulang ${registration.teamName || registration.participantName}`} decoding="async" loading="lazy" />
                    <small>QR Daftar Ulang · Terverifikasi</small>
                  </span>}
                </span>)}
              </div>
              <div className="participant-joined-actions">
                <Link className="participant-joined-action participant-joined-action-primary" href={`/peserta/events?eventId=${encodeURIComponent(event.id)}`}>
                  <Plus size={15} />Tambahkan Tim Baru
                </Link>
                {firstApproved
                  ? <Link className="participant-joined-action participant-joined-action-secondary" href={assessmentHref(event, firstApproved)}>
                    Lihat Penilaian · Tingkatan yang Diikuti<ArrowRight size={15} />
                  </Link>
                  : <span className="participant-joined-action participant-joined-action-disabled" aria-disabled="true">
                    Nilai tersedia setelah pendaftaran disetujui
                  </span>}
              </div>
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
  </section>;
}
