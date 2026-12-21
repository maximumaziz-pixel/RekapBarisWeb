import { useEffect, useState } from "react";
import { ArrowLeft, Check, ChevronRight, CalendarDays, Eye, FileText, ImagePlus, MapPin, Plus, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { formatDateDdMmYyyy, formatEventCompetitionDates, isValidDateDdMmYyyy, mergeEventTierDetails } from "../utils/eventDates.js";
import DateInput from "./DateInput.jsx";

const MAX_EVENT_TIERS = 10;

function createTier() {
  return {
    id: `tier-${globalThis.crypto.randomUUID()}`,
    name: "",
    registrationFee: "",
    competitionDate: "",
    maxPerformanceTime: "",
    system: "REGULAR"
  };
}

function formatRupiahInput(value) {
  const amount = String(value ?? "").replace(/\D/g, "");
  return amount ? Number(amount).toLocaleString("id-ID") : "";
}

function parseRupiahInput(value) {
  const amount = value.replace(/\D/g, "");
  return amount ? Number(amount) : "";
}

function dateLabel(value) {
  if (!value) return "Tanggal belum ditentukan";
  return formatDateDdMmYyyy(value) || "Tanggal belum ditentukan";
}

function eventStatusLabel(event) {
  return event.isCompleted || event.status === "COMPLETED" ? "Selesai"
    : event.status === "APPROVED" ? "Terverifikasi"
    : event.status === "REJECTED" ? "Ditolak"
      : "Belum terverifikasi";
}

export default function EventManagementSection({
  events = [],
  eventForm,
  setEventForm,
  onEventCreate,
  onEventUpdate,
  busyId,
  onEventStatus,
  onLoadParticipants,
  onRegistrationStatus,
  onRegistrationReRegistrationStatus,
  onLoadRegistrationPreview,
  onRegistrationTierChange,
  registrationOnly = false,
  organizerMode = false,
  hideRegistrationReview = false
}) {
  const [view, setView] = useState(registrationOnly ? "registration-list" : "list");
  const [editEventId, setEditEventId] = useState("");
  const [verifyEventId, setVerifyEventId] = useState("");
  const [registrations, setRegistrations] = useState([]);
  const [registrationTiers, setRegistrationTiers] = useState([]);
  const [selectedTierId, setSelectedTierId] = useState("");
  const [rosterBusy, setRosterBusy] = useState(false);
  const [rosterError, setRosterError] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [completionBusyId, setCompletionBusyId] = useState("");
  const [eventActionError, setEventActionError] = useState("");
  const selectedEvent = events.find((event) => event.id === verifyEventId);
  const sortByDateDesc = (left, right) => new Date(right.startsAt || right.createdAt || 0) - new Date(left.startsAt || left.createdAt || 0);
  const eventGroups = [
    { title: "Event Belum Terlaksana", items: events.filter((event) => !event.isCompleted && event.status !== "COMPLETED").sort(sortByDateDesc) },
    { title: "Event Sudah Terlaksana", items: events.filter((event) => event.isCompleted || event.status === "COMPLETED").sort(sortByDateDesc) }
  ].filter((group) => group.items.length);

  useEffect(() => {
    if (!events.some((event) => event.id === verifyEventId)) {
      setVerifyEventId("");
      setRegistrations([]);
    }
  }, [events, verifyEventId]);

  const openCreate = () => {
    setRosterError("");
    setView("create");
  };

  const openEdit = (event) => {
    setRosterError("");
    setEditEventId(event.id);
    const eventDetails = event.scoringConfiguration?.eventDetails || {};
    const eventTiers = mergeEventTierDetails(
      event.scoringConfiguration?.tiers,
      eventDetails.registrationTiers
    );
    setEventForm({
      name: event.name || "",
      category: event.category || "",
      institution: event.institution || "",
      contactPersonName: event.scoringConfiguration?.eventDetails?.contactPersonName || "",
      contactPersonPhone: event.scoringConfiguration?.eventDetails?.contactPersonPhone || "",
      bankName: event.scoringConfiguration?.eventDetails?.bankName || "",
      bankAccountNumber: event.scoringConfiguration?.eventDetails?.bankAccountNumber || "",
      description: event.description || "",
      posterUrl: event.posterUrl || "",
      posterFile: null,
      receiptStampFile: null,
      receiptSignatureFile: null,
      location: event.location || "",
      quota: event.scoringConfiguration?.eventDetails?.quota ?? "",
      rulesUrl: event.scoringConfiguration?.eventDetails?.rulesUrl ?? event.rulesUrl ?? "",
      tiers: eventTiers.length
        ? eventTiers.map((tier) => ({
          ...tier,
          competitionDate: formatDateDdMmYyyy(tier.competitionDate || event.startsAt),
          registrationFee: tier.registrationFee ?? eventDetails.registrationFee ?? event.registrationFee ?? event.ticketPrice ?? ""
        }))
        : [{
          id: "default",
          name: "Tingkat 1",
          maxPerformanceTime: "",
          system: "REGULAR",
          competitionDate: formatDateDdMmYyyy(event.startsAt),
          registrationFee: event.scoringConfiguration?.eventDetails?.registrationFee ?? event.registrationFee ?? event.ticketPrice ?? ""
        }]
    });
    setView("edit");
  };

  const openVerify = async (eventId) => {
    setVerifyEventId(eventId);
    setView(registrationOnly ? "registration-tier-list" : "verify");
    setRosterBusy(!hideRegistrationReview);
    setRosterError("");
    if (hideRegistrationReview) {
      setRegistrations([]);
      setRegistrationTiers([]);
      setSelectedTierId("");
      return;
    }
    try {
      const result = await onLoadParticipants(eventId);
      setRegistrations(Array.isArray(result) ? result : result.registrations || []);
      setRegistrationTiers(Array.isArray(result?.tiers) ? result.tiers : []);
      setSelectedTierId("");
    } catch (error) {
      setRosterError(error.message);
    } finally {
      setRosterBusy(false);
    }
  };

  const refreshRegistrations = async () => {
    const result = await onLoadParticipants(verifyEventId);
    setRegistrations(Array.isArray(result) ? result : result.registrations || []);
    if (!Array.isArray(result) && Array.isArray(result?.tiers)) setRegistrationTiers(result.tiers);
  };

  const reviewRegistration = async (registrationId, status) => {
    setRosterBusy(true);
    setRosterError("");
    try {
      await onRegistrationStatus(registrationId, status);
      await refreshRegistrations();
    } catch (error) {
      setRosterError(error.message);
    } finally {
      setRosterBusy(false);
    }
  };

  const reviewReRegistration = async (registrationId, status) => {
    setRosterBusy(true);
    setRosterError("");
    try {
      await onRegistrationReRegistrationStatus(registrationId, status);
      await refreshRegistrations();
    } catch (error) {
      setRosterError(error.message);
    } finally {
      setRosterBusy(false);
    }
  };

  const openPreview = async (registrationId) => {
    setPreview(null);
    setPreviewError("");
    setPreviewBusy(true);
    try {
      setPreview(await onLoadRegistrationPreview(registrationId));
    } catch (error) {
      setPreviewError(error.message || "Data peserta tidak dapat dimuat.");
    } finally {
      setPreviewBusy(false);
    }
  };

  const submitEdit = async (event) => {
    event.preventDefault();
    setRosterError("");
    const tierNameSystems = (eventForm.tiers || []).map((tier) =>
      `${tier.name.trim().toLocaleLowerCase("id-ID")}|${tier.system || tier.systemType || "REGULAR"}`
    );
    if (new Set(tierNameSystems).size !== tierNameSystems.length) {
      setRosterError("Nama tingkatan dalam sistem yang sama tidak boleh duplikat.");
      return;
    }
    if ((eventForm.tiers || []).some((tier) => !isValidDateDdMmYyyy(tier.competitionDate))) {
      setRosterError("Tanggal Perlombaan setiap tingkatan wajib diisi dengan format dd-mm-yyyy.");
      return;
    }
    try {
      await onEventUpdate(editEventId);
      setView("list");
    } catch {
    }
  };

  const submitCreate = async (event) => {
    event.preventDefault();
    setRosterError("");
    const tierNameSystems = (eventForm.tiers || []).map((tier) =>
      `${tier.name.trim().toLocaleLowerCase("id-ID")}|${tier.system || tier.systemType || "REGULAR"}`
    );
    if (new Set(tierNameSystems).size !== tierNameSystems.length) {
      setRosterError("Nama tingkatan dalam sistem yang sama tidak boleh duplikat.");
      return;
    }
    if ((eventForm.tiers || []).some((tier) => !isValidDateDdMmYyyy(tier.competitionDate))) {
      setRosterError("Tanggal Perlombaan setiap tingkatan wajib diisi dengan format dd-mm-yyyy.");
      return;
    }
    try {
      await onEventCreate(event);
      setView("list");
    } catch {
    }
  };

  const markEventCompleted = async (event) => {
    if (!["APPROVED", "COMPLETED"].includes(event.status)) return;
    const isCompleted = Boolean(event.isCompleted) || event.status === "COMPLETED";
    const nextStatus = isCompleted ? "APPROVED" : "COMPLETED";
    const confirmation = isCompleted
      ? `Buka kembali "${event.name}"? Pendaftaran, E-Voting, dan E-Tiketing akan aktif kembali.`
      : `Tandai "${event.name}" sebagai Event Telah Terlaksana? Pendaftaran, E-Voting, dan E-Tiketing akan ditutup.`;
    if (!window.confirm(confirmation)) return;
    setCompletionBusyId(event.id);
    setEventActionError("");
    try {
      await onEventStatus?.(event.id, nextStatus);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Status event tidak dapat diperbarui.";
      setEventActionError(message);
      setRosterError(message);
    } finally {
      setCompletionBusyId("");
    }
  };

  if (view === "create" || view === "edit") {
    return (
      <section className="event-management-section event-draft-section hud-card">
        <header className="event-draft-header">
          <button type="button" className="event-draft-back" onClick={() => setView("list")} aria-label="Kembali ke daftar event"><ArrowLeft size={18} /></button>
          <div><span className="eyebrow">DAFTAR EVENT</span><h2>{view === "edit" ? "Menu Edit Event" : "Menu Buat Event"}</h2><p>{view === "edit" ? "Pilih event untuk diedit kelengkapannya" : "Isi data event yang akan diselenggarakan"}</p></div>
        </header>

        <form className="event-draft-form" onSubmit={view === "edit" ? submitEdit : submitCreate}>
          {rosterError && <p className="form-alert form-alert-error" role="alert">{rosterError}</p>}
          <div className="event-draft-fields">
            <label>Nama Event<input required minLength="3" maxLength="150" value={eventForm.name} onChange={(event) => setEventForm({ ...eventForm, name: event.target.value })} /></label>
            <label>Sekolah / Instansi Penyelenggara<input required minLength="2" maxLength="120" value={eventForm.institution} onChange={(event) => setEventForm({ ...eventForm, institution: event.target.value })} /></label>
            <label>Nama kontak person panitia<input maxLength="120" value={eventForm.contactPersonName || ""} onChange={(event) => setEventForm({ ...eventForm, contactPersonName: event.target.value })} /></label>
            <label>Nomor kontak person<input type="tel" maxLength="30" value={eventForm.contactPersonPhone || ""} onChange={(event) => setEventForm({ ...eventForm, contactPersonPhone: event.target.value })} /></label>
            <label>Nama bank rekening panitia<input maxLength="100" value={eventForm.bankName || ""} onChange={(event) => setEventForm({ ...eventForm, bankName: event.target.value })} /></label>
            <label>Nomor rekening panitia<input inputMode="numeric" maxLength="40" value={eventForm.bankAccountNumber || ""} onChange={(event) => setEventForm({ ...eventForm, bankAccountNumber: event.target.value })} /></label>
            <label>Jenis Perlombaan<input maxLength="80" value={eventForm.category} onChange={(event) => setEventForm({ ...eventForm, category: event.target.value })} /></label>
            <label>Lokasi Venue<input maxLength="200" value={eventForm.location} onChange={(event) => setEventForm({ ...eventForm, location: event.target.value })} /></label>
            <label>Poster event <small>(Kolom upload poster event)</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setEventForm({ ...eventForm, posterFile: event.target.files?.[0] || null })} /></label>
            {view === "edit" && eventForm.posterUrl && <div className="event-draft-poster-preview"><img src={eventForm.posterUrl} alt="Poster event saat ini" decoding="async" loading="lazy" /><span>Poster saat ini</span></div>}
            {view === "edit" && <>
              <label>Stempel panitia untuk kuitansi <small>JPEG atau PNG, maksimal 3 MB</small><input type="file" accept="image/jpeg,image/png" onChange={(event) => setEventForm({ ...eventForm, receiptStampFile: event.target.files?.[0] || null })} /></label>
              <label>Tanda tangan panitia untuk kuitansi <small>JPEG atau PNG, maksimal 3 MB</small><input type="file" accept="image/jpeg,image/png" onChange={(event) => setEventForm({ ...eventForm, receiptSignatureFile: event.target.files?.[0] || null })} /></label>
            </>}
            <div className="event-draft-wide">
              <div className="event-draft-section-title"><span>Tingkatan perlombaan</span><button type="button" aria-label="Tambah tingkatan" disabled={(eventForm.tiers || []).length >= MAX_EVENT_TIERS} onClick={() => setEventForm({
                ...eventForm,
                tiers: [...(eventForm.tiers || []), createTier()]
              })}><Plus size={15} /> Tambah</button></div>
              {(eventForm.tiers || []).map((tier, index) => (
                <div className="event-tier-draft-row" key={tier.id}>
                  <label>Tingkatan {index + 1}
                    <input required minLength="1" maxLength="80" value={tier.name} placeholder="Contoh: SD, SMP, SMA, Umum" onChange={(inputEvent) => setEventForm({
                      ...eventForm,
                      tiers: eventForm.tiers.map((item) => item.id === tier.id ? { ...item, name: inputEvent.target.value } : item)
                    })} />
                  </label>
                  <label>Sistem tingkatan
                    <select value={tier.system || "REGULAR"} onChange={(inputEvent) => setEventForm({
                      ...eventForm,
                      tiers: eventForm.tiers.map((item) => item.id === tier.id ? { ...item, system: inputEvent.target.value } : item)
                    })}>
                      <option value="REGULAR">Reguler</option>
                      <option value="GRAND_FINAL">Grand Final</option>
                    </select>
                    <small>Grand Final menjadi babak penilaian terpisah; gunakan nama tingkatan reguler yang sama agar kedua babak berpasangan.</small>
                  </label>
                  <label>Biaya pendaftaran
                    <div className="event-currency-input">
                      <span>Rp</span>
                      <input type="text" inputMode="numeric" maxLength="12" aria-label={`Biaya pendaftaran tingkatan ${index + 1}`} placeholder="0" value={formatRupiahInput(tier.registrationFee)} onChange={(inputEvent) => setEventForm({
                        ...eventForm,
                        tiers: eventForm.tiers.map((item) => item.id === tier.id ? { ...item, registrationFee: parseRupiahInput(inputEvent.target.value) } : item)
                      })} />
                    </div>
                    <small>Isi 0 jika gratis.</small>
                  </label>
                  <label>Tanggal Perlombaan Tingkatan {index + 1}
                    <DateInput required value={tier.competitionDate || ""} onChange={(competitionDate) => setEventForm({
                      ...eventForm,
                      tiers: eventForm.tiers.map((item) => item.id === tier.id ? { ...item, competitionDate } : item)
                    })} />
                    <small>Gunakan format dd-mm-yyyy.</small>
                  </label>
                  {(eventForm.tiers || []).length > 1 && <button type="button" className="event-tier-remove" aria-label={`Hapus ${tier.name}`} onClick={() => setEventForm({
                    ...eventForm,
                    tiers: eventForm.tiers.filter((item) => item.id !== tier.id)
                  })}><Trash2 size={15} /></button>}
                </div>
              ))}
            </div>
            <label>Kuota peserta<input type="number" min="0" max="100000" value={eventForm.quota ?? ""} onChange={(event) => setEventForm({ ...eventForm, quota: event.target.value })} /></label>
              <label>Link Google Drive Juknis<input type="url" value={eventForm.rulesUrl || ""} onChange={(event) => setEventForm({ ...eventForm, rulesUrl: event.target.value })} /></label>
            <label className="event-draft-wide">Deskripsi<textarea rows="4" maxLength="3000" value={eventForm.description} onChange={(event) => setEventForm({ ...eventForm, description: event.target.value })} /></label>
          </div>
          <div className="event-draft-actions">
            <button type="submit" className="event-draft-primary" disabled={busyId === "event-create" || busyId === `event-update-${editEventId}`}>
              {view === "edit" ? "Simpan perubahan" : "Daftarkan event"} <ChevronRight size={16} />
            </button>
          </div>
        </form>
      </section>
    );
  }

  function RegistrationPreviewContent({ preview }) {
    const { registration = {}, event = {}, participant = {}, rosterMembers = [], reRegistrationRequest } = preview;
    const detailRows = [
      ["Nama penanggung jawab", registration.participantName],
      ["Nama pasukan", registration.teamName],
      ["Tingkatan", registration.tierName],
      ["Nomor tampil", registration.scoringNumber || "Belum ditentukan"],
      ["Status verifikasi", registration.status],
      ["Biaya pendaftaran", new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(registration.registrationFee || 0)],
      ["Nama akun", participant.name],
      ["Username", participant.username],
      ["Email", participant.email],
      ["Telepon", participant.phone],
      ["Organisasi / sekolah", participant.institution],
      ["Event akun", participant.eventName],
      ["Tanggal mendaftar", registration.createdAt ? new Date(registration.createdAt).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" }) : "—"],
      ["Event", event.name],
      ["Kategori", event.category],
      ["Penyelenggara", event.institution],
      ["Jadwal", formatEventCompetitionDates(event)],
      ["Lokasi", event.location]
    ];
    const renderFiles = (snapshot, label) => <div className="event-registration-preview-files">
      {snapshot.teamLogoUrl && <div><a href={snapshot.teamLogoUrl} target="_blank" rel="noreferrer"><img src={snapshot.teamLogoUrl} alt={`Logo pasukan ${label}`} decoding="async" loading="lazy" /><span>Logo pasukan · {label}</span></a><a className="event-proof-link" href={snapshot.teamLogoUrl} download={`logo-pasukan-${label}.jpg`}>Unduh</a></div>}
      {snapshot.supportingDocumentUrl && <div><a className="event-registration-preview-document" href={snapshot.supportingDocumentUrl} target="_blank" rel="noreferrer"><FileText size={17} />Dokumen pendukung · {label}</a><a className="event-proof-link" href={snapshot.supportingDocumentUrl} download={`dokumen-pendukung-${label}`}>Unduh</a></div>}
    </div>;
    const renderMembers = (members, label) => <section className="event-registration-preview-roster">
      <h3>{label} <small>{members.length} personil</small></h3>
      {members.length ? <div className="event-registration-preview-member-list">{members.map((member, index) => <article key={member.id || `${label}-${index}`}>
        <span>{index + 1}</span>
        {member.photoUrl ? <a href={member.photoUrl} target="_blank" rel="noreferrer"><img src={member.photoUrl} alt={`Foto ${member.name}`} decoding="async" loading="lazy" /></a> : <Users size={20} />}
        <span><strong>{member.name}</strong><small>NISN {member.nisn || "—"} · {member.position || "PASUKAN"} · {member.gender || "Jenis kelamin belum diisi"}</small></span>
        {member.photoUrl && <a className="event-proof-link" href={member.photoUrl} download={`foto-${member.name || index + 1}.jpg`}>Unduh foto</a>}
      </article>)}</div> : <p>Belum ada data personil.</p>}
    </section>;

    return <div className="event-registration-preview-content">
      <p className="event-registration-preview-event">{event.name} · {event.category || "Kategori belum ditentukan"} · {event.institution || "Penyelenggara belum ditentukan"}</p>
      <dl>{detailRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
      <div className="event-registration-preview-documents">
        <h3>Berkas verifikasi</h3>
        {registration.paymentProofUrl && <div><a className="event-registration-preview-document" href={registration.paymentProofUrl} target="_blank" rel="noreferrer"><FileText size={17} />Bukti pembayaran pendaftaran</a><a className="event-proof-link" href={registration.paymentProofUrl} download="bukti-pembayaran-pendaftaran">Unduh</a></div>}
        {renderFiles({ teamLogoUrl: registration.teamLogoUrl, supportingDocumentUrl: registration.supportingDocumentUrl }, "terverifikasi")}
        {!registration.paymentProofUrl && !registration.teamLogoUrl && !registration.supportingDocumentUrl && <p>Tidak ada dokumen pendaftaran yang tersimpan.</p>}
      </div>
      {renderMembers(rosterMembers, "Data personil saat ini")}
      {reRegistrationRequest && <section className="event-registration-preview-reregistration">
        <div><h3>Pengajuan daftar ulang</h3><span className={`state-badge state-${String(reRegistrationRequest.status).toLowerCase()}`}>{reRegistrationRequest.status}</span></div>
        {reRegistrationRequest.updatedAt && <p>Terakhir diperbarui {new Date(reRegistrationRequest.updatedAt).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" })}</p>}
        {renderFiles({ teamLogoUrl: reRegistrationRequest.teamLogoUrl, supportingDocumentUrl: reRegistrationRequest.supportingDocumentUrl }, "pengajuan")}
        {renderMembers(reRegistrationRequest.rosterMembers || [], "Data personil yang diajukan")}
      </section>}
    </div>;
  }

  if (view === "registration-tier-list") {
    const tiers = registrationTiers.length
      ? registrationTiers.filter((tier) => tier.system !== "GRAND_FINAL")
      : [...new Map(registrations.map((registration) => [registration.scoringTierId || "default", {
        id: registration.scoringTierId || "default",
        name: registration.tierName || "Tingkat 1"
      }])).values()];
    return (
      <section className="event-management-section event-verify-section">
        <header className="event-draft-header">
          <button type="button" className="event-draft-back" onClick={() => setView("registration-list")} aria-label="Kembali ke daftar event"><ArrowLeft size={18} /></button>
          <div><span className="eyebrow">PENDAFTARAN PESERTA · PILIH TINGKATAN</span><h2>{selectedEvent?.name || "Pendaftar Event"}</h2><p>Pilih tingkatan untuk meninjau dan memverifikasi kartu peserta.</p></div>
        </header>
        {rosterError && <p className="form-alert form-alert-error" role="alert">{rosterError}</p>}
        {rosterBusy ? <div className="event-roster-loading"><span className="loader-orbit" />Memuat data pendaftar...</div>
          : tiers.length ? <div className="event-registration-tier-grid">{tiers.map((tier) => {
            const tierRegistrations = registrations.filter((registration) => (registration.scoringTierId || tiers[0]?.id || "default") === tier.id);
            const pendingCount = tierRegistrations.filter((registration) => registration.status === "PENDING").length;
            const reRegistrationCount = tierRegistrations.filter((registration) => registration.reRegistrationStatus === "PENDING").length;
            return <button className="event-registration-tier-card hud-card" type="button" key={tier.id} onClick={() => {
              setSelectedTierId(tier.id);
              setView("verify");
            }}>
              <span><strong>{tier.name}</strong><small>{tierRegistrations.length} peserta</small></span>
              <span className="event-registration-tier-counts">
                <small>{pendingCount} verifikasi</small>
                <small>{reRegistrationCount} daftar ulang</small>
              </span>
              <ChevronRight size={17} />
            </button>;
          })}</div> : <div className="event-empty-state"><Users size={22} /><p>Event ini belum memiliki tingkatan atau pendaftar.</p></div>}
      </section>
    );
  }

  if (view === "verify") {
    const visibleRegistrations = registrationOnly
      ? registrations.filter((registration) => (registration.scoringTierId || registrationTiers[0]?.id || "default") === selectedTierId)
      : registrations;
    const selectedTier = registrationTiers.find((tier) => tier.id === selectedTierId);
    return (
      <section className="event-management-section event-verify-section">
        <header className="event-draft-header">
          <button type="button" className="event-draft-back" onClick={() => setView(registrationOnly ? "registration-tier-list" : "list")} aria-label={registrationOnly ? "Kembali ke pilihan tingkatan" : "Kembali ke daftar event"}><ArrowLeft size={18} /></button>
          <div><span className="eyebrow">{registrationOnly ? "PENDAFTARAN PESERTA" : "DAFTAR EVENT"}</span><h2>{registrationOnly ? selectedTier?.name || "Pendaftar Event" : organizerMode ? "Manajemen Event" : "Menu Verifikasi Event"}</h2><p>{selectedEvent?.name || "Pilih event untuk melihat pendaftar"}</p></div>
        </header>
        {selectedEvent && <div className="event-verify-detail">
          <div className="event-verify-name"><strong>{selectedEvent.name}</strong><span>{eventStatusLabel(selectedEvent)}</span></div>
          {rosterError && <p className="form-alert form-alert-error">{rosterError}</p>}
          {registrationOnly && rosterBusy && <div className="event-roster-loading"><span className="loader-orbit" />Memuat data pendaftar...</div>}
          {!registrationOnly && !organizerMode && (rosterBusy ? <div className="event-roster-loading"><span className="loader-orbit" />Memuat data...</div> : <div className="event-verify-actions">
            {!hideRegistrationReview && <button type="button" onClick={() => openVerify(selectedEvent.id)}><Users size={15} /> Cek data pendaftar</button>}
            {selectedEvent.status === "PENDING" && <>
              <button type="button" className="approve-button" onClick={() => onEventStatus(selectedEvent.id, "APPROVED")}><Check size={15} /> Setujui</button>
              <button type="button" className="reject-button" onClick={() => onEventStatus(selectedEvent.id, "REJECTED")}><X size={15} /> Tolak</button>
            </>}
          </div>)}
          {organizerMode && ["APPROVED", "COMPLETED"].includes(selectedEvent.status) && <div className="event-verify-actions">
            <button type="button" className="button button-outline" onClick={() => markEventCompleted(selectedEvent)}><Check size={15} /> {selectedEvent.status === "COMPLETED" || selectedEvent.isCompleted ? "Buka kembali event" : "Tandai event telah terlaksana"}</button>
          </div>}
          {!organizerMode && !registrationOnly && ["APPROVED", "COMPLETED"].includes(selectedEvent.status) && <div className="event-verify-actions">
            <button type="button" className="button button-outline" onClick={() => markEventCompleted(selectedEvent)}><Check size={15} /> {selectedEvent.status === "COMPLETED" || selectedEvent.isCompleted ? "Buka kembali event" : "Tandai event telah terlaksana"}</button>
          </div>}
          {!rosterBusy && visibleRegistrations.length > 0 && <div className="event-verify-registration-list">
            {visibleRegistrations.map((registration) => <article className="event-verify-registration" key={registration.id}>
              <span className="event-registration-display-number" aria-label="Nomor tampil">{registration.scoringNumber ?? "—"}</span>
              <span className="event-registration-team-logo">
                {registration.teamLogoUrl ? <img src={registration.teamLogoUrl} alt={`Logo ${registration.teamName || registration.participantName}`} decoding="async" loading="lazy" /> : <ImagePlus size={23} aria-hidden="true" />}
              </span>
              <div><span className="event-registration-tier-badge">{registration.tierName}</span><strong>{registration.teamName || registration.participantName}</strong><small>{registration.participantName} · {registration.rosterCount || 0} personil</small>
                <small>Biaya pendaftaran: {new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(registration.registrationFee || 0)}</small>
                {registration.user?.email && <small>{registration.user.email}</small>}
                {registration.user?.phone && <small>{registration.user.phone}</small>}
                {registration.hasPaymentProof && <a className="event-proof-link" href={`/api/registrations/${encodeURIComponent(registration.id)}/payment-proof`} target="_blank" rel="noreferrer">Lihat bukti pembayaran</a>}
              </div>
              <div className="event-registration-status-stack">
                <span className={`state-badge state-${registration.status.toLowerCase()}`}>{registration.status === "APPROVED" ? "TERVERIFIKASI" : registration.status === "REJECTED" ? "DITOLAK" : "MENUNGGU VERIFIKASI"}</span>
                <span className={`state-badge state-${String(registration.reRegistrationStatus || "NOT_SUBMITTED").toLowerCase()}`}>DAFTAR ULANG · {registration.reRegistrationStatus === "PENDING" ? "MENUNGGU" : registration.reRegistrationStatus === "APPROVED" ? "SUDAH DAFTAR ULANG" : registration.reRegistrationStatus === "REJECTED" ? "DITOLAK" : "BELUM DAFTAR ULANG"}</span>
              </div>
              {registrationOnly && <button className="button button-outline button-small event-registration-preview-button" type="button" disabled={previewBusy} onClick={() => openPreview(registration.id)}><Eye size={14} />Detail</button>}
              {registration.status === "PENDING" && <div className="row-actions">
                <button type="button" className="approve-button" onClick={() => reviewRegistration(registration.id, "APPROVED")}><Check size={14} /> Verifikasi Tim</button>
                <button type="button" className="reject-button" onClick={() => reviewRegistration(registration.id, "REJECTED")}><X size={14} /> Tolak</button>
              </div>}
              {registration.reRegistrationStatus === "PENDING" && <div className="row-actions event-reregistration-actions">
                <button type="button" className="approve-button" disabled={rosterBusy} onClick={() => reviewReRegistration(registration.id, "APPROVED")}><ShieldCheck size={14} /> Approve Daftar Ulang</button>
                <button type="button" className="reject-button" disabled={rosterBusy} onClick={() => reviewReRegistration(registration.id, "REJECTED")}><X size={14} /> Tolak perubahan</button>
              </div>}
              {registration.reRegistrationStatus === "APPROVED" && <span className="event-reregistration-approved"><ShieldCheck size={14} /> Daftar ulang disetujui</span>}
            </article>)}
          </div>}
          {!rosterBusy && !visibleRegistrations.length && !rosterError && <p className="empty-inline">Belum ada pendaftar pada tingkatan ini.</p>}
        </div>}
        {(previewBusy || previewError || preview) && <div className="event-registration-preview-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !previewBusy) {
            setPreview(null);
            setPreviewError("");
          }
        }}>
          <section className="event-registration-preview-modal hud-card" role="dialog" aria-modal="true" aria-labelledby="registration-preview-title">
            <header><div><span className="eyebrow">DATA PENDAFTAR</span><h2 id="registration-preview-title">{preview?.registration?.teamName || preview?.registration?.participantName || "Pratinjau peserta"}</h2></div><button type="button" className="event-draft-icon" aria-label="Tutup pratinjau" onClick={() => { setPreview(null); setPreviewError(""); }}><X size={18} /></button></header>
            {previewBusy ? <div className="event-roster-loading"><span className="loader-orbit" />Memuat data peserta...</div>
              : previewError ? <p className="form-alert form-alert-error" role="alert">{previewError}</p>
                : preview && <RegistrationPreviewContent preview={preview} />}
          </section>
        </div>}
      </section>
    );
  }

  if (view === "registration-list") {
    return (
      <section className="event-management-section admin-registration-section">
        <header className="event-draft-header event-list-header">
          <div><span className="eyebrow">MANAJEMEN PESERTA</span><h2>Pendaftaran</h2><p>{hideRegistrationReview ? "Pendaftaran peserta dikelola dari menu Peserta." : "Pilih event untuk melihat data tim dan meninjau pendaftaran peserta."}</p></div>
        </header>
        {events.length ? <div className="admin-registration-event-list">
          {events.map((event) => (
            <article className="admin-registration-event-card event-card-consistent hud-card" key={event.id}>
              <div className="admin-registration-event-overview">
                <div className="admin-registration-event-art">
                  {event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" decoding="async" /> : <ImagePlus size={27} aria-hidden="true" />}
                </div>
                <div className="admin-registration-event-copy">
                  <span className="eyebrow">EVENT TERDAFTAR</span>
                  <h3>{event.name}</h3>
                  <span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span>
                  <span><MapPin size={14} />{event.location || event.institution || "Lokasi belum ditentukan"}</span>
                </div>
                <span className="admin-registration-count"><Users size={15} />{event._count?.registrations ?? 0} tim</span>
              </div>
              {!hideRegistrationReview && <div className="admin-registration-event-actions">
                <button type="button" className="button button-outline" onClick={() => openVerify(event.id)}>
                  <Users size={15} /> Data pendaftar <ChevronRight size={15} />
                </button>
              </div>}
            </article>
          ))}
        </div> : <div className="event-empty-state"><CalendarDays size={22} /><p>Belum ada event dengan pendaftaran.</p></div>}
      </section>
    );
  }

  if (view === "verify-list") {
    return (
      <section className="event-management-section event-verify-section">
        <header className="event-draft-header event-list-header">
          <div><span className="eyebrow">MANAJEMEN EVENT</span><h2>{organizerMode ? "Event Saya" : "Verifikasi Event"}</h2><p>{organizerMode ? "Kelola event yang terhubung dengan akun Anda." : hideRegistrationReview ? "Pilih event untuk meninjau status verifikasinya." : "Pilih event untuk meninjau pendaftar dan status verifikasinya."}</p></div>
          <button type="button" className="button button-outline" onClick={() => setView("list")}><ArrowLeft size={15} /> Kembali ke daftar event</button>
        </header>
        {events.length ? <div className="event-list-grid">
          {events.map((event) =>           <button className="event-list-card event-card-consistent event-verify-select-card hud-card" type="button" key={event.id} onClick={() => openVerify(event.id)}>
            <span className="event-list-card-art">{event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" decoding="async" /> : <ImagePlus size={28} aria-hidden="true" />}</span>
            <span className="event-list-card-title">
              <span className="scoring-config-status">{eventStatusLabel(event)}</span>
              <strong>{event.name}</strong>
              <span className="event-list-card-institution">{event.institution || event.category || "Penyelenggara belum tersedia"}</span>
              <span className="event-list-card-meta">
                <span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span>
                {event.location && <span><MapPin size={14} />{event.location}</span>}
              </span>
            </span>
            <span className="event-list-card-actions"><span>Periksa event <ChevronRight size={15} /></span></span>
          </button>)}
        </div> : <div className="event-empty-state"><CalendarDays size={22} /><p>Belum ada event untuk diverifikasi.</p></div>}
      </section>
    );
  }

  return (
    <section className="event-management-section event-list-section">
      <header className="event-draft-header event-list-header">
        <div><span className="eyebrow">MANAJEMEN EVENT</span><h2>Daftar Event</h2><p>Pilih event untuk melihat detail atau mengubah kelengkapannya.</p></div>
        <div className="event-list-header-actions">
          {!organizerMode && <button type="button" className="button button-outline" onClick={() => setView("verify-list")}><Check size={15} /> Verifikasi event</button>}
          <button type="button" className="button button-primary" onClick={openCreate}><Plus size={16} /> Buat event</button>
        </div>
      </header>
      {eventActionError && <p className="form-alert form-alert-error" role="alert">{eventActionError}</p>}
      {events.length === 0 && <article className="event-list-card event-list-empty hud-card">
        <strong>Belum ada event</strong>
        <span>Daftar event akan muncul setelah data berhasil dimuat atau event baru dibuat.</span>
      </article>}
      {events.length > 0 && eventGroups.map((group) => <section className="event-management-event-group" key={group.title}>
      <h3>{group.title}</h3>
      <div className="event-list-grid">
        {group.items.map((event) => (
          <article className="event-list-card event-card-consistent hud-card" key={event.id}>
            <div className="event-list-card-art">
              {event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" decoding="async" /> : <ImagePlus size={24} aria-hidden="true" />}
            </div>
            <div className="event-list-card-title">
              <span className="scoring-config-status">{event.isCompleted || event.status === "COMPLETED" ? "Event Telah Terlaksana" : event.status === "APPROVED" ? "Terverifikasi" : event.status === "REJECTED" ? "Ditolak" : "Menunggu verifikasi"}</span>
              <strong>{event.name}</strong>
              <span className="event-list-card-institution">{[event.category, event.institution].filter(Boolean).join(" · ") || "Penyelenggara belum tersedia"}</span>
              <span className="event-list-card-meta">
                <span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span>
                {event.location && <span><MapPin size={14} />{event.location}</span>}
                <span><Users size={14} />{event._count?.registrations ?? 0} regu terdaftar</span>
              </span>
            </div>
            <div className="event-list-card-actions">
              <button type="button" onClick={() => openVerify(event.id)}>
                Tinjau event
              </button>
              <button type="button" onClick={() => openEdit(event)}>Edit</button>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(event.isCompleted) || event.status === "COMPLETED"}
              className={`event-completion-toggle${event.isCompleted || event.status === "COMPLETED" ? " is-complete" : ""}`}
              disabled={!["APPROVED", "COMPLETED"].includes(event.status) || completionBusyId === event.id}
              onClick={() => markEventCompleted(event)}
            >
              <span aria-hidden="true" />
              {completionBusyId === event.id ? "Menyimpan..." : event.isCompleted || event.status === "COMPLETED" ? "Buka Kembali Event" : "Tandai Event Telah Terlaksana"}
            </button>
          </article>
        ))}
      </div>
      </section>)}
    </section>
  );
}
