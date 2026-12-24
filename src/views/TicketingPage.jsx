'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { io } from 'socket.io-client';
import { Award, ArrowLeft, CalendarDays, CheckCircle2, ChevronRight, MapPin, Minus, Plus, School, Search, Ticket, Users, X } from 'lucide-react';
import { formatPublicDate, formatPublicPrice, openMidtransSnap, requestPublicApi } from '../utils/publicCheckout.js';
import { formatDateDdMmYyyy, formatEventCompetitionDates } from '../utils/eventDates.js';
import { orderTicketParticipants } from '../utils/publicVotingLive.js';
import CompetitionParticipantCard from '../components/CompetitionParticipantCard.jsx';
import EventDirectoryCard from '../components/EventDirectoryCard.jsx';
import PublicLiveSupportMarquee from '../components/PublicLiveSupportMarquee.jsx';
import ThemeSwitcher from '../../components/ThemeSwitcher';

function getEventStatus(event) {
  if (event.isCompleted || event.status === 'COMPLETED') return { value: 'completed', label: 'Event Telah Terlaksana' };
  const now = Date.now();
  const startsAt = event.startsAt ? new Date(event.startsAt).getTime() : null;
  const endsAt = event.endsAt ? new Date(event.endsAt).getTime() : null;
  if (startsAt && now < startsAt) return { value: 'upcoming', label: 'Akan Datang' };
  if (endsAt && now > endsAt) return { value: 'completed', label: 'Selesai' };
  return { value: 'ongoing', label: 'Berlangsung' };
}

export default function TicketingPage() {
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [eventStatusFilter, setEventStatusFilter] = useState('all');
  const [eventSort, setEventSort] = useState('default');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [eventDetail, setEventDetail] = useState(null);
  const [selectedTierId, setSelectedTierId] = useState('');
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [selectedTicketId, setSelectedTicketId] = useState('');
  const [scheduleId, setScheduleId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [customer, setCustomer] = useState({ name: '', message: '' });
  const [ticketReceipt, setTicketReceipt] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [pageError, setPageError] = useState('');
  const [paymentMessage, setPaymentMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    requestPublicApi('/api/events', { signal: controller.signal })
      .then(({ events: publicEvents = [] }) => setEvents(publicEvents.filter((event) => ['APPROVED', 'COMPLETED'].includes(event.status))))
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
      .then(({ event }) => {
        setEventDetail(event);
        const category = event.ticketCategories?.find((item) => item.active !== false && item.remaining !== 0);
        setSelectedTicketId(category?.id || '');
        setScheduleId(event.schedules?.[0]?.id || '');
        setSelectedTierId('');
        setQuantity(1);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setPageError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false);
      });
    return () => controller.abort();
  }, [selectedEventId]);

  useEffect(() => {
    if (!selectedEventId) return undefined;
    const socket = io();
    socket.emit('voting:subscribe', { eventId: selectedEventId });
    const handleSupportMessage = (message) => {
      if (message?.eventId !== selectedEventId || !message.paymentId) return;
      setEventDetail((current) => current && ({
        ...current,
        participants: current.participants.map((participant) => (
          message.type === 'TICKET' && participant.id === message.registrationId
            ? { ...participant, ticketsSold: (Number(participant.ticketsSold) || 0) + message.quantity }
            : participant
        )),
        supportMessages: [
          message,
          ...(current.supportMessages || []).filter((item) => item.id !== message.paymentId),
        ].slice(0, 30),
      }));
    };
    socket.on('public-support:message', handleSupportMessage);
    return () => {
      socket.off('public-support:message', handleSupportMessage);
      socket.disconnect();
    };
  }, [selectedEventId]);

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = events.filter((event) => {
      const matchesSearch = !query || `${event.name} ${event.institution || ''} ${event.location || ''}`.toLowerCase().includes(query);
      return matchesSearch && (eventStatusFilter === 'all' || getEventStatus(event).value === eventStatusFilter);
    });
    if (eventSort === 'name') return filtered.sort((left, right) => left.name.localeCompare(right.name, 'id'));
    if (eventSort === 'date') return filtered.sort((left, right) => {
      const completionOrder = Number(getEventStatus(left).value === 'completed') - Number(getEventStatus(right).value === 'completed');
      return completionOrder || new Date(right.startsAt || 0).getTime() - new Date(left.startsAt || 0).getTime();
    });
    return filtered.sort((left, right) => {
      const leftCompleted = getEventStatus(left).value === 'completed' ? 1 : 0;
      const rightCompleted = getEventStatus(right).value === 'completed' ? 1 : 0;
      return leftCompleted - rightCompleted
        || new Date(right.startsAt || 0).getTime() - new Date(left.startsAt || 0).getTime();
    });
  }, [events, eventSort, eventStatusFilter, search]);

  const availableTicketCategories = (eventDetail?.ticketCategories || []).filter((ticket) => ticket.active !== false);
  const selectedTicket = availableTicketCategories.find((ticket) => ticket.id === selectedTicketId);
  const selectedScheduleIndex = eventDetail?.schedules?.findIndex((schedule) => schedule.id === scheduleId) ?? -1;
  const selectedSchedule = selectedScheduleIndex >= 0 ? eventDetail.schedules[selectedScheduleIndex] : null;
  const currentStep = selectedEventId ? selectedTierId ? 3 : 2 : 1;
  const maxTicketQuantity = Math.min(10, selectedTicket?.remaining ?? 10);
  const ticketTiers = (eventDetail?.tiers || []).filter((tier) => (
    eventDetail?.participants?.some((participant) => participant.tierId === tier.id)
  ));
  const visibleParticipants = useMemo(() => orderTicketParticipants((eventDetail?.participants || [])
    .filter((participant) => selectedTierId && participant.tierId === selectedTierId)
  ), [eventDetail, selectedTierId]);
  const total = (selectedTicket?.price || 0) * quantity;

  async function checkout(event) {
    event.preventDefault();
    setError('');
    setPaymentMessage('');
    if (eventDetail?.isCompleted || eventDetail?.status === 'COMPLETED' || eventDetail?.ticketingEnabled !== true || eventDetail?.ticketingFeatureEnabled === false) {
      setError(eventDetail?.ticketingFeatureEnabled === false
        ? 'E-Tiketing dinonaktifkan oleh penyelenggara.'
        : 'Event telah terlaksana atau penjualan tiket belum tersedia.');
      return;
    }
    if (!customer.name.trim() || customer.name.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!scheduleId) {
      setError('Jadwal tiket belum tersedia untuk event ini.');
      return;
    }
    if (!selectedParticipant || !selectedTierId) {
      setError('Pilih peserta dan tingkatan yang ingin ditonton.');
      return;
    }
    setProcessing(true);
    try {
      const checkoutResult = await requestPublicApi('/api/payments/ticket', {
        method: 'POST',
        body: JSON.stringify({
          eventId: eventDetail.id,
          registrationId: selectedParticipant.id,
          tierId: selectedTierId,
          scheduleId,
          ticketCategoryId: selectedTicketId,
          quantity,
          buyerName: customer.name.trim(),
          supportMessage: customer.message.trim(),
        }),
      });
      await openMidtransSnap(checkoutResult.token, checkoutResult.clientKey, checkoutResult.isProduction, {
        onSuccess: () => {
          setPaymentMessage('Pembayaran berhasil diterima. Menyiapkan e-tiket Anda...');
          void loadTicketReceipt(checkoutResult.paymentId, checkoutResult.receiptToken);
        },
        onPending: () => setPaymentMessage('Pembayaran menunggu konfirmasi. Selesaikan QRIS pada jendela pembayaran.'),
        onError: () => setError('Pembayaran gagal diproses. Silakan coba kembali atau pilih metode pembayaran lain.'),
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
    setError('');
    setPaymentMessage('');
    setTicketReceipt([]);
  }

  async function loadTicketReceipt(paymentId, receiptToken) {
    if (!paymentId || !receiptToken) return;

    const receiptUrl = `/api/public/ticket-payments/${encodeURIComponent(paymentId)}/receipt`;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      try {
        const { payment } = await requestPublicApi(receiptUrl, {
          method: 'POST',
          body: JSON.stringify({ token: receiptToken }),
        });
        if (payment.status === 'SETTLED' && payment.tickets?.length) {
          setTicketReceipt(payment.tickets);
          setPaymentMessage('Pembayaran berhasil. Simpan kode dan QR e-tiket berikut untuk masuk ke event.');
          return;
        }
        if (['FAILED', 'EXPIRED', 'CANCELLED'].includes(payment.status)) {
          setPaymentMessage('Pembayaran belum berhasil. Silakan coba kembali.');
          return;
        }
      } catch {
        setPaymentMessage('Pembayaran berhasil. E-tiket sedang disiapkan, silakan tunggu sebentar.');
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    setPaymentMessage('Pembayaran berhasil, tetapi e-tiket belum tersedia. Hubungi tim dukungan dengan bukti pembayaran Anda.');
  }

  return (
    <main className="public-ticketing-page">
      <div className="public-page-shell">
        <PublicLiveSupportMarquee messages={(eventDetail?.supportMessages || [])
          .filter((message) => visibleParticipants.some((participant) => participant.id === message.registrationId))} />
        <header className="public-page-heading">
          <div className="public-page-heading-top">
            <p className="public-brand-line">REKAP BARIS / E-TICKETING</p>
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
              {eventDetail && <p className="public-selected-event"><CalendarDays size={17} /> Event Terpilih: {eventDetail.name}{selectedTierId ? ` — ${ticketTiers.find((tier) => tier.id === selectedTierId)?.name || ''}` : ''}</p>}
              <h1>{!selectedEventId ? 'Jadi Bagian dari Tribun.' : !selectedTierId ? 'Pilih Tingkatan Kompetisi' : 'Pilih Untuk Tonton Siapa'}</h1>
              <p>{!selectedEventId
                ? 'Jelajahi event dan kompetisi yang bekerja sama.'
                : !selectedTierId
                  ? `Pilih tingkatan peserta pada event ${eventDetail?.name || ''} untuk melanjutkan pemesanan tiket penonton.`
                  : 'Pilih tim jagoan yang ingin Anda tonton untuk memesan tiket. Pembelian tersedia tanpa login (Guest Checkout).'}</p>
            </div>
            {!selectedEventId && <div className="public-event-count"><strong>{String(filteredEvents.length).padStart(2, '0')}</strong><span>event terkurasi</span></div>}
          </div>
        </header>

        {pageError && <p role="alert" className="public-page-error">{pageError}</p>}
        <nav className="public-checkout-steps" aria-label="Tahapan E-Tiketing">
        {['Pilih Event Aktif', 'Pilih Tingkatan', 'Pilih Siapa yang Ditonton'].map((label, index) => {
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
            <div className="voting-event-choices event-grid public-event-card-grid">
              {loadingEvents && <p className="public-empty-state">Memuat daftar event...</p>}
              {!loadingEvents && filteredEvents.map((event, index) => {
                const disabled = event.ticketingEnabled !== true || event.isCompleted || event.status === 'COMPLETED' || event.ticketingFeatureEnabled === false;
                return <EventDirectoryCard
                  key={event.id}
                  event={event}
                  index={index}
                  action="Beli Tiket"
                  disabled={disabled}
                  onClick={() => { setSelectedEventId(event.id); setSelectedTierId(''); setSelectedParticipant(null); setError(''); setPaymentMessage(''); setPageError(''); }}
                />;
              })}
              {!loadingEvents && filteredEvents.length === 0 && <p className="public-empty-state">Event tiket belum tersedia.</p>}
            </div>
            <p className="public-verification-note"><CheckCircle2 size={16} /> Event ditampilkan setelah melewati verifikasi tim Rekap Baris.</p>
          </section>
        ) : loadingDetail ? <p className="public-empty-state">Memuat detail event...</p> : eventDetail && !selectedTierId ? (
          <section className="public-tier-section">
            <div className="public-tier-grid">
              {!ticketTiers.length && <p className="public-empty-state">Belum ada tingkatan dengan peserta terdaftar untuk event ini.</p>}
              {ticketTiers.map((tier, index) => {
                const participantCount = eventDetail.participants.filter((participant) => participant.tierId === tier.id).length;
                const hasTickets = availableTicketCategories.some((ticket) => ticket.remaining !== 0);
                const badge = tier.system === 'GRAND_FINAL' || /purna|umum/i.test(tier.name) ? 'PURNA / UMUM' : tier.name.toUpperCase();
                return                 <button key={tier.id} type="button" className={`public-tier-card tier-color-${index % 4}`} disabled={eventDetail.isCompleted || eventDetail.status === 'COMPLETED' || eventDetail.ticketingEnabled !== true || eventDetail.ticketingFeatureEnabled === false} onClick={() => { setSelectedTierId(tier.id); setSelectedParticipant(null); setError(''); setPaymentMessage(''); }}>
                  <span className="public-tier-icon">{tier.system === 'GRAND_FINAL' || /purna|umum/i.test(tier.name) ? <Award size={28} /> : <School size={28} />}</span>
                  <span className="public-tier-badge">{badge}</span>
                  <strong>{tier.name}</strong>
                  <small>{tier.description || `Tiket penonton lomba tingkat ${tier.name}`}</small>
                  <span className="public-tier-meta"><span><Users size={15} /> {participantCount} Tim Tampil</span><span><Ticket size={15} /> {hasTickets ? 'Tiket Tersedia' : 'Tiket Habis'}</span></span>
                  <span className="voting-event-action">{eventDetail.status === 'COMPLETED' ? 'Event Telah Terlaksana' : 'Pilih Tingkatan'} <ChevronRight size={16} /></span>
                </button>;
              })}
            </div>
            <p className="public-verification-note"><CheckCircle2 size={16} /> Event ditampilkan setelah melewati verifikasi tim Rekap Baris.</p>
          </section>
        ) : eventDetail && (
          <section className="public-ticket-results">
            {(eventDetail.status === 'COMPLETED' || eventDetail.ticketingEnabled !== true) && <p className="public-page-error" role="status">{eventDetail.ticketingFeatureEnabled === false ? 'E-Tiketing dinonaktifkan oleh penyelenggara.' : 'Event Telah Terlaksana · E-Tiketing ditutup.'}</p>}
            <div className="public-results-heading">
              <div><p>{eventDetail.name} · {ticketTiers.find((tier) => tier.id === selectedTierId)?.name}</p><h2>Pilih Untuk Tonton Siapa</h2></div>
              <span>{selectedTicket ? `${formatPublicPrice(selectedTicket.price)} / tiket` : 'Tiket tidak tersedia'}</span>
            </div>
            {availableTicketCategories.length > 1 && <label className="public-checkout-select">Kategori tiket
              <select value={selectedTicketId} onChange={(event) => {
                const nextTicket = availableTicketCategories.find((ticket) => ticket.id === event.target.value);
                setSelectedTicketId(event.target.value);
                setQuantity((current) => Math.max(1, Math.min(current, 10, nextTicket?.remaining || 10)));
              }} className="hud-input">
                {availableTicketCategories.map((ticket) => <option key={ticket.id} value={ticket.id} disabled={ticket.remaining === 0}>{ticket.name} · {formatPublicPrice(ticket.price)}{ticket.remaining === 0 ? ' · Habis' : ''}</option>)}
              </select>
            </label>}
            {(eventDetail.schedules || []).length > 1 && <label className="public-checkout-select">Jadwal event
              <select value={scheduleId} onChange={(event) => setScheduleId(event.target.value)} className="hud-input">
                {(eventDetail.schedules || []).map((schedule) => <option key={schedule.id} value={schedule.id}>{formatPublicDate(schedule.startsAt)}</option>)}
              </select>
            </label>}
            {!eventDetail.schedules?.length && <p role="status" className="public-page-error">Jadwal tiket belum tersedia. Silakan hubungi penyelenggara.</p>}
            <div className="leaderboard-card-list">
              {visibleParticipants.map((participant, index) => <CompetitionParticipantCard
                key={`${participant.id}-${participant.tierId}`}
                participant={participant}
                rank={index + 1}
                displayNumber
                tierName={participant.tierName}
                metricLabel="Jadwal Tampil"
                metricValue={selectedSchedule ? `Sesi ${selectedScheduleIndex + 1} · ${new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(selectedSchedule.startsAt))} WIB` : 'Jadwal menyusul'}
                actionLabel="Beli Tiket"
                actionDisabled={eventDetail.status === 'COMPLETED' || eventDetail.ticketingEnabled !== true}
                actionType="ticket"
                onAction={() => chooseParticipant(participant)}
              />)}
              {!visibleParticipants.length && <p className="public-empty-state">Belum ada peserta pada tingkatan ini.</p>}
            </div>
            {paymentMessage && !selectedParticipant && <p role="status" className="public-page-success">{paymentMessage}</p>}
          </section>
        )}
      </div>
      {selectedParticipant && eventDetail && eventDetail.status !== 'COMPLETED' && eventDetail.ticketingEnabled === true && (
        <div className="public-checkout-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !processing) setSelectedParticipant(null); }}>
          <section className="public-checkout-panel" role="dialog" aria-modal="true" aria-labelledby="ticket-checkout-title">
            <header className="public-checkout-heading">
              <div><p className="text-xs font-bold uppercase tracking-wider text-brand-gold">Guest Checkout · Tanpa Login</p><h2 id="ticket-checkout-title">Beli Tiket Penonton</h2></div>
              <button type="button" aria-label="Tutup form" disabled={processing} onClick={() => setSelectedParticipant(null)} className="public-checkout-close"><X size={20} /></button>
            </header>
            <div className="public-checkout-choice">
              <span>Pilih Untuk Tonton:</span>
              <strong>{selectedParticipant.teamName || selectedParticipant.name}</strong>
              <small>No. Tampil: {selectedParticipant.number == null ? '—' : String(selectedParticipant.number).padStart(2, '0')} · {selectedParticipant.tierName}</small>
              {selectedSchedule && <small>Jadwal event: {formatPublicDate(selectedSchedule.startsAt)}</small>}
            </div>
            <form onSubmit={checkout}>
              <div className="public-quantity-section">
                <span>Jumlah Tiket</span>
                <div className="public-quantity-control" role="group" aria-label="Jumlah tiket">
                  <button type="button" aria-label="Kurangi jumlah tiket" disabled={quantity <= 1 || processing} onClick={() => setQuantity((current) => Math.max(1, current - 1))}><Minus size={16} /></button>
                  <output aria-live="polite">{quantity}</output>
                  <button type="button" aria-label="Tambah jumlah tiket" disabled={quantity >= maxTicketQuantity || processing || !selectedTicket} onClick={() => setQuantity((current) => Math.min(maxTicketQuantity, current + 1))}><Plus size={16} /></button>
                  <span>Tiket</span>
                </div>
                {selectedTicket
                  ? <small>Harga per Tiket: {formatPublicPrice(selectedTicket.price)}{selectedTicket.remaining !== null ? ` · Sisa kuota: ${selectedTicket.remaining}` : ''}</small>
                  : <small>Tiket tidak tersedia untuk dibeli saat ini.</small>}
                </div>
                {!eventDetail.schedules?.length && <p role="alert" className="mt-3 text-sm text-amber-700">Jadwal tiket belum tersedia. Silakan hubungi penyelenggara.</p>}
                <div className="public-checkout-fields">
                  <label>Nama Lengkap Pembeli
                    <input autoComplete="name" required minLength="2" maxLength="120" value={customer.name} onChange={(event) => setCustomer((current) => ({ ...current, name: event.target.value }))} placeholder="Masukkan nama lengkap Anda" className="hud-input" />
                  </label>
                  <label>Pesan Dukungan
                    <textarea maxLength={280} value={customer.message} onChange={(event) => setCustomer((current) => ({ ...current, message: event.target.value }))} placeholder="Tulis pesan dukungan untuk pasukan yang ditonton" className="hud-input" rows={3} />
                  </label>
                </div>
              <div className="public-checkout-total"><span>Total Pembayaran:</span><strong>{formatPublicPrice(total)}</strong></div>
              <p className="public-checkout-validation">Total akhir dihitung dan divalidasi Express. QR e-tiket dapat disimpan dari dialog ini setelah pembayaran berhasil.</p>
              {error && <p role="alert" className="mt-4 rounded-md bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
              {paymentMessage && <p role="status" className="mt-4 rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700">{paymentMessage}</p>}
              {ticketReceipt.length > 0 && <div className="public-ticket-receipt" aria-label="E-tiket Anda">
                {ticketReceipt.map((ticket, index) => <article key={ticket.ticketCode} className="public-ticket-receipt-card">
                  <img src={ticket.qrCodeUrl} alt={`QR e-tiket ${index + 1}`} decoding="async" loading="lazy" />
                  <div><strong>E-Tiket {index + 1}</strong><code>{ticket.ticketCode}</code><small>Berlaku 1 hari · {formatDateDdMmYyyy(ticket.validDate) || formatEventCompetitionDates(eventDetail)}</small></div>
                </article>)}
              </div>}
              <button type="submit" disabled={processing || !selectedTicket || selectedTicket.remaining === 0 || quantity > maxTicketQuantity || !scheduleId} className="public-checkout-submit">
                <Ticket size={18} />{processing ? 'Menyiapkan Pembayaran...' : 'Lanjutkan Pembayaran'}
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
