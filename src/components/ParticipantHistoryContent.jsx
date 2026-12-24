'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CalendarDays, ChevronDown, CreditCard, Eye, MapPin, Receipt, Ticket, Trophy, Users } from 'lucide-react';
import IconButton from './IconButton.jsx';
import AssessmentHistory from '../../app/peserta/assessment-history/[eventSlug]/[registrationId]/AssessmentHistory.jsx';
import { formatDateDdMmYyyy, formatEventCompetitionDates } from '../utils/eventDates.js';

const statusNames = { PENDING: 'Menunggu verifikasi', APPROVED: 'Terdaftar', REJECTED: 'Ditolak' };
const currency = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

function orderStatus(order) {
  if (order.type === 'REGISTRATION') {
    if (order.reRegistrationStatus === 'USED') return 'Terpakai';
    if (order.reRegistrationStatus === 'APPROVED') return 'Siap Daftar Ulang';
    if (order.amount > 0 && ['PENDING', 'PAYMENT_PENDING'].includes(order.paymentStatus)) return 'Menunggu Pembayaran';
    if (order.status === 'APPROVED') return order.paymentStatus === 'SETTLED' || order.amount === 0 ? 'Terverifikasi / Lunas' : 'Terverifikasi';
    return 'Menunggu Verifikasi';
  }
  if (order.status === 'PENDING' || order.status === 'PAYMENT_PENDING' || (order.type === 'MERCH_ORDER' && order.status === 'APPROVED')) return 'Menunggu Pembayaran';
  if (order.type === 'MERCH_ORDER' && order.status === 'PAID') return 'Lunas · Siap Diambil';
  if (order.status === 'SETTLED' || order.status === 'PAID') {
    if (order.type === 'TICKET') {
      return order.tickets?.length && order.tickets.every((ticket) => ticket.isUsed || ticket.status === 'CHECKED_IN')
        ? 'Terpakai' : 'Lunas · Tiket Siap Digunakan';
    }
    return order.type === 'MERCH' ? 'Lunas · Siap Diambil' : 'Lunas';
  }
  return ({ EXPIRED: 'Kedaluwarsa', FAILED: 'Gagal', CANCELLED: 'Dibatalkan', REFUNDED: 'Dikembalikan' })[order.status] || order.status;
}

function OrderHistory() {
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/participant/orders', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Riwayat transaksi tidak dapat dimuat.');
        if (active) {
          setOrders([
            ...(result.registrations || []),
            ...(result.payments || []),
            ...(result.unpaidOrders || []),
          ].sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt)));
        }
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <div className="participant-loading"><span className="loader-orbit" />Memuat riwayat transaksi...</div>;
  if (error) return <div className="participant-alert" role="alert">{error}</div>;
  if (!orders.length) return <div className="participant-panel participant-empty"><Receipt size={22} /><p>Transaksi dan pendaftaran Anda akan tampil di sini.</p></div>;

  return <div className="participant-order-history">
    {orders.map((order) => {
      const state = orderStatus(order);
      const tickets = order.tickets || [];
      return <article className="participant-panel participant-order-card" key={`${order.type}:${order.id}`}>
        <div className="participant-order-heading">
          <span className="participant-order-icon">{order.type === 'TICKET' ? <Ticket size={18} /> : order.type === 'MERCH' || order.type === 'MERCH_ORDER' ? <CreditCard size={18} /> : <Receipt size={18} />}</span>
          <div><span className="participant-eyebrow">{order.type === 'REGISTRATION' ? 'PENDAFTARAN LOMBA' : order.type === 'TICKET' ? 'E-TICKETING' : order.type === 'VOTE' ? 'E-VOTING' : 'MERCHANDISE'}</span><h2>{order.title}</h2><p>{order.detail || order.eventName || `${order.quantity || 1} transaksi`}</p></div>
          <span className={`participant-order-status${state === 'Menunggu Pembayaran' ? ' is-pending' : state === 'Terpakai' ? ' is-used' : ' is-paid'}`}>{state}</span>
        </div>
        <div className="participant-order-meta">
          <span>Tanggal: {formatDateDdMmYyyy(order.createdAt) || '—'}</span>
          <span>Jumlah: {order.amount === null ? 'Menunggu tagihan' : currency.format(order.amount || 0)}</span>
          <span>Resi: <strong>{order.orderId || order.id}</strong></span>
          {order.receiptUrl && <a className="participant-outline-button participant-order-receipt-link" href={order.receiptUrl}>Bukti / detail pendaftaran</a>}
        </div>
        {!!tickets.length && <div className="participant-order-tickets">
          {tickets.map((ticket) => <div key={ticket.ticketCode}>
            <img src={ticket.qrUrl} alt={`QR tiket ${ticket.ticketCode}`} loading="lazy" decoding="async" />
            <span><strong>{ticket.ticketCode}</strong><small>{ticket.isUsed || ticket.status === 'CHECKED_IN' ? 'Terpakai' : `Berlaku ${formatDateDdMmYyyy(ticket.validDate) || 'sesuai jadwal'}`}</small></span>
          </div>)}
        </div>}
      </article>;
    })}
  </div>;
}

function historyHref(registration) {
  const params = new URLSearchParams({
    tab: 'history',
    eventId: registration.event.id,
    tierId: registration.scoringTierId || '',
    registrationId: registration.id,
  });
  return `/peserta/registrations?${params.toString()}`;
}

function groupRegistrations(registrations) {
  const groups = new Map();
  for (const registration of registrations) {
    const eventId = registration.event?.id || registration.event?.name || 'event';
    if (!groups.has(eventId)) {
      groups.set(eventId, {
        id: eventId,
        name: registration.event?.name || 'Event',
        posterUrl: registration.event?.posterUrl,
        startsAt: registration.event?.startsAt,
        competitionDateRange: registration.event?.competitionDateRange,
        tiers: registration.event?.tiers || [],
        location: registration.event?.location,
        tiers: new Map(),
      });
    }
    const event = groups.get(eventId);
    const tierId = registration.scoringTierId || `name:${registration.scoringTierName || 'unknown'}`;
    if (!event.tiers.has(tierId)) {
      event.tiers.set(tierId, {
        id: tierId,
        name: registration.scoringTierName || 'Tingkat belum ditentukan',
        teams: [],
      });
    }
    event.tiers.get(tierId).teams.push(registration);
  }
  return [...groups.values()];
}

export default function ParticipantHistoryContent() {
  const [registrations, setRegistrations] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState({});
  const [selection, setSelection] = useState(null);
  const [historyTab, setHistoryTab] = useState('scores');

  function writeSelection(nextSelection) {
    setSelection(nextSelection);
    const params = new URLSearchParams(window.location.search);
    params.set('tab', 'history');
    for (const [key, value] of Object.entries({
      eventId: nextSelection?.eventId || '',
      tierId: nextSelection?.tierId || '',
      registrationId: nextSelection?.registrationId || '',
    })) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}${window.location.hash}`);
  }

  function updateHistoryTab(nextTab) {
    setHistoryTab(nextTab);
    const params = new URLSearchParams(window.location.search);
    params.set('tab', 'history');
    params.set('historyTab', nextTab);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}${window.location.hash}`);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedHistoryTab = params.get('historyTab') || params.get('tab');
    setHistoryTab(requestedHistoryTab === 'orders' ? 'orders' : 'scores');
    const eventId = params.get('eventId');
    if (eventId) {
      setSelection({
        eventId,
        tierId: params.get('tierId') || '',
        registrationId: params.get('registrationId') || '',
      });
    }

    let active = true;
    fetch('/api/participant/registrations', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Riwayat nilai tidak dapat dimuat.');
        if (active) setRegistrations(result.registrations || []);
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const syncHistoryState = () => {
      const params = new URLSearchParams(window.location.search);
      const requestedHistoryTab = params.get('historyTab') || params.get('tab');
      setHistoryTab(requestedHistoryTab === 'orders' ? 'orders' : 'scores');
      const eventId = params.get('eventId');
      setSelection(eventId ? {
        eventId,
        tierId: params.get('tierId') || '',
        registrationId: params.get('registrationId') || '',
      } : null);
    };
    window.addEventListener('popstate', syncHistoryState);
    return () => window.removeEventListener('popstate', syncHistoryState);
  }, []);

  const events = useMemo(() => groupRegistrations(registrations), [registrations]);
  const selectedEvent = events.find((event) => event.id === selection?.eventId);
  const tiers = selectedEvent ? [...selectedEvent.tiers.values()] : [];
  const selectedTier = tiers.find((tier) => tier.id === selection?.tierId) || tiers[0];
  const teams = selectedTier?.teams || [];
  const selectedRegistration = selection?.registrationId
    ? teams.find((team) => team.id === selection.registrationId)
    : null;

  function chooseTier(tier) {
    writeSelection({ eventId: selectedEvent.id, tierId: tier.id, registrationId: '' });
  }

  function chooseTeam(registration) {
    writeSelection({ eventId: selectedEvent.id, tierId: selectedTier.id, registrationId: registration.id });
  }

  if (loading) return <section className="participant-page participant-history-page">
    <div className="participant-loading"><span className="loader-orbit" />Memuat riwayat nilai...</div>
  </section>;

  if (selection) {
    if (!selectedEvent) return <section className="participant-page participant-history-page">
      <Link className="participant-back-link" href="/peserta/dashboard"><ArrowLeft size={15} />Kembali ke Dashboard</Link>
      <div className="participant-alert" role="alert">{error || 'Event pada riwayat nilai tidak ditemukan.'}</div>
    </section>;

    return <section className="participant-page participant-history-page participant-history-selection">
      <Link className="participant-back-link" href="/peserta/dashboard"><ArrowLeft size={15} />Kembali ke Dashboard</Link>
      {error && <div className="participant-alert" role="status">Daftar tim tidak dapat diperbarui. Menampilkan data terakhir yang tersedia.</div>}
      <header className="participant-history-title">
        <span className="participant-eyebrow">HASIL PENILAIAN EVENT</span>
        <h1>{selectedEvent.name}</h1>
        <p><CalendarDays size={14} />{formatEventCompetitionDates(selectedEvent)}<MapPin size={14} />{selectedEvent.location || 'Lokasi segera diumumkan'}</p>
      </header>
      {!selectedRegistration && <section className="participant-history-selection-panel">
        <div className="participant-history-step-heading"><span>01</span><div><h2>Tingkatan yang diikuti</h2><p>Pilih tingkatan untuk melihat pasukan dan hasilnya.</p></div></div>
        <div className="participant-history-tier-tabs" role="tablist" aria-label="Pilih tingkatan">
          {tiers.map((tier) => <button
            type="button"
            role="tab"
            aria-selected={selectedTier?.id === tier.id}
            className={selectedTier?.id === tier.id ? 'is-selected' : ''}
            key={tier.id}
            onClick={() => chooseTier(tier)}
          >{tier.name}<small>{tier.teams.length} {tier.teams.length === 1 ? 'tim' : 'tim'}</small></button>)}
        </div>
        {selectedTier && !selectedRegistration && <>
          <div className="participant-history-step-heading participant-history-team-heading"><span>02</span><div><h2>Pasukan terdaftar</h2><p>Pilih pasukan untuk melihat rekap nilai juri.</p></div></div>
          <div className="participant-history-team-selector">
            {teams.map((registration) => <button
              type="button"
              key={registration.id}
              className={`participant-history-team-option${selectedRegistration?.id === registration.id ? ' is-selected' : ''}`}
              aria-pressed={selectedRegistration?.id === registration.id}
              onClick={() => chooseTeam(registration)}
            >
              <span className="participant-history-team-icon"><Users size={18} /></span>
              <strong>{registration.teamName || registration.participantName}</strong>
              <small>{statusNames[registration.status] || registration.status}</small>
            </button>)}
          </div>
        </>}
      </section>}
      {selectedRegistration && <button className="participant-back-link" type="button" onClick={() => writeSelection(selection && ({ ...selection, registrationId: '' }))}>
        <ArrowLeft size={15} />Kembali ke daftar pasukan
      </button>}
      {selectedRegistration?.status === 'APPROVED'
        ? <section className="participant-history-score-workspace">
          <div className="participant-history-selected-heading">
            <span className="participant-history-selected-icon"><Trophy size={20} /></span>
            <div><span className="participant-eyebrow">RINGKASAN NILAI EVENT</span><h2>{selectedRegistration.teamName || selectedRegistration.participantName}</h2><p>{selectedTier?.name} · Detail penilaian juri dalam mode lihat</p></div>
          </div>
          <AssessmentHistory registrationId={selectedRegistration.id} embedded />
        </section>
        : selectedRegistration
          ? <div className="participant-history-pending-panel"><Trophy size={19} /><div><strong>Nilai belum tersedia</strong><p>Rekap akan dapat dilihat setelah pendaftaran pasukan disetujui penyelenggara.</p></div></div>
          : !selectedRegistration && !teams.length
            ? <div className="participant-panel participant-empty">Belum ada pasukan pada tingkatan ini.</div>
            : null}
    </section>;
  }

  return <section className="participant-page participant-history-page">
    <div className="participant-page-heading"><div><span className="participant-eyebrow">HASIL PENILAIAN</span><h1>Riwayat Nilai</h1><p>Pilih event untuk membuka tingkatan, pasukan, dan rincian nilai juri.</p></div></div>
    <div className="participant-history-tabs" role="tablist" aria-label="Riwayat akun">
      <button type="button" role="tab" aria-selected={historyTab === 'scores'} className={historyTab === 'scores' ? 'is-active' : ''} onClick={() => updateHistoryTab('scores')}><Trophy size={15} />Riwayat Nilai</button>
      <button type="button" role="tab" aria-selected={historyTab === 'orders'} className={historyTab === 'orders' ? 'is-active' : ''} onClick={() => updateHistoryTab('orders')}><Receipt size={15} />Transaksi &amp; Pendaftaran</button>
    </div>
    {historyTab === 'orders' ? <OrderHistory /> : <>
    {error && <div className="participant-alert" role="alert">{error}</div>}
    {!events.length
      ? <div className="participant-panel participant-empty"><Trophy size={22} /><p>Riwayat nilai akan muncul setelah tim Anda terdaftar pada event.</p></div>
      : <div className="participant-history-events">{events.map((event) => {
        const eventRegistrations = [...event.tiers.values()].flatMap((tier) => tier.teams);
        const firstApproved = eventRegistrations.find((registration) => registration.status === 'APPROVED');
        return <article className="participant-history-event" key={event.id}>
          <header>{event.posterUrl ? <img src={event.posterUrl} alt="" decoding="async" loading="lazy" /> : <span className="participant-history-poster"><Trophy size={20} /></span>}<div><span className="participant-eyebrow">EVENT</span><h2>{event.name}</h2></div></header>
          {[...event.tiers.values()].map((tier) => {
            const key = `${event.id}:${tier.id}`;
            const isOpen = expanded[key] !== false;
            return <section className="participant-history-tier" key={key}>
              <button type="button" aria-expanded={isOpen} onClick={() => setExpanded((current) => ({ ...current, [key]: !isOpen }))}>
                <span><CalendarDays size={15} />Tingkatan · {tier.name}</span><ChevronDown size={16} />
              </button>
              {isOpen && <div className="participant-history-teams">{tier.teams.map((registration) => <div className="participant-history-team" key={registration.id}>
                <div><strong>{registration.teamName || registration.participantName}</strong><span className={`participant-status status-${registration.status.toLowerCase()}`}>{statusNames[registration.status] || registration.status}</span></div>
                {registration.status === 'APPROVED'
                  ? <IconButton
                    icon={Eye}
                    label={`Lihat rekap nilai ${registration.teamName || registration.participantName}`}
                    href={historyHref(registration)}
                    variant="view"
                    className="participant-history-view-score-button"
                  />
                  : <span className="participant-history-pending">Rekap nilai tersedia setelah pendaftaran disetujui.</span>}
              </div>)}</div>}
            </section>;
          })}
          {firstApproved && <IconButton
            icon={ArrowRight}
            label={`Buka rekap nilai event ${event.name}`}
            href={historyHref(firstApproved)}
            variant="view"
            className="participant-history-open-event"
          />}
        </article>;
      })}</div>}
    </>}
  </section>;
}
