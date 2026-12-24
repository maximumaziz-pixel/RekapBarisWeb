import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, ExternalLink, MapPin, Plus, Settings2, Ticket, Trash2, Users, X } from "lucide-react";
import CompetitionParticipantCard from "./CompetitionParticipantCard.jsx";
import { formatEventCompetitionDates } from "../utils/eventDates.js";
import EventRowCard from "./EventRowCard.jsx";
import IconButton from "./IconButton.jsx";
import ToggleSwitch from "./ToggleSwitch.jsx";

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
  const [paymentMode, setPaymentMode] = useState("MIDTRANS");
  const [qrisImageUrl, setQrisImageUrl] = useState("/qris/qris-voting.png");
  const [qrisMerchantName, setQrisMerchantName] = useState("");
  const [qrisInstructions, setQrisInstructions] = useState("");
  const [manualStatusFilter, setManualStatusFilter] = useState("PENDING");
  const [manualPayments, setManualPayments] = useState([]);
  const [manualPaymentsLoading, setManualPaymentsLoading] = useState(false);
  const [approvedQuantities, setApprovedQuantities] = useState({});
  const [proofPreview, setProofPreview] = useState(null);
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
      setPaymentMode(config.paymentMode === "QRIS_MANUAL" ? "QRIS_MANUAL" : "MIDTRANS");
      setQrisImageUrl(config.qrisImageUrl || "/qris/qris-voting.png");
      setQrisMerchantName(config.qrisMerchantName || "");
      setQrisInstructions(config.qrisInstructions || "");
      setSummary(config.summary || null);
      setTicketsByRegistration(config.ticketsByRegistration || {});
    }).catch((loadError) => {
      if (active) setError(loadError.message);
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [eventId, onRequest]);

  useEffect(() => {
    if (!eventId) {
      setManualPayments([]);
      return undefined;
    }
    let active = true;
    setManualPaymentsLoading(true);
    onRequest(`/admin/ticketing/manual-payments?eventId=${encodeURIComponent(eventId)}&status=${encodeURIComponent(manualStatusFilter)}`)
      .then(({ payments = [] }) => {
        if (active) setManualPayments(payments);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setManualPaymentsLoading(false);
      });
    return () => { active = false; };
  }, [eventId, manualStatusFilter, onRequest]);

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

  const savePaymentSettings = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await onRequest(`/admin/events/${encodeURIComponent(eventId)}/ticket-config`, {
        method: "PUT",
        body: JSON.stringify({ paymentMode, qrisImageUrl, qrisMerchantName, qrisInstructions })
      });
      setPaymentMode(result.paymentMode === "QRIS_MANUAL" ? "QRIS_MANUAL" : "MIDTRANS");
      setNotice("Pengaturan pembayaran E-Tiketing tersimpan.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const moderateManualPayment = async (payment, action, quantity) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await onRequest(`/admin/ticketing/manual-payments/${encodeURIComponent(payment.id)}/${action}`, {
        method: "POST",
        body: JSON.stringify(action === "approve" && quantity !== undefined ? { quantity: Number(quantity) } : {})
      });
      const { payments = [] } = await onRequest(`/admin/ticketing/manual-payments?eventId=${encodeURIComponent(eventId)}&status=${encodeURIComponent(manualStatusFilter)}`);
      setManualPayments(payments);
      setNotice(action === "approve" ? "Transaksi disetujui dan e-tiket resmi telah diterbitkan." : "Transaksi ditolak/dianulir dan tiket terkait dinonaktifkan.");
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  };

  return <section className="dashboard-config-card">
    <header className="dashboard-config-heading dashboard-flow-heading">
      <span className="dashboard-config-icon"><Ticket size={19} /></span>
      <div><span className="eyebrow">KONFIGURASI E-TICKETING</span><h2>{organizerMode ? "Ringkasan Penjualan Tiket" : "Manajemen E-Tiketing"}</h2><p>{organizerMode ? "Pantau penjualan dan kategori tiket." : "Pilih event dan tingkatan; harga dikelola Admin."}</p></div>
      {eventId && canManagePrice && <ToggleSwitch
        className="feature-enable-toggle"
        checked={featureEnabled}
        disabled={busy}
        label={featureEnabled ? "E-Tiketing Aktif" : "E-Tiketing Nonaktif"}
        ariaLabel="Status E-Tiketing"
        onChange={(checked) => void toggleTicketingFeature(checked)}
      />}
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
          actions={<div className="ui-card-actions">
            <IconButton icon={ArrowRight} variant="view" label={`Pilih event ${event.name}`} onClick={() => { setEventId(event.id); setTierId(""); setShowPriceSettings(false); }} />
          </div>}
        />)}</div>
        {!events.length && <p className="empty-inline">Belum ada event yang dapat dikonfigurasi.</p>}
      </> : <div className="event-flow-selected">
        <span className="event-flow-selected-icon"><Ticket size={23} /></span>
        <div><strong>{selectedEvent?.name || "Event terpilih"}</strong><small><MapPin size={13} />{selectedEvent?.location || selectedEvent?.institution || "Event Rekap Baris"}</small></div>
        <div className="ui-card-actions">
          <IconButton icon={ArrowLeft} variant="neutral" label="Ganti event" onClick={() => { setEventId(""); setTierId(""); setShowPriceSettings(false); }} />
        </div>
      </div>}
    </div>
    {eventId && <>
      <div className="event-flow-picker">
        <span className="eyebrow">2 · PILIH TINGKATAN</span>
        <div className="event-flow-tier-grid">{tiers.map((tier) => {
          const selected = tierId === tier.id;
          return <article key={tier.id} className={`event-flow-tier ui-account-row-card${selected ? " is-active" : ""}`}>
            <span className="event-flow-tier-copy"><small>{tier.system === "GRAND_FINAL" ? "Grand Final" : "Tingkatan"}</small><strong>{tier.name}</strong></span>
            <div className="ui-card-actions">
              <IconButton icon={selected ? Check : ArrowRight} variant={selected ? "approve" : "view"} active={selected} label={`${selected ? "Tingkatan dipilih" : "Pilih tingkatan"} ${tier.name}`} onClick={() => setTierId(tier.id)} />
            </div>
          </article>;
        })}</div>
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
        {categories.map((category, index) => <div className="ticket-price-row ui-account-row-card" key={`${eventId}-${category.id}`}>
          <div className="ticket-price-fields">
            <label>Nama kategori<input required minLength="2" maxLength="40" value={category.name} onChange={(event) => updateCategory(index, "name", event.target.value)} aria-label={`Nama kategori tiket ${index + 1}`} /></label>
            <label>Harga<input required type="number" min="1" max="100000000" value={category.price} onChange={(event) => updateCategory(index, "price", event.target.value)} aria-label={`Harga tiket ${category.name}`} /></label>
            <label>Kuota<input type="number" min="0" max="1000000" value={category.quota || 0} onChange={(event) => updateCategory(index, "quota", event.target.value)} aria-label={`Kuota tiket ${category.name}`} /></label>
          </div>
          <div className="ticket-price-controls">
            <ToggleSwitch
              className="ticket-sale-toggle"
              checked={category.active !== false}
              disabled={busy}
              label="Aktif dijual"
              ariaLabel={`Status penjualan kategori tiket ${category.name || index + 1}`}
              onChange={(checked) => updateCategory(index, "active", checked)}
            />
            <div className="ui-card-actions">
              <IconButton icon={Trash2} variant="danger" label={`Hapus kategori ${category.name || index + 1}`} disabled={categories.length <= 1 || busy} onClick={() => setCategories((current) => current.filter((_, itemIndex) => itemIndex !== index))} />
            </div>
          </div>
        </div>)}
        <button className="button button-outline button-small" type="button" disabled={categories.length >= 10} onClick={addCategory}><Plus size={15} /> Tambah kategori tiket</button>
        <button className="button button-primary button-small" type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan Harga Tiket"} <Check size={15} /></button>
      </form>}
      {canManagePrice && <form className="ticket-category-editor ticket-payment-settings" onSubmit={savePaymentSettings}>
        <div className="voting-payment-settings-heading">
          <div><strong>Metode Pembayaran Tiket</strong><small>Pengaturan Midtrans tetap tersimpan dan dapat dipilih kembali kapan saja.</small></div>
          <label>Mode Pembayaran
            <select value={paymentMode} onChange={(event) => setPaymentMode(event.target.value)} disabled={busy}>
              <option value="MIDTRANS">Midtrans</option>
              <option value="QRIS_MANUAL">QRIS Manual</option>
            </select>
          </label>
        </div>
        {paymentMode === "QRIS_MANUAL" && <>
          <div className="voting-qris-config-preview">
            <img src={qrisImageUrl || "/qris/qris-voting.png"} alt="Preview barcode QRIS E-Tiketing" />
            <div>
              <label>Path gambar QRIS
                <input value={qrisImageUrl} onChange={(event) => setQrisImageUrl(event.target.value)} pattern="\/qris\/[A-Za-z0-9._-]+" required />
              </label>
              <label>Nama merchant
                <input maxLength={100} value={qrisMerchantName} onChange={(event) => setQrisMerchantName(event.target.value)} placeholder="GoPay Merchant" />
              </label>
              <label>Instruksi pembayaran singkat
                <textarea maxLength={500} rows={2} value={qrisInstructions} onChange={(event) => setQrisInstructions(event.target.value)} placeholder="Transfer sesuai total lalu unggah bukti pembayaran." />
              </label>
            </div>
          </div>
          <p className="voting-qris-note"><ExternalLink size={14} /> Default barcode: <code>/qris/qris-voting.png</code></p>
        </>}
        <button className="button button-primary button-small" type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan Metode Pembayaran"}</button>
      </form>}
      {canManagePrice && <section className="manual-voting-review manual-ticket-review">
        <header>
          <div><strong>Verifikasi QRIS Manual E-Tiketing</strong><small>E-tiket diterbitkan setelah transaksi disetujui. Anulir menonaktifkan seluruh tiket pada transaksi.</small></div>
          <label>Status
            <select value={manualStatusFilter} onChange={(event) => setManualStatusFilter(event.target.value)}>
              <option value="PENDING">Menunggu</option>
              <option value="SETTLED">Disetujui</option>
              <option value="CANCELLED">Ditolak / Dianulir</option>
              <option value="ALL">Semua</option>
            </select>
          </label>
        </header>
        {manualPaymentsLoading ? <p className="empty-inline">Memuat transaksi QRIS Manual...</p>
          : manualPayments.length ? <div className="manual-voting-review-list">{manualPayments.map((payment) => (
            <article className="manual-voting-review-item" key={payment.id}>
              <button type="button" className="manual-voting-proof" onClick={() => setProofPreview({ src: payment.proofUrl, alt: `Bukti transfer ${payment.buyerName}` })} aria-label={`Perbesar bukti transfer ${payment.buyerName}`}>
                <img src={payment.proofUrl} alt="" />
              </button>
              <div className="manual-voting-payment-info">
                <strong>{payment.teamName}</strong><span>{payment.eventName} · {payment.categoryName}</span>
                <small>{payment.buyerName} · {payment.buyerPhone || payment.buyerEmail || "Kontak tidak tersedia"}</small>
                {payment.buyerPhone && payment.buyerEmail && <small>{payment.buyerEmail}</small>}
                <small>{payment.requestedQuantity} tiket diajukan ({new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(payment.requestedAmount)}) · {payment.approvedQuantity} tiket di-ACC</small>
                {payment.supportMessage && <small>Pesan: {payment.supportMessage}</small>}
                <span className={`manual-voting-status is-${payment.status.toLowerCase()}`}>{payment.status === "PENDING" ? "Menunggu Verifikasi" : payment.status === "SETTLED" ? "Disetujui" : "Ditolak / Dianulir"}</span>
              </div>
              {payment.status === "PENDING" && <div className="manual-voting-actions">
                <button type="button" className="button button-primary button-small" disabled={busy} onClick={() => void moderateManualPayment(payment, "approve")}>ACC Penuh</button>
                <label>ACC sesuai mutasi
                  <input aria-label={`Jumlah tiket ACC untuk ${payment.buyerName}`} type="number" min="1" max={payment.requestedQuantity} value={approvedQuantities[payment.id] ?? payment.requestedQuantity} onChange={(event) => setApprovedQuantities((current) => ({ ...current, [payment.id]: event.target.value }))} />
                </label>
                <button type="button" className="button button-outline button-small" disabled={busy} onClick={() => void moderateManualPayment(payment, "approve", approvedQuantities[payment.id] ?? payment.requestedQuantity)}>Setujui Jumlah</button>
                <button type="button" className="button button-outline button-small manual-voting-reject" disabled={busy} onClick={() => void moderateManualPayment(payment, "reject")}>Tolak</button>
              </div>}
              {payment.status === "SETTLED" && <button type="button" className="button button-outline button-small manual-voting-reject" disabled={busy} onClick={() => void moderateManualPayment(payment, "reject")}>Tolak / Anulir</button>}
            </article>
          ))}</div> : <p className="empty-inline">Tidak ada transaksi QRIS Manual pada status ini.</p>}
      </section>}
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
    </>}
    {!eventId && error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {eventId && error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {eventId && notice && <div className="form-alert" role="status"><Check size={15} />{notice}</div>}
    {proofPreview && <div className="manual-voting-proof-overlay" role="presentation" onClick={() => setProofPreview(null)}>
      <section role="dialog" aria-modal="true" aria-label="Bukti transfer QRIS tiket" onClick={(event) => event.stopPropagation()}>
        <button type="button" aria-label="Tutup bukti" onClick={() => setProofPreview(null)}><X size={20} /></button>
        <img src={proofPreview.src} alt={proofPreview.alt} />
      </section>
    </div>}
  </section>;
}
