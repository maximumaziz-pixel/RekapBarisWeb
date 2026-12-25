'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { io } from 'socket.io-client';
import { Award, ArrowLeft, CalendarDays, CheckCircle2, ChevronRight, MapPin, Minus, Plus, School, Search, Users, Vote, X } from 'lucide-react';
import { formatPublicDate, formatPublicPrice, openMidtransSnap, requestPublicApi } from '../utils/publicCheckout.js';
import { formatEventCompetitionDates, formatWibDateTime, isEventCompleted } from '../utils/eventDates.js';
import { announceVoteSuccess, orderVotingParticipants } from '../utils/publicVotingLive.js';
import CompetitionParticipantCard from '../components/CompetitionParticipantCard.jsx';
import EventDirectoryCard from '../components/EventDirectoryCard.jsx';
import PublicLiveSupportMarquee from '../components/PublicLiveSupportMarquee.jsx';
import { getParticipantAvatar } from '../utils/participantAvatar.js';
import ThemeSwitcher from '../../components/ThemeSwitcher';

function getEventStatus(event) {
  if (isEventCompleted(event)) return { value: 'completed', label: 'Event Telah Terlaksana' };
  if (event.votingClosed) return { value: 'completed', label: 'Voting Ditutup' };
  const now = Date.now();
  const startsAt = event.startsAt ? new Date(event.startsAt).getTime() : null;
  if (startsAt && now < startsAt) return { value: 'upcoming', label: 'Akan Datang' };
  return { value: 'ongoing', label: 'Berlangsung' };
}

export default function EVotingPage() {
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [eventStatusFilter, setEventStatusFilter] = useState('all');
  const [eventSort, setEventSort] = useState('default');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [selectedTierId, setSelectedTierId] = useState('');
  const [eventDetail, setEventDetail] = useState(null);
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [customer, setCustomer] = useState({ name: '', message: '' });
  const [buyerPhone, setBuyerPhone] = useState('');
  const [proofFile, setProofFile] = useState(null);
  const [manualPaymentSubmitted, setManualPaymentSubmitted] = useState(false);
  const [isQrisPreviewOpen, setIsQrisPreviewOpen] = useState(false);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [pageError, setPageError] = useState('');
  const [paymentMessage, setPaymentMessage] = useState('');
  const [currentTime, setCurrentTime] = useState(Date.now());
  const spokenVoteIds = useRef(new Set());
  const processedRealtimeVoteIds = useRef(new Set());
  const processedReversedVoteIds = useRef(new Set());
  const ownVoteIds = useRef(new Set());

  useEffect(() => {
    const controller = new AbortController();
    requestPublicApi('/api/events', { signal: controller.signal })
      .then(({ events: publicEvents = [] }) => {
        setEvents(publicEvents.filter((event) => ['APPROVED', 'COMPLETED'].includes(event.status)));
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setPageError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingEvents(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selectedEventId) {
      setEventDetail(null);
      return undefined;
    }
    const controller = new AbortController();
    setLoadingDetail(true);
    setEventDetail(null);
    requestPublicApi(`/api/events/${encodeURIComponent(selectedEventId)}`, { signal: controller.signal })
      .then(({ event }) => setEventDetail(event))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setPageError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false);
      });
    return () => controller.abort();
  }, [selectedEventId]);

  useEffect(() => {
    if (!eventDetail?.votingClosedAt && !eventDetail?.tiers?.some((tier) => tier.votingClosedAt)) return undefined;
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [eventDetail?.votingClosedAt, eventDetail?.tiers]);

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = events.filter((event) => {
      const matchesSearch = !query || `${event.name} ${event.institution || ''} ${event.location || ''}`.toLowerCase().includes(query);
      return matchesSearch && (eventStatusFilter === 'all' || getEventStatus(event).value === eventStatusFilter);
    });
    if (eventSort === 'name') return filtered.sort((left, right) => left.name.localeCompare(right.name, 'id'));
    return filtered.sort((left, right) => new Date(right.startsAt || 0).getTime() - new Date(left.startsAt || 0).getTime());
  }, [events, eventSort, eventStatusFilter, search]);
  const upcomingEvents = filteredEvents.filter((event) => !isEventCompleted(event));
  const completedEvents = filteredEvents.filter((event) => isEventCompleted(event));

  const total = (eventDetail?.votePrice || 0) * quantity;
  const votingPaymentMode = eventDetail?.votingPaymentMode
    ?? eventDetail?.votingConfiguration?.paymentMode
    ?? eventDetail?.votingConfiguration?.votingPaymentMode;
  const usesManualQris = votingPaymentMode !== 'MIDTRANS';
  const qrisImageUrl = eventDetail?.qrisImageUrl || '/qris/qris-voting.png';
  const votingTiers = (eventDetail?.tiers || []).filter((tier) => (
    eventDetail?.votingParticipants?.some((participant) => participant.tierId === tier.id)
  ));
  const selectedTier = eventDetail?.tiers?.find((tier) => tier.id === selectedTierId);
  const votingClosedAt = selectedTier?.votingClosedAt || eventDetail?.votingClosedAt;
  const votingClosedBySchedule = Boolean(votingClosedAt
    && currentTime >= new Date(votingClosedAt).getTime());
  const selectedTierClosed = Boolean(selectedTier?.votingClosed || votingClosedBySchedule);
  const allTiersClosed = Boolean(votingTiers.length
    && votingTiers.every((tier) => tier.votingClosed
      || (tier.votingClosedAt && currentTime >= new Date(tier.votingClosedAt).getTime())));
  const votingClosed = Boolean(eventDetail && (
    eventDetail.isCompleted
    || eventDetail.status === 'COMPLETED'
    || (selectedTier ? selectedTierClosed : votingClosedBySchedule || allTiersClosed)
  ));
  const votingUnavailable = Boolean(eventDetail && (
    votingClosed || eventDetail.votingFeatureEnabled === false || eventDetail.votingEnabled !== true
  ));
  const currentStep = selectedEventId ? selectedTierId ? 3 : 2 : 1;
  const visibleParticipants = useMemo(() => {
    return orderVotingParticipants((eventDetail?.votingParticipants || [])
      .filter((participant) => selectedTierId && participant.tierId === selectedTierId));
  }, [eventDetail, selectedTierId]);
  const hasVotingStandings = visibleParticipants.some((participant) => Number(participant.votes) > 0);

  useEffect(() => {
    if (!isQrisPreviewOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsQrisPreviewOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isQrisPreviewOpen]);

  useEffect(() => {
    if (!selectedEventId || !selectedTierId) return undefined;

    const socket = io();
    socket.emit('voting:subscribe', { eventId: selectedEventId });
    const handleVote = (vote) => {
      if (vote?.eventId !== selectedEventId || !vote.paymentId || !vote.registrationId) return;

      if (!processedRealtimeVoteIds.current.has(vote.paymentId)) {
        processedRealtimeVoteIds.current.add(vote.paymentId);
        setEventDetail((current) => current && ({
          ...current,
          votingParticipants: current.votingParticipants.map((participant) => (
            participant.id === vote.registrationId
              ? { ...participant, votes: (Number(participant.votes) || 0) + vote.quantity }
              : participant
          )),
        }));
      }

      if (!spokenVoteIds.current.has(vote.paymentId)) {
        spokenVoteIds.current.add(vote.paymentId);
        announceVoteSuccess({
          participantName: vote.participantName,
          supporterName: vote.supporterName,
          supportMessage: vote.supportMessage,
          quantity: vote.quantity,
          own: ownVoteIds.current.has(vote.paymentId),
        });
      }
    };
    const handleVoteReversed = (vote) => {
      if (vote?.eventId !== selectedEventId || !vote.paymentId || !vote.registrationId) return;
      if (processedReversedVoteIds.current.has(vote.paymentId)) return;
      processedReversedVoteIds.current.add(vote.paymentId);
      setEventDetail((current) => current && ({
        ...current,
        votingParticipants: current.votingParticipants.map((participant) => (
          participant.id === vote.registrationId
            ? { ...participant, votes: Math.max(0, (Number(participant.votes) || 0) - vote.quantity) }
            : participant
        )),
      }));
    };
    const handleSupportMessage = (message) => {
      if (message?.eventId !== selectedEventId || !message.paymentId) return;
      setEventDetail((current) => current && ({
        ...current,
        supportMessages: [
          message,
          ...(current.supportMessages || []).filter((item) => item.id !== message.paymentId),
        ].slice(0, 30),
      }));
    };
    socket.on('public-voting:vote', handleVote);
    socket.on('public-voting:vote-reversed', handleVoteReversed);
    socket.on('public-support:message', handleSupportMessage);

    return () => {
      socket.off('public-voting:vote', handleVote);
      socket.off('public-voting:vote-reversed', handleVoteReversed);
      socket.off('public-support:message', handleSupportMessage);
      socket.disconnect();
    };
  }, [selectedEventId, selectedTierId]);

  function announceOwnVote(paymentId, participantName, voteQuantity) {
    if (!paymentId || spokenVoteIds.current.has(paymentId)) return;
    spokenVoteIds.current.add(paymentId);
    announceVoteSuccess({
      participantName,
      supporterName: customer.name.trim(),
      supportMessage: customer.message.trim(),
      quantity: voteQuantity,
      own: true,
    });
  }

  async function payVote(event) {
    event.preventDefault();
    setError('');
    setPaymentMessage('');
    if (votingClosed) {
      setError('Sesi E-Voting telah ditutup. Vote baru tidak dapat diproses.');
      return;
    }
    if (!customer.name.trim() || customer.name.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (usesManualQris) {
      if (!buyerPhone.trim()) {
        setError('Nomor WhatsApp wajib diisi untuk verifikasi pembayaran.');
        return;
      }
      if (!proofFile) {
        setError('Unggah bukti transaksi terlebih dahulu.');
        return;
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(proofFile.type) || proofFile.size > 5 * 1024 * 1024) {
        setError('Bukti transaksi harus berupa JPG, PNG, atau WebP maksimal 5 MB.');
        return;
      }
    }
    setProcessing(true);
    try {
      if (usesManualQris) {
        const formData = new FormData();
        formData.append('eventId', eventDetail.id);
        formData.append('registrationId', selectedParticipant.id);
        formData.append('tierId', selectedTierId);
        formData.append('quantity', String(quantity));
        formData.append('buyerName', customer.name.trim());
        formData.append('buyerPhone', buyerPhone.trim());
        formData.append('supportMessage', customer.message.trim());
        formData.append('proof', proofFile);
        const result = await requestPublicApi('/api/payments/vote/manual', { method: 'POST', body: formData });
        setManualPaymentSubmitted(true);
        setPaymentMessage(`Bukti pembayaran ${formatPublicPrice(result.amount)} berhasil dikirim. Admin sedang memverifikasi transaksi; vote baru dihitung setelah disetujui.`);
        return;
      }
      const checkout = await requestPublicApi('/api/payments/vote', {
        method: 'POST',
        body: JSON.stringify({
          eventId: eventDetail.id,
          registrationId: selectedParticipant.id,
          tierId: selectedTierId,
          quantity,
          buyerName: customer.name.trim(),
          supportMessage: customer.message.trim(),
        }),
      });
      if (checkout.paymentId) ownVoteIds.current.add(checkout.paymentId);
      await openMidtransSnap(checkout.token, checkout.clientKey, checkout.isProduction, {
        onSuccess: () => {
          setPaymentMessage('Pembayaran berhasil diterima. Terima kasih telah memberikan suara!');
          announceOwnVote(checkout.paymentId, selectedParticipant.teamName || selectedParticipant.name, quantity);
        },
        onPending: () => setPaymentMessage('Pembayaran menunggu konfirmasi. Selesaikan QRIS pada jendela pembayaran.'),
        onError: () => {
          ownVoteIds.current.delete(checkout.paymentId);
          setError('Pembayaran gagal diproses. Silakan coba kembali atau pilih metode pembayaran lain.');
        },
        onClose: () => setPaymentMessage('Jendela pembayaran ditutup. Anda dapat melanjutkan pembayaran kembali.'),
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setProcessing(false);
    }
  }

  function chooseParticipant(participant) {
    setSelectedParticipant(participant);
    setQuantity(1);
    setCustomer((current) => ({ ...current, message: '' }));
    setBuyerPhone('');
    setProofFile(null);
    setManualPaymentSubmitted(false);
    setIsQrisPreviewOpen(false);
    setError('');
    setPaymentMessage('');
  }

  return (
    <main className="public-voting-page">
      <div className="public-page-shell">
        <PublicLiveSupportMarquee messages={(eventDetail?.supportMessages || [])
          .filter((message) => visibleParticipants.some((participant) => participant.id === message.registrationId))} />
        <header className="public-page-heading">
          <div className="public-page-heading-top">
            <p className="public-brand-line">REKAP BARIS / E-VOTING</p>
            <div className="public-page-heading-actions public-home-navigation">
              <Link className="public-home-return" href="/" aria-label="Kembali ke Home"><ArrowLeft size={17} /><span className="public-home-return-label">Kembali ke Home</span></Link>
              <span className="public-directory-badge"><i /> DIREKTORI EVENT</span>
              <ThemeSwitcher compact className="hud-theme-switcher--nav" />
            </div>
          </div>
          <div className="public-page-title-row">
            <div>
              {eventDetail && <button type="button" className="public-breadcrumb" onClick={() => {
                if (selectedTierId) { setSelectedTierId(''); setSelectedParticipant(null); }
                else { setSelectedEventId(''); setEventDetail(null); }
              }}>← Kembali ke {selectedTierId ? 'Tingkatan' : 'Daftar Event'}</button>}
              {eventDetail && <p className="public-selected-event"><CalendarDays size={17} /> Event Terpilih: {eventDetail.name}{selectedTierId ? ` — ${votingTiers.find((tier) => tier.id === selectedTierId)?.name || ''}` : ''}</p>}
              <h1>{!selectedEventId ? 'Dukung Pasukan Pilihanmu.' : !selectedTierId ? 'Pilih Tingkatan Kompetisi' : 'Beri Vote Pasukan Pilihanmu'}</h1>
              <p>{!selectedEventId
                ? 'Jelajahi event dan kompetisi yang bekerja sama.'
                : !selectedTierId
                  ? `Pilih tingkatan peserta pada event ${eventDetail?.name || ''} untuk melihat daftar tim dan memberi vote.`
                  : `Pilih tim jagoanmu di tingkat ${votingTiers.find((tier) => tier.id === selectedTierId)?.name || ''}. Voting bisa dilakukan langsung tanpa login.`}</p>
            </div>
            {!selectedEventId && <div className="public-event-count"><strong>{String(filteredEvents.length).padStart(2, '0')}</strong><span>event terkurasi</span></div>}
          </div>
        </header>

        {pageError && <p role="alert" className="public-page-error">{pageError}</p>}
        <nav className="public-checkout-steps" aria-label="Tahapan E-Voting">
          {['Pilih Event Aktif', 'Pilih Tingkatan', 'Beri Vote'].map((label, index) => {
            const step = index + 1;
            return <div key={label} className={`public-checkout-step${step === currentStep ? ' is-active' : ''}${step < currentStep ? ' is-complete' : ''}`} aria-current={step === currentStep ? 'step' : undefined}>
              <span>{step < currentStep ? <CheckCircle2 size={18} /> : String(step).padStart(2, '0')}</span>
              <strong>Langkah {step}: {label}</strong>
              {step < 3 && <ChevronRight size={18} className="public-step-arrow" />}
            </div>;
          })}
        </nav>
        {!selectedEventId ? (
          <section className="public-event-section">
            <div className="public-event-toolbar">
              <label className="public-search-field"><Search size={20} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari event atau penyelenggara..." /></label>
              <label className="public-filter-field">Status
                <select value={eventStatusFilter} onChange={(event) => setEventStatusFilter(event.target.value)}>
                  <option value="all">Semua</option><option value="ongoing">Berlangsung</option><option value="upcoming">Akan Datang</option><option value="completed">Selesai</option>
                </select>
              </label>
              <label className="public-filter-field">Urutkan
                <select value={eventSort} onChange={(event) => setEventSort(event.target.value)}>
                  <option value="default">Default</option><option value="date">Tanggal</option><option value="name">Nama Event</option>
                </select>
              </label>
            </div>
            {loadingEvents && <p className="public-empty-state">Memuat daftar event...</p>}
            {!loadingEvents && filteredEvents.length > 0 && <div className="public-event-list-sections">
              {[
                { title: 'Event Belum Terlaksana', items: upcomingEvents },
                { title: 'Event Sudah Terlaksana', items: completedEvents }
              ].filter((section) => section.items.length > 0).map((section) => (
                <section className="public-event-list-section" key={section.title}>
                  <header className="public-event-list-heading"><h2>{section.title}</h2><span>{section.items.length} event</span></header>
                  <div className="voting-event-choices event-grid public-event-card-grid">
                    {section.items.map((event, index) => <EventDirectoryCard
                      key={event.id}
                      event={event}
                      index={index}
                      action="Mulai Voting"
                      disabled={event.votingFeatureEnabled === false || isEventCompleted(event)}
                      onClick={() => { setSelectedEventId(event.id); setSelectedTierId(''); setSelectedParticipant(null); setPageError(''); setError(''); setPaymentMessage(''); }}
                    />)}
                  </div>
                </section>
              ))}
            </div>}
            {!loadingEvents && filteredEvents.length === 0 && <p className="public-empty-state">Event voting belum tersedia.</p>}
            <p className="public-verification-note"><CheckCircle2 size={16} /> Event ditampilkan setelah melewati verifikasi tim Rekap Baris.</p>
          </section>
        ) : loadingDetail ? <p className="public-empty-state">Memuat detail event...</p> : eventDetail && !selectedTierId ? (
          <section className="public-tier-section">
            <div className="public-tier-grid">
              {!votingTiers.length && <p className="public-empty-state">Belum ada peserta nominasi untuk event ini.</p>}
              {votingTiers.map((tier, index) => {
                const participantCount = eventDetail.votingParticipants.filter((participant) => participant.tierId === tier.id).length;
                const badge = tier.system === 'GRAND_FINAL' || /purna|umum/i.test(tier.name) ? 'PURNA / UMUM' : tier.name.toUpperCase();
                return <button key={tier.id} type="button" className={`public-tier-card tier-color-${index % 4}`} onClick={() => { setSelectedTierId(tier.id); setSelectedParticipant(null); }}>
                  <span className="public-tier-icon">{tier.system === 'GRAND_FINAL' || /purna|umum/i.test(tier.name) ? <Award size={28} /> : <School size={28} />}</span>
                  <span className="public-tier-badge">{badge}</span>
                  <strong>{tier.name}</strong>
                  <small>{tier.description || `Kompetisi lomba baris-berbaris tingkat ${tier.name}`}</small>
                  <span className="public-tier-meta"><span><Users size={15} /> {participantCount} Tim Terdaftar</span><span>Status: {tier.votingClosed || (tier.votingClosedAt && currentTime >= new Date(tier.votingClosedAt).getTime()) ? 'Voting Ditutup · Hasil Tersedia' : 'Terbuka'}</span></span>
                  <span className="voting-event-action">{tier.votingClosed || (tier.votingClosedAt && currentTime >= new Date(tier.votingClosedAt).getTime()) ? 'Lihat Hasil' : 'Pilih Tingkatan'} <ChevronRight size={16} /></span>
                </button>;
              })}
            </div>
            <p className="public-verification-note"><CheckCircle2 size={16} /> Event ditampilkan setelah melewati verifikasi tim Rekap Baris.</p>
          </section>
        ) : eventDetail && (
          <section className="public-voting-results">
            {votingUnavailable && <p className="public-page-error" role="status">
              {eventDetail.votingFeatureEnabled === false
                ? 'E-Voting dinonaktifkan oleh penyelenggara.'
                : !eventDetail.votingEnabled
                  ? 'E-Voting belum tersedia untuk event ini.'
                  : votingClosedBySchedule
                ? `E-Voting telah ditutup otomatis sesuai jadwal ${formatWibDateTime(votingClosedAt)}.`
                : 'E-Voting telah ditutup karena event telah selesai.'}
              {votingClosed && ' '} {votingClosed && 'Rekap perolehan vote akhir tetap ditampilkan.'}
            </p>}
            <div className="public-results-heading">
              <div><p>{eventDetail.name} · {votingTiers.find((tier) => tier.id === selectedTierId)?.name}</p><h2>Daftar Pasukan</h2></div>
              <span>Harga per vote <strong>{formatPublicPrice(eventDetail.votePrice)}</strong></span>
            </div>
            <div className="leaderboard-card-list">
              {visibleParticipants.map((participant, index) => <CompetitionParticipantCard
                key={`${participant.id}-${participant.tierId}`}
                participant={{ ...participant, profilePhotoUrl: getParticipantAvatar(participant) }}
                rank={index + 1}
                showRankMedal={hasVotingStandings}
                displayNumber
                tierName={participant.tierName}
                metricLabel="Perolehan Sementara"
                metricValue={participant.votes}
                actionLabel="Beri Vote"
                actionDisabled={votingUnavailable}
                onAction={() => chooseParticipant(participant)}
              />)}
              {!visibleParticipants.length && <p className="public-empty-state">Belum ada peserta yang dikonfigurasi untuk tingkatan ini.</p>}
            </div>
          </section>
        )}
      </div>

      {selectedParticipant && eventDetail && !votingUnavailable && (
        <div className="public-checkout-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !processing) setSelectedParticipant(null); }}>
          <section className="public-checkout-panel" role="dialog" aria-modal="true" aria-labelledby="vote-checkout-title">
            <header className="public-checkout-heading">
              <div><p className="text-xs font-bold uppercase tracking-wider text-brand-gold">Guest Checkout · Tanpa Login</p><h2 id="vote-checkout-title">Beri Vote</h2></div>
              <button type="button" aria-label="Tutup form" disabled={processing} onClick={() => setSelectedParticipant(null)} className="public-checkout-close"><X size={20} /></button>
            </header>
            <div className="public-checkout-choice">
              <span>Beri Vote:</span>
              <strong>{selectedParticipant.teamName || selectedParticipant.name}</strong>
              <small>No. Tampil: {selectedParticipant.number == null ? '—' : String(selectedParticipant.number).padStart(2, '0')} · {selectedParticipant.tierName}</small>
            </div>
            <form onSubmit={payVote}>
              <div className="public-quantity-section">
                <span>Jumlah Vote</span>
                <div className="public-quantity-control" role="group" aria-label="Jumlah vote">
                  <button type="button" aria-label="Kurangi jumlah vote" disabled={quantity <= 1 || processing} onClick={() => setQuantity((current) => Math.max(1, current - 1))}><Minus size={16} /></button>
                  <output aria-live="polite">{quantity}</output>
                  <button type="button" aria-label="Tambah jumlah vote" disabled={quantity >= 10 || processing} onClick={() => setQuantity((current) => Math.min(10, current + 1))}><Plus size={16} /></button>
                  <span>Vote</span>
                </div>
                <small>Harga per Vote: {formatPublicPrice(eventDetail.votePrice)}</small>
              </div>
              {usesManualQris && <section className="public-manual-qris-payment">
                <div className="public-manual-qris-heading">
                  <div><strong>Pembayaran QRIS Manual</strong><small>{eventDetail.qrisMerchantName || 'Pindai barcode untuk membayar'}</small></div>
                </div>
                <button type="button" className="public-manual-qris-image-button" onClick={() => setIsQrisPreviewOpen(true)} aria-label="Perbesar barcode QRIS">
                  <img src={qrisImageUrl} alt="Barcode pembayaran QRIS" />
                  <span>Ketuk barcode untuk memperbesar</span>
                </button>
                <a className="public-qris-download" href={qrisImageUrl} download>Unduh barcode QRIS</a>
                {eventDetail.qrisInstructions && <p>{eventDetail.qrisInstructions}</p>}
                <ol>
                  <li>Pindai QRIS dan transfer tepat sebesar total pembayaran.</li>
                  <li>Isi nama pengirim dan nomor WhatsApp, lalu unggah bukti transaksi.</li>
                  <li>Vote masuk setelah pembayaran diverifikasi admin.</li>
                </ol>
              </section>}
              <div className="public-checkout-fields">
                <label>Nama Lengkap (Pembeli/Pendukung)
                  <input autoComplete="name" required minLength="2" maxLength="120" value={customer.name} onChange={(event) => setCustomer((current) => ({ ...current, name: event.target.value }))} placeholder="Masukkan nama Anda" className="hud-input" />
                </label>
                {usesManualQris && <>
                  <label>Nomor WhatsApp
                    <input type="tel" autoComplete="tel" required minLength="8" maxLength="30" value={buyerPhone} onChange={(event) => setBuyerPhone(event.target.value)} placeholder="08xxxxxxxxxx" className="hud-input" />
                  </label>
                  <label>Bukti transaksi (JPG, PNG, WebP · maks. 5 MB)
                    <input type="file" required accept="image/jpeg,image/png,image/webp" disabled={manualPaymentSubmitted || processing} onChange={(event) => {
                      const file = event.target.files?.[0] || null;
                      if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)) {
                        setProofFile(null);
                        setError('Bukti transaksi harus berupa JPG, PNG, atau WebP maksimal 5 MB.');
                        event.target.value = '';
                        return;
                      }
                      setError('');
                      setProofFile(file);
                    }} />
                    {proofFile && <small>{proofFile.name}</small>}
                  </label>
                </>}
                <label>Pesan Dukungan
                  <textarea maxLength={280} value={customer.message} onChange={(event) => setCustomer((current) => ({ ...current, message: event.target.value }))} placeholder="Tulis pesan dukungan untuk pasukan" className="hud-input" rows={3} />
                </label>
              </div>
              <div className="public-checkout-total"><span>Total Pembayaran:</span><strong>{formatPublicPrice(total)}</strong></div>
              <p className="public-checkout-validation">{usesManualQris ? 'Pastikan jumlah transfer sesuai total di atas. Admin akan memverifikasi bukti sebelum vote dihitung.' : 'Total akhir dihitung dan divalidasi Express dari harga vote event.'}</p>
              {error && <p role="alert" className="mt-4 rounded-md bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
              {paymentMessage && <p role="status" className="mt-4 rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700">{paymentMessage}</p>}
              <button type="submit" disabled={processing || manualPaymentSubmitted || !eventDetail.votePrice || !selectedTierId} className="public-checkout-submit">
                <CheckCircle2 size={18} />{processing ? 'Mengirim Bukti...' : manualPaymentSubmitted ? 'Bukti Terkirim' : usesManualQris ? 'Kirim Bukti Pembayaran' : 'Lanjutkan Pembayaran'}
              </button>
            </form>
          </section>
        </div>
      )}
      {isQrisPreviewOpen && <div className="public-qris-preview-overlay" role="presentation" onClick={() => setIsQrisPreviewOpen(false)}>
        <section role="dialog" aria-modal="true" aria-label="Barcode QRIS ukuran besar" onClick={(event) => event.stopPropagation()}>
          <button type="button" aria-label="Tutup barcode QRIS" onClick={() => setIsQrisPreviewOpen(false)}><X size={20} /></button>
          <strong>{eventDetail?.qrisMerchantName || eventDetail?.name}</strong>
          <img src={qrisImageUrl} alt="Barcode QRIS untuk pembayaran vote" />
          <a href={qrisImageUrl} download>Unduh barcode</a>
        </section>
      </div>}
    </main>
  );
}
