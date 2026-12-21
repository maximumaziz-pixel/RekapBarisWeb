'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, ChevronDown, Download, FileText, MapPin, Users, X } from 'lucide-react';
import ActionButton from '../../../src/components/ActionButton.jsx';
import ParticipantRosterEditor from '../../../src/components/ParticipantRosterEditor.jsx';
import ParticipantHistoryContent from '../../../src/components/ParticipantHistoryContent.jsx';
import { formatEventCompetitionDates } from '../../../src/utils/eventDates.js';
import { startVisiblePolling } from '../../../src/utils/visible-polling.js';

const statusLabel = { PENDING: 'Menunggu Persetujuan', APPROVED: 'Disetujui', REJECTED: 'Ditolak' };
const paymentLabel = { PENDING: 'Menunggu Pembayaran', PAID: 'Dibayar', SETTLED: 'Lunas', EXPIRED: 'Kedaluwarsa', FAILED: 'Gagal', CANCELLED: 'Dibatalkan' };
const currency = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

export default function ParticipantRegistrationsPage() {
  const [registrations, setRegistrations] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [receipt, setReceipt] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [rosterReload, setRosterReload] = useState(0);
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
  }, [rosterReload]);

  useEffect(() => {
    const registrationId = new URLSearchParams(window.location.search).get('registrationId');
    if (!registrationId) return;
    setExpanded((current) => ({ ...current, [registrationId]: true }));
    window.setTimeout(() => document.getElementById(`registration-${registrationId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
  }, []);

  return <section className="participant-page">
    <div className="participant-page-heading"><div><span className="participant-eyebrow">PENDAFTARAN PESERTA</span><h1>Pendaftaran Saya</h1><p>Informasi event dan status pendaftaran pasukan Anda.</p></div></div>
    <nav className="member-dashboard-tabs admin-menu-tabs" aria-label="Tim dan riwayat peserta">
      <button type="button" className={activeTab === 'active' ? 'is-active' : ''} aria-current={activeTab === 'active' ? 'page' : undefined} onClick={() => selectTab('active')}>Aktif &amp; Roster</button>
      <button type="button" className={activeTab === 'history' ? 'is-active' : ''} aria-current={activeTab === 'history' ? 'page' : undefined} onClick={() => selectTab('history')}>Riwayat Nilai &amp; Transaksi</button>
    </nav>
    {activeTab === 'history' ? <ParticipantHistoryContent /> : <>
    {error && <div className="participant-alert" role="alert">{error}</div>}
    {loading ? <div className="participant-loading"><span className="loader-orbit" />Memuat riwayat pendaftaran...</div>
      : registrations.length ? <section className="participant-registration-list !gap-0 hud-card divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 shadow-sm dark:divide-white/10 dark:border-white/10">
        {registrations.map((item) => {
          const payment = item.payments?.[0];
          const isExpanded = Boolean(expanded[item.id]);
          return <article className="participant-registration-card event-card-consistent !rounded-none !border-0 !bg-transparent !shadow-none px-4 py-4 md:px-5 lg:px-6" id={`registration-${item.id}`} key={item.id}>
            <div className="participant-registration-main !grid-cols-1 !p-0 md:!grid-cols-[minmax(180px,240px)_minmax(0,1fr)]">
              <div className="participant-registration-poster !hidden md:!grid">{item.event.posterUrl ? <img src={item.event.posterUrl} alt={`Poster ${item.event.name}`} decoding="async" loading="lazy" /> : <CalendarDays size={25} />}</div>
              <div className="participant-registration-info !w-full">
                <div className="participant-registration-title-row !flex !flex-nowrap !items-start !justify-between !gap-2">
                  <h2 className="!w-auto !min-w-0 !flex-1 !truncate !text-sm md:!text-base">{item.event.name}</h2>
                  <span className={`participant-status status-${item.status.toLowerCase()} !shrink-0`}>{statusLabel[item.status] || item.status}</span>
                </div>
                <div className="participant-registration-meta [&>span]:!text-xs">
                  <span><CalendarDays size={14} />{formatEventCompetitionDates(item.event)}</span>
                  <span><MapPin size={14} />{item.event.location || item.event.institution || 'Lokasi segera diumumkan'}</span>
                  <span><Users size={14} />{item.teamName || item.participantName}</span>
                </div>
                <p className={`participant-registration-message line-clamp-2 ${item.status === 'APPROVED' ? 'is-approved' : ''}`}>
                  {item.status === 'APPROVED'
                    ? <><CheckCircle2 size={17} />Pendaftaran lengkap — sampai jumpa di lokasi!</>
                    : statusLabel[item.status] || item.status}
                </p>
              </div>
            </div>
            <div className="participant-registration-actions !bg-transparent !px-0 !py-3">
              <ActionButton variant="secondary" size="sm" className="min-h-12 !h-12 px-2 text-xs" type="button" aria-expanded={isExpanded} onClick={() => setExpanded((current) => ({ ...current, [item.id]: !isExpanded }))}>
                <ChevronDown size={15} />{isExpanded ? 'Tutup Detail' : 'Detail Tim'}
              </ActionButton>
              <ActionButton variant="secondary" size="sm" className="min-h-12 !h-12 px-2 text-xs" type="button" aria-expanded={isExpanded} onClick={() => {
                setExpanded((current) => ({ ...current, [item.id]: !isExpanded }));
                document.getElementById(`registration-${item.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}>Daftar Ulang &amp; Data Personil</ActionButton>
              <ActionButton variant="secondary" size="sm" className="min-h-12 !h-12 px-2 text-xs" type="button" onClick={() => setReceipt(item)}><Download size={15} />Bukti Pendaftaran</ActionButton>
              {item.status === 'APPROVED' && item.receiptNumber && <a className="participant-outline-button" href={`/api/participant/registrations/${encodeURIComponent(item.id)}/receipt`}><Download size={15} />Unduh Kwitansi Resmi (PDF)</a>}
            </div>
            {isExpanded && <div className="participant-registration-details">
              <div><span>Nama peserta</span><strong>{item.participantName}</strong></div>
              <div><span>Nama tim / pasukan</span><strong>{item.teamName || '—'}</strong></div>
              <div><span>Instansi penyelenggara</span><strong>{item.event.institution || '—'}</strong></div>
              <div><span>Kategori event</span><strong>{item.event.category || '—'}</strong></div>
              <div><span>Tingkatan</span><strong>{item.scoringTierName}</strong></div>
              <div><span>Tanggal mendaftar</span><strong>{new Date(item.createdAt).toLocaleDateString('id-ID', { dateStyle: 'long' })}</strong></div>
              {payment && <div><span>Pembayaran</span><strong>{paymentLabel[payment.status] || payment.status} · {currency.format(payment.amount)}</strong></div>}
              <div><span>Jumlah personil</span><strong>{item.rosterMembers?.length || 0}</strong></div>
              {item.reRegistrationStatus === 'APPROVED' && item.reRegistrationQrToken && <div className="participant-reregistration-qr-card !rounded-none !border-0 !bg-transparent !shadow-none">
                <span>QR Daftar Ulang · Terverifikasi</span>
                <img src={`/api/participant/registrations/${encodeURIComponent(item.id)}/qr`} alt={`QR daftar ulang ${item.teamName || item.participantName}`} decoding="async" loading="lazy" />
                <small>Tunjukkan QR ini kepada petugas saat daftar ulang.</small>
              </div>}
              {(item.teamLogoKey || item.supportingDocumentKey) && <div className="participant-registration-uploaded-files">
                <span>Berkas pasukan</span>
                <div>
                  {item.teamLogoKey && <a href={`/api/participant/registrations/${encodeURIComponent(item.id)}/file/logo`} target="_blank" rel="noreferrer">Lihat logo / foto pasukan</a>}
                  {item.supportingDocumentKey && <a href={`/api/participant/registrations/${encodeURIComponent(item.id)}/file/document`} target="_blank" rel="noreferrer">Lihat dokumen pendukung</a>}
                </div>
              </div>}
              {!!item.rosterMembers?.length && <div className="participant-registration-uploaded-roster">
                <span>Data personil dan foto</span>
                <div>{item.rosterMembers.map((member) => <article key={member.id}>
                  <img src={`/api/participant/roster/${encodeURIComponent(member.id)}/photo`} alt={`Foto ${member.name}`} decoding="async" loading="lazy" />
                  <div><strong>{member.name}</strong><small>{member.position || 'Pasukan'}{member.nisn ? ` · NISN ${member.nisn}` : ''}</small></div>
                </article>)}</div>
              </div>}
              {item.status === 'APPROVED'
                ? <div className="participant-registration-roster">
                  <ParticipantRosterEditor
                    key={`${item.id}:${item.teamLogoKey || ''}:${item.supportingDocumentKey || ''}:${item.reRegistrationRequest?.status || ''}:${item.rosterMembers?.map((member) => `${member.id}:${member.updatedAt}`).join('|') || ''}`}
                    registrationId={item.id}
                    institutionName={item.user?.institution || ''}
                    teamLogoKey={item.teamLogoKey || ''}
                    supportingDocumentKey={item.supportingDocumentKey || ''}
                    reRegistrationStatus={item.reRegistrationStatus || ''}
                    members={item.rosterMembers || []}
                    onSaved={() => setRosterReload((value) => value + 1)}
                  />
                </div>
                : <div className="participant-registration-roster-note">Form daftar ulang dan data personil tersedia setelah pendaftaran disetujui panitia.</div>}
            </div>}
          </article>;
        })}
      </section> : <div className="participant-panel participant-empty hud-card rounded-2xl border border-slate-200/80 p-4 dark:border-white/10 md:p-5 lg:p-6"><FileText size={22} /><p>Belum ada pendaftaran event.</p></div>}
    {receipt && <div className="participant-modal-backdrop receipt-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setReceipt(null); }}>
      <section className="participant-modal participant-receipt" aria-labelledby="registration-receipt-title">
        <button className="participant-modal-close receipt-screen-only" type="button" aria-label="Tutup bukti pendaftaran" onClick={() => setReceipt(null)}><X size={18} /></button>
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
    </div>}
    </>}
  </section>;
}
