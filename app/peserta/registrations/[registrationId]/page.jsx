'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, FileText } from 'lucide-react';
import ParticipantRosterEditor from '../../../../src/components/ParticipantRosterEditor.jsx';

const reRegistrationStatusLabels = {
  PENDING: 'Menunggu persetujuan',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak',
};

export default function ParticipantRegistrationDetailPage() {
  const { registrationId } = useParams();
  const [registration, setRegistration] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const requestSequence = useRef(0);

  const loadRegistration = useCallback(async ({ showLoading = true } = {}) => {
    const requestId = ++requestSequence.current;
    if (showLoading) setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/participant/registrations', {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Data pendaftaran tidak dapat dimuat.');
      if (!Array.isArray(data.registrations)) throw new Error('Data pendaftaran yang diterima tidak valid.');
      if (requestId === requestSequence.current) {
        setRegistration(data.registrations.find((item) => item.id === registrationId) || null);
      }
    } catch (requestError) {
      if (requestId === requestSequence.current) {
        setError(requestError instanceof Error ? requestError.message : 'Data pendaftaran tidak dapat dimuat.');
      }
    } finally {
      if (showLoading && requestId === requestSequence.current) setLoading(false);
    }
  }, [registrationId]);

  useEffect(() => {
    loadRegistration();
    return () => {
      requestSequence.current += 1;
    };
  }, [loadRegistration]);

  const reRegistrationStatus = registration?.reRegistrationStatus;
  const registrationRejected = registration?.status === 'REJECTED';
  const reRegistrationRejected = registration?.status === 'APPROVED' && reRegistrationStatus === 'REJECTED';
  const rejectionReason = registrationRejected
    ? registration?.registrationRejectionReason
    : registration?.reRegistrationRejectionReason;

  return <section className="participant-page participant-registration-detail-page">
    <Link className="participant-registration-back-link" href="/peserta/registrations">
      <ArrowLeft size={17} /> Kembali ke Tim &amp; Riwayat
    </Link>
    {loading && !registration
      ? <div className="participant-loading"><span className="loader-orbit" />Memuat data pendaftaran...</div>
      : !registration
        ? error
          ? <div className="participant-alert" role="alert">{error}</div>
          : <div className="participant-panel participant-empty hud-card rounded-2xl border border-slate-200/80 p-4 dark:border-white/10 md:p-5">
            <FileText size={22} /><p>Pendaftaran tidak ditemukan atau tidak dapat diakses.</p>
          </div>
        : <>
            {error && <div className="participant-alert" role="alert">{error}</div>}
            <header className="participant-registration-detail-heading">
              <div>
                <h1>Daftar Ulang &amp; Data Personil</h1>
                <p>{registration.event?.name || 'Event'} · {registration.teamName || registration.participantName}</p>
              </div>
              {reRegistrationStatus && <span className={`participant-reregistration-status status-${String(reRegistrationStatus).toLowerCase()}`} role="status">
                Status daftar ulang: {reRegistrationStatusLabels[reRegistrationStatus] || reRegistrationStatus}
              </span>}
            </header>
            {(registrationRejected || reRegistrationRejected) && <div className="my-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900 shadow-sm dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-100 sm:p-5" role="alert">
              <strong className="block text-sm sm:text-base">Berkas ditolak — perlu diperbaiki</strong>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{rejectionReason || 'Admin meminta berkas diperbaiki. Silakan periksa dan unggah ulang berkas yang sesuai.'}</p>
              <p className="mt-2 text-xs leading-relaxed text-rose-800/80 dark:text-rose-100/80">Data Anda sebelumnya sudah dimuat — silakan perbaiki bagian yang diminta lalu kirim ulang.</p>
            </div>}
            {registration.status === 'APPROVED' || registrationRejected
              ? <ParticipantRosterEditor
                key={registration.id}
                registrationId={registration.id}
                teamLogoKey={registration.teamLogoKey || ''}
                supportingDocumentKey={registration.supportingDocumentKey || ''}
                paymentProofAvailable={registration.hasPaymentProof}
                registrationFee={registration.registrationFee || 0}
                allowPaymentProofUpload={registrationRejected}
                members={registration.rosterMembers || []}
                rosterDraftUpdatedAt={registration.rosterDraftUpdatedAt || null}
                hasServerRosterDraft={registration.hasServerRosterDraft === true}
                isReRegistrationRevision={reRegistrationRejected}
                readOnly={reRegistrationStatus === 'PENDING' || (reRegistrationStatus === 'APPROVED' && Boolean(registration.reregisteredAt))}
                onSaved={() => loadRegistration({ showLoading: false })}
              />
              : <div className="participant-registration-roster-note">Upload daftar ulang dan data personil tersedia setelah pendaftaran disetujui penyelenggara.</div>}
          </>}
  </section>;
}
