'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, MapPin, Plus, Trash2, Users, X } from 'lucide-react';
import ActionButton from '../../../src/components/ActionButton.jsx';
import { formatEventCompetitionDates } from '../../../src/utils/eventDates.js';
import { compressImageFile } from '../../../src/utils/compress-image.js';

const currency = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

function createTeam(id, tiers) {
  return {
    id,
    teamName: '',
    tierId: tiers[0]?.id || 'default',
    teamLogo: null,
    supportingDocument: null,
    members: [{ name: '', nisn: '', gender: '', position: 'PASUKAN', photo: null }]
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
    if (teams.some((team) => !team.teamLogo)) {
      setError('Unggah logo atau foto pasukan untuk setiap tim.');
      return;
    }
    if (teams.some((team) => team.members.length < 1 || team.members.length > 30
      || team.members.some((member) => member.name.trim().length < 2 || !member.gender || !member.position || !member.photo))) {
      setError('Lengkapi nama, jenis kelamin, posisi, dan foto untuk setiap personil (1–30 orang per tim).');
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
      formData.set('teams', JSON.stringify(teams.map(({ teamName, tierId, members }) => ({
        teamName: teamName.trim(),
        tierId,
        members: members.map(({ name, nisn, gender, position }) => ({
          name: name.trim(), nisn: nisn.trim(), gender, position
        }))
      }))));
      for (const [teamIndex, team] of teams.entries()) {
        formData.set(`teamLogo-${teamIndex}`, await compressImageFile(team.teamLogo));
        if (team.supportingDocument) {
          formData.set(`supportingDocument-${teamIndex}`, team.supportingDocument.type.startsWith('image/')
            ? await compressImageFile(team.supportingDocument)
            : team.supportingDocument);
        }
        for (const [memberIndex, member] of team.members.entries()) {
          formData.set(`photo-${teamIndex}-${memberIndex}`, await compressImageFile(member.photo));
        }
      }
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
          <div className="participant-event-grid !grid-cols-1 !gap-3 md:!grid-cols-2 md:!gap-4 lg:!gap-6">{group.map((event) => {
            const completed = event.isCompleted || event.status === 'COMPLETED';
            return <article className="participant-event-card event-card-consistent hud-card !grid-cols-1 !rounded-2xl !border-slate-200/80 dark:!border-white/10 md:!grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]" key={event.id}>
              <div className="participant-event-poster !hidden md:!grid">{event.posterUrl ? <img src={event.posterUrl} alt={`Poster ${event.name}`} decoding="async" loading="lazy" /> : <span>REKAP BARIS</span>}</div>
              <div className="participant-event-copy !gap-3 !p-4 md:!p-5 lg:!p-6">
                <span className="participant-eyebrow line-clamp-1">{event.institution || 'Penyelenggara event'}</span>
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <h2 className="min-w-0 flex-1 line-clamp-2 !text-base">{event.name}</h2>
                  <span className={`participant-event-category event-${eventAvailability(event).toLowerCase()} !static shrink-0 !px-2 !py-1 !text-[10px]`}>{eventAvailability(event)}</span>
                </div>
                {event.description && <p className="!min-h-0 line-clamp-2 !text-xs">{event.description}</p>}
                <div className="participant-event-meta [&>span]:!text-xs"><span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span><span><MapPin size={14} />{event.location || 'Lokasi segera diumumkan'}</span><span><Users size={14} />{event.participantCount} pasukan terdaftar</span></div>
                {event.registration && <span className={`participant-status status-${event.registration.status.toLowerCase()}`}>Pendaftaran: {event.registration.status}</span>}
                  <div className="participant-event-action-row grid grid-cols-2 gap-2">
                    <ActionButton variant="secondary" size="sm" className="min-h-12 !h-12 px-2 text-xs" type="button" onClick={() => {
                      setDetailsNotice('');
                      setDetailsEvent(event);
                    }}>Detail</ActionButton>
                    <ActionButton variant="primary" size="sm" className="min-h-12 !h-12 w-full px-2 text-xs" type="button" disabled={completed || event.registrationDetails?.availableQuota === 0} onClick={() => startRegistration(event)}>{completed ? 'Pendaftaran ditutup' : event.registrationDetails?.availableQuota === 0 ? 'Kuota Penuh' : event.registration ? 'Tambah Tim' : 'Daftar Event'}{!completed && <ArrowRight size={15} />}</ActionButton>
                  </div>
                </div>
            </article>;
          })}</div>
        </section>)}</div>}
        {detailsEvent && <div className="participant-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDetailsEvent(null);
        }}>
          <section className="participant-modal participant-event-detail-modal hud-card" role="dialog" aria-modal="true" aria-labelledby="participant-event-detail-title">
            <button className="participant-modal-close" type="button" aria-label="Tutup detail event" onClick={() => setDetailsEvent(null)}><X size={18} /></button>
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
                  <button className="participant-event-detail-copy" type="button" onClick={() => copyEventDetail(detailsEvent.registrationDetails.contactPersonPhone, 'Nomor kontak person')}>Salin nomor</button>
                </>}
              </p>}
              {(detailsEvent.registrationDetails?.bankName || detailsEvent.registrationDetails?.bankAccountNumber) && <p>
                Rekening pembayaran: {detailsEvent.registrationDetails.bankName || 'Bank'}
                {detailsEvent.registrationDetails.bankAccountNumber && <>
                  {` · ${detailsEvent.registrationDetails.bankAccountNumber}`}
                  <button className="participant-event-detail-copy" type="button" onClick={() => copyEventDetail(detailsEvent.registrationDetails.bankAccountNumber, 'Nomor rekening')}>Salin rekening</button>
                </>}
              </p>}
            </section>
            {detailsNotice && <p className="participant-event-detail-notice" role="status">{detailsNotice}</p>}
            <button
              className="participant-button"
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
                : detailsEvent.registration ? 'Tambahkan Tim' : 'Daftar event'}<ArrowRight size={16} /></button>
          </section>
        </div>}
        {selected && <div className="participant-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setSelected(null); }}>
      <form className="participant-modal participant-registration-modal hud-card" onSubmit={submitRegistration}>
        <button className="participant-modal-close" type="button" aria-label="Tutup formulir" onClick={() => setSelected(null)}><X size={18} /></button>
        <span className="participant-eyebrow">PENDAFTARAN PESERTA</span><h2>{selected.name}</h2><p>Data akun digunakan sebagai penanggung jawab pendaftaran pasukan.</p>
        {error && <div className="participant-alert" role="alert">{error}</div>}
        <div className="participant-registration-team-list">
          {teams.map((team, index) => <div className="participant-registration-team" key={team.id}>
            <label>Nama Pasukan / Sekolah {teams.length > 1 ? `(${index + 1})` : ''}<input className="hud-input" value={team.teamName} onChange={(event) => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, teamName: event.target.value } : item))} required minLength={2} maxLength={120} placeholder="Masukkan nama pasukan atau sekolah" /></label>
            <label>Tingkatan yang didaftarkan<select className="hud-input" value={team.tierId} onChange={(event) => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, tierId: event.target.value } : item))}>{(selected.tiers || [{ id: 'default', name: 'Tingkat 1', registrationFee: 0 }]).map((tier) => <option key={tier.id} value={tier.id}>{tier.name} · {currency.format(tier.registrationFee || 0)}</option>)}</select></label>
            {teams.length > 1 && <button className="participant-team-remove" type="button" aria-label={`Hapus pasukan ${index + 1}`} onClick={() => setTeams((current) => current.filter((item) => item.id !== team.id))}><Trash2 size={15} /></button>}
            <section className="participant-registration-team-files">
              <label>Logo / foto pasukan<input className="hud-input" type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => {
                const file = event.target.files?.[0] || null;
                if (file && (file.size > 3 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
                  event.target.value = '';
                  setError('Logo pasukan harus JPEG, PNG, atau WebP dengan ukuran maksimal 3 MB.');
                  return;
                }
                setTeams((current) => current.map((item) => item.id === team.id ? { ...item, teamLogo: file } : item));
                setError('');
              }} /><small>{team.teamLogo?.name || 'JPEG, PNG, atau WebP · maksimal 3 MB'}</small></label>
              <label>Dokumen pendukung (opsional)<input className="hud-input" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => {
                const file = event.target.files?.[0] || null;
                if (file && (file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type))) {
                  event.target.value = '';
                  setError('Dokumen harus JPEG, PNG, WebP, atau PDF dengan ukuran maksimal 5 MB.');
                  return;
                }
                setTeams((current) => current.map((item) => item.id === team.id ? { ...item, supportingDocument: file } : item));
                setError('');
              }} /><small>{team.supportingDocument?.name || 'Surat rekomendasi / tugas'}</small></label>
            </section>
            <div className="participant-registration-members">
              <strong>Data personil ({team.members.length}/30)</strong>
              {team.members.map((member, memberIndex) => <div className="participant-registration-member" key={`${team.id}-member-${memberIndex}`}>
                <label>Nama lengkap<input className="hud-input" value={member.name} required minLength={2} maxLength={120} onChange={(event) => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, members: item.members.map((entry, entryIndex) => entryIndex === memberIndex ? { ...entry, name: event.target.value } : entry) } : item))} /></label>
                <label>NISN<input className="hud-input" inputMode="numeric" maxLength={20} value={member.nisn} onChange={(event) => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, members: item.members.map((entry, entryIndex) => entryIndex === memberIndex ? { ...entry, nisn: event.target.value.replace(/\D/g, '') } : entry) } : item))} /></label>
                <label>Jenis kelamin<select className="hud-input" required value={member.gender} onChange={(event) => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, members: item.members.map((entry, entryIndex) => entryIndex === memberIndex ? { ...entry, gender: event.target.value } : entry) } : item))}><option value="">Pilih</option><option value="LAKI_LAKI">Laki-laki</option><option value="PEREMPUAN">Perempuan</option></select></label>
                <label>Posisi<select className="hud-input" required value={member.position} onChange={(event) => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, members: item.members.map((entry, entryIndex) => entryIndex === memberIndex ? { ...entry, position: event.target.value } : entry) } : item))}>{[['KOMANDAN', 'Komandan'], ['DANTON', 'Danton'], ['PASUKAN', 'Pasukan'], ['PELATIH', 'Pelatih'], ['MANAJER', 'Manajer'], ['OFFICIAL', 'Official']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label>Foto personil<input className="hud-input" type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => {
                  const file = event.target.files?.[0] || null;
                  if (file && (file.size > 2 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
                    event.target.value = '';
                    setError('Foto personil harus JPEG, PNG, atau WebP dengan ukuran maksimal 2 MB.');
                    return;
                  }
                  setTeams((current) => current.map((item) => item.id === team.id ? { ...item, members: item.members.map((entry, entryIndex) => entryIndex === memberIndex ? { ...entry, photo: file } : entry) } : item));
                  setError('');
                }} /><small>{member.photo?.name || 'JPEG, PNG, atau WebP · maks. 2 MB'}</small></label>
                {team.members.length > 1 && <button className="participant-team-remove" type="button" aria-label={`Hapus personil ${memberIndex + 1}`} onClick={() => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, members: item.members.filter((_, entryIndex) => entryIndex !== memberIndex) } : item))}><Trash2 size={15} /></button>}
              </div>)}
              <button className="participant-team-add" type="button" disabled={team.members.length >= 30} onClick={() => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, members: [...item.members, { name: '', nisn: '', gender: '', position: 'PASUKAN', photo: null }] } : item))}><Plus size={14} />Tambah personil</button>
            </div>
          </div>)}
          {teams.length < 10 && <button className="participant-team-add" type="button" onClick={() => setTeams((current) => [...current, createTeam(`${Date.now()}-${current.length + 1}`, selected.tiers || [])])}><Plus size={14} />Tambahkan pasukan lain</button>}
          <small>Tambahkan pasukan jika mendaftarkan lebih dari satu tim.</small>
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
