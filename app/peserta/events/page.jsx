'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, Clipboard, Copy, Eye, MapPin, Plus, Trash2, Users, X } from 'lucide-react';
import ActionButton from '../../../src/components/ActionButton.jsx';
import EventRowCard from '../../../src/components/EventRowCard.jsx';
import IconButton from '../../../src/components/IconButton.jsx';
import { formatEventCompetitionDates } from '../../../src/utils/eventDates.js';
import { compressImageFile } from '../../../src/utils/compress-image.js';

const currency = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

function createTeam(id, tiers) {
  return {
    id,
    teamName: '',
    tierId: tiers[0]?.id || 'default'
  };
}

function eventAvailability(event) {
  if (event.isCompleted || event.status === 'COMPLETED') return 'Selesai';
  const now = Date.now();
  if (event.endsAt && new Date(event.endsAt).getTime() < now) return 'Selesai';
  if (event.startsAt && new Date(event.startsAt).getTime() <= now) return 'Berlangsung';
  return 'Tersedia';
}

export default function ParticipantEventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [sortOrder, setSortOrder] = useState('default');
  const [selected, setSelected] = useState(null);
  const [detailsEvent, setDetailsEvent] = useState(null);
  const [detailsNotice, setDetailsNotice] = useState('');
  const [teams, setTeams] = useState([]);
  const [paymentProof, setPaymentProof] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const totalFee = teams.reduce((total, team) => (
    total + Number(selected?.tiers?.find((tier) => tier.id === team.tierId)?.registrationFee || 0)
  ), 0);

  async function loadEvents() {
    const response = await fetch('/api/participant/events', { credentials: 'include' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Daftar event tidak dapat dimuat.');
    setEvents(result.events);
    return result.events;
  }
  useEffect(() => {
    loadEvents().then((loadedEvents) => {
      const eventId = new URLSearchParams(window.location.search).get('eventId');
      const requestedEvent = loadedEvents.find((event) => event.id === eventId);
      if (requestedEvent) startRegistration(requestedEvent);
    }).catch((requestError) => setError(requestError.message)).finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    if (!detailsEvent) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setDetailsEvent(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [detailsEvent]);

  const visibleEvents = events
    .filter((event) => {
      const matchesSearch = `${event.name} ${event.institution || ''} ${event.location || ''}`
        .toLocaleLowerCase('id-ID').includes(search.trim().toLocaleLowerCase('id-ID'));
      return matchesSearch && (statusFilter === 'Semua' || eventAvailability(event) === statusFilter);
    })
    .sort((left, right) => {
      const leftDate = left.startsAt ? new Date(left.startsAt).getTime() : Number.MAX_SAFE_INTEGER;
      const rightDate = right.startsAt ? new Date(right.startsAt).getTime() : Number.MAX_SAFE_INTEGER;
      if (sortOrder === 'newest' || sortOrder === 'default') return rightDate - leftDate;
      if (sortOrder === 'oldest') return leftDate - rightDate;
      return rightDate - leftDate;
    });
  const pendingEvents = visibleEvents.filter((event) => !event.isCompleted && event.status !== 'COMPLETED');
  const completedEvents = visibleEvents.filter((event) => event.isCompleted || event.status === 'COMPLETED');

  function startRegistration(event) {
    if (event.isCompleted || event.status === 'COMPLETED') return;
    setError('');
    setNotice('');
    setSelected(event);
    setTeams([createTeam(`${Date.now()}-1`, event.tiers || [])]);
    setPaymentProof(null);
  }

  async function copyEventDetail(value, label) {
    try {
      await navigator.clipboard.writeText(value);
      setDetailsNotice(`${label} berhasil disalin.`);
    } catch (copyError) {
      setDetailsNotice(`Tidak dapat menyalin ${label.toLocaleLowerCase('id-ID')}: ${copyError.message}`);
    }
  }

  async function submitRegistration(event) {
    event.preventDefault();
    if (!selected) return;
    const teamNames = teams.map((team) => team.teamName.trim().toLocaleLowerCase('id-ID'));
    if (new Set(teamNames).size !== teamNames.length) {
      setError('Nama pasukan tidak boleh duplikat.');
      return;
    }
    if (totalFee > 0 && !paymentProof) {
      setError('Unggah bukti transfer biaya pendaftaran sebelum mengirim pendaftaran.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const formData = new FormData();
      formData.set('teams', JSON.stringify(teams.map(({ teamName, tierId }) => ({
        teamName: teamName.trim(),
        tierId
      }))));
      if (paymentProof) formData.set('paymentProof', paymentProof.type.startsWith('image/')
        ? await compressImageFile(paymentProof)
        : paymentProof);
      const response = await fetch(`/api/participant/events/${encodeURIComponent(selected.id)}/register`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Pendaftaran gagal.');
      setSelected(null);
      setNotice(result.message);
      await loadEvents();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="participant-page !gap-3">
    <div className="flex flex-wrap items-center justify-between gap-3 !mb-0">
      <div className="min-w-[220px] flex-1">
        <span className="participant-eyebrow">EVENT PESERTA</span><h1 className="my-1 text-xl font-bold md:text-2xl">Daftar Event</h1>
        <p className="m-0 text-xs text-slate-500 dark:text-slate-400">Jelajahi event dan daftarkan tim Anda.</p>
      </div>
      <Link className="participant-outline-button min-h-10" href="/peserta/registrations">Pendaftaran Saya</Link>
      <div className="participant-event-filters participant-events-filter-layout !m-0">
        <label className="participant-event-search"><span className="sr-only">Cari event</span><input className="hud-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari event" /></label>
        <label className="participant-event-select"><span>STATUS</span><select className="hud-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>Semua</option><option>Tersedia</option><option>Berlangsung</option><option>Selesai</option></select></label>
        <label className="participant-event-select"><span>URUTKAN</span><select className="hud-input" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}><option value="default">Default</option><option value="oldest">Tanggal terdekat</option><option value="newest">Tanggal terbaru</option></select></label>
      </div>
    </div>
    {notice && <div className="participant-success" role="status">{notice}</div>}
    {error && !selected && <div className="participant-alert" role="alert">{error}</div>}
    {!loading && <p className="participant-event-count">Menampilkan {visibleEvents.length} dari {events.length} event</p>}
    {loading ? <div className="participant-loading"><span className="loader-orbit" />Memuat katalog event...</div>
      : !visibleEvents.length ? <div className="participant-panel participant-empty">{events.length ? 'Tidak ada event yang sesuai dengan pencarian.' : 'Belum ada event aktif yang dibuka untuk pendaftaran.'}</div>
        : <div className="event-directory-groups">{[['Event Belum Terlaksana', pendingEvents], ['Event Sudah Terlaksana', completedEvents]].map(([title, group]) => group.length > 0 && <section className="event-directory-group" key={title}>
          <h2>{title}</h2>
          <div className="event-row-list">{group.map((event) => {
            const completed = event.isCompleted || event.status === 'COMPLETED';
            const availability = eventAvailability(event);
            return <EventRowCard
              key={event.id}
              className="participant-event-directory-card"
              status={availability}
              statusTone={availability === 'Selesai' ? 'completed' : availability === 'Berlangsung' ? 'active' : 'upcoming'}
              category={event.category || event.institution || 'Event'}
              title={event.name}
              posterUrl={event.posterUrl || ''}
              description={event.description}
              metadata={[
                <><CalendarDays size={14} />{formatEventCompetitionDates(event)}</>,
                <><MapPin size={14} />{event.location || 'Lokasi segera diumumkan'}</>,
                event.registration && <span className={`participant-status status-${event.registration.status.toLowerCase()}`}>Pendaftaran: {event.registration.status}</span>,
              ].filter(Boolean)}
              metrics={[{ label: 'pasukan terdaftar', value: event.participantCount ?? 0 }]}
              actions={<div className="participant-event-action-row">
                <IconButton
                  icon={Eye}
                  label={`Lihat detail ${event.name}`}
                  variant="view"
                  className="participant-event-detail-button"
                  type="button"
                  onClick={() => {
                  setDetailsNotice('');
                  setDetailsEvent(event);
                  }}
                />
                <ActionButton variant="primary" size="sm" className="event-row-cta participant-event-registration-cta" type="button" disabled={completed || event.registrationDetails?.availableQuota === 0} onClick={() => startRegistration(event)}>{completed ? 'Pendaftaran ditutup' : event.registrationDetails?.availableQuota === 0 ? 'Kuota Penuh' : event.registration ? 'Daftarkan Tim' : 'Daftar Event'}{!completed && <ArrowRight size={15} />}</ActionButton>
              </div>}
            />;
          })}</div>
        </section>)}</div>}
        {detailsEvent && <div className="participant-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDetailsEvent(null);
        }}>
          <section className="participant-modal participant-event-detail-modal hud-card" role="dialog" aria-modal="true" aria-labelledby="participant-event-detail-title">
            <button className="participant-modal-close" type="button" aria-label="Tutup detail event" title="Tutup detail event" onClick={() => setDetailsEvent(null)}><X size={18} /></button>
            <span className="participant-eyebrow">{detailsEvent.category || detailsEvent.institution || 'EVENT LOMBA'}</span>
            <h2 id="participant-event-detail-title">{detailsEvent.name}</h2>
            {detailsEvent.posterUrl && <img className="participant-event-detail-poster" src={detailsEvent.posterUrl} alt={`Poster ${detailsEvent.name}`} decoding="async" />}
            <div className="participant-event-meta">
              <span><CalendarDays size={14} />{formatEventCompetitionDates(detailsEvent)}</span>
              <span><MapPin size={14} />{detailsEvent.location || 'Lokasi segera diumumkan'}</span>
              <span><Users size={14} />{detailsEvent.participantCount} pasukan terdaftar</span>
            </div>
            {detailsEvent.description && <p className="participant-event-detail-description">{detailsEvent.description}</p>}
            <section className="participant-event-detail-section">
              <h3>Tingkatan dan biaya pendaftaran</h3>
              <ul>{(detailsEvent.tiers || []).map((tier) => <li key={tier.id}>
                <span>{tier.name}{tier.system === 'GRAND_FINAL' ? ' · Grand Final' : ''}{tier.maxPerformanceTime ? ` · Maks. ${tier.maxPerformanceTime}` : ''}</span>
                <strong>{currency.format(tier.registrationFee || 0)}</strong>
              </li>)}</ul>
            </section>
            <section className="participant-event-detail-section">
              <h3>Informasi pendaftaran</h3>
              <p>{detailsEvent.registrationDetails?.availableQuota == null
                ? 'Kuota tidak terbatas'
                : `Sisa kuota: ${detailsEvent.registrationDetails.availableQuota} dari ${detailsEvent.registrationDetails.quota} pasukan`}</p>
              {detailsEvent.registrationDetails?.rulesUrl && <a href={detailsEvent.registrationDetails.rulesUrl} target="_blank" rel="noreferrer">Buka petunjuk teknis event</a>}
              {(detailsEvent.registrationDetails?.contactPersonName || detailsEvent.registrationDetails?.contactPersonPhone) && <p>
                Kontak panitia: {detailsEvent.registrationDetails.contactPersonName || 'Panitia'}
                {detailsEvent.registrationDetails.contactPersonPhone && <>
                  {` · ${detailsEvent.registrationDetails.contactPersonPhone}`}
                  <IconButton
                    icon={Copy}
                    label="Salin nomor kontak person"
                    variant="neutral"
                    className="participant-event-detail-copy"
                    type="button"
                    onClick={() => copyEventDetail(detailsEvent.registrationDetails.contactPersonPhone, 'Nomor kontak person')}
                  />
                </>}
              </p>}
              {(detailsEvent.registrationDetails?.bankName || detailsEvent.registrationDetails?.bankAccountNumber) && <p>
                Rekening pembayaran: {detailsEvent.registrationDetails.bankName || 'Bank'}
                {detailsEvent.registrationDetails.bankAccountNumber && <>
                  {` · ${detailsEvent.registrationDetails.bankAccountNumber}`}
                  <IconButton
                    icon={Clipboard}
                    label="Salin nomor rekening"
                    variant="neutral"
                    className="participant-event-detail-copy"
                    type="button"
                    onClick={() => copyEventDetail(detailsEvent.registrationDetails.bankAccountNumber, 'Nomor rekening')}
                  />
                </>}
              </p>}
            </section>
            {detailsNotice && <p className="participant-event-detail-notice" role="status">{detailsNotice}</p>}
            <button
              className="participant-button participant-event-registration-cta"
              type="button"
              disabled={detailsEvent.isCompleted || detailsEvent.status === 'COMPLETED' || detailsEvent.registrationDetails?.availableQuota === 0}
              onClick={() => {
                const event = detailsEvent;
                setDetailsEvent(null);
                startRegistration(event);
              }}
            >{detailsEvent.isCompleted || detailsEvent.status === 'COMPLETED'
              ? 'Pendaftaran ditutup'
              : detailsEvent.registrationDetails?.availableQuota === 0
                ? 'Kuota pendaftaran terpenuhi'
                : detailsEvent.registration ? 'Daftarkan Tim' : 'Daftar Event'}<ArrowRight size={16} /></button>
          </section>
        </div>}
        {selected && <div className="participant-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setSelected(null); }}>
      <form className="participant-modal participant-registration-modal hud-card" onSubmit={submitRegistration}>
        <button className="participant-modal-close" type="button" aria-label="Tutup formulir" title="Tutup formulir" onClick={() => setSelected(null)}><X size={18} /></button>
        <span className="participant-eyebrow">PENDAFTARAN PESERTA</span><h2>{selected.name}</h2>
        <p>Data akun menjadi penanggung jawab pendaftaran pasukan.</p>
        {error && <div className="participant-alert" role="alert">{error}</div>}
        <div className="participant-registration-team-list">
          {teams.map((team, index) => <div className="participant-registration-team" key={team.id}>
            <label>Nama Pasukan / Sekolah {teams.length > 1 ? `(${index + 1})` : ''}<input className="hud-input" value={team.teamName} onChange={(event) => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, teamName: event.target.value } : item))} required minLength={2} maxLength={120} placeholder="Masukkan nama pasukan atau sekolah" /></label>
            <label>Tingkatan Yang Didaftarkan<select className="hud-input" value={team.tierId} onChange={(event) => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, tierId: event.target.value } : item))} required>{(selected.tiers || [{ id: 'default', name: 'Tingkat 1', registrationFee: 0 }]).map((tier) => <option key={tier.id} value={tier.id}>{tier.name} · {currency.format(tier.registrationFee || 0)}</option>)}</select></label>
            {teams.length > 1 && <IconButton
              icon={Trash2}
              label={`Hapus pasukan ${team.teamName || index + 1}`}
              variant="danger"
              className="participant-team-remove"
              type="button"
              onClick={() => setTeams((current) => current.filter((item) => item.id !== team.id))}
            />}
          </div>)}
          {teams.length < 10 && <button className="participant-team-add" type="button" onClick={() => setTeams((current) => [...current, createTeam(`${Date.now()}-${current.length + 1}`, selected.tiers || [])])}><Plus size={14} />Tambahkan pasukan lain</button>}
          <small>Tambahkan pasukan jika mendaftarkan lebih dari satu tim.</small>
          <p className="participant-registration-follow-up">Lengkapi logo, dokumen, dan personil di menu Daftar Ulang setelah pendaftaran disetujui.</p>
        </div>
        {selected.registrationDetails?.rulesUrl && <a className="participant-registration-rules" href={selected.registrationDetails.rulesUrl} target="_blank" rel="noreferrer">Buka petunjuk teknis event</a>}
        <div className="participant-registration-total"><span>Total biaya pendaftaran</span><strong>{currency.format(totalFee)}</strong></div>
        {totalFee > 0 && <div className="participant-transfer-details"><strong>Transfer ke rekening panitia</strong><span>{selected.registrationDetails?.bankName || 'Bank'} · {selected.registrationDetails?.bankAccountNumber || 'Nomor rekening belum tersedia'}</span>{selected.registrationDetails?.contactPersonName && <small>a.n. {selected.registrationDetails.contactPersonName}</small>}</div>}
        <label className="participant-proof-upload">Upload bukti pembayaran<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required={totalFee > 0} onChange={(event) => {
          const file = event.target.files?.[0] || null;
          if (file && file.size > 5 * 1024 * 1024) {
            event.target.value = '';
            setPaymentProof(null);
            setError('Ukuran bukti pembayaran maksimal 5 MB.');
            return;
          }
          if (file && !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
            event.target.value = '';
            setPaymentProof(null);
            setError('Bukti pembayaran harus berupa JPEG, PNG, WebP, atau PDF.');
            return;
          }
          setPaymentProof(file);
          setError('');
        }} /><small>{paymentProof?.name || 'JPEG, PNG, WebP, atau PDF · maksimal 5 MB'}</small></label>
        <button className="participant-button" type="submit" disabled={busy || selected.registrationDetails?.availableQuota === 0}>{busy ? 'Mengirim...' : 'Kirim Pendaftaran'}<ArrowRight size={16} /></button>
      </form>
    </div>}
  </section>;
}
