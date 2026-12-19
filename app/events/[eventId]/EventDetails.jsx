'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, MapPin, TicketCheck, Users } from 'lucide-react';
import { formatDateDdMmYyyy } from '../../../src/utils/eventDates.js';

function formatDate(value) {
  return formatDateDdMmYyyy(value) || 'Tanggal belum ditentukan';
}

export default function EventDetails({ eventId }) {
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/events/${encodeURIComponent(eventId)}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error?.message || data?.error || 'Detail event tidak dapat dimuat.');
        }
        if (!data.event || typeof data.event !== 'object') {
          throw new Error('Respons detail event dari server tidak valid.');
        }
        setEvent(data.event);
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setLoadError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [eventId]);

  return (
    <main className="min-h-screen bg-brand-bg public-events-page">
      <section className="relative overflow-hidden border-b border-brand-border bg-brand-blue text-white public-hud-hero">
        <div className="bg-batik-pattern absolute inset-0 opacity-20" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <Link href="/events" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-white hover:text-brand-gold">
            <ArrowLeft size={16} aria-hidden="true" /> Kembali ke daftar event
          </Link>
          {event && (
            <>
              <p className="mt-8 text-xs font-bold uppercase tracking-[0.18em] text-brand-gold">{event.category || event.institution || 'Kompetisi'}</p>
              <h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight font-display sm:text-5xl">{event.name}</h1>
            </>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        {loading && <p className="text-sm text-brand-muted" role="status">Memuat detail event...</p>}
        {loadError && <p className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600" role="alert">{loadError}</p>}
        {event && (
          <article className="overflow-hidden border border-brand-border bg-brand-card hud-card">
            {event.posterUrl && (
              <img className="max-h-[28rem] w-full bg-brand-surface object-contain" src={event.posterUrl} alt={`Poster ${event.name}`} />
            )}
            <div className="space-y-5 p-5 sm:p-8">
              <div className="grid gap-3 text-sm text-brand-muted sm:grid-cols-2">
                <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold" aria-hidden="true" />{event.competitionDateRange || formatDate(event.startsAt)}</p>
                <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold" aria-hidden="true" />{event.location || 'Lokasi belum ditentukan'}</p>
                <p className="flex items-center gap-2"><Users className="h-4 w-4 text-brand-gold" aria-hidden="true" />{event.registrationDetails?.approvedRegistrationCount ?? event.participants?.length ?? 0} peserta terdaftar</p>
                {event.institution && <p>{event.institution}</p>}
              </div>
              {event.description && <p className="whitespace-pre-line text-sm leading-7 text-brand-text">{event.description}</p>}
              {event.registrationDetails?.rulesUrl && (
                <a className="inline-flex min-h-10 items-center font-semibold text-brand-blue underline" href={event.registrationDetails.rulesUrl} target="_blank" rel="noreferrer">
                  Lihat peraturan event
                </a>
              )}
              {event.tiers?.length > 0 && <section className="border-t border-brand-border pt-5">
                <h2 className="font-bold text-brand-text">Tingkatan dan biaya pendaftaran</h2>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {event.tiers.map((tier) => <li className="flex items-center justify-between gap-3 border border-brand-border bg-brand-surface p-3 text-sm" key={tier.id}>
                    <span className="font-semibold text-brand-text">{tier.name}{tier.system === 'GRAND_FINAL' ? ' · Grand Final' : ''}</span>
                    <span className="text-brand-muted">{new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(tier.registrationFee || 0)}</span>
                  </li>)}
                </ul>
              </section>}
              <div className="flex flex-wrap items-center gap-3 border-t border-brand-border pt-5">
                {event.isCompleted || event.status === 'COMPLETED'
                  ? <span className="inline-flex min-h-11 items-center gap-2 border border-brand-border px-4 text-sm font-bold text-brand-muted">Pendaftaran ditutup</span>
                  : event.registrationDetails?.availableQuota === 0
                    ? <span className="inline-flex min-h-11 items-center gap-2 border border-brand-border px-4 text-sm font-bold text-brand-muted">Kuota pendaftaran terpenuhi</span>
                    : <Link className="button button-primary inline-flex min-h-11 items-center gap-2 px-5" href={`/events/${encodeURIComponent(event.id)}/register`}>
                      <TicketCheck size={16} aria-hidden="true" /> Daftar event
                    </Link>}
                {event.registrationDetails?.availableQuota != null && event.registrationDetails.availableQuota > 0
                  && <span className="text-xs text-brand-muted">Sisa kuota: {event.registrationDetails.availableQuota}</span>}
              </div>
            </div>
          </article>
        )}
      </section>
    </main>
  );
}
