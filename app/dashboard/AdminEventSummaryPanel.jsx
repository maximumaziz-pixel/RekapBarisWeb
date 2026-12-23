'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CreditCard,
  Eye,
  MapPin,
  Ticket,
  Trophy,
  Users,
  Vote,
} from 'lucide-react';
import IconButton from '../../src/components/IconButton.jsx';
import ActionButton from '../../src/components/ActionButton.jsx';
import EventRowCard from '../../src/components/EventRowCard.jsx';
import { formatSchoolTeamName } from '../../src/utils/ranking-awards.js';
import { formatEventCompetitionDates } from '../../src/utils/eventDates.js';

export function formatEventSummaryCurrency(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export function eventSummaryAvailability(event, now = Date.now()) {
  if (event.status === 'COMPLETED') return 'Selesai';
  const start = event.startsAt ? new Date(event.startsAt).getTime() : null;
  const end = event.endsAt ? new Date(event.endsAt).getTime() : start;
  if (start && start <= now && end >= now) return 'Berlangsung';
  if (end && end < now) return 'Selesai';
  return 'Tersedia';
}

export function EventSummaryView({
  events = [],
  selectedId = '',
  summary = null,
  loading = false,
  error = '',
  onSelectEvent,
  onBack,
}) {
  const isSelectedEventLoading = loading && selectedId;
  const hasSummary = summary?.eventId === selectedId && summary.data;

  if (!selectedId) return (
    <section className="event-summary-section">
      <header className="event-management-heading flex flex-wrap items-center justify-between gap-3 mb-5">
        <div><span className="eyebrow">RINGKASAN EVENT</span><h2>Ringkasan Per Event</h2><p>Pilih event untuk melihat pendaftaran, nilai, tiket, dan voting.</p></div>
      </header>
      {events.length ? <div className="event-row-list">{events.map((event) => {
        const availability = eventSummaryAvailability(event);
        return <EventRowCard
          key={event.id}
          status={availability}
          statusTone={availability === 'Selesai' ? 'completed' : availability === 'Berlangsung' ? 'active' : 'upcoming'}
          category={event.category || 'Event'}
          title={event.name}
          metadata={[
            <><CalendarDays size={14} />{formatEventCompetitionDates(event)}</>,
            <><MapPin size={14} />{event.location || event.institution || 'Lokasi belum ditentukan'}</>,
          ]}
          metrics={[{ label: 'tim terdaftar', value: event._count?.registrations ?? 0 }]}
          actions={<div className="ui-card-actions"><IconButton icon={Eye} label={`Lihat ringkasan ${event.name}`} variant="view" onClick={() => onSelectEvent(event.id)} /></div>}
        />;
      })}</div> : <div className="event-empty-state"><CalendarDays size={22} /><p>Belum ada event untuk diringkas.</p></div>}
    </section>
  );

  const data = hasSummary ? summary.data : null;
  const ticketSales = data?.sales?.ticket || {};
  const votingSales = data?.sales?.vote || {};
  const rankings = data?.rankings?.find((ranking) => ranking.id === 'overall')?.participants || [];

  return (
    <section className="event-summary-section">
      <header className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div><span className="eyebrow">RINGKASAN EVENT</span><h2 className="mt-1 text-xl font-bold">Ringkasan Per Event</h2></div>
        <ActionButton variant="secondary" size="sm" onClick={onBack}><ArrowLeft size={15} /> Kembali ke semua event</ActionButton>
      </header>
      {isSelectedEventLoading ? <div className="event-summary-loading" role="status"><span className="loader-orbit" /><span>Memuat ringkasan event...</span></div>
        : error ? <div className="form-alert form-alert-error" role="alert">{error}</div>
          : data && <>
            <header className="event-summary-hero">
              {data.event.posterUrl && <img src={data.event.posterUrl} alt={`Poster ${data.event.name}`} decoding="async" loading="lazy" />}
              <div><span className="eyebrow">DASHBOARD KHUSUS EVENT</span><h2>{data.event.name}</h2><p>{data.event.category || 'Kategori belum ditentukan'} · {data.event.institution}</p><small><MapPin size={14} />{data.event.location || 'Lokasi belum ditentukan'} <span>·</span> <CalendarDays size={14} />{eventSummaryAvailability(data.event)}</small></div>
            </header>

            <div className="event-summary-metrics !grid-cols-2 !gap-3 md:!grid-cols-2 md:!gap-4 lg:!grid-cols-4 lg:!gap-6">
              <article className="event-summary-metric hud-card !rounded-none !border-slate-200/80 !p-4 dark:!border-white/10 md:!p-5 lg:!p-6"><span><Users size={17} /> Peserta</span><strong>{data.participants.length}</strong><small>{data.participants.filter((participant) => participant.status === 'APPROVED').length} disetujui · {data.participants.filter((participant) => participant.status === 'PENDING').length} menunggu</small></article>
              <article className="event-summary-metric hud-card !rounded-none !border-slate-200/80 !p-4 dark:!border-white/10 md:!p-5 lg:!p-6"><span><Ticket size={17} /> Tiket terjual</span><strong>{ticketSales.quantity || 0}</strong><small>{ticketSales.settledTransactions || 0} transaksi lunas · {formatEventSummaryCurrency(ticketSales.revenue)}</small></article>
              <article className="event-summary-metric hud-card !rounded-none !border-slate-200/80 !p-4 dark:!border-white/10 md:!p-5 lg:!p-6"><span><Vote size={17} /> Vote terjual</span><strong>{votingSales.quantity || 0}</strong><small>{votingSales.settledTransactions || 0} transaksi lunas · {formatEventSummaryCurrency(votingSales.revenue)}</small></article>
              <article className="event-summary-metric hud-card !rounded-none !border-slate-200/80 !p-4 dark:!border-white/10 md:!p-5 lg:!p-6"><span><CreditCard size={17} /> Total pendapatan</span><strong>{formatEventSummaryCurrency((ticketSales.revenue || 0) + (votingSales.revenue || 0))}</strong><small>Tiket dan voting berstatus lunas</small></article>
            </div>

            <div className="event-summary-panels">
              <article className="dashboard-panel event-summary-participants"><div className="panel-heading"><div><span className="eyebrow">PENDAFTARAN EVENT</span><h3>Peserta & nilai</h3></div><Users size={18} /></div>
                {data.participants.length ? <div className="event-summary-table-wrap"><table className="event-summary-table"><thead><tr><th>NAMA SEKOLAH/TIM</th><th>Status</th><th>Nilai akhir</th><th>Peringkat</th></tr></thead><tbody>{data.participants.map((participant) => <tr key={participant.id}><td><strong>{formatSchoolTeamName(participant) || '—'}</strong></td><td><span className={`state-badge state-${participant.status.toLowerCase()}`}>{participant.status}</span></td><td>{participant.totalScore === null ? 'Belum dinilai' : participant.totalScore}</td><td>{participant.rank ? `#${participant.rank}` : '—'}</td></tr>)}</tbody></table></div> : <p className="empty-inline">Belum ada pendaftaran untuk event ini.</p>}
              </article>

              <article className="dashboard-panel event-summary-ranking"><div className="panel-heading"><div><span className="eyebrow">REKAP PENILAIAN</span><h3>Klasemen keseluruhan</h3></div><Trophy size={18} /></div>
                {rankings.length ? <ol>{rankings.slice(0, 10).map((participant) => <li key={participant.registrationId}><span>{participant.rank ? `#${participant.rank}` : '—'}</span><strong>{participant.teamName || participant.participantName}</strong><b>{participant.complete ? participant.total : '—'}</b></li>)}</ol> : <p className="empty-inline">Belum ada hasil penilaian yang dapat dirangkum.</p>}
              </article>
            </div>
          </>}
    </section>
  );
}

export default function AdminEventSummaryPanel({ events = [], onLoadSummary }) {
  const [selectedId, setSelectedId] = useState('');
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    setLoading(true);
    setError('');
    setSummary(null);
    onLoadSummary(selectedId).then((result) => {
      if (active) setSummary({ eventId: selectedId, data: result });
    }).catch((loadError) => {
      if (active) setError(loadError.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [selectedId, onLoadSummary]);

  const selectEvent = useCallback((eventId) => {
    setSummary(null);
    setError('');
    setLoading(true);
    setSelectedId(eventId);
  }, []);

  const back = useCallback(() => {
    setSelectedId('');
    setSummary(null);
    setError('');
    setLoading(false);
  }, []);

  return <EventSummaryView
    events={events}
    selectedId={selectedId}
    summary={summary}
    loading={loading}
    error={error}
    onSelectEvent={selectEvent}
    onBack={back}
  />;
}
