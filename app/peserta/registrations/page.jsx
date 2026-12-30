'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, Download, FileText, MapPin, Users, X } from 'lucide-react';
import EventRowCard from '../../../src/components/EventRowCard.jsx';
import IconButton from '../../../src/components/IconButton.jsx';
import ParticipantAvatar from '../../../src/components/ParticipantAvatar.jsx';
import ParticipantHistoryContent from '../../../src/components/ParticipantHistoryContent.jsx';
import { formatEventCompetitionDates } from '../../../src/utils/eventDates.js';
import { startVisiblePolling } from '../../../src/utils/visible-polling.js';
import ClientPortal from '../../../src/components/ClientPortal.jsx';

const statusLabel = { PENDING: 'Menunggu Persetujuan', APPROVED: 'Disetujui', REJECTED: 'Ditolak' };
const paymentLabel = { PENDING: 'Menunggu Pembayaran', PAID: 'Dibayar', SETTLED: 'Lunas', EXPIRED: 'Kedaluwarsa', FAILED: 'Gagal', CANCELLED: 'Dibatalkan' };
const currency = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

export default function ParticipantRegistrationsPage() {
  const [registrations, setRegistrations] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [receipt, setReceipt] = useState(null);
  const [activeTab, setActiveTab] = useState('active');

  useEffect(() => {
    const syncTab = () => {
      const requestedTab = new URLSearchParams(window.location.search).get('tab');
      setActiveTab(requestedTab === 'history' ? 'history' : 'active');
    };
    syncTab();
    window.addEventListener('popstate', syncTab);
    return () => window.removeEventListener('popstate', syncTab);
  }, []);

  const selectTab = (nextTab) => {
    setActiveTab(nextTab);
    const params = new URLSearchParams(window.location.search);
    params.set('tab', nextTab);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}${window.location.hash}`);
  };

  useEffect(() => {
    let active = true;
    let inFlight = false;
    const loadRegistrations = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch('/api/participant/registrations', {
          credentials: 'include',
          cache: 'no-store',
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Riwayat pendaftaran tidak dapat dimuat.');
        if (active) {
          setRegistrations(data.registrations);
          setError('');
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
        inFlight = false;
      }
    };
    loadRegistrations();
    const stopPolling = startVisiblePolling({
      documentRef: document,
      windowRef: window,
      intervalMs: 15000,
      task: loadRegistrations,
    });
    return () => {
      active = false;
      stopPolling();
    };
  }, []);

  return <section className="participant-page">
    <div className="participant-page-heading"><div><h1>Pendaftaran Saya</h1></div></div>
    <nav className="member-dashboard-tabs admin-menu-tabs" aria-label="Tim dan riwayat peserta">
      <button type="button" className={activeTab === 'active' ? 'is-active' : ''} aria-current={activeTab === 'active' ? 'page' : undefined} onClick={() => selectTab('active')}>Aktif &amp; Roster</button>
      <button type="button" className={activeTab === 'history' ? 'is-active' : ''} aria-current={activeTab === 'history' ? 'page' : undefined} onClick={() => selectTab('history')}>Riwayat Nilai &amp; Transaksi</button>
    </nav>
    {activeTab === 'history' ? <ParticipantHistoryContent /> : <>
    {error && <div className="participant-alert" role="alert">{error}</div>}
    {loading ? <div className="participant-loading"><span className="loader-orbit" />Memuat riwayat pendaftaran...</div>
      : registrations.length ? <section className="participant-registration-list !gap-0 hud-card divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 shadow-sm dark:divide-white/10 dark:border-white/10">
        {registrations.map((item) => {
          return <EventRowCard
            key={item.id}
            className="participant-registration-card"
            status={statusLabel[item.status] || item.status}
            statusTone={item.status === 'APPROVED' ? 'active' : item.status === 'REJECTED' ? 'completed' : 'upcoming'}
            category="Pendaftaran event"
            title={item.event.name}
            description={item.status === 'APPROVED' ? 'Pendaftaran lengkap — sampai jumpa di lokasi!' : statusLabel[item.status] || item.status}
            metadata={[
              <><CalendarDays size={14} />{formatEventCompetitionDates(item.event)}</>,
              <><MapPin size={14} />{item.event.location || item.event.institution || 'Lokasi segera diumumkan'}</>,
              <><ParticipantAvatar participant={item} name={item.teamName || item.participantName} className="participant-registration-row-avatar" /><Users size={14} />{item.teamName || item.participantName}</>,
            ]}
            metrics={[{ label: 'personil', value: item.rosterMembers?.length || 0 }]}
            footer={<>
            {(item.status === 'REJECTED' || (item.status === 'APPROVED' && item.reRegistrationStatus === 'REJECTED')) && <div className="participant-registration-rejection-alert" role="alert">
              <strong>Berkas ditolak — perlu diperbaiki</strong>
              <p>{item.status === 'REJECTED'
                ? item.registrationRejectionReason || 'Admin meminta berkas pendaftaran diperbaiki.'
                : item.reRegistrationRejectionReason || 'Admin meminta berkas daftar ulang diperbaiki.'}</p>
              <Link className="participant-registration-reupload-button" href={`/peserta/registrations/${encodeURIComponent(item.id)}`}>
                Upload Ulang Berkas <ArrowRight size={14} />
              </Link>
            </div>}
            <div className="participant-registration-actions">
              <Link className="participant-outline-button participant-registration-manage-link" href={`/peserta/registrations/${encodeURIComponent(item.id)}`}>
                {item.status === 'REJECTED' || item.reRegistrationStatus === 'REJECTED' ? 'Upload Ulang Berkas' : 'Daftar Ulang & Data Personil'} <ArrowRight size={15} />
              </Link>
              <IconButton
                icon={FileText}
                label={`Lihat bukti pendaftaran ${item.teamName || item.participantName}`}
                variant="view"
                className="participant-registration-receipt-button"
                type="button"
                onClick={() => setReceipt(item)}
              />
              {item.status === 'APPROVED' && item.receiptNumber && <a className="participant-outline-button participant-registration-receipt-link" href={`/api/participant/registrations/${encodeURIComponent(item.id)}/receipt`}><Download size={15} />Unduh Kwitansi Resmi (PDF)</a>}
            </div>
            </>}
          />;
        })}
      </section> : <div className="participant-panel participant-empty hud-card rounded-2xl border border-slate-200/80 p-4 dark:border-white/10 md:p-5 lg:p-6"><FileText size={22} /><p>Belum ada pendaftaran event.</p></div>}
    {receipt && <ClientPortal><div className="participant-modal-backdrop receipt-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setReceipt(null); }}>
      <section className="participant-modal participant-receipt" aria-labelledby="registration-receipt-title">
        <button className="participant-modal-close modal-close-button receipt-screen-only" type="button" aria-label="Tutup bukti pendaftaran" title="Tutup bukti pendaftaran" onClick={() => setReceipt(null)}><X size={18} /></button>
        <span className="participant-eyebrow">BUKTI PENDAFTARAN REKAP BARIS</span>
        <h2 id="registration-receipt-title">{receipt.event.name}</h2>
        <p>Dokumen bukti pendaftaran pasukan. Gunakan dialog cetak untuk menyimpan sebagai PDF.</p>
        <dl className="participant-receipt-details">
          <div><dt>Nama Peserta</dt><dd>{receipt.participantName}</dd></div>
          <div><dt>Nama Tim / Pasukan</dt><dd>{receipt.teamName || '—'}</dd></div>
          <div><dt>Instansi Penyelenggara</dt><dd>{receipt.event.institution}</dd></div>
          <div><dt>Kategori Lomba</dt><dd>{receipt.event.category || '—'}</dd></div>
          <div><dt>Lokasi Event</dt><dd>{receipt.event.location || '—'}</dd></div>
          <div><dt>Tanggal Pendaftaran</dt><dd>{new Date(receipt.createdAt).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })}</dd></div>
          <div><dt>Status Persetujuan</dt><dd>{statusLabel[receipt.status] || receipt.status}</dd></div>
          <div><dt>Status Pembayaran</dt><dd>{receipt.payments?.[0] ? `${paymentLabel[receipt.payments[0].status] || receipt.payments[0].status} · ${currency.format(receipt.payments[0].amount)}` : 'Tidak ada tagihan pendaftaran'}</dd></div>
        </dl>
        <button className="participant-button receipt-screen-only" type="button" onClick={() => window.print()}><Download size={16} /> Cetak / Simpan PDF</button>
      </section>
    </div></ClientPortal>}
    </>}
  </section>;
}
