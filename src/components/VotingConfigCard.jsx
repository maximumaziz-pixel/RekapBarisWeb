import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, ExternalLink, MapPin, Settings2, Users, Vote, X } from "lucide-react";
import CompetitionParticipantCard from "./CompetitionParticipantCard.jsx";
import TimeInput from "./TimeInput.jsx";
import DateInput from "./DateInput.jsx";
import EventRowCard from "./EventRowCard.jsx";
import IconButton from "./IconButton.jsx";
import ToggleSwitch from "./ToggleSwitch.jsx";
import {
  formatEventCompetitionDates,
  formatWibDateTime,
  formatWibDateTimeInput,
  parseWibDateTimeInput
} from "../utils/eventDates.js";

export default function VotingConfigCard({ events = [], onRequest, organizerMode = false, canSetPrice = false }) {
  const canManagePrice = canSetPrice && !organizerMode;
  const [eventId, setEventId] = useState("");
  const [tierId, setTierId] = useState("");
  const [tiers, setTiers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [savedIdsByTier, setSavedIdsByTier] = useState({});
  const [votesByRegistration, setVotesByRegistration] = useState({});
  const [votingCloseInputsByTier, setVotingCloseInputsByTier] = useState({});
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [price, setPrice] = useState("1000");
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
      setSelectedIds([]);
      return undefined;
    }
    let active = true;
    setBusy(true);
    setError("");
    setNotice("");
    Promise.all([
      onRequest(`/admin/scoring/${encodeURIComponent(eventId)}`),
      onRequest(`/admin/events/${encodeURIComponent(eventId)}/voting-config`)
    ]).then(([scoring, config]) => {
      if (!active) return;
      const availableTiers = scoring.tiers || [];
      const roster = scoring.participantAssignments || [];
      const legacyIds = config.registrationIds || [];
      const configuredByTier = config.registrationIdsByTier || {};
      const idsByTier = Object.fromEntries(availableTiers.map((tier) => {
        const assigned = roster.filter((participant) => (
          tier.system === "GRAND_FINAL"
            ? participant.grandFinalTierId === tier.id
            : participant.tierId === tier.id
        ));
        const fallbackIds = assigned.filter((participant) => legacyIds.includes(participant.registrationId)).map((participant) => participant.registrationId);
        return [tier.id, Array.isArray(configuredByTier[tier.id]) ? configuredByTier[tier.id] : fallbackIds];
      }));
      setTiers(availableTiers);
      setAssignments(roster);
      setVotesByRegistration(config.votesByRegistration || {});
      setFeatureEnabled(config.enabled !== false);
      setPaymentMode(config.paymentMode === "QRIS_MANUAL" ? "QRIS_MANUAL" : "MIDTRANS");
      setQrisImageUrl(config.qrisImageUrl || "/qris/qris-voting.png");
      setQrisMerchantName(config.qrisMerchantName || "");
      setQrisInstructions(config.qrisInstructions || "");
      const savedCloseTimes = config.tierVotingClosedAt || {};
      setVotingCloseInputsByTier(Object.fromEntries(availableTiers.map((tier) => {
        const savedAt = savedCloseTimes[tier.id] || tier.votingClosedAt || "";
        const [date = "", time = ""] = formatWibDateTimeInput(savedAt).split(" ");
        return [tier.id, { date, time, savedAt }];
      })));
      setTierId("");
      setSelectedIds([]);
      setSavedIdsByTier(idsByTier);
      if (canManagePrice) setPrice(String(config.pricePerVote ?? 1000));
    }).catch((loadError) => {
      if (active) setError(loadError.message);
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [eventId, onRequest, canManagePrice]);

  useEffect(() => {
    if (!eventId) {
      setManualPayments([]);
      return undefined;
    }
    let active = true;
    setManualPaymentsLoading(true);
    onRequest(`/admin/voting/manual-payments?eventId=${encodeURIComponent(eventId)}&status=${encodeURIComponent(manualStatusFilter)}`)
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

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const activeTier = tiers.find((tier) => tier.id === tierId);
  const selectedEvent = events.find((event) => event.id === eventId);
  const participants = useMemo(() => assignments.filter((participant) => (
    activeTier?.system === "GRAND_FINAL"
      ? participant.grandFinalTierId === tierId
      : participant.tierId === tierId
  )).sort((left, right) => (votesByRegistration[right.registrationId] || 0) - (votesByRegistration[left.registrationId] || 0)
    || (left.scoringNumber ?? Number.MAX_SAFE_INTEGER) - (right.scoringNumber ?? Number.MAX_SAFE_INTEGER)), [activeTier, assignments, tierId, votesByRegistration]);

  const toggleNomination = (id) => {
    setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const registrationIds = [...new Set(selectedIds.filter((id) => participants.some((participant) => participant.registrationId === id)))];
      await onRequest(`/admin/events/${encodeURIComponent(eventId)}/voting-config`, {
        method: "PUT",
        body: JSON.stringify({
          tierId,
          registrationIds
        })
      });
      setSelectedIds(registrationIds);
      setSavedIdsByTier((current) => ({ ...current, [tierId]: registrationIds }));
      setNotice("Pembagian nominasi tersimpan untuk tingkatan ini.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const savePrice = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await onRequest(`/admin/events/${encodeURIComponent(eventId)}/voting-config`, {
        method: "PUT",
        body: JSON.stringify({ pricePerVote: Number(price) })
      });
      setNotice("Harga per vote tersimpan.");
      setShowPriceSettings(false);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleVotingFeature = async (enabled) => {
    if (!eventId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await onRequest(`/admin/events/${encodeURIComponent(eventId)}/voting-config`, {
        method: "PUT",
        body: JSON.stringify({ enabled })
      });
      setFeatureEnabled(result.enabled !== false);
      setNotice(enabled ? "E-Voting diaktifkan untuk event ini." : "E-Voting dinonaktifkan untuk event ini.");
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
      const result = await onRequest(`/admin/events/${encodeURIComponent(eventId)}/voting-config`, {
        method: "PUT",
        body: JSON.stringify({ paymentMode, qrisImageUrl, qrisMerchantName, qrisInstructions })
      });
      setPaymentMode(result.paymentMode === "QRIS_MANUAL" ? "QRIS_MANUAL" : paymentMode);
      setNotice("Pengaturan pembayaran E-Voting tersimpan.");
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
      await onRequest(`/admin/voting/manual-payments/${encodeURIComponent(payment.id)}/${action}`, {
        method: "POST",
        body: JSON.stringify(action === "approve" && quantity !== undefined ? { quantity: Number(quantity) } : {})
      });
      const { payments = [] } = await onRequest(`/admin/voting/manual-payments?eventId=${encodeURIComponent(eventId)}&status=${encodeURIComponent(manualStatusFilter)}`);
      setManualPayments(payments);
      setNotice(action === "approve" ? "Transaksi QRIS Manual disetujui dan vote telah ditambahkan." : "Transaksi QRIS Manual ditolak/dianulir.");
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  };

  const persistVotingCloseTime = async (targetTierId, value) => {
    const normalizedDate = value.date.trim();
    const normalizedTime = value.time.trim();
    const normalized = normalizedDate || normalizedTime ? `${normalizedDate} ${normalizedTime}` : "";
    const parsedDate = normalized ? parseWibDateTimeInput(normalized) : null;
    if (normalized && (!/^\d{2}-\d{2}-\d{4}$/.test(normalizedDate) || !/^\d{2}:\d{2}$/.test(normalizedTime) || !parsedDate)) {
      setError("Gunakan tanggal dd-mm-yyyy dan waktu HH:MM WIB yang valid.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await onRequest(`/admin/events/${encodeURIComponent(eventId)}/voting-config`, {
        method: "PUT",
        body: JSON.stringify({
          tierVotingClosedAt: {
            tierId: targetTierId,
            votingClosedAt: parsedDate ? normalized : null
          }
        })
      });
      const savedAt = result.tierVotingClosedAt?.[targetTierId]
        || result.tierVotingClosedAt
        || (parsedDate ? parsedDate : "");
      const [date = "", time = ""] = formatWibDateTimeInput(savedAt).split(" ");
      setVotingCloseInputsByTier((current) => ({
        ...current,
        [targetTierId]: { date, time, savedAt }
      }));
      setCurrentTime(Date.now());
      setNotice(parsedDate ? `Jadwal penutupan tingkatan ${tiers.find((tier) => tier.id === targetTierId)?.name || ""} tersimpan.` : "Batas waktu tingkatan dikosongkan.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  return <section className="dashboard-config-card">
    <header className="dashboard-config-heading dashboard-flow-heading">
      <span className="dashboard-config-icon"><Vote size={19} /></span>
      <div><span className="eyebrow">KONFIGURASI E-VOTING</span><h2>Nominasi Pasukan Terpopuler</h2><p>{organizerMode ? "Atur nominasi event yang Anda kelola." : "Pilih event, tingkatan, dan peserta lomba."}</p></div>
      {eventId && <ToggleSwitch
        className="feature-enable-toggle"
        checked={featureEnabled}
        disabled={busy}
        label={featureEnabled ? "E-Voting Aktif" : "E-Voting Nonaktif"}
        ariaLabel="Status E-Voting"
        onChange={(checked) => void toggleVotingFeature(checked)}
      />}
      {canManagePrice && <button className="button button-outline button-small dashboard-flow-settings" type="button" disabled={!eventId} onClick={() => setShowPriceSettings((visible) => !visible)}><Settings2 size={15} />Pengaturan E-Voting</button>}
    </header>
    <div className="event-flow-picker">
      <span className="eyebrow">1 · PILIH EVENT</span>
      {!eventId ? <>
        <div className="event-row-list">{events.map((event) => <EventRowCard
          key={event.id}
          status={event.isCompleted || event.status === "COMPLETED" ? "Selesai" : event.status === "APPROVED" ? "Aktif" : event.status === "REJECTED" ? "Ditolak" : "Menunggu verifikasi"}
          statusTone={event.isCompleted || event.status === "COMPLETED" ? "completed" : event.status === "APPROVED" ? "active" : "upcoming"}
          category={event.category || "E-Voting"}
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
        <span className="event-flow-selected-icon"><Vote size={23} /></span>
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
              <IconButton icon={selected ? Check : ArrowRight} variant={selected ? "approve" : "view"} active={selected} label={`${selected ? "Tingkatan dipilih" : "Pilih tingkatan"} ${tier.name}`} onClick={() => { setTierId(tier.id); setSelectedIds(savedIdsByTier[tier.id] || []); }} />
            </div>
          </article>;
        })}</div>
        {!tiers.length && <p className="empty-inline">Event ini belum memiliki tingkatan penilaian.</p>}
        {tiers.length > 0 && <div className="voting-tier-deadline-list">
          {tiers.map((tier) => {
            const value = votingCloseInputsByTier[tier.id] || { date: "", time: "", savedAt: "" };
            const closeTimestamp = value.savedAt ? new Date(value.savedAt).getTime() : null;
            const tierClosed = selectedEvent?.status === "COMPLETED"
              || (closeTimestamp !== null && Number.isFinite(closeTimestamp) && currentTime >= closeTimestamp);
            return <form className="voting-tier-deadline" key={`deadline-${tier.id}`} onSubmit={(event) => {
              event.preventDefault();
              void persistVotingCloseTime(tier.id, value);
            }}>
              <strong>{tier.name}{tier.system === "GRAND_FINAL" ? " · Grand Final" : ""}</strong>
              <label>Tanggal penutupan
                <DateInput value={value.date} onChange={(date) => setVotingCloseInputsByTier((current) => ({
                  ...current, [tier.id]: { ...value, date }
                }))} />
              </label>
              <label>Jam penutupan (WIB)
                <TimeInput value={value.time} onChange={(time) => setVotingCloseInputsByTier((current) => ({
                  ...current, [tier.id]: { ...value, time }
                }))} />
              </label>
              <span className={`scoring-config-status${tierClosed ? "" : " is-configured"}`} role="status">
                {selectedEvent?.status === "COMPLETED" ? "Event terlaksana" : tierClosed ? `Ditutup ${formatWibDateTime(value.savedAt)}` : value.savedAt ? `Aktif sampai ${formatWibDateTime(value.savedAt)}` : "Tanpa batas waktu"}
              </span>
              <button className="button button-primary button-small" type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan"}</button>
              <button className="button button-outline button-small" type="button" disabled={busy || (!value.date && !value.time && !value.savedAt)} onClick={() => {
                const empty = { date: "", time: "", savedAt: "" };
                setVotingCloseInputsByTier((current) => ({ ...current, [tier.id]: empty }));
                void persistVotingCloseTime(tier.id, empty);
              }}>Kosongkan</button>
            </form>;
          })}
        </div>}
      </div>
      {showPriceSettings && canManagePrice && <form className="voting-price-settings" onSubmit={savePrice}>
        <label>Harga per vote (IDR)<input required type="number" min="1" max="10000000" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
        <button className="button button-primary button-small" type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan Harga"}</button>
      </form>}
      {eventId && <form className="voting-price-settings voting-payment-settings" onSubmit={savePaymentSettings}>
        <div className="voting-payment-settings-heading">
          <div><strong>Metode Pembayaran Vote</strong><small>Mode Midtrans tetap tersimpan dan dapat dipilih kembali kapan saja.</small></div>
          <label>Mode Pembayaran
            <select value={paymentMode} onChange={(event) => setPaymentMode(event.target.value)} disabled={busy}>
              <option value="MIDTRANS">Midtrans</option>
              <option value="QRIS_MANUAL">QRIS Manual</option>
            </select>
          </label>
        </div>
        {paymentMode === "QRIS_MANUAL" && <>
          <div className="voting-qris-config-preview">
            <img src={qrisImageUrl || "/qris/qris-voting.png"} alt="Preview barcode QRIS E-Voting" />
            <div>
              <label>Path gambar QRIS
                <input value={qrisImageUrl} onChange={(event) => setQrisImageUrl(event.target.value)} pattern="\/qris\/[A-Za-z0-9._-]+" required />
              </label>
              <label>Nama merchant
                <input maxLength={100} value={qrisMerchantName} onChange={(event) => setQrisMerchantName(event.target.value)} placeholder="GoPay Merchant" />
              </label>
              <label>Instruksi pembayaran
                <textarea maxLength={500} rows={2} value={qrisInstructions} onChange={(event) => setQrisInstructions(event.target.value)} placeholder="Transfer sesuai nominal lalu unggah bukti transaksi." />
              </label>
            </div>
          </div>
          <p className="voting-qris-note"><ExternalLink size={14} /> Gambar default: <code>/qris/qris-voting.png</code></p>
        </>}
        <button className="button button-primary button-small" type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan Metode Pembayaran"}</button>
      </form>}
      {eventId && <section className="manual-voting-review">
        <header>
          <div><strong>Verifikasi QRIS Manual</strong><small>Persetujuan akan menambahkan vote; anulir menghapus vote yang sudah di-ACC dari rekap.</small></div>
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
                <strong>{payment.teamName}</strong><span>{payment.eventName}</span>
                <small>{payment.buyerName} · {payment.buyerPhone}</small>
                <small>{payment.requestedQuantity} vote diajukan ({new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(payment.requestedAmount)}) · {payment.approvedQuantity} vote di-ACC</small>
                {payment.supportMessage && <small>Pesan: {payment.supportMessage}</small>}
                <span className={`manual-voting-status is-${payment.status.toLowerCase()}`}>{payment.status === "PENDING" ? "Menunggu Verifikasi" : payment.status === "SETTLED" ? "Disetujui" : "Ditolak / Dianulir"}</span>
              </div>
              {payment.status === "PENDING" && <div className="manual-voting-actions">
                <button type="button" className="button button-primary button-small" disabled={busy} onClick={() => void moderateManualPayment(payment, "approve")}>ACC Penuh</button>
                <label>ACC sesuai mutasi
                  <input aria-label={`Jumlah vote ACC untuk ${payment.teamName}`} type="number" min="1" max={payment.requestedQuantity} value={approvedQuantities[payment.id] ?? payment.requestedQuantity} onChange={(event) => setApprovedQuantities((current) => ({ ...current, [payment.id]: event.target.value }))} />
                </label>
                <button type="button" className="button button-outline button-small" disabled={busy} onClick={() => void moderateManualPayment(payment, "approve", approvedQuantities[payment.id] ?? payment.requestedQuantity)}>Setujui Jumlah</button>
                <button type="button" className="button button-outline button-small manual-voting-reject" disabled={busy} onClick={() => void moderateManualPayment(payment, "reject")}>Tolak</button>
              </div>}
              {payment.status === "SETTLED" && <button type="button" className="button button-outline button-small manual-voting-reject" disabled={busy} onClick={() => void moderateManualPayment(payment, "reject")}>Tolak / Anulir</button>}
            </article>
          ))}</div> : <p className="empty-inline">Tidak ada transaksi QRIS Manual pada status ini.</p>}
      </section>}
      {tierId && <form className="dashboard-config-form" onSubmit={save}>
        <fieldset className="config-nomination-list">
          <legend><Users size={15} /> Daftar nominasi · {activeTier?.name || "Pilih tingkatan"} ({participants.filter((participant) => selectedIds.includes(participant.registrationId)).length})</legend>
          {busy && !assignments.length ? <p className="empty-inline">Memuat daftar peserta...</p>
            : participants.length ? participants.map((participant, index) => <CompetitionParticipantCard
              key={participant.registrationId}
              participant={participant}
              rank={index + 1}
              displayNumber
              tierName={activeTier?.name}
              metricLabel="Perolehan vote"
              metricValue={votesByRegistration[participant.registrationId] || 0}
              selected={selectedIds.includes(participant.registrationId)}
              selectionMode="nominasi"
              onAction={() => toggleNomination(participant.registrationId)}
            />) : <p className="empty-inline">{tierId ? "Belum ada peserta pada tingkatan ini." : "Pilih tingkatan untuk melihat daftar peserta."}</p>}
        </fieldset>
        <button className="button button-primary" type="submit" disabled={!eventId || !tierId || busy}>{busy ? "Menyimpan..." : "Simpan Pembagian Nominasi"} <Check size={15} /></button>
      </form>
      }
    </>}
    {!eventId && error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {eventId && error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {eventId && notice && <div className="form-alert" role="status"><Check size={15} />{notice}</div>}
    {proofPreview && <div className="manual-voting-proof-overlay" role="presentation" onClick={() => setProofPreview(null)}>
      <section role="dialog" aria-modal="true" aria-label="Bukti transfer QRIS" onClick={(event) => event.stopPropagation()}>
        <button type="button" aria-label="Tutup bukti" onClick={() => setProofPreview(null)}><X size={20} /></button>
        <img src={proofPreview.src} alt={proofPreview.alt} />
      </section>
    </div>}
  </section>;
}
