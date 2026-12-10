'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, MapPin, Search, SlidersHorizontal, Trophy, Users } from 'lucide-react';

const demoEvents = [
  {
    id: 'natal-pbb-2026',
    title: 'Nusantara Baris Berbaris Championship',
    status: 'Tersedia',
    date: '2026-11-21',
    location: 'Gelora Bung Karno, Jakarta',
    category: 'Baris Berbaris',
    participants: 48,
    accent: 'from-[#071b3d] via-[#0a3566] to-[#b8903d]',
  },
  {
    id: 'festival-danton-2026',
    title: 'Festival Juri & Danton Nasional',
    status: 'Berlangsung',
    date: '2026-11-08',
    location: 'GOR Jatidiri, Semarang',
    category: 'Danton',
    participants: 36,
    accent: 'from-[#102f62] via-[#1b5e93] to-[#d2a844]',
  },
  {
    id: 'piala-pelajar-2026',
    title: 'Piala Pelajar Nusantara 2026',
    status: 'Selesai',
    date: '2026-08-29',
    location: 'Lapangan Universitas Negeri, Malang',
    category: 'Pelajar',
    participants: 64,
    accent: 'from-[#07152f] via-[#2c4162] to-[#9c7a32]',
  },
  {
    id: 'variasi-formasi-2026',
    title: 'Kejuaraan Variasi & Formasi',
    status: 'Tersedia',
    date: '2026-12-12',
    location: 'Stadion Pakansari, Bogor',
    category: 'Variasi & Formasi',
    participants: 29,
    accent: 'from-[#0a3566] via-[#184f7e] to-[#b8903d]',
  },
];

const statusStyle = {
  Tersedia: 'bg-emerald-500 text-white',
  Berlangsung: 'bg-amber-400 text-slate-950',
  Selesai: 'bg-slate-600 text-white',
};

function formatDate(value) {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(`${value}T00:00:00`));
}

export default function EventsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('Semua Event');
  const [sort, setSort] = useState('Default');

  const events = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = demoEvents.filter((event) => {
      const matchesSearch = !query
        || [event.title, event.location, event.category].some((value) => value.toLowerCase().includes(query));
      const matchesStatus = status === 'Semua Event' || event.status === status;
      return matchesSearch && matchesStatus;
    });

    return [...filtered].sort((left, right) => {
      if (sort === 'Terbaru' || sort === 'Terdekat') {
        const direction = sort === 'Terbaru' ? -1 : 1;
        return direction * (new Date(left.date) - new Date(right.date));
      }
      if (sort === 'Populer') return right.participants - left.participants;
      return 0;
    });
  }, [search, status, sort]);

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
          <span className="hidden text-xs font-medium text-brand-gold sm:inline">Data pratinjau</span>
        </div>

        {events.length ? (
          <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {events.map((event) => (
              <article key={event.id} className="group overflow-hidden border border-brand-border bg-brand-card shadow-sm hud-card transition duration-200 hover:-translate-y-1 hover:border-brand-gold/70 hover:shadow-gold">
                <div className={`relative aspect-[16/9] overflow-hidden bg-gradient-to-br ${event.accent}`}>
                  <div className="bg-batik-pattern absolute inset-0 opacity-20" aria-hidden="true" />
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/70 to-transparent" />
                  <span className={`absolute right-3 top-3 rounded-full px-3 py-1 text-[11px] font-bold shadow ${statusStyle[event.status]}`}>{event.status}</span>
                  <div className="absolute bottom-4 left-4 right-4">
                    <Trophy className="mb-2 h-7 w-7 text-brand-gold" aria-hidden="true" />
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-brand-gold">{event.category}</p>
                    <h2 className="mt-1 line-clamp-2 text-lg font-bold text-white">{event.title}</h2>
                  </div>
                </div>
                <div className="p-5">
                  <div className="space-y-2 text-sm text-brand-muted">
                    <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold" aria-hidden="true" />{formatDate(event.date)}</p>
                    <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold" aria-hidden="true" />{event.location}</p>
                    <p className="flex items-center gap-2"><Users className="h-4 w-4 text-brand-gold" aria-hidden="true" />{event.participants} peserta</p>
                  </div>
                  <button type="button" className="mt-5 flex min-h-11 w-full items-center justify-center rounded-md border border-brand-gold bg-brand-blue px-4 text-sm font-bold text-white shadow-gold public-hud-button transition duration-150 hover:brightness-110">
                    Lihat Detail
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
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
