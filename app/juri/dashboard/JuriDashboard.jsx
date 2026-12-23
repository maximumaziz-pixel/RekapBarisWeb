'use client';

import Link from 'next/link';
import { CheckCircle2, Clock3, Trophy, Users, Wifi, WifiOff } from 'lucide-react';
import DashboardWelcomeBanner from '../../../src/components/DashboardWelcomeBanner.jsx';
import useJuriAssignments from '../useJuriAssignments.js';

export default function JuriDashboard({ user, events, error }) {
  const { isOnline, loadingDrafts, progress } = useJuriAssignments(events);

  return <section className="participant-page juri-dashboard">
    <DashboardWelcomeBanner
      name={user?.name || 'Dewan Juri'}
      image={user?.avatarUrl}
      role="Dewan Juri"
      variant="blue"
      className="juri-welcome-banner"
    />
    <div className="juri-dashboard-section-heading flex flex-wrap items-center justify-between gap-3">
      <div>
        <span className="participant-eyebrow">RINGKASAN PENUGASAN</span>
        <h2>Status Penilaian</h2>
      </div>
      <span className={`juri-connection-status${isOnline ? ' is-online' : ' is-offline'}`} role="status">
        {isOnline ? <Wifi size={15} aria-hidden="true" /> : <WifiOff size={15} aria-hidden="true" />}
        {isOnline ? 'Online' : 'Offline'}
      </span>
    </div>
    {error && <p className="participant-alert" role="alert">{error}</p>}
    <div className="juri-overview">
      <article className="hud-card"><span><Trophy size={18} /></span><div><small>Event Ditugaskan</small><strong className="font-mono tabular-nums">{events.length}</strong></div></article>
      <article className="hud-card"><span><Users size={18} /></span><div><small>Total Peserta</small><strong className="font-mono tabular-nums">{progress.totalParticipants}</strong></div></article>
      <article className="hud-card"><span><CheckCircle2 size={18} /></span><div><small>Sudah Dinilai</small><strong className="font-mono tabular-nums">{progress.scoredParticipants} / {progress.totalParticipants}</strong></div></article>
      <article className="hud-card"><span><Clock3 size={18} /></span><div><small>Belum Dinilai</small><strong className="font-mono tabular-nums">{progress.remainingParticipants}</strong></div></article>
    </div>
    <p className="juri-dashboard-status" role="status">
      {loadingDrafts ? 'Memuat draft lokal...' : `${progress.draftCount} draft lokal belum terkirim`}
    </p>
    <nav className="juri-dashboard-actions" aria-label="Pintasan penilaian">
      <Link className="juri-assessment-link is-primary" href="/juri/penilaian/event">Lihat event yang akan dinilai</Link>
      <Link className="juri-assessment-link" href="/juri/penilaian/peserta">Lihat peserta yang akan dinilai</Link>
    </nav>
  </section>;
}
