import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, ArrowRight, Building2, CalendarDays, Check, CheckCircle2, ChevronRight,
  Clock3, Download, Eye, FileText, Image, MapPin, RefreshCw, Search, ShieldCheck,
  Trash2, Users, X
} from "lucide-react";
import { formatEventCompetitionDates } from "../utils/eventDates.js";
import ActionButton from "./ActionButton.jsx";
import EventRowCard from "./EventRowCard.jsx";
import IconButton from "./IconButton.jsx";
import ParticipantAvatar from "./ParticipantAvatar.jsx";

const dateLabel = (value) => value
  ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value))
  : "Tanggal belum ditentukan";

const registrationStatusText = (status) => status === "APPROVED"
  ? "Sudah Terverifikasi"
  : status === "REJECTED" ? "Ditolak" : "Menunggu Verifikasi";

const uploadStatusText = (status) => status === "APPROVED"
  ? "Sudah Upload Berkas · Disetujui"
  : status === "REJECTED" ? "Ditolak"
    : status === "PENDING" ? "Menunggu" : "Belum Upload";

const configuredScoringNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
};
const PAGE_SIZE = 10;

function downloadFile(url, filename) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function eventTiers(event, registrations) {
  const configured = Array.isArray(event?.scoringConfiguration?.tiers)
    ? event.scoringConfiguration.tiers.filter((tier) => tier.system !== "GRAND_FINAL")
    : [];
  if (configured.length) return configured;
  const derived = [...new Map(registrations.map((registration) => {
    const id = registration.scoringTierId || "default";
    return [id, { id, name: registration.tierName || "Tingkat 1", system: "REGULAR" }];
  })).values()];
  return derived.length ? derived : [{ id: "default", name: "Tingkat 1", system: "REGULAR" }];
}

function FileCard({ label, url, onPreview, downloadName, mimeType, fileName }) {
  if (!url) return null;
  const filename = fileName || decodeURIComponent(url.split("/").pop() || downloadName || label);
  const fileType = mimeType?.split("/")[1] || filename.split(".").pop()?.toLowerCase();
  return <article className="registration-file-card">
    <span className="registration-file-icon">{/\.(png|jpe?g|webp)$/i.test(filename) ? <Image size={18} /> : <FileText size={18} />}</span>
    <div><strong>{label}</strong><small>{filename}</small></div>
    <div className="registration-file-actions ui-card-actions">
      <IconButton icon={Eye} label={`Pratinjau ${label}`} variant="view" onClick={() => onPreview({ label, url, filename, fileType })} />
      <IconButton icon={Download} label={`Unduh ${label}`} variant="approve" onClick={() => downloadFile(url, downloadName || filename)} />
    </div>
  </article>;
}

export default function RegistrationManagement({
  events = [],
  onLoadParticipants,
  onRegistrationStatus,
  onRegistrationReRegistrationStatus,
  onRegistrationWithdrawal,
  onRegistrationDelete,
  onLoadRegistrationPreview
}) {
  const [step, setStep] = useState(1);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [selectedTierId, setSelectedTierId] = useState("");
  const [registrations, setRegistrations] = useState([]);
  const [tiers, setTiers] = useState([]);
  const [query, setQuery] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("ALL");
  const [uploadFilter, setUploadFilter] = useState("ALL");
  const [reregistrationFilter, setReregistrationFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewDisplayNumber, setPreviewDisplayNumber] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [rejectionTarget, setRejectionTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionError, setRejectionError] = useState("");

  const selectedEvent = events.find((event) => event.id === selectedEventId);
  const selectedTier = tiers.find((tier) => tier.id === selectedTierId);

  const loadEvent = async (eventId) => {
    const result = await onLoadParticipants(eventId);
    const nextRegistrations = Array.isArray(result) ? result : result?.registrations || [];
    const event = events.find((item) => item.id === eventId);
    const nextTiers = Array.isArray(result?.tiers) && result.tiers.length
      ? result.tiers.filter((tier) => tier.system !== "GRAND_FINAL")
      : eventTiers(event, nextRegistrations);
    setRegistrations(nextRegistrations);
    setTiers(nextTiers);
    return nextTiers;
  };

  const selectEvent = async (eventId) => {
    setSelectedEventId(eventId);
    setSelectedTierId("");
    setError("");
    setBusy(true);
    try {
      await loadEvent(eventId);
      setStep(2);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Data pendaftar tidak dapat dimuat.");
    } finally {
      setBusy(false);
    }
  };

  const refreshRegistrations = async () => {
    if (!selectedEventId) return;
    setBusy(true);
    setError("");
    try {
      await loadEvent(selectedEventId);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Data pendaftar tidak dapat diperbarui.");
    } finally {
      setBusy(false);
    }
  };

  const tierRegistrations = useMemo(() => registrations
    .filter((registration) => (registration.scoringTierId || tiers[0]?.id || "default") === selectedTierId)
    .sort((a, b) => {
      const numberA = Number(a.scoringNumber) || Number.MAX_SAFE_INTEGER;
      const numberB = Number(b.scoringNumber) || Number.MAX_SAFE_INTEGER;
      return numberA - numberB || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }), [registrations, selectedTierId, tiers]);

  const visibleRegistrations = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");
    return tierRegistrations.filter((registration) => {
      const matchesQuery = !normalizedQuery
        || [registration.teamName, registration.user?.institution, registration.participantName]
          .some((value) => String(value || "").toLocaleLowerCase("id-ID").includes(normalizedQuery));
      const matchesVerification = verificationFilter === "ALL"
        || (verificationFilter === "VERIFIED" && registration.status === "APPROVED")
        || (verificationFilter === "PENDING" && registration.status === "PENDING")
        || (verificationFilter === "REJECTED" && registration.status === "REJECTED");
      const matchesUpload = uploadFilter === "ALL"
        || (uploadFilter === "APPROVED" && registration.reRegistrationStatus === "APPROVED")
        || (uploadFilter === "PENDING" && registration.reRegistrationStatus === "PENDING")
        || (uploadFilter === "REJECTED" && registration.reRegistrationStatus === "REJECTED")
        || (uploadFilter === "NOT_UPLOADED" && !registration.reRegistrationStatus);
      const matchesReregistration = reregistrationFilter === "ALL"
        || (reregistrationFilter === "DONE" && Boolean(registration.reRegistrationScannedAt))
        || (reregistrationFilter === "NOT_DONE" && !registration.reRegistrationScannedAt);
      return matchesQuery && matchesVerification && matchesUpload && matchesReregistration;
    });
  }, [tierRegistrations, query, verificationFilter, uploadFilter, reregistrationFilter]);
  const totalPages = Math.max(1, Math.ceil(visibleRegistrations.length / PAGE_SIZE));
  const pageRegistrations = visibleRegistrations.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const firstVisible = visibleRegistrations.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const lastVisible = Math.min(page * PAGE_SIZE, visibleRegistrations.length);

  useEffect(() => {
    setPage(1);
  }, [query, verificationFilter, uploadFilter, reregistrationFilter, selectedTierId]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const openPreview = async (registration) => {
    setPreview(null);
    setPreviewDisplayNumber(configuredScoringNumber(registration.scoringNumber));
    setPreviewFile(null);
    setPreviewBusy(true);
    setError("");
    try {
      setPreview(await onLoadRegistrationPreview(registration.id));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Detail pendaftaran tidak dapat dimuat.");
    } finally {
      setPreviewBusy(false);
    }
  };

  const requestRejection = (type, registrationId) => {
    setRejectionTarget({ type, registrationId });
    setRejectionReason("");
    setRejectionError("");
  };

  const updateRegistration = async (registrationId, status, reason) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onRegistrationStatus(registrationId, status, reason);
      await refreshRegistrations();
      if (preview?.registration?.id === registrationId) {
        setPreview(await onLoadRegistrationPreview(registrationId));
      }
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Status verifikasi tidak dapat diperbarui.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const updateReregistration = async (registrationId, status, reason) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onRegistrationReRegistrationStatus(registrationId, status, reason);
      await refreshRegistrations();
      if (preview?.registration?.id === registrationId) {
        setPreview(await onLoadRegistrationPreview(registrationId));
      }
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Status daftar ulang tidak dapat diperbarui.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const approveReregistration = (registrationId) => updateReregistration(registrationId, "APPROVED");
  const rejectReregistration = (registrationId) => requestRejection("REREGISTRATION", registrationId);

  const submitRejection = async (event) => {
    event.preventDefault();
    const reason = rejectionReason.trim();
    if (reason.length < 10) {
      setRejectionError("Jelaskan bagian yang perlu diperbaiki (minimal 10 karakter).");
      return;
    }
    if (!rejectionTarget) return;
    const succeeded = rejectionTarget.type === "REGISTRATION"
      ? await updateRegistration(rejectionTarget.registrationId, "REJECTED", reason)
      : await updateReregistration(rejectionTarget.registrationId, "REJECTED", reason);
    if (succeeded) setRejectionTarget(null);
  };

  const deleteRegistration = async (registration) => {
    const school = registration.user?.institution || "Nama sekolah belum tersedia";
    const team = registration.teamName || registration.participantName || "Nama tim belum tersedia";
    if (!window.confirm(`Hapus pendaftaran peserta ini?\n\nSekolah: ${school}\nTim: ${team}\n\nTindakan ini tidak dapat dibatalkan.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await onRegistrationDelete(registration.id);
      if (result?.cleanupWarning) setNotice(result.message || "Pendaftaran dihapus, tetapi ada file yang belum berhasil dibersihkan.");
      const nextVisibleCount = visibleRegistrations.length - 1;
      const nextPageCount = Math.max(1, Math.ceil(nextVisibleCount / PAGE_SIZE));
      setPage((current) => Math.min(current, nextPageCount));
      await refreshRegistrations();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Pendaftaran peserta tidak dapat dihapus.");
    } finally {
      setBusy(false);
    }
  };

  const toggleWithdrawal = async (registration) => {
    if (!onRegistrationWithdrawal || busy) return;
    const withdrawn = !registration.withdrawn;
    const action = withdrawn ? "mengundurkan diri" : "mengaktifkan kembali";
    if (!window.confirm(`Yakin ingin ${action} ${registration.teamName || registration.participantName}?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await onRegistrationWithdrawal(registration.id, withdrawn);
      await refreshRegistrations();
      setNotice(withdrawn
        ? "Peserta mengundurkan diri. Nomor tampil telah dilepas dan data tetap diarsipkan."
        : "Peserta berhasil diaktifkan kembali. Atur ulang nomor tampil bila diperlukan.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Status keaktifan peserta tidak dapat diperbarui.");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const header = ["Nomor Tampil", "Nama Sekolah", "Nama Tim", "Tingkatan", "Status Verifikasi", "Status Upload Berkas", "Status Daftar Ulang"];
    const rows = visibleRegistrations.map((registration) => [
      configuredScoringNumber(registration.scoringNumber) ?? "—",
      registration.user?.institution || "",
      registration.teamName || registration.participantName,
      selectedTier?.name || registration.tierName || "",
      registrationStatusText(registration.status),
      uploadStatusText(registration.reRegistrationStatus),
      registration.reRegistrationScannedAt ? "Sudah Daftar Ulang" : "Belum Daftar Ulang"
    ]);
    const csv = [header, ...rows].map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `pendaftaran-${selectedEvent?.name || "event"}-${selectedTier?.name || "tingkatan"}.csv`.replace(/[\\/:*?"<>|]/g, "-");
    link.click();
    URL.revokeObjectURL(url);
  };

  const closeDetail = () => {
    setPreview(null);
    setPreviewDisplayNumber(null);
    setPreviewFile(null);
  };

  const progress = <nav className="registration-stepper" aria-label="Langkah pendaftaran">
    {["Pilih Event", "Pilih Tingkatan", "Daftar Peserta"].map((label, index) => {
      const current = index + 1;
      return <div key={label} className={`registration-step${step === current ? " is-current" : step > current ? " is-complete" : ""}`}>
        <span>{step > current ? <Check size={16} /> : current}</span><strong>{label}</strong>
      </div>;
    })}
  </nav>;

  return <section className="registration-management">
    {progress}
    {error && <div className="registration-alert" role="alert">{error}</div>}
    {notice && <div className="registration-notice" role="status">{notice}</div>}
    {step === 1 && <>
      <header className="registration-heading"><span>PENDAFTARAN PESERTA</span><h2>Langkah 1: Pilih Event</h2><p>Pilih event untuk mengelola pendaftar.</p></header>
      {busy && <div className="registration-loading"><span className="loader-orbit" />Memuat data event...</div>}
      {!busy && events.length
        ? <div className="event-row-list">{events.map((event) => {
          const status = event.status === "APPROVED" ? "Aktif" : event.status === "COMPLETED" ? "Event Telah Terlaksana" : event.status === "REJECTED" ? "Ditolak" : "Menunggu Verifikasi";
          return <EventRowCard
            key={event.id}
            status={status}
            statusTone={event.status === "APPROVED" ? "active" : event.status === "COMPLETED" ? "completed" : "upcoming"}
            category={event.category || "Pendaftaran peserta"}
            title={event.name}
            metadata={[
              <><CalendarDays size={14} />{formatEventCompetitionDates(event)}</>,
              <><MapPin size={14} />{event.location || event.institution || "Lokasi belum ditentukan"}</>,
            ]}
            metrics={[{ label: "tim terdaftar", value: event._count?.registrations ?? 0 }]}
            actions={<div className="ui-card-actions"><IconButton icon={ArrowRight} label={`Pilih event ${event.name}`} variant="view" disabled={busy} onClick={() => selectEvent(event.id)} /></div>}
          />;
        })}</div>
        : !busy && <div className="registration-empty"><CalendarDays size={24} /><p>Belum ada event yang dapat dikelola.</p></div>}
    </>}

    {step === 2 && <>
      <header className="registration-heading"><span>PENDAFTARAN PESERTA / {selectedEvent?.name}</span><h2>Langkah 2: Pilih Tingkatan Lomba</h2><p>Pilih kategori peserta.</p></header>
      <div className="registration-tier-grid">{tiers.map((tier) => {
        const members = registrations.filter((registration) => (registration.scoringTierId || tiers[0]?.id || "default") === tier.id);
        const selected = selectedTierId === tier.id;
        return <article key={tier.id} className={`registration-tier-card${selected ? " is-selected" : ""}`}>
          <span className="registration-tier-icon"><Building2 size={25} /></span>
          <div className="registration-tier-copy"><strong>{tier.name}</strong><small>{tier.description || "Tingkatan peserta lomba"}</small></div>
          <span className="registration-tier-stat">{members.length} Tim Terdaftar</span>
          <div className="ui-card-actions"><IconButton icon={selected ? Check : ArrowRight} label={`${selected ? "Tingkatan terpilih" : "Pilih tingkatan"} ${tier.name}`} variant={selected ? "approve" : "view"} active={selected} onClick={() => setSelectedTierId(tier.id)} /></div>
        </article>;
      })}</div>
      <footer className="registration-flow-actions">
        <ActionButton type="button" variant="secondary" size="sm" onClick={() => setStep(1)}><ArrowLeft size={16} /> Kembali</ActionButton>
        <ActionButton type="button" variant="primary" size="sm" disabled={!selectedTierId} onClick={() => setStep(3)}>Lanjutkan <ArrowRight size={16} /></ActionButton>
      </footer>
    </>}

    {step === 3 && <>
      <header className="registration-list-heading !flex !flex-wrap items-center justify-between gap-3 mb-5">
        <div className="registration-breadcrumb hidden md:flex"><span>PENDAFTARAN PESERTA</span><ChevronRight size={14} /><span>{selectedEvent?.name}</span><ChevronRight size={14} /><strong>{selectedTier?.name}</strong></div>
        <div className="registration-list-title !flex !min-w-0 flex-wrap items-center gap-3">
          <ActionButton type="button" variant="secondary" size="sm" className="registration-back-button" onClick={() => setStep(2)}><ArrowLeft size={16} /> Kembali</ActionButton>
          <div><h2>Daftar Peserta</h2><p>Tingkat: {selectedTier?.name} <span>•</span> Event: {selectedEvent?.name}</p></div>
        </div>
        <div className="registration-list-controls">
          <label className="registration-search"><Search size={17} /><input value={query} onChange={(event) => { setPage(1); setQuery(event.target.value); }} placeholder="Cari Nama Sekolah / Tim..." /></label>
          <select className="registration-list-filter" aria-label="Filter status verifikasi" value={verificationFilter} onChange={(event) => { setPage(1); setVerificationFilter(event.target.value); }}>
            <option value="ALL">Status Verifikasi: Semua</option><option value="VERIFIED">Sudah Terverifikasi</option><option value="PENDING">Menunggu Verifikasi</option><option value="REJECTED">Ditolak</option>
          </select>
          <select className="registration-list-filter" aria-label="Filter status upload berkas" value={uploadFilter} onChange={(event) => { setPage(1); setUploadFilter(event.target.value); }}>
            <option value="ALL">Status Upload Berkas: Semua</option><option value="APPROVED">Disetujui</option><option value="PENDING">Menunggu</option><option value="REJECTED">Ditolak</option><option value="NOT_UPLOADED">Belum Upload</option>
          </select>
          <select className="registration-list-filter" aria-label="Filter status daftar ulang" value={reregistrationFilter} onChange={(event) => { setPage(1); setReregistrationFilter(event.target.value); }}>
            <option value="ALL">Status Daftar Ulang: Semua</option><option value="DONE">Sudah Daftar Ulang · QR Terpindai</option><option value="NOT_DONE">Belum Daftar Ulang · QR Belum Dipindai</option>
          </select>
          <ActionButton variant="accent" size="sm" className="registration-list-export shrink-0 whitespace-nowrap" onClick={exportCsv}><Download size={16} /> Unduh CSV</ActionButton>
          <ActionButton variant="secondary" size="sm" className="registration-list-refresh shrink-0 whitespace-nowrap" disabled={busy} onClick={refreshRegistrations}><RefreshCw size={16} className={busy ? "is-spinning" : ""} /> Muat ulang</ActionButton>
        </div>
      </header>
      {busy && <div className="registration-loading"><span className="loader-orbit" />Memuat data pendaftar...</div>}
      {!busy && visibleRegistrations.length
        ? <>
        <div className="registration-participant-list !gap-0 !overflow-visible !rounded-none !border !border-slate-200/80 dark:!border-white/10 [&_.registration-participant-card]:!rounded-none [&_.registration-participant-card]:!border-0 [&_.registration-participant-card]:!border-b [&_.registration-participant-card]:!border-slate-100 [&_.registration-participant-card]:!shadow-none dark:[&_.registration-participant-card]:!border-white/10 [&_.registration-participant-card:last-child]:!border-b-0">{pageRegistrations.map((registration) => {
          const number = configuredScoringNumber(registration.scoringNumber);
          const school = registration.user?.institution || registration.teamName || registration.participantName || "Nama sekolah belum tersedia";
          const reregApproved = registration.reRegistrationStatus === "APPROVED";
          return <article className="registration-participant-card" key={registration.id}>
            <div className="registration-display-number"><strong>{number === null ? "—" : String(number).padStart(2, "0")}</strong><small>Nomor Tampil</small></div>
            <ParticipantAvatar
              participant={registration}
              name={school}
              alt={`Foto ${school}`}
              className="registration-team-logo"
              fallback={<Users size={26} aria-hidden="true" />}
            />
            <div className="registration-team-identity"><strong className="line-clamp-2">{school}</strong><span className="line-clamp-2">{registration.teamName || registration.participantName}</span><span className="registration-tier-date-badge"><CalendarDays size={12} />{selectedTier?.competitionDate || "Tanggal belum ditentukan"}</span></div>
            <div className="registration-status-column registration-verification-column"><span>Status Verifikasi</span><strong className={`registration-status-badge ${registration.status === "APPROVED" ? "is-approved" : registration.status === "REJECTED" ? "is-rejected" : "is-pending"}`}>{registration.status === "APPROVED" ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}{registrationStatusText(registration.status)}</strong>
              {registration.status === "APPROVED" && registration.updatedAt && <small>Terdaftar {dateLabel(registration.createdAt)}</small>}
              {registration.withdrawn && <small className="text-rose-600 dark:text-rose-400">Mengundurkan diri</small>}
            </div>
            <div className="registration-status-column registration-upload-column"><span>Status Upload Berkas</span><strong className={`registration-status-badge ${reregApproved ? "is-approved" : registration.reRegistrationStatus === "REJECTED" ? "is-rejected" : "is-pending"}`}>{reregApproved ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}{uploadStatusText(registration.reRegistrationStatus)}</strong></div>
            <div className="registration-status-column registration-reregistration-column"><span>Status Daftar Ulang</span><strong className={`registration-status-badge ${registration.reRegistrationScannedAt ? "is-approved" : "is-pending"}`}>{registration.reRegistrationScannedAt ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}{registration.reRegistrationScannedAt ? "Sudah Daftar Ulang" : "Belum Daftar Ulang"}</strong>{registration.reRegistrationScannedAt && <small>Dipindai {dateLabel(registration.reRegistrationScannedAt)}</small>}</div>
            <div className="registration-card-actions ui-card-actions">
              {registration.status !== "APPROVED" && <IconButton className="registration-card-icon-action" icon={Check} label={`Verifikasi ${registration.teamName || registration.participantName}`} variant="approve" disabled={busy} onClick={() => updateRegistration(registration.id, "APPROVED")} />}
              {registration.status === "PENDING" && <IconButton className="registration-card-icon-action" icon={X} label={`Tolak pendaftaran ${registration.teamName || registration.participantName}`} variant="danger" disabled={busy} onClick={() => requestRejection("REGISTRATION", registration.id)} />}
              {registration.status === "APPROVED" && <IconButton className="registration-card-icon-action" icon={reregApproved ? CheckCircle2 : Check} label={reregApproved ? `Daftar ulang disetujui ${registration.teamName || registration.participantName}` : `Setujui daftar ulang ${registration.teamName || registration.participantName}`} variant="approve" active={reregApproved} disabled={busy || reregApproved} onClick={() => approveReregistration(registration.id)} />}
              {registration.status === "APPROVED" && onRegistrationWithdrawal && <button className={`button button-small button-outline${registration.withdrawn ? "" : " text-rose-600 dark:text-rose-400"}`} type="button" disabled={busy} onClick={() => toggleWithdrawal(registration)}>{registration.withdrawn ? "Aktifkan Kembali" : "Mengundurkan Diri"}</button>}
              <IconButton className="registration-card-icon-action" icon={Eye} label={`Lihat detail ${registration.teamName || registration.participantName}`} variant="view" disabled={previewBusy} onClick={() => openPreview(registration)} />
              {onRegistrationDelete && <IconButton className="registration-card-icon-action" icon={Trash2} label={`Hapus pendaftaran ${school} — ${registration.teamName || registration.participantName}`} variant="danger" disabled={busy} onClick={() => deleteRegistration(registration)} />}
              {registration.reRegistrationStatus === "PENDING" && <IconButton className="registration-card-icon-action" icon={X} label={`Tolak daftar ulang ${registration.teamName || registration.participantName}`} variant="danger" disabled={busy} onClick={() => rejectReregistration(registration.id)} />}
            </div>
          </article>;
        })}</div>
        <nav className="registration-pagination" aria-label="Paginasi peserta">
          <p>Menampilkan {firstVisible}–{lastVisible} dari {visibleRegistrations.length} peserta <span aria-hidden="true">·</span> Halaman {page} dari {totalPages}</p>
          <div>
            <button type="button" disabled={page <= 1 || busy} onClick={() => setPage((current) => Math.max(1, current - 1))}><ArrowLeft size={15} /> Sebelumnya</button>
            <span aria-current="page">{page} / {totalPages}</span>
            <button type="button" disabled={page >= totalPages || busy} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>Berikutnya <ArrowRight size={15} /></button>
          </div>
        </nav>
        </>
        : !busy && <div className="registration-empty"><Users size={24} /><p>{tierRegistrations.length ? "Tidak ada pendaftar yang sesuai dengan filter." : "Belum ada peserta pada tingkatan ini."}</p></div>}
    </>}

    {previewBusy && <div className="registration-modal-backdrop"><section className="registration-detail-modal" role="status"><span className="loader-orbit" />Memuat detail pendaftaran...</section></div>}
    {preview && <RegistrationDetailModal
      preview={preview}
      tierName={selectedTier?.name}
      displayNumber={previewDisplayNumber}
      previewFile={previewFile}
      setPreviewFile={setPreviewFile}
      onClose={closeDetail}
      onApproveReregistration={approveReregistration}
      onRejectReregistration={rejectReregistration}
      busy={busy}
    />}
    {rejectionTarget && <div className="registration-modal-backdrop z-[90]">
      <form
        className="registration-detail-modal !h-auto !max-h-[min(90dvh,560px)] !w-[calc(100%-24px)] !max-w-[520px] !overflow-y-auto !p-4 sm:!p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="registration-rejection-title"
        onSubmit={submitRejection}
      >
        <h2 id="registration-rejection-title" className="text-lg font-bold text-slate-900 dark:text-white">
          {rejectionTarget.type === "REGISTRATION" ? "Tolak Pendaftaran" : "Tolak Berkas Daftar Ulang"}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Tuliskan bagian yang harus diperbaiki peserta. Alasan ini akan ditampilkan di halaman peserta.
        </p>
        <label className="mt-4 block text-sm font-semibold" htmlFor="registration-rejection-reason">Alasan Penolakan</label>
        <textarea
          id="registration-rejection-reason"
          className="mt-2 min-h-32 w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm leading-relaxed text-slate-900 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 dark:border-white/15 dark:bg-slate-900 dark:text-white"
          value={rejectionReason}
          maxLength={1000}
          minLength={10}
          required
          onChange={(event) => { setRejectionReason(event.target.value); setRejectionError(""); }}
          placeholder="Contoh: Foto pasukan kurang jelas. Mohon unggah ulang foto dengan pencahayaan yang cukup."
        />
        <small className="mt-1 block text-right text-xs text-slate-500">{rejectionReason.trim().length}/1000</small>
        {rejectionError && <p className="mt-2 text-sm text-rose-700 dark:text-rose-300" role="alert">{rejectionError}</p>}
        <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            type="button"
            className="registration-secondary-button justify-center"
            disabled={busy}
            onClick={() => setRejectionTarget(null)}
          >Batal</button>
          <button
            type="submit"
            className="registration-secondary-button !border-rose-600 !bg-rose-600 !text-white hover:!bg-rose-700 disabled:!opacity-60"
            disabled={busy || rejectionReason.trim().length < 10}
          >{busy ? "Menyimpan..." : "Tolak dengan Alasan"}</button>
        </div>
      </form>
    </div>}
  </section>;
}

function RegistrationDetailModal({ preview, tierName, displayNumber, previewFile, setPreviewFile, onClose, onApproveReregistration, onRejectReregistration, busy }) {
  const { registration = {}, event = {}, participant = {}, rosterMembers = [], reRegistrationRequest } = preview;
  const contactMembers = rosterMembers.filter((member) => ["PELATIH", "MANAJER", "OFFICIAL"].includes(member.position));
  const supportingPeople = contactMembers.length
    ? contactMembers.map((member) => member.name).join(", ")
    : participant.name || registration.participantName || "—";
  const allPhotos = rosterMembers.filter((member) => member.photoUrl);
  const previewFileType = previewFile?.fileType || previewFile?.filename?.split(".").pop()?.toLowerCase();
  const reregApproved = Boolean(registration.reregisteredAt) || reRegistrationRequest?.status === "APPROVED";
  const displayedReregistrationStatus = reregApproved ? "APPROVED" : reRegistrationRequest?.status || null;
  return <div className="registration-modal-backdrop" role="presentation" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section className="registration-detail-modal" role="dialog" aria-modal="true" aria-labelledby="registration-modal-title">
      <header className="registration-modal-header">
        <div><h2 id="registration-modal-title">Detail Lengkap Pendaftaran Tim - {participant.institution || registration.teamName || registration.participantName} (No. Tampil {displayNumber === null ? "—" : String(displayNumber).padStart(2, "0")})</h2><p>Tingkatan: {tierName || registration.tierName || "—"} <span>•</span> {event.name}</p></div>
        <button type="button" aria-label="Tutup detail" onClick={onClose}><X size={20} /></button>
      </header>
      <div className="registration-modal-scroll">
        <section className="registration-detail-block">
          <h3>Data Pendaftaran Tim</h3>
          <dl className="registration-team-details">
            <div><dt>Nama Tim</dt><dd>{registration.teamName || registration.participantName || "—"}</dd></div>
            <div><dt>Sekolah</dt><dd>{participant.institution || "—"}</dd></div>
            <div><dt>Kategori</dt><dd>{tierName || registration.tierName || "—"}</dd></div>
            <div><dt>Tanggal Perlombaan</dt><dd>{registration.competitionDate || "—"}</dd></div>
            <div><dt>Pelatih/Official</dt><dd>{registration.coachName || supportingPeople}{registration.contactWhatsApp ? ` (${registration.contactWhatsApp})` : participant.phone ? ` (${participant.phone})` : ""}</dd></div>
            <div><dt>Status</dt><dd className={registration.status === "APPROVED" ? "is-approved" : registration.status === "REJECTED" ? "is-rejected" : "is-pending"}>{registrationStatusText(registration.status)}</dd></div>
            <div><dt>Status Upload Berkas</dt><dd>{uploadStatusText(displayedReregistrationStatus)}</dd></div>
            {registration.status === "REJECTED" && registration.registrationRejectionReason && <div className="col-span-full rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200"><dt className="font-semibold">Alasan Penolakan Pendaftaran</dt><dd className="mt-1 whitespace-pre-wrap">{registration.registrationRejectionReason}</dd></div>}
            <div><dt>Nama penanggung jawab</dt><dd>{registration.participantName || "—"}</dd></div>
            <div><dt>Email / WhatsApp</dt><dd>{participant.email || "—"}{participant.phone ? ` / ${participant.phone}` : ""}</dd></div>
            <div><dt>Nomor Tampil</dt><dd>{registration.scoringNumber || "Belum ditentukan"}</dd></div>
            <div><dt>Tanggal mendaftar</dt><dd>{registration.createdAt ? new Date(registration.createdAt).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" }) : "—"}</dd></div>
          </dl>
        </section>

        <section className="registration-detail-block">
          <h3>Data Peserta &amp; Anggota ({rosterMembers.length} Anggota)</h3>
          {rosterMembers.length
            ? <div className="registration-roster-table-wrap rounded-none border border-slate-200/80 dark:border-white/10"><table className="registration-roster-table min-w-[580px]"><thead><tr><th className="score-sticky-number">No</th><th className="score-sticky-name">Nama Lengkap</th><th>NISN</th><th>Peran</th><th>Foto</th><th>Berkas</th></tr></thead>
              <tbody>{rosterMembers.map((member, index) => <tr key={member.id || index}><td className="score-sticky-number">{index + 1}</td><td className="score-sticky-name">{member.name}</td><td>{member.nisn || "—"}</td><td>{member.position || "PASUKAN"}</td>
                <td>{member.photoUrl ? <IconButton icon={Eye} label={`Pratinjau foto ${member.name}`} variant="view" onClick={() => setPreviewFile({ label: `Foto ${member.name}`, url: member.photoUrl, filename: `foto-${member.name}.jpg` })} /> : "—"}</td>
                <td>{member.photoUrl && <IconButton icon={Download} label={`Unduh foto ${member.name}`} variant="approve" onClick={() => downloadFile(member.photoUrl, `foto-${member.name}.jpg`)} />}</td></tr>)}</tbody>
              </table></div>
            : <p className="registration-no-data">Belum ada data anggota yang diunggah.</p>}
        </section>

        <section className="registration-detail-block">
          <h3>Berkas Daftar Ulang &amp; Dokumen Pendukung</h3>
          <div className="registration-file-grid">
            {registration.paymentProofUrl && <FileCard label="Bukti Transfer / Pembayaran" url={registration.paymentProofUrl} onPreview={setPreviewFile} downloadName={registration.paymentProofFileName || "bukti-pembayaran-pendaftaran"} mimeType={registration.paymentProofMimeType} fileName={registration.paymentProofFileName} />}
            {registration.supportingDocumentUrl && <FileCard label="Dokumen Persyaratan Pendaftaran" url={registration.supportingDocumentUrl} onPreview={setPreviewFile} />}
            {reRegistrationRequest?.supportingDocumentUrl && <FileCard label="Dokumen Pendukung Daftar Ulang" url={reRegistrationRequest.supportingDocumentUrl} onPreview={setPreviewFile} />}
            {!registration.paymentProofUrl && !registration.supportingDocumentUrl && !reRegistrationRequest?.supportingDocumentUrl && <p className="registration-no-data">Tidak ada dokumen pendukung yang diunggah.</p>}
          </div>
        </section>

        <section className="registration-detail-block">
          <h3>Foto Tim &amp; Dokumentasi</h3>
          <div className="registration-file-grid">
            {registration.teamLogoUrl && <FileCard label="Logo / Foto Tim" url={registration.teamLogoUrl} onPreview={setPreviewFile} />}
            {reRegistrationRequest?.teamLogoUrl && <FileCard label="Logo Tim Daftar Ulang" url={reRegistrationRequest.teamLogoUrl} onPreview={setPreviewFile} />}
            {allPhotos.length > 0 && <p className="registration-photo-count">{allPhotos.length} foto anggota tersedia pada tabel data peserta di atas.</p>}
            {!registration.teamLogoUrl && !reRegistrationRequest?.teamLogoUrl && !allPhotos.length && <p className="registration-no-data">Belum ada foto tim atau dokumentasi yang diunggah.</p>}
          </div>
        </section>

        {reRegistrationRequest && <section className="registration-detail-block">
          <div className="registration-rereg-title"><h3>{reRegistrationRequest.rejectionType === "REGISTRATION" ? "Dokumen Pendaftaran yang Ditinjau" : "Data Daftar Ulang yang Diajukan"}</h3><span className={`registration-status-badge ${reRegistrationRequest.status === "APPROVED" ? "is-approved" : reRegistrationRequest.status === "REJECTED" ? "is-rejected" : "is-pending"}`}>{uploadStatusText(reRegistrationRequest.status)}</span></div>
          {reRegistrationRequest.status === "REJECTED" && reRegistrationRequest.rejectionReason && <div className="my-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm leading-relaxed text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200"><strong>Alasan Penolakan</strong><p className="mt-1 whitespace-pre-wrap">{reRegistrationRequest.rejectionReason}</p></div>}
          {reRegistrationRequest.updatedAt && <p className="registration-update-date">Terakhir diperbarui {new Date(reRegistrationRequest.updatedAt).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" })}</p>}
          {reRegistrationRequest.rosterMembers?.length
            ? <div className="registration-rereg-roster">{reRegistrationRequest.rosterMembers.map((member, index) => <article key={member.id || index}>
              <div><strong>{member.name}</strong><small>{member.nisn || "—"} · {member.position || "PASUKAN"} · {member.gender || "—"}</small></div>
              {member.photoUrl && <div className="ui-card-actions">
                <IconButton icon={Eye} label={`Pratinjau foto ${member.name}`} variant="view" onClick={() => setPreviewFile({ label: `Foto ${member.name}`, url: member.photoUrl, filename: `foto-${member.name}.jpg` })} />
                <IconButton icon={Download} label={`Unduh foto ${member.name}`} variant="approve" onClick={() => downloadFile(member.photoUrl, `foto-${member.name}.jpg`)} />
              </div>}
            </article>)}</div>
            : <p className="registration-no-data">Data personil daftar ulang tidak tersedia.</p>}
        </section>}
      </div>
      <footer className="registration-modal-footer"><span>Status Upload Berkas: <strong>{uploadStatusText(displayedReregistrationStatus)}</strong></span>
        <button type="button" className="registration-secondary-button" onClick={onClose}>Tutup</button>
        {!reregApproved && <button type="button" className="registration-approve-button" disabled={busy} onClick={() => onApproveReregistration(registration.id)}><CheckCircle2 size={16} />Approve Daftar Ulang Sekarang</button>}
        {reRegistrationRequest?.status === "PENDING" && <button type="button" className="registration-secondary-button !text-rose-700 dark:!text-rose-300" disabled={busy} onClick={() => onRejectReregistration(registration.id)}><X size={16} />Tolak Daftar Ulang</button>}
      </footer>
      {previewFile && <div className="registration-file-preview-backdrop" role="presentation" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setPreviewFile(null);
      }}><section className="registration-file-preview" role="dialog" aria-modal="true" aria-label={`Preview ${previewFile.label}`}>
        <header><strong>{previewFile.label}</strong><button type="button" aria-label="Tutup preview" onClick={() => setPreviewFile(null)}><X size={18} /></button></header>
        {["jpg", "jpeg", "png", "webp"].includes(previewFileType)
          ? <img src={previewFile.url} alt={previewFile.label} decoding="async" loading="lazy" />
          : previewFileType === "pdf"
            ? <iframe title={previewFile.label} src={previewFile.url} />
            : <div className="registration-no-data">Preview tidak tersedia untuk tipe berkas ini.</div>}
        <a href={previewFile.url} download={previewFile.filename}><Download size={15} />Unduh berkas</a>
      </section></div>}
    </section>
  </div>;
}
