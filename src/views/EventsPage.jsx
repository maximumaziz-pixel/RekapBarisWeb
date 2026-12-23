'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, MapPin, Search, SlidersHorizontal, Users } from 'lucide-react';
import { formatDateDdMmYyyy } from '../utils/eventDates.js';

const statusStyle = {
  Tersedia: 'bg-emerald-500 text-white',
  Berlangsung: 'bg-amber-400 text-slate-950',
  Selesai: 'bg-slate-600 text-white',
};

const eventAccents = [
  'from-[#071b3d] via-[#0a3566] to-[#b8903d]',
  'from-[#102f62] via-[#1b5e93] to-[#d2a844]',
  'from-[#07152f] via-[#2c4162] to-[#9c7a32]',
  'from-[#0a3566] via-[#184f7e] to-[#b8903d]',
];

function formatDate(value) {
  return formatDateDdMmYyyy(value) || 'Tanggal belum ditentukan';
}

function getEventStatus(event) {
  if (event.isCompleted || event.status === 'COMPLETED') return 'Selesai';
  const now = Date.now();
  if (event.endsAt && new Date(event.endsAt).getTime() < now) return 'Selesai';
  if (event.startsAt && new Date(event.startsAt).getTime() <= now) return 'Berlangsung';
  return 'Tersedia';
}

export default function EventsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('Semua Event');
  const [sort, setSort] = useState('Default');
  const [allEvents, setAllEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/events', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error?.message || data?.error || 'Daftar event tidak dapat dimuat.');
        }
        if (!Array.isArray(data.events)) {
          throw new Error('Respons daftar event dari server tidak valid.');
        }
        setAllEvents(data.events);
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setLoadError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const events = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = allEvents.filter((event) => {
      const eventStatus = getEventStatus(event);
      const matchesSearch = !query
        || [event.name, event.location, event.category, event.institution]
          .some((value) => String(value || '').toLowerCase().includes(query));
      const matchesStatus = status === 'Semua Event' || eventStatus === status;
      return matchesSearch && matchesStatus;
    });

    return [...filtered].sort((left, right) => {
      if (sort === 'Terbaru' || sort === 'Terdekat') {
        const direction = sort === 'Terbaru' ? -1 : 1;
        return direction * ((new Date(left.startsAt || 0).getTime()) - (new Date(right.startsAt || 0).getTime()));
      }
      if (sort === 'Populer') return (right.participants || 0) - (left.participants || 0);
      return 0;
    });
  }, [allEvents, search, status, sort]);

  return (
    <main className="min-h-screen bg-brand-bg public-events-page">
      <section className="relative overflow-hidden border-b border-brand-border bg-brand-blue text-white public-hud-hero">
        <div className="bg-batik-pattern absolute inset-0 opacity-20" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-gold">Portal Kompetisi Rekap Baris</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight font-display sm:text-5xl">Daftar Event & Kompetisi</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-white/75 sm:text-base">
            Jelajahi event dan kompetisi yang bekerjasama.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="border border-brand-border bg-brand-card p-3 shadow-sm hud-card sm:p-4">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem_12rem]">
            <label className="relative block">
              <span className="sr-only">Cari event</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-gold" aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="hud-input min-h-11 w-full rounded-md border border-brand-border bg-brand-surface pl-10 pr-3 text-sm text-brand-text outline-none transition-colors focus:border-brand-gold"
                placeholder="Cari nama, lokasi, atau kategori..."
              />
            </label>
            <label className="relative block">
              <span className="sr-only">Filter status event</span>
              <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-gold" aria-hidden="true" />
              <select value={status} onChange={(event) => setStatus(event.target.value)} className="hud-input min-h-11 w-full appearance-none border-brand-border bg-brand-surface pl-10 pr-9 text-sm text-brand-text outline-none focus:border-brand-gold">
                {['Semua Event', 'Tersedia', 'Berlangsung', 'Selesai'].map((value) => <option key={value}>{value}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" aria-hidden="true" />
            </label>
            <label className="relative block">
              <span className="sr-only">Urutkan event</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)} className="hud-input min-h-11 w-full appearance-none border-brand-border bg-brand-surface px-3 pr-9 text-sm text-brand-text outline-none focus:border-brand-gold">
                {['Default', 'Terbaru', 'Populer', 'Terdekat'].map((value) => <option key={value}>{value}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" aria-hidden="true" />
            </label>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-4">
          <p className="text-sm text-brand-muted"><span className="font-bold text-brand-text">{events.length}</span> event ditemukan</p>
          {loading && <span className="text-xs font-medium text-brand-gold" role="status">Memuat event...</span>}
        </div>

        {loadError && <p className="mt-5 rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600" role="alert">{loadError}</p>}

        {!loading && !loadError && events.length ? (
          <div className="public-event-card-grid mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {events.map((event, index) => {
              const eventStatus = getEventStatus(event);
              return (
              <article key={event.id} className="public-event-card group overflow-hidden border border-brand-border bg-brand-card shadow-sm hud-card transition duration-200 hover:-translate-y-1 hover:border-brand-gold/70 hover:shadow-gold">
                <div className={`relative aspect-[3/4] overflow-hidden bg-gradient-to-br ${eventAccents[index % eventAccents.length]}`}>
                  <div className="bg-batik-pattern absolute inset-0 opacity-20" aria-hidden="true" />
                  {event.posterUrl
                    ? <img className="absolute inset-0 h-full w-full object-cover object-center" src={event.posterUrl} alt="" loading="lazy" decoding="async" />
                    : <div className="public-event-poster-fallback" aria-hidden="true"><img src="/branding/rekap-baris-symbol.png" alt="" /><span>REKAP BARIS<br />KOMPETISI BARIS-BERBARIS</span></div>}
                  <span className={`absolute right-3 top-3 rounded-full px-3 py-1 text-[11px] font-bold shadow ${statusStyle[eventStatus]}`}>{eventStatus}</span>
                </div>
                <div className="public-event-card-body p-5">
                  <p className="public-event-card-category text-xs font-bold uppercase tracking-[0.12em] text-brand-gold">{event.category || event.institution || 'Kompetisi'}</p>
                  <h2 className="public-event-card-title mt-1 text-lg font-bold text-brand-text">{event.name}</h2>
                  <div className="public-event-card-meta space-y-2 text-sm text-brand-muted">
                    <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold" aria-hidden="true" />{event.competitionDateRange || formatDate(event.startsAt)}</p>
                    <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold" aria-hidden="true" />{event.location || 'Lokasi belum ditentukan'}</p>
                    <p className="flex items-center gap-2"><Users className="h-4 w-4 text-brand-gold" aria-hidden="true" />{event.participants} peserta</p>
                  </div>
                  <Link href={`/events/${encodeURIComponent(event.id)}`} className="mt-5 flex min-h-11 w-full items-center justify-center rounded-full border border-brand-gold bg-brand-blue px-4 text-sm font-bold text-white shadow-gold public-hud-button transition duration-150 hover:brightness-110">
                    Lihat Detail
                  </Link>
                </div>
              </article>
            );})}
          </div>
        ) : !loading && !loadError && (
          <div className="mt-5 border border-dashed border-brand-border bg-brand-card px-6 py-16 text-center hud-card">
            <Search className="mx-auto h-8 w-8 text-brand-gold" aria-hidden="true" />
            <h2 className="mt-4 font-bold text-brand-text">Event tidak ditemukan</h2>
            <p className="mt-2 text-sm text-brand-muted">Ubah kata pencarian atau filter status.</p>
          </div>
        )}
      </section>
    </main>
  );
}
