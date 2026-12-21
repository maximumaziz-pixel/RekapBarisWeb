import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, Check, ChevronRight, MapPin, Plus, Settings2, Ticket, Trash2, Users } from "lucide-react";
import CompetitionParticipantCard from "./CompetitionParticipantCard.jsx";
import { formatEventCompetitionDates } from "../utils/eventDates.js";
import EventRowCard from "./EventRowCard.jsx";

const initialCategory = () => ({ id: "regular", name: "Reguler", price: 25000, quota: 100, active: true });

export default function TicketingConfigCard({ events = [], onRequest, organizerMode = false, canSetPrice = false }) {
  const canManagePrice = canSetPrice || organizerMode;
  const [eventId, setEventId] = useState("");
  const [tierId, setTierId] = useState("");
  const [tiers, setTiers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [categories, setCategories] = useState([initialCategory()]);
  const [summary, setSummary] = useState(null);
  const [ticketsByRegistration, setTicketsByRegistration] = useState({});
  const [featureEnabled, setFeatureEnabled] = useState(true);
  const [showPriceSettings, setShowPriceSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!eventId) {
      setTiers([]);
      setAssignments([]);
      setCategories([initialCategory()]);
      setSummary(null);
      return undefined;
    }
    let active = true;
    setBusy(true);
    setError("");
    setNotice("");
    Promise.all([
      onRequest(`/admin/scoring/${encodeURIComponent(eventId)}`),
      onRequest(`/admin/events/${encodeURIComponent(eventId)}/ticket-config`)
    ]).then(([scoring, config]) => {
      if (!active) return;
      const availableTiers = scoring.tiers || [];
      setTiers(availableTiers);
      setAssignments(scoring.participantAssignments || []);
      setTierId("");
      setCategories(config.categories?.length ? config.categories : [initialCategory()]);
      setFeatureEnabled(config.enabled !== false);
      setSummary(config.summary || null);
      setTicketsByRegistration(config.ticketsByRegistration || {});
    }).catch((loadError) => {
      if (active) setError(loadError.message);
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [eventId, onRequest]);

  const activeTier = tiers.find((tier) => tier.id === tierId);
  const selectedEvent = events.find((event) => event.id === eventId);
  const participants = useMemo(() => assignments.filter((participant) => (
    activeTier?.system === "GRAND_FINAL"
      ? participant.grandFinalTierId === tierId
      : participant.tierId === tierId
  )), [activeTier, assignments, tierId]);

  const updateCategory = (index, field, value) => {
    setCategories((current) => current.map((category, itemIndex) => (
      itemIndex === index ? { ...category, [field]: field === "active" || field === "name" ? value : value === "" ? "" : Number(value) } : category
    )));
  };

  const addCategory = () => {
    setCategories((current) => [...current, {
      id: `ticket-${crypto.randomUUID()}`,
      name: "",
      price: 25000,
      quota: 100,
      active: true
    }]);
  };

  const savePrices = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = categories.map((category) => ({
        ...category,
        price: Number(category.price),
        quota: Number(category.quota || 0),
        active: category.active !== false
      }));
      await onRequest(`/admin/events/${encodeURIComponent(eventId)}/ticket-config`, {
        method: "PUT",
        body: JSON.stringify({ categories: payload })
      });
      setCategories(payload);
      setNotice("Harga tiket tersimpan tanpa mengubah kategori dan kuota yang sudah ada.");
      setShowPriceSettings(false);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleTicketingFeature = async (enabled) => {
    if (!eventId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await onRequest(`/admin/events/${encodeURIComponent(eventId)}/ticket-config`, {
        method: "PUT",
        body: JSON.stringify({ enabled })
      });
      setFeatureEnabled(result.enabled !== false);
      setNotice(enabled ? "E-Tiketing diaktifkan untuk event ini." : "E-Tiketing dinonaktifkan untuk event ini.");
    } catch (toggleError) {
      setError(toggleError.message);
    } finally {
      setBusy(false);
    }
  };

  return <section className="dashboard-config-card">
    <header className="dashboard-config-heading dashboard-flow-heading">
      <span className="dashboard-config-icon"><Ticket size={19} /></span>
      <div><span className="eyebrow">KONFIGURASI E-TICKETING</span><h2>{organizerMode ? "Ringkasan Penjualan Tiket" : "Manajemen E-Tiketing"}</h2><p>{organizerMode ? "Pantau penjualan dan atur kategori tiket untuk event milik Anda." : "Pilih event dan tingkatan untuk melihat daftar peserta; pengaturan harga khusus Admin."}</p></div>
      {eventId && canManagePrice && <label className="feature-enable-toggle"><span>{featureEnabled ? "E-Tiketing Aktif" : "E-Tiketing Nonaktif"}</span><input type="checkbox" role="switch" checked={featureEnabled} disabled={busy} onChange={(event) => void toggleTicketingFeature(event.target.checked)} /></label>}
      {canManagePrice && <button className="button button-outline button-small dashboard-flow-settings" type="button" disabled={!eventId} onClick={() => setShowPriceSettings((visible) => !visible)}><Settings2 size={15} />Pengaturan E-Tiketing</button>}
    </header>
    <div className="event-flow-picker">
      <span className="eyebrow">1 · PILIH EVENT</span>
      {!eventId ? <>
        <div className="event-row-list">{events.map((event) => <EventRowCard
          key={event.id}
          status={event.isCompleted || event.status === "COMPLETED" ? "Selesai" : event.status === "APPROVED" ? "Aktif" : event.status === "REJECTED" ? "Ditolak" : "Menunggu verifikasi"}
          statusTone={event.isCompleted || event.status === "COMPLETED" ? "completed" : event.status === "APPROVED" ? "active" : "upcoming"}
          category={event.category || "E-Tiketing"}
          title={event.name}
          metadata={[
            <><MapPin size={14} />{event.location || event.institution || "Event Rekap Baris"}</>,
            <><CalendarDays size={14} />{formatEventCompetitionDates(event)}</>,
          ]}
          metrics={[{ label: "regu terdaftar", value: event._count?.registrations ?? 0 }]}
          actions={<button type="button" className="button button-outline event-row-cta" onClick={() => { setEventId(event.id); setTierId(""); setShowPriceSettings(false); }}>Pilih event <ChevronRight size={14} /></button>}
        />)}</div>
        {!events.length && <p className="empty-inline">Belum ada event yang dapat dikonfigurasi.</p>}
      </> : <div className="event-flow-selected">
        <span className="event-flow-selected-icon"><Ticket size={23} /></span>
        <div><strong>{selectedEvent?.name || "Event terpilih"}</strong><small><MapPin size={13} />{selectedEvent?.location || selectedEvent?.institution || "Event Rekap Baris"}</small></div>
        <button className="button button-outline button-small" type="button" onClick={() => { setEventId(""); setTierId(""); setShowPriceSettings(false); }}><ArrowLeft size={14} /> Ganti Event</button>
      </div>}
    </div>
    {eventId && <>
      <div className="event-flow-picker">
        <span className="eyebrow">2 · PILIH TINGKATAN</span>
        <div className="event-flow-tier-grid">{tiers.map((tier) => <button key={tier.id} type="button" className={`event-flow-tier${tierId === tier.id ? " is-active" : ""}`} onClick={() => setTierId(tier.id)}><small>{tier.system === "GRAND_FINAL" ? "Grand Final" : "Tingkatan"}</small><strong>{tier.name}</strong></button>)}</div>
        {!tiers.length && <p className="empty-inline">Event ini belum memiliki tingkatan penilaian.</p>}
      </div>
      {organizerMode && tierId && <div className="ticket-category-editor">
        {busy && !summary ? <p className="empty-inline">Memuat ringkasan tiket...</p> : summary ? <>
          <div className="ticket-organizer-summary">
            <article><span>Tiket terjual</span><strong>{Number(summary.ticketsSold || 0).toLocaleString("id-ID")}</strong></article>
            <article><span>Transaksi lunas</span><strong>{Number(summary.orders || 0).toLocaleString("id-ID")}</strong></article>
            <article><span>Tiket check-in</span><strong>{Number(summary.checkedIn || 0).toLocaleString("id-ID")}</strong></article>
            <article><span>Tiket valid</span><strong>{Number(summary.valid || 0).toLocaleString("id-ID")}</strong></article>
          </div>
          {categories.length > 0 && <ul className="ticket-organizer-category-list">{categories.map((category) => <li key={category.id}><span>{category.name}</span><strong>{Number(category.sold || 0).toLocaleString("id-ID")} tiket · {Number(category.orders || 0).toLocaleString("id-ID")} transaksi</strong></li>)}</ul>}
        </> : <p className="empty-inline">Belum ada data tiket untuk event ini.</p>}
      </div>}
      {canManagePrice && showPriceSettings && <form className="ticket-category-editor" onSubmit={savePrices}>
        {categories.map((category, index) => <div className="ticket-price-row" key={`${eventId}-${category.id}`}>
          <label>Nama kategori<input required minLength="2" maxLength="40" value={category.name} onChange={(event) => updateCategory(index, "name", event.target.value)} aria-label={`Nama kategori tiket ${index + 1}`} /></label>
          <label>Harga<input required type="number" min="1" max="100000000" value={category.price} onChange={(event) => updateCategory(index, "price", event.target.value)} aria-label={`Harga tiket ${category.name}`} /></label>
          <label>Kuota<input type="number" min="0" max="1000000" value={category.quota || 0} onChange={(event) => updateCategory(index, "quota", event.target.value)} aria-label={`Kuota tiket ${category.name}`} /></label>
          <label className="ticket-sale-toggle"><input type="checkbox" checked={category.active !== false} onChange={(event) => updateCategory(index, "active", event.target.checked)} /> Aktif dijual</label>
          <button className="icon-button danger-icon-button" type="button" aria-label={`Hapus kategori ${category.name || index + 1}`} disabled={categories.length <= 1} onClick={() => setCategories((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={15} /></button>
        </div>)}
        <button className="button button-outline button-small" type="button" disabled={categories.length >= 10} onClick={addCategory}><Plus size={15} /> Tambah kategori tiket</button>
        <button className="button button-primary button-small" type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan Harga Tiket"} <Check size={15} /></button>
      </form>}
      {tierId && <section className="ticket-participant-list">
        <h3><Users size={15} /> Daftar peserta · {activeTier?.name || "Pilih tingkatan"} ({participants.length})</h3>
        {busy && !assignments.length ? <p className="empty-inline">Memuat daftar peserta...</p>
          : participants.length ? participants.map((participant, index) => <CompetitionParticipantCard
            key={participant.registrationId}
            participant={participant}
            rank={index + 1}
            displayNumber
            tierName={activeTier?.name}
            metricLabel="Tiket terjual"
            metricValue={ticketsByRegistration[participant.registrationId] || 0}
          />) : <p className="empty-inline">Belum ada peserta pada tingkatan ini.</p>}
      </section>}
      {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
      {notice && <div className="form-alert" role="status"><Check size={15} />{notice}</div>}
    </>}
    {!eventId && error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
  </section>;
}
