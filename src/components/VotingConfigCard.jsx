import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronRight, MapPin, Settings2, Users, Vote } from "lucide-react";
import CompetitionParticipantCard from "./CompetitionParticipantCard.jsx";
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
  const [votingCloseInput, setVotingCloseInput] = useState("");
  const [savedVotingCloseAt, setSavedVotingCloseAt] = useState("");
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [price, setPrice] = useState("1000");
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
      setVotingCloseInput(formatWibDateTimeInput(config.votingClosedAt));
      setSavedVotingCloseAt(config.votingClosedAt || "");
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
    if (!savedVotingCloseAt) return undefined;
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [savedVotingCloseAt]);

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

  const saveVotingCloseTime = async (event) => {
    event.preventDefault();
    await persistVotingCloseTime(votingCloseInput);
  };

  const persistVotingCloseTime = async (value) => {
    const normalized = value.trim();
    const parsedDate = normalized ? parseWibDateTimeInput(normalized) : null;
    if (normalized && !parsedDate) {
      setError("Gunakan tanggal dan waktu WIB yang valid dengan format dd-mm-yyyy HH:mm.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await onRequest(`/admin/events/${encodeURIComponent(eventId)}/voting-config`, {
        method: "PUT",
        body: JSON.stringify({ votingClosedAt: parsedDate ? normalized : null })
      });
      setVotingCloseInput(formatWibDateTimeInput(result.votingClosedAt));
      setSavedVotingCloseAt(result.votingClosedAt || "");
      setCurrentTime(Date.now());
      setNotice(parsedDate ? "Jadwal penutupan E-Voting tersimpan." : "Batas waktu E-Voting dikosongkan.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const closeAtTimestamp = savedVotingCloseAt ? new Date(savedVotingCloseAt).getTime() : null;
  const votingIsClosed = selectedEvent?.status === "COMPLETED"
    || (closeAtTimestamp !== null && Number.isFinite(closeAtTimestamp) && currentTime >= closeAtTimestamp);

  return <section className="dashboard-config-card">
    <header className="dashboard-config-heading dashboard-flow-heading">
      <span className="dashboard-config-icon"><Vote size={19} /></span>
      <div><span className="eyebrow">KONFIGURASI E-VOTING</span><h2>Nominasi Pasukan Terpopuler</h2><p>{organizerMode ? "Atur nominasi hanya untuk event milik Anda." : "Pilih event, tingkatan, dan peserta dari konfigurasi peserta lomba."}</p></div>
      {canManagePrice && <button className="button button-outline button-small dashboard-flow-settings" type="button" disabled={!eventId} onClick={() => setShowPriceSettings((visible) => !visible)}><Settings2 size={15} />Pengaturan E-Voting</button>}
    </header>
    {eventId && <form className="voting-price-settings" onSubmit={saveVotingCloseTime}>
      <label>Tanggal &amp; Waktu Penutupan E-Voting (WIB)
        <input
          type="text"
          inputMode="numeric"
          maxLength="16"
          pattern="\d{2}-\d{2}-\d{4} \d{2}:\d{2}"
          placeholder="24-12-2026 21:00"
          value={votingCloseInput}
          onChange={(event) => setVotingCloseInput(event.target.value)}
        />
        <small>Format dd-mm-yyyy HH:mm, menggunakan zona waktu WIB.</small>
      </label>
      <div className="voting-close-controls">
        <span className={`scoring-config-status${votingIsClosed ? "" : " is-configured"}`} role="status">
          {selectedEvent?.status === "COMPLETED"
            ? "E-Voting ditutup karena event telah selesai"
            : votingIsClosed
              ? `E-Voting ditutup otomatis${savedVotingCloseAt ? ` pada ${formatWibDateTime(savedVotingCloseAt)}` : ""}`
            : savedVotingCloseAt
              ? `E-Voting aktif sampai ${formatWibDateTime(savedVotingCloseAt)}`
              : "E-Voting aktif tanpa batas waktu"}
        </span>
        <button className="button button-primary button-small" type="submit" disabled={busy}>
          {busy ? "Menyimpan..." : "Simpan Jadwal"}
        </button>
        <button className="button button-outline button-small" type="button" disabled={busy || (!votingCloseInput && !savedVotingCloseAt)} onClick={() => {
          setVotingCloseInput("");
          void persistVotingCloseTime("");
        }}>
          Kosongkan Batas Waktu
        </button>
      </div>
    </form>}
    <div className="event-flow-picker">
      <span className="eyebrow">1 · PILIH EVENT</span>
      {!eventId ? <>
        <div className="event-flow-grid">{events.map((event) => <button key={event.id} type="button" className="event-flow-choice" onClick={() => { setEventId(event.id); setTierId(""); setShowPriceSettings(false); }}>
          <span className="event-flow-choice-poster">{event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" /> : <Vote size={24} />}</span>
          <strong>{event.name}</strong>
          <small>{event.institution || "Event Rekap Baris"} · {formatEventCompetitionDates(event)}</small>
          <span className="event-flow-choice-action">Pilih Event <ChevronRight size={13} /></span>
        </button>)}</div>
        {!events.length && <p className="empty-inline">Belum ada event yang dapat dikonfigurasi.</p>}
      </> : <div className="event-flow-selected">
        <span className="event-flow-selected-poster">{selectedEvent?.posterUrl ? <img src={selectedEvent.posterUrl} alt="" /> : <Vote size={23} />}</span>
        <div><strong>{selectedEvent?.name || "Event terpilih"}</strong><small><MapPin size={13} />{selectedEvent?.location || selectedEvent?.institution || "Event Rekap Baris"}</small></div>
        <button className="button button-outline button-small" type="button" onClick={() => { setEventId(""); setTierId(""); setShowPriceSettings(false); }}><ArrowLeft size={14} /> Ganti Event</button>
      </div>}
    </div>
    {eventId && <>
      <div className="event-flow-picker">
        <span className="eyebrow">2 · PILIH TINGKATAN</span>
        <div className="event-flow-tier-grid">{tiers.map((tier) => <button key={tier.id} type="button" className={`event-flow-tier${tierId === tier.id ? " is-active" : ""}`} onClick={() => { setTierId(tier.id); setSelectedIds(savedIdsByTier[tier.id] || []); }}><small>{tier.system === "GRAND_FINAL" ? "Grand Final" : "Tingkatan"}</small><strong>{tier.name}</strong></button>)}</div>
        {!tiers.length && <p className="empty-inline">Event ini belum memiliki tingkatan penilaian.</p>}
      </div>
      {showPriceSettings && canManagePrice && <form className="voting-price-settings" onSubmit={savePrice}>
        <label>Harga per vote (IDR)<input required type="number" min="1" max="10000000" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
        <button className="button button-primary button-small" type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan Harga"}</button>
      </form>}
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
        {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
        {notice && <div className="form-alert" role="status"><Check size={15} />{notice}</div>}
        <button className="button button-primary" type="submit" disabled={!eventId || !tierId || busy}>{busy ? "Menyimpan..." : "Simpan Pembagian Nominasi"} <Check size={15} /></button>
      </form>
      }
    </>}
    {!eventId && error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
  </section>;
}
