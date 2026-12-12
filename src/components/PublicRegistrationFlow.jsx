import { useEffect, useState } from "react";
import {
  ArrowLeft, ArrowRight, Building2, CalendarDays, Check, CheckCircle2, ClipboardList,
  Clock3, CreditCard, FileText, Image as ImageIcon, MapPin, ShieldCheck, Upload, Users, X
} from "lucide-react";
import { formatEventCompetitionDates } from "../utils/eventDates.js";

const rupiah = (value = 0) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);

const tierDateLabel = (tier) => tier?.competitionDate || "Tanggal belum ditentukan";

function eventStatusLabel(status) {
  return status === "APPROVED" ? "Aktif" : status === "COMPLETED" ? "Event Telah Terlaksana" : "Menunggu Verifikasi";
}

function teamsInTier(detail, tierId) {
  return (detail?.participants || []).filter((participant) => (participant.tierId || "default") === tierId).length;
}

export default function PublicRegistrationFlow({ events = [], loading, user, onLoadEventDetail, onSubmit, onRequireAuth, onBrowseEvents }) {
  const [step, setStep] = useState(1);
  const [eventId, setEventId] = useState("");
  const [detail, setDetail] = useState(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [tierId, setTierId] = useState("");
  const [form, setForm] = useState({ teamName: "", coachName: "", contactWhatsApp: "" });
  const [teamLogo, setTeamLogo] = useState(null);
  const [supportingDocument, setSupportingDocument] = useState(null);
  const [paymentProof, setPaymentProof] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const selectedEvent = events.find((event) => event.id === eventId) || detail;
  const tiers = Array.isArray(detail?.tiers) ? detail.tiers.filter((tier) => tier.system !== "GRAND_FINAL") : [];
  const selectedTier = tiers.find((tier) => tier.id === tierId);
  const totalFee = Number(selectedTier?.registrationFee || 0);
  const availableQuota = detail?.registrationDetails?.availableQuota;

  useEffect(() => {
    if (step !== 2 || !eventId || detail) return;
    let active = true;
    setDetailBusy(true);
    setError("");
    onLoadEventDetail(eventId)
      .then((result) => { if (active) setDetail(result?.event || result || null); })
      .catch((requestError) => { if (active) setError(requestError.message || "Detail event tidak dapat dimuat."); })
      .finally(() => { if (active) setDetailBusy(false); });
    return () => { active = false; };
  }, [step, eventId, detail, onLoadEventDetail]);

  const reset = () => {
    setStep(1); setEventId(""); setDetail(null); setTierId("");
    setForm({ teamName: "", coachName: "", contactWhatsApp: "" });
    setTeamLogo(null); setSupportingDocument(null); setPaymentProof(null);
    setError("");
  };

  const chooseEvent = (id) => {
    setEventId(id); setDetail(null); setTierId("");
    setForm({ teamName: "", coachName: "", contactWhatsApp: "" });
    setError(""); setStep(2);
  };

  const pickFile = (setter, file, { maxMb = 5, imagesOnly = false } = {}) => {
    setError("");
    if (!file) { setter(null); return; }
    const allowed = imagesOnly
      ? ["image/jpeg", "image/png", "image/webp"]
      : ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!allowed.includes(file.type)) { setter(null); setError(`Format file harus ${imagesOnly ? "JPEG, PNG, atau WebP" : "JPEG, PNG, WebP, atau PDF"}.`); return; }
    if (file.size > maxMb * 1024 * 1024) { setter(null); setError(`Ukuran file maksimal ${maxMb} MB.`); return; }
    setter(file);
  };

  const submit = async (submitEvent) => {
    submitEvent.preventDefault();
    setError("");
    if (form.teamName.trim().length < 2) { setError("Nama sekolah/tim wajib diisi minimal 2 karakter."); return; }
    if (totalFee > 0 && !paymentProof) { setError("Unggah bukti transfer biaya pendaftaran."); return; }
    setBusy(true);
    try {
      await onSubmit({
        eventId,
        tierId,
        teamName: form.teamName.trim(),
        coachName: form.coachName.trim(),
        contactWhatsApp: form.contactWhatsApp.trim(),
        teamLogo,
        supportingDocument,
        paymentProof
      });
      reset();
    } catch (submitError) {
      setError(submitError.message || "Pendaftaran tidak dapat dikirim.");
    } finally {
      setBusy(false);
    }
  };

  const progress = <nav className="registration-stepper" aria-label="Langkah pendaftaran publik">
    {["Pilih Event", "Pilih Tingkatan", "Daftar Peserta"].map((label, index) => {
      const current = index + 1;
      return <div key={label} className={`registration-step${step === current ? " is-current" : step > current ? " is-complete" : ""}`}>
        <span>{step > current ? <Check size={16} /> : current}</span><strong>{label}</strong>
      </div>;
    })}
  </nav>;

  return <section className="registration-management public-registration">
    <header className="registration-heading public-registration-heading">
      <span>PENDAFTARAN PESERTA</span>
      <h2>Daftarkan Kontingen Anda</h2>
      <p>Ikuti alur tiga langkah: pilih event, pilih tingkatan lomba, lalu lengkapi data kontingen.</p>
    </header>
    {progress}
    {error && <div className="registration-alert" role="alert">{error}</div>}

    {step === 1 && <>
      <header className="registration-heading"><span>LANGKAH 1</span><h3>Pilih Event Aktif</h3><p>Pilih event yang ingin Anda ikuti. Setiap kartu menampilkan tingkatan lomba beserta tanggal perlombaan.</p></header>
      {loading ? <div className="registration-loading"><span className="loader-orbit" />Memuat event...</div>
        : events.length ? <div className="registration-event-grid">{events.map((event) => {
          const eventTiers = Array.isArray(event.tiers) ? event.tiers.filter((tier) => tier.system !== "GRAND_FINAL") : [];
          return <article className="registration-event-card" key={event.id}>
            <div className="registration-event-poster">{event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" decoding="async" /> : <ClipboardList size={28} />}</div>
            <div className="registration-event-content">
              <div className="registration-event-title"><h3>{event.name}</h3><span className={`registration-status-pill ${event.status === "APPROVED" ? "is-active" : ""}`}>{eventStatusLabel(event.status)}</span></div>
              <p>{event.institution || event.description || "Pendaftaran kontingen"}</p>
              <span><CalendarDays size={15} />{formatEventCompetitionDates(event)}</span>
              <span><MapPin size={15} />{event.location || event.institution || "Lokasi belum ditentukan"}</span>
              {eventTiers.length > 0 && <ul className="registration-event-tier-list">
                {eventTiers.map((tier) => <li key={tier.id}><span>{tier.name}</span><small>{tierDateLabel(tier)}</small></li>)}
              </ul>}
            </div>
            <button type="button" className="registration-primary-button" disabled={event.status === "COMPLETED"} onClick={() => chooseEvent(event.id)}>Pilih &amp; Lanjutkan <ArrowRight size={16} /></button>
          </article>;
        })}</div>
        : <div className="registration-empty"><CalendarDays size={24} /><p>Belum ada event yang menerima pendaftaran.</p>{onBrowseEvents && <button type="button" className="registration-secondary-button" onClick={onBrowseEvents}>Lihat semua event</button>}</div>}
    </>}

    {step === 2 && <>
      <header className="registration-heading"><span>PENDAFTARAN / {selectedEvent?.name}</span><h3>Pilih Tingkatan Lomba</h3><p>Pilih tingkatan/kategori yang akan diikuti. Kartu menampilkan tanggal lomba, sisa kuota, dan biaya pendaftaran.</p></header>
      {detailBusy ? <div className="registration-loading"><span className="loader-orbit" />Memuat tingkatan...</div>
        : tiers.length ? <div className="registration-tier-grid">{tiers.map((tier) => {
          const registered = teamsInTier(detail, tier.id);
          const selected = tierId === tier.id;
          return <button type="button" key={tier.id} className={`registration-tier-card${selected ? " is-selected" : ""}`} onClick={() => setTierId(tier.id)}>
            <span className="registration-tier-icon"><Building2 size={25} /></span>
            {selected && <CheckCircle2 className="registration-tier-check" size={20} />}
            <strong>{tier.name}</strong>
            <small className="registration-tier-date"><CalendarDays size={13} />{tierDateLabel(tier)}</small>
            <span className="registration-tier-stat"><Users size={14} />{registered} Tim Terdaftar</span>
            <span className="registration-tier-stat"><Clock3 size={14} />{availableQuota === null || availableQuota === undefined ? "Kuota tidak terbatas" : `Sisa kuota event: ${availableQuota}`}</span>
            <span className="registration-tier-fee"><CreditCard size={14} />{rupiah(tier.registrationFee || 0)}</span>
            <span className="registration-tier-select">{selected ? <><Check size={15} />Terpilih</> : "Pilih Tingkatan"}</span>
          </button>;
        })}</div>
        : <div className="registration-empty"><Building2 size={24} /><p>Belum ada tingkatan yang tersedia untuk event ini.</p></div>}
      <footer className="registration-flow-actions">
        <button type="button" className="registration-secondary-button" onClick={() => { setStep(1); setDetail(null); }}><ArrowLeft size={16} />Kembali ke Pilih Event</button>
        <button type="button" className="registration-primary-button" disabled={!tierId} onClick={() => setStep(3)}>Lanjutkan ke Formulir <ArrowRight size={16} /></button>
      </footer>
    </>}

    {step === 3 && <form className="public-registration-form" onSubmit={submit}>
      <header className="registration-list-heading">
        <div className="registration-breadcrumb"><span>PENDAFTARAN</span><ArrowRight size={13} /><span>{selectedEvent?.name}</span><ArrowRight size={13} /><strong>{selectedTier?.name}</strong></div>
        <div className="registration-list-title"><button type="button" className="registration-back-button" onClick={() => setStep(2)}><ArrowLeft size={16} />Kembali</button><div><h3>Formulir Pendaftaran Kontingen</h3><p>Isi data kontingen, unggah logo tim, dan lampirkan berkas persyaratan.</p></div></div>
      </header>

      {!user && <div className="registration-auth-gate">
        <ShieldCheck size={20} />
        <div><strong>Masuk sebagai peserta untuk mendaftar</strong><p>Pendaftaran memerlukan akun peserta agar status verifikasi dapat dipantau.</p></div>
        <button type="button" className="registration-primary-button" onClick={onRequireAuth}>Masuk / Daftar</button>
      </div>}

      <div className="public-registration-fields">
        <label className="public-registration-field public-registration-field-wide">NAMA SEKOLAH/TIM
          <input required minLength="2" maxLength="120" value={form.teamName} placeholder="Contoh: SMAN 1 Jakarta / Pasukan Garuda" onChange={(event) => setForm({ ...form, teamName: event.target.value })} />
        </label>
        <label className="public-registration-field">Nama Pelatih / Official
          <input maxLength="120" value={form.coachName} placeholder="Nama pelatih atau official" onChange={(event) => setForm({ ...form, coachName: event.target.value })} />
        </label>
        <label className="public-registration-field">Nomor WhatsApp
          <input inputMode="tel" maxLength="30" value={form.contactWhatsApp} placeholder="08xxxxxxxxxx" onChange={(event) => setForm({ ...form, contactWhatsApp: event.target.value.replace(/[^\d+\s()-]/g, "") })} />
        </label>

        <label className="public-registration-upload">
          <span className="public-registration-upload-icon"><ImageIcon size={18} /></span>
          <span className="public-registration-upload-text"><strong>Logo Tim</strong><small>{teamLogo ? teamLogo.name : "JPEG, PNG, atau WebP (maks. 3 MB)"}</small></span>
          <span className="public-registration-upload-action"><Upload size={14} />Pilih</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => pickFile(setTeamLogo, event.target.files?.[0] || null, { maxMb: 3, imagesOnly: true })} />
        </label>

        <label className="public-registration-upload">
          <span className="public-registration-upload-icon"><FileText size={18} /></span>
          <span className="public-registration-upload-text"><strong>Berkas Persyaratan</strong><small>{supportingDocument ? supportingDocument.name : "JPEG, PNG, WebP, atau PDF (maks. 5 MB)"}</small></span>
          <span className="public-registration-upload-action"><Upload size={14} />Pilih</span>
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => pickFile(setSupportingDocument, event.target.files?.[0] || null, { maxMb: 5 })} />
        </label>

        {totalFee > 0 && <>
          <div className="public-registration-total"><span>Total biaya pendaftaran ({selectedTier?.name})</span><strong>{rupiah(totalFee)}</strong></div>
          {(detail?.registrationDetails?.bankName || detail?.registrationDetails?.bankAccountNumber) && <div className="public-registration-transfer">
            <strong>Transfer ke rekening panitia</strong>
            <span>{detail.registrationDetails.bankName || "Bank"} · {detail.registrationDetails.bankAccountNumber || "Nomor rekening belum tersedia"}</span>
            {detail.registrationDetails.contactPersonName && <small>a.n. {detail.registrationDetails.contactPersonName}</small>}
          </div>}
          <label className="public-registration-upload">
            <span className="public-registration-upload-icon"><CreditCard size={18} /></span>
            <span className="public-registration-upload-text"><strong>Bukti Pembayaran</strong><small>{paymentProof ? paymentProof.name : "Wajib · JPEG, PNG, WebP, atau PDF (maks. 5 MB)"}</small></span>
            <span className="public-registration-upload-action"><Upload size={14} />Pilih</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => pickFile(setPaymentProof, event.target.files?.[0] || null, { maxMb: 5 })} />
          </label>
        </>}
      </div>

      <footer className="registration-flow-actions">
        <button type="button" className="registration-secondary-button" onClick={() => setStep(2)}><ArrowLeft size={16} />Kembali ke Tingkatan</button>
        <button type="submit" className="registration-primary-button" disabled={busy || !user}>
          {busy ? "Mengirim pendaftaran..." : "Kirim Pendaftaran"} <ArrowRight size={16} />
        </button>
      </footer>
    </form>}
  </section>;
}
