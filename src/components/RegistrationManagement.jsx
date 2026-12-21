import { useMemo, useState } from "react";
import {
  ArrowLeft, ArrowRight, Building2, CalendarDays, Check, CheckCircle2, ChevronRight,
  Clock3, Download, Eye, FileText, Image, MapPin, RefreshCw, Search, ShieldCheck,
  Users, X
} from "lucide-react";
import { formatEventCompetitionDates } from "../utils/eventDates.js";
import ActionButton from "./ActionButton.jsx";

const dateLabel = (value) => value
  ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value))
  : "Tanggal belum ditentukan";

const registrationStatusText = (status) => status === "APPROVED"
  ? "Sudah Terverifikasi"
  : status === "REJECTED" ? "Ditolak" : "Menunggu Verifikasi";

const reregistrationStatusText = (status) => status === "APPROVED"
  ? "Sudah Daftar Ulang"
  : status === "REJECTED" ? "Pengajuan Ditolak"
    : status === "PENDING" ? "Menunggu Persetujuan" : "Belum Daftar Ulang";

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
    <div className="registration-file-actions">
      <button type="button" onClick={() => onPreview({ label, url, filename, fileType })}><Eye size={14} />Preview</button>
      <a href={url} download={downloadName || filename}><Download size={14} />Unduh</a>
    </div>
  </article>;
}

export default function RegistrationManagement({
  events = [],
  onLoadParticipants,
  onRegistrationStatus,
  onRegistrationReRegistrationStatus,
  onLoadRegistrationPreview
}) {
  const [step, setStep] = useState(1);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [selectedTierId, setSelectedTierId] = useState("");
  const [registrations, setRegistrations] = useState([]);
  const [tiers, setTiers] = useState([]);
  const [query, setQuery] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("ALL");
  const [reregistrationFilter, setReregistrationFilter] = useState("ALL");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewDisplayNumber, setPreviewDisplayNumber] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);
  const [previewBusy, setPreviewBusy] = useState(false);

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
      const matchesReregistration = reregistrationFilter === "ALL"
        || (reregistrationFilter === "DONE" && registration.reRegistrationStatus === "APPROVED")
        || (reregistrationFilter === "PENDING" && registration.reRegistrationStatus === "PENDING")
        || (reregistrationFilter === "NOT_DONE" && registration.reRegistrationStatus !== "APPROVED"
          && registration.reRegistrationStatus !== "PENDING");
      return matchesQuery && matchesVerification && matchesReregistration;
    });
  }, [tierRegistrations, query, verificationFilter, reregistrationFilter]);

  const openPreview = async (registration) => {
    setPreview(null);
    setPreviewDisplayNumber(registration.scoringNumber || tierRegistrations.indexOf(registration) + 1);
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

  const updateRegistration = async (registrationId, status) => {
    if (busy) return;
    if (status === "REJECTED" && !window.confirm("Tolak pendaftaran peserta ini? Status dapat ditinjau kembali dari daftar pendaftaran.")) return;
    setBusy(true);
    setError("");
    try {
      await onRegistrationStatus(registrationId, status);
      await refreshRegistrations();
      if (preview?.registration?.id === registrationId) {
        setPreview((current) => current ? { ...current, registration: { ...current.registration, status } } : current);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Status verifikasi tidak dapat diperbarui.");
    } finally {
      setBusy(false);
    }
  };

  const updateReregistration = async (registrationId, status) => {
    if (busy) return;
    if (status === "REJECTED" && !window.confirm("Tolak pengajuan daftar ulang ini?")) return;
    setBusy(true);
    setError("");
    try {
      await onRegistrationReRegistrationStatus(registrationId, status);
      await refreshRegistrations();
      if (preview?.registration?.id === registrationId) {
        const updatedPreview = await onLoadRegistrationPreview(registrationId);
        setPreview(updatedPreview);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Status daftar ulang tidak dapat diperbarui.");
    } finally {
      setBusy(false);
    }
  };
  const approveReregistration = (registrationId) => updateReregistration(registrationId, "APPROVED");
  const rejectReregistration = (registrationId) => updateReregistration(registrationId, "REJECTED");

  const exportCsv = () => {
    const header = ["Nomor Tampil", "Nama Sekolah", "Nama Tim", "Tingkatan", "Status Verifikasi", "Status Daftar Ulang"];
    const rows = visibleRegistrations.map((registration, index) => [
      registration.scoringNumber || index + 1,
      registration.user?.institution || "",
      registration.teamName || registration.participantName,
      selectedTier?.name || registration.tierName || "",
      registrationStatusText(registration.status),
      reregistrationStatusText(registration.reRegistrationStatus)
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
    {step === 1 && <>
      <header className="registration-heading"><span>PENDAFTARAN PESERTA</span><h2>Langkah 1: Pilih Event</h2><p>Pilih event yang ingin dikelola pendaftaran pesertanya.</p></header>
      {busy && <div className="registration-loading"><span className="loader-orbit" />Memuat data event...</div>}
      {!busy && events.length
        ? <div className="registration-event-grid">{events.map((event) => {
          const status = event.status === "APPROVED" ? "Aktif" : event.status === "COMPLETED" ? "Event Telah Terlaksana" : event.status === "REJECTED" ? "Ditolak" : "Menunggu Verifikasi";
          return <article className="registration-event-card" key={event.id}>
            <div className="registration-event-poster">{event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" decoding="async" /> : <CalendarDays size={28} />}</div>
            <div className="registration-event-content"><div className="registration-event-title"><h3>{event.name}</h3><span className={`registration-status-pill ${event.status === "APPROVED" ? "is-active" : ""}`}>{status}</span></div>
              <p>{event.category || event.description || "Pendaftaran peserta event"}</p>
              <span><CalendarDays size={15} />{formatEventCompetitionDates(event)}</span>
              <span><MapPin size={15} />{event.location || event.institution || "Lokasi belum ditentukan"}</span>
              <span><Users size={15} />{event._count?.registrations ?? 0} Tim Terdaftar</span>
            </div>
            <button type="button" className="registration-primary-button" disabled={busy} onClick={() => selectEvent(event.id)}>Pilih &amp; Lanjutkan <ArrowRight size={16} /></button>
          </article>;
        })}</div>
        : !busy && <div className="registration-empty"><CalendarDays size={24} /><p>Belum ada event yang dapat dikelola.</p></div>}
    </>}

    {step === 2 && <>
      <header className="registration-heading"><span>PENDAFTARAN PESERTA / {selectedEvent?.name}</span><h2>Langkah 2: Pilih Tingkatan Lomba</h2><p>Pilih tingkatan/kategori peserta yang ingin dikelola untuk event {selectedEvent?.name}.</p></header>
      <div className="registration-tier-grid">{tiers.map((tier) => {
        const members = registrations.filter((registration) => (registration.scoringTierId || tiers[0]?.id || "default") === tier.id);
        const selected = selectedTierId === tier.id;
        return <button type="button" key={tier.id} className={`registration-tier-card${selected ? " is-selected" : ""}`} onClick={() => setSelectedTierId(tier.id)}>
          <span className="registration-tier-icon"><Building2 size={25} /></span>
          {selected && <CheckCircle2 className="registration-tier-check" size={20} />}
          <strong>{tier.name}</strong><small>{tier.description || "Tingkatan peserta lomba"}</small>
          <span className="registration-tier-stat">{members.length} Tim Terdaftar</span>
          <span className="registration-tier-select">{selected ? <><Check size={15} />Terpilih</> : "Pilih Tingkatan"}</span>
        </button>;
      })}</div>
      <footer className="registration-flow-actions">
        <button type="button" className="registration-secondary-button" onClick={() => setStep(1)}><ArrowLeft size={16} />Kembali ke Pilih Event</button>
        <button type="button" className="registration-primary-button" disabled={!selectedTierId} onClick={() => setStep(3)}>Lanjutkan ke Daftar Peserta <ArrowRight size={16} /></button>
      </footer>
    </>}

    {step === 3 && <>
      <header className="registration-list-heading !flex !flex-wrap items-center justify-between gap-3 mb-5">
        <div className="registration-breadcrumb hidden md:flex"><span>PENDAFTARAN PESERTA</span><ChevronRight size={14} /><span>{selectedEvent?.name}</span><ChevronRight size={14} /><strong>{selectedTier?.name}</strong></div>
        <div className="registration-list-title !flex !min-w-0 flex-wrap items-center gap-3"><button type="button" className="registration-back-button !min-h-12 md:!min-h-11" onClick={() => setStep(2)}><ArrowLeft size={16} />Kembali</button><div><h2>Daftar Peserta (E-Voting Layout)</h2><p>Tingkat: {selectedTier?.name} <span>•</span> Event: {selectedEvent?.name}</p></div></div>
        <div className="registration-list-controls !grid-cols-1 !gap-2 sm:!grid-cols-[minmax(160px,1fr)_minmax(160px,1fr)_minmax(160px,1fr)_44px_44px]">
          <label className="registration-search !min-h-12 md:!min-h-11"><Search size={17} /><input className="!min-h-12 md:!min-h-11" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari Nama Sekolah / Tim..." /></label>
          <select className="!min-h-12 md:!min-h-11" aria-label="Filter status verifikasi" value={verificationFilter} onChange={(event) => setVerificationFilter(event.target.value)}>
            <option value="ALL">Status Verifikasi: Semua</option><option value="VERIFIED">Sudah Terverifikasi</option><option value="PENDING">Menunggu Verifikasi</option><option value="REJECTED">Ditolak</option>
          </select>
          <select className="!min-h-12 md:!min-h-11" aria-label="Filter status daftar ulang" value={reregistrationFilter} onChange={(event) => setReregistrationFilter(event.target.value)}>
            <option value="ALL">Status Daftar Ulang: Semua</option><option value="DONE">Sudah Daftar Ulang</option><option value="PENDING">Menunggu Persetujuan</option><option value="NOT_DONE">Belum Daftar Ulang</option>
          </select>
          <ActionButton variant="accent" size="md" className="!h-12 !w-12 !rounded-full !p-0 md:!h-11 md:!w-11" aria-label="Unduh daftar peserta" title="Unduh daftar peserta" onClick={exportCsv}><Download size={18} /></ActionButton>
          <ActionButton variant="ghost" size="md" className="!h-12 !w-12 !rounded-full !border !border-slate-300 !p-0 dark:!border-white/15 md:!h-11 md:!w-11" aria-label="Muat ulang daftar" title="Muat ulang" disabled={busy} onClick={refreshRegistrations}><RefreshCw size={17} className={busy ? "is-spinning" : ""} /></ActionButton>
        </div>
      </header>
      {busy && <div className="registration-loading"><span className="loader-orbit" />Memuat data pendaftar...</div>}
      {!busy && visibleRegistrations.length
        ? <div className="registration-participant-list !gap-0 !overflow-hidden !rounded-2xl !border !border-slate-200/80 dark:!border-white/10 [&_.registration-participant-card]:!rounded-none [&_.registration-participant-card]:!border-0 [&_.registration-participant-card]:!border-b [&_.registration-participant-card]:!border-slate-100 [&_.registration-participant-card]:!shadow-none dark:[&_.registration-participant-card]:!border-white/10 [&_.registration-participant-card:last-child]:!border-b-0">{visibleRegistrations.map((registration) => {
          const number = registration.scoringNumber || tierRegistrations.indexOf(registration) + 1;
          const school = registration.user?.institution || "Asal sekolah belum diisi";
          const reregApproved = registration.reRegistrationStatus === "APPROVED";
          return <article className="registration-participant-card" key={registration.id}>
            <div className="registration-display-number"><strong>{String(number).padStart(2, "0")}</strong><small>Nomor Tampil</small></div>
            <div className="registration-team-logo">{registration.teamLogoUrl ? <img src={registration.teamLogoUrl} alt={`Logo ${registration.teamName || school}`} loading="lazy" decoding="async" /> : <Users size={26} />}</div>
            <div className="registration-team-identity"><div className="flex min-w-0 items-start justify-between gap-2"><strong className="line-clamp-2">{school}</strong><span className={`registration-status-badge inline-flex shrink-0 md:hidden ${registration.status === "APPROVED" ? "is-approved" : registration.status === "REJECTED" ? "is-rejected" : "is-pending"}`}>{registrationStatusText(registration.status)}</span></div><span className="line-clamp-2">{registration.teamName || registration.participantName}</span><span className="registration-tier-badge"><ShieldCheck size={12} />{selectedTier?.name || registration.tierName}</span><span className="registration-tier-date-badge"><CalendarDays size={12} />{selectedTier?.competitionDate || "Tanggal belum ditentukan"}</span></div>
            <div className="registration-status-column registration-verification-column"><span className="hidden md:inline">Status Verifikasi</span><strong className={`registration-status-badge hidden md:inline-flex ${registration.status === "APPROVED" ? "is-approved" : registration.status === "REJECTED" ? "is-rejected" : "is-pending"}`}>{registration.status === "APPROVED" ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}{registrationStatusText(registration.status)}</strong>
              {registration.status !== "APPROVED" && <ActionButton variant="primary" size="md" className="!h-12 !min-h-12 !w-full !rounded-full !px-3 !text-xs md:!h-11 md:!min-h-11" type="button" disabled={busy} onClick={() => updateRegistration(registration.id, "APPROVED")}><ShieldCheck size={15} />Verifikasi Tim</ActionButton>}
              {registration.status === "PENDING" && <ActionButton variant="secondary" size="md" className="!h-12 !min-h-12 !w-full !rounded-full !px-3 !text-xs !text-rose-700 dark:!text-rose-300 md:!h-11 md:!min-h-11" type="button" disabled={busy} onClick={() => updateRegistration(registration.id, "REJECTED")}><X size={15} />Tolak Pendaftaran</ActionButton>}
              {registration.status === "APPROVED" && registration.updatedAt && <small>Terdaftar {dateLabel(registration.createdAt)}</small>}
            </div>
            <div className="registration-status-column registration-reregistration-column"><span>Daftar Ulang</span><strong className={`registration-status-badge ${reregApproved ? "is-approved" : registration.reRegistrationStatus === "REJECTED" ? "is-rejected" : "is-pending"}`}>{reregApproved ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}{reregistrationStatusText(registration.reRegistrationStatus)}</strong></div>
            <div className="registration-card-actions">
              <ActionButton variant={reregApproved ? "secondary" : "primary"} size="md" className="!h-12 !min-h-12 !w-full !rounded-full !px-3 !text-xs md:!h-11 md:!min-h-11" type="button" disabled={busy || reregApproved} onClick={() => approveReregistration(registration.id)}>
                <CheckCircle2 size={16} />{reregApproved ? "Terkonfirmasi Daftar Ulang" : "Approve Daftar Ulang"}
              </ActionButton>
              <ActionButton variant="secondary" size="md" className="!h-12 !min-h-12 !w-full !rounded-full !px-3 !text-xs md:!h-11 md:!min-h-11" type="button" disabled={previewBusy} onClick={() => openPreview(registration)}><Eye size={16} />Lihat Detail</ActionButton>
              {registration.reRegistrationStatus === "PENDING" && <ActionButton variant="secondary" size="md" className="!h-12 !min-h-12 !w-full !rounded-full !px-3 !text-xs !text-rose-700 dark:!text-rose-300 md:!h-11 md:!min-h-11" type="button" disabled={busy} onClick={() => rejectReregistration(registration.id)}><X size={15} />Tolak Daftar Ulang</ActionButton>}
            </div>
          </article>;
        })}</div>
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
        <div><h2 id="registration-modal-title">Detail Lengkap Pendaftaran Tim - {participant.institution || registration.teamName || registration.participantName} (No. Tampil {String(displayNumber || "—").padStart(2, "0")})</h2><p>Tingkatan: {tierName || registration.tierName || "—"} <span>•</span> {event.name}</p></div>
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
            <div><dt>Status</dt><dd className={registration.status === "APPROVED" ? "is-approved" : "is-pending"}>{registrationStatusText(registration.status)}</dd></div>
            <div><dt>Daftar Ulang</dt><dd>{reregistrationStatusText(displayedReregistrationStatus)}</dd></div>
            <div><dt>Nama penanggung jawab</dt><dd>{registration.participantName || "—"}</dd></div>
            <div><dt>Email / WhatsApp</dt><dd>{participant.email || "—"}{participant.phone ? ` / ${participant.phone}` : ""}</dd></div>
            <div><dt>Nomor Tampil</dt><dd>{registration.scoringNumber || "Belum ditentukan"}</dd></div>
            <div><dt>Tanggal mendaftar</dt><dd>{registration.createdAt ? new Date(registration.createdAt).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" }) : "—"}</dd></div>
          </dl>
        </section>

        <section className="registration-detail-block">
          <h3>Data Peserta &amp; Anggota ({rosterMembers.length} Anggota)</h3>
          {rosterMembers.length
            ? <div className="registration-roster-table-wrap rounded-2xl border border-slate-200/80 dark:border-white/10"><table className="registration-roster-table min-w-[580px]"><thead><tr><th className="score-sticky-number">No</th><th className="score-sticky-name">Nama Lengkap</th><th>NISN</th><th>Peran</th><th>Foto</th><th>Berkas</th></tr></thead>
              <tbody>{rosterMembers.map((member, index) => <tr key={member.id || index}><td className="score-sticky-number">{index + 1}</td><td className="score-sticky-name">{member.name}</td><td>{member.nisn || "—"}</td><td>{member.position || "PASUKAN"}</td>
                <td>{member.photoUrl ? <button className="registration-photo-thumb !h-12 !w-12 md:!h-11 md:!w-11" type="button" onClick={() => setPreviewFile({ label: `Foto ${member.name}`, url: member.photoUrl, filename: `foto-${member.name}.jpg` })}><img src={member.photoUrl} alt={`Foto ${member.name}`} loading="lazy" decoding="async" /></button> : "—"}</td>
                <td>{member.photoUrl && <button type="button" className="registration-inline-link min-h-12 md:min-h-11" onClick={() => setPreviewFile({ label: `Foto ${member.name}`, url: member.photoUrl, filename: `foto-${member.name}.jpg` })}><FileText size={14} />Preview / Unduh</button>}</td></tr>)}</tbody>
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
          <div className="registration-rereg-title"><h3>Data Daftar Ulang yang Diajukan</h3><span className={`registration-status-badge ${reRegistrationRequest.status === "APPROVED" ? "is-approved" : reRegistrationRequest.status === "REJECTED" ? "is-rejected" : "is-pending"}`}>{reRegistrationRequest.status === "PENDING" ? "Menunggu Persetujuan" : reRegistrationRequest.status === "REJECTED" ? "Pengajuan Ditolak" : reregistrationStatusText(reRegistrationRequest.status)}</span></div>
          {reRegistrationRequest.updatedAt && <p className="registration-update-date">Terakhir diperbarui {new Date(reRegistrationRequest.updatedAt).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" })}</p>}
          {reRegistrationRequest.rosterMembers?.length
            ? <div className="registration-rereg-roster">{reRegistrationRequest.rosterMembers.map((member, index) => <article key={member.id || index}>
              {member.photoUrl && <button className="registration-photo-thumb" type="button" onClick={() => setPreviewFile({ label: `Foto ${member.name}`, url: member.photoUrl, filename: `foto-${member.name}.jpg` })}><img src={member.photoUrl} alt={`Foto ${member.name}`} loading="lazy" decoding="async" /></button>}
              <div><strong>{member.name}</strong><small>{member.nisn || "—"} · {member.position || "PASUKAN"} · {member.gender || "—"}</small></div>
              {member.photoUrl && <a href={member.photoUrl} download={`foto-${member.name}.jpg`}><Download size={14} />Unduh</a>}
            </article>)}</div>
            : <p className="registration-no-data">Data personil daftar ulang tidak tersedia.</p>}
        </section>}
      </div>
      <footer className="registration-modal-footer"><span>Status Daftar Ulang: <strong>{reregistrationStatusText(displayedReregistrationStatus)}</strong></span>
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
