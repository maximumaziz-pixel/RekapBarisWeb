import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, LoaderCircle, MapPin, RotateCcw, Save, Trash2, Trophy, UserX, Users, X } from "lucide-react";
import ScoringPhaseSelector from "./ScoringPhaseSelector.jsx";
import EventRowCard from "./EventRowCard.jsx";
import IconButton from "./IconButton.jsx";
import { resolveScoringPhaseTier } from "../utils/scoring-phases.js";
import { formatEventCompetitionDates } from "../utils/eventDates.js";

async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.error || `Permintaan gagal (${response.status}).`);
  return data;
}

export default function ParticipantConfigurationSection({ events = [] }) {
  const [eventId, setEventId] = useState("");
  const [selectedTierId, setSelectedTierId] = useState("");
  const [selectedPhaseTierId, setSelectedPhaseTierId] = useState("");
  const [data, setData] = useState(null);
  const [participantDrafts, setParticipantDrafts] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const activeEvents = events.filter((event) => event.status === "APPROVED");
  const selectedTier = data?.tiers?.find((tier) => tier.id === selectedTierId && tier.system !== "GRAND_FINAL");
  const grandFinalTier = selectedTier
    ? resolveScoringPhaseTier(data?.tiers || [], selectedTier, "GRAND_FINAL")
    : null;
  const hasGrandFinal = Boolean(data?.tiers?.some((tier) => tier.system === "GRAND_FINAL"));
  const activeTier = hasGrandFinal
    ? data?.tiers?.find((tier) => tier.id === selectedPhaseTierId)
    : selectedTier;
  const effectiveAssignments = (data?.participantAssignments || []).map((participant) => ({
    ...participant,
    ...participantDrafts[participant.registrationId]
  }));
  const tierParticipants = (data?.participantAssignments || [])
    .filter((participant) => activeTier?.system === "GRAND_FINAL"
      ? participant.grandFinalTierId === activeTier.id
      : participant.tierId === activeTier?.id)
    .map((participant) => ({
      ...participant,
      ...participantDrafts[participant.registrationId]
    }));
  const regularParticipants = effectiveAssignments.filter((participant) => participant.tierId === selectedTier?.id);
  const usedNumbers = new Set(regularParticipants
    .filter((participant) => !participant.withdrawn && participant.scoringNumber !== null && participant.scoringNumber !== undefined)
    .map((participant) => participant.scoringNumber));
  const hasDraftChanges = (data?.participantAssignments || []).some((participant) => {
    const draft = participantDrafts[participant.registrationId];
    return draft && ["tierId", "scoringNumber", "grandFinalTierId"].some((key) => draft[key] !== participant[key]);
  });

  useEffect(() => {
    if (!activeEvents.some((event) => event.id === eventId)) setEventId("");
  }, [activeEvents, eventId]);

  useEffect(() => {
    if (!eventId) {
      setData(null);
      return undefined;
    }
    let active = true;
    setLoading(true);
    setData(null);
    setParticipantDrafts({});
    setError("");
    setNotice("");
    request(`/admin/scoring/${encodeURIComponent(eventId)}?mode=config`)
      .then((result) => { if (active) setData(result); })
      .catch((loadError) => { if (active) { setData(null); setError(loadError.message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [eventId]);

  const updateParticipantDraft = (participant, changes) => {
    setError("");
    setNotice("");
    setParticipantDrafts((current) => ({
      ...current,
      [participant.registrationId]: {
        ...participant,
        ...current[participant.registrationId],
        ...changes
      }
    }));
  };

  const changeTier = (participant, nextTierId) => {
    const grandFinalTierId = data.tiers.some((tier) => tier.system === "GRAND_FINAL"
      && tier.id === participant.grandFinalTierId
      && tier.parentTierId === nextTierId) ? participant.grandFinalTierId : null;
    updateParticipantDraft(participant, { tierId: nextTierId, scoringNumber: null, grandFinalTierId });
  };

  const changeGrandFinal = (participant, tierId) => {
    updateParticipantDraft(participant, { grandFinalTierId: tierId || null });
  };

  const changeNumber = (participant, number) => {
    updateParticipantDraft(participant, { scoringNumber: number ? Number(number) : null });
  };

  const toggleWithdrawal = async (participant) => {
    if (saving || !participant.registrationId) return;
    const withdrawn = !participant.withdrawn;
    const action = withdrawn ? "mengundurkan diri" : "mengaktifkan kembali";
    if (!window.confirm(`Yakin ingin ${action} ${participant.teamName || participant.participantName}?`)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await request(`/admin/registrations/${encodeURIComponent(participant.registrationId)}/withdrawal`, {
        method: "PATCH",
        body: JSON.stringify({ withdrawn })
      });
      const refreshed = await request(`/admin/scoring/${encodeURIComponent(eventId)}?mode=config`);
      setData(refreshed);
      setParticipantDrafts({});
      setNotice(withdrawn
        ? "Peserta mengundurkan diri. Nomor tampil telah dilepas dan data tetap diarsipkan."
        : "Peserta berhasil diaktifkan kembali. Atur ulang nomor tampil bila diperlukan.");
    } catch (toggleError) {
      setError(toggleError.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteParticipant = async () => {
    if (!deleteTarget || deleting) return;
    setError("");
    setNotice("");
    setDeleting(true);
    try {
      await request(`/admin/scoring/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(deleteTarget.registrationId)}`, {
        method: "DELETE"
      });
      const refreshed = await request(`/admin/scoring/${encodeURIComponent(eventId)}?mode=config`);
      setData(refreshed);
      setParticipantDrafts({});
      setDeleteTarget(null);
      setNotice("Peserta berhasil dihapus. Data nilai atau transaksi tidak pernah dihapus.");
    } catch (deleteError) {
      setError(deleteError.message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const saveParticipantChanges = async () => {
    if (!data || saving || !hasDraftChanges) return;
    setError("");
    setNotice("");
    setSaving(true);
    let completedUpdates = 0;
    try {
      for (const original of data.participantAssignments) {
        const draft = participantDrafts[original.registrationId];
        if (!draft) continue;
        const participant = { ...original, ...draft };
        const base = `/admin/scoring/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(original.registrationId)}`;
        if (participant.tierId !== original.tierId) {
          await request(`${base}/tier`, {
            method: "PATCH",
            body: JSON.stringify({ tierId: participant.tierId })
          });
          completedUpdates += 1;
        }
        if (participant.scoringNumber !== original.scoringNumber
          && (participant.tierId === original.tierId || participant.scoringNumber !== null)) {
          await request(`${base}/number`, {
            method: "PATCH",
            body: JSON.stringify({ number: participant.scoringNumber })
          });
          completedUpdates += 1;
        }
        if (participant.grandFinalTierId !== original.grandFinalTierId) {
          await request(`${base}/grand-final`, {
            method: "PATCH",
            body: JSON.stringify({ tierId: participant.grandFinalTierId })
          });
          completedUpdates += 1;
        }
      }
      const refreshed = await request(`/admin/scoring/${encodeURIComponent(eventId)}?mode=config`);
      setData(refreshed);
      setParticipantDrafts({});
      setNotice("Pengaturan tingkatan, nomor tampil, dan babak peserta berhasil disimpan.");
    } catch (saveError) {
      try {
        const refreshed = await request(`/admin/scoring/${encodeURIComponent(eventId)}?mode=config`);
        setData(refreshed);
        setParticipantDrafts({});
      } catch (refreshError) {
        setError(`${saveError.message} Data terbaru gagal dimuat: ${refreshError.message}`);
        return;
      }
      setError(completedUpdates
        ? `Sebagian perubahan tersimpan sebelum terjadi kegagalan. Data telah diperbarui dari server. ${saveError.message}`
        : saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return <section className="participant-config-page">
    <header className="participant-config-heading hud-card">
      <span className="eyebrow"><Users size={15} /> PENGELOLAAN PESERTA</span>
      <h1>Konfigurasi Peserta Lomba</h1>
      <p>Pilih event, lalu tingkatan lomba untuk mengatur penempatan regu dan nomor tampil 1–100. Nomor hanya unik di dalam tingkatan yang sama.</p>
    </header>
    {!eventId ? activeEvents.length ? <div className="event-row-list">
      {activeEvents.map((event) => <EventRowCard
        key={event.id}
        status="Event aktif"
        statusTone="active"
        category={event.category || event.institution || "Event"}
        title={event.name}
        metadata={[
          <><CalendarDays size={14} />{formatEventCompetitionDates(event)}</>,
          <><MapPin size={14} />{event.location || "Lokasi belum ditentukan"}</>,
        ]}
        metrics={[{ label: "regu terdaftar", value: event._count?.registrations ?? event.participants ?? 0 }]}
        actions={<div className="ui-card-actions"><IconButton icon={ArrowRight} label={`Atur peserta ${event.name}`} variant="view" onClick={() => { setEventId(event.id); setSelectedTierId(""); setSelectedPhaseTierId(""); }} /></div>}
      />)}
    </div> : <div className="participant-config-empty">Belum ada event aktif yang dapat dikonfigurasi.</div> : <>
      <div className="participant-config-list-heading">
        <div><h2>{data?.event.name || activeEvents.find((event) => event.id === eventId)?.name}</h2><p>{data ? `${data.participantAssignments.filter((participant) => !participant.withdrawn).length} regu aktif terverifikasi` : "Pilih tingkatan lomba untuk setiap regu."}</p></div>
        <button className="button button-outline button-small" type="button" onClick={() => { setEventId(""); setSelectedTierId(""); setSelectedPhaseTierId(""); }}><ArrowLeft size={15} /> Pilih event lain</button>
      </div>
      {error && <p className="participant-config-message is-error" role="alert">{error}</p>}
      {notice && <p className="participant-config-message" role="status">{notice}</p>}
      {loading
        ? <div className="participant-config-empty">Memuat data peserta...</div>
        : data && <>
          {!data.participantAssignments.length
            ? <div className="participant-config-empty">Belum ada peserta dengan pendaftaran yang disetujui untuk event ini.</div>
            : <>
              <div className="participant-tier-selection">
                <div className="participant-tier-selection-heading"><h2>Pilih tingkatan lomba</h2><p>Pilih tingkatan untuk melihat dan mengatur nomor tampil regu.</p></div>
                <div className="participant-tier-card-grid">{data.tiers.filter((tier) => tier.system !== "GRAND_FINAL").map((tier) => {
                  const count = data.participantAssignments.filter((participant) => !participant.withdrawn && participant.tierId === tier.id).length;
                  return <article className={`participant-tier-card hud-card${selectedTierId === tier.id ? " is-active" : ""}`} key={tier.id}>
                    <Trophy size={20} />
                    <span><strong>{tier.name}</strong><small>{count} regu{tier.system === "GRAND_FINAL" ? " · GRAND FINAL" : ""}</small></span>
                    <div className="ui-card-actions"><IconButton icon={selectedTierId === tier.id ? Check : ArrowRight} label={`${selectedTierId === tier.id ? "Tingkatan terpilih" : "Pilih tingkatan"} ${tier.name}`} variant={selectedTierId === tier.id ? "approve" : "view"} active={selectedTierId === tier.id} onClick={() => { setSelectedTierId(tier.id); setSelectedPhaseTierId(tier.id); }} /></div>
                  </article>;
                })}</div>
              </div>
                  {selectedTier && hasGrandFinal && <ScoringPhaseSelector
                    tiers={data.tiers}
                    selectedTier={selectedTier}
                    selectedTierId={selectedPhaseTierId}
                    onSelect={setSelectedPhaseTierId}
                  />}
              {selectedTier && activeTier && <div className="participant-config-list hud-card">
                    <div className="participant-config-list-heading">
                      <div><h2>{activeTier.name}{hasGrandFinal && <span className="grand-final-badge">{activeTier.system === "GRAND_FINAL" ? "GRAND FINAL" : "PENYISIHAN"}</span>}</h2><p>{tierParticipants.length} regu · Nomor tampil tersedia 1–100</p></div>
                </div>
                {tierParticipants.length ? tierParticipants.map((participant) => <article className="participant-config-row hud-card" key={participant.registrationId}>
                  <div className="participant-config-name"><strong>{participant.teamName || participant.participantName}</strong>{participant.teamName && participant.participantName && participant.teamName !== participant.participantName && <span>{participant.participantName}</span>}{participant.withdrawn && <span className="text-rose-600 dark:text-rose-400">Mengundurkan diri · nomor tampil dilepas</span>}</div>
                  <label>Tingkatan
                    <select value={participant.tierId} disabled={saving || participant.withdrawn || !data.tiers.length} onChange={(event) => changeTier(participant, event.target.value)}>
                      {data.tiers.filter((tier) => tier.system !== "GRAND_FINAL").map((tier) => <option key={tier.id} value={tier.id}>{tier.name}</option>)}
                    </select>
                  </label>
                  <label>Nomor urut tampil
                    <select value={participant.scoringNumber ?? ""} disabled={saving || participant.withdrawn} onChange={(event) => changeNumber(participant, event.target.value)}>
                      <option value="">Pilih nomor</option>
                      {Array.from({ length: 100 }, (_, index) => index + 1).map((number) => (
                        <option key={number} value={number} disabled={usedNumbers.has(number) && number !== participant.scoringNumber}>{number}</option>
                      ))}
                    </select>
                  </label>
                  {grandFinalTier && activeTier.system !== "GRAND_FINAL" && <label className="participant-phase-assignment">Babak peserta
                    <select value={participant.grandFinalTierId || "REGULAR"} disabled={saving || participant.withdrawn} onChange={(event) => changeGrandFinal(participant, event.target.value === "REGULAR" ? null : event.target.value)}>
                      <option value="REGULAR">PESERTA PENYISIHAN</option>
                      <option value={grandFinalTier.id}>PESERTA GRAND FINAL</option>
                    </select>
                  </label>}
                  <div className="participant-config-actions">
                    <IconButton
                      icon={participant.withdrawn ? RotateCcw : UserX}
                      variant={participant.withdrawn ? "approve" : "danger"}
                      disabled={saving || deleting}
                      onClick={() => toggleWithdrawal(participant)}
                      label={participant.withdrawn ? "Aktifkan Kembali" : "Mengundurkan Diri"}
                    />
                    <IconButton
                      icon={Trash2}
                      className="participant-config-delete"
                      variant="danger"
                      disabled={saving || deleting}
                      onClick={() => setDeleteTarget(participant)}
                      label={`Hapus peserta ${participant.teamName || participant.participantName}`}
                    />
                  </div>
                </article>) : <div className="participant-config-empty">Belum ada regu pada tingkatan ini. Pilih tingkatan regu lain untuk memindahkannya.</div>}
                <div className="participant-config-save-actions">
                  <button className="button button-primary" type="button" disabled={saving || !hasDraftChanges} onClick={saveParticipantChanges}>
                    {saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}
                    SIMPAN
                  </button>
                  {hasDraftChanges && <span>Perubahan peserta belum disimpan.</span>}
                </div>
              </div>}
            </>}
        </>}
    </>}
    {deleteTarget && <div className="participant-config-delete-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !deleting) setDeleteTarget(null);
    }}>
      <section className="participant-config-delete-modal hud-card" role="dialog" aria-modal="true" aria-labelledby="participant-delete-title">
        <button className="participant-config-delete-close" type="button" aria-label="Tutup konfirmasi" disabled={deleting} onClick={() => setDeleteTarget(null)}><X size={18} /></button>
        <span className="eyebrow">TINDAKAN PERMANEN</span>
        <h2 id="participant-delete-title">Hapus peserta?</h2>
        <p><strong>{deleteTarget.teamName || deleteTarget.participantName}</strong> akan dihapus dari event ini. Penghapusan hanya berhasil bila tidak ada transaksi atau nilai terkait; data bersejarah akan dipertahankan dan penghapusan ditolak.</p>
        <div><button className="button button-outline" type="button" disabled={deleting} onClick={() => setDeleteTarget(null)}>Batal</button><button className="participant-config-delete-confirm" type="button" disabled={deleting} onClick={deleteParticipant}>{deleting ? <LoaderCircle size={15} className="animate-spin" /> : <Trash2 size={15} />}{deleting ? "Menghapus..." : "Hapus peserta"}</button></div>
      </section>
    </div>}
  </section>;
}
