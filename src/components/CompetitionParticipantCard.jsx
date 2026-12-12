import { Award, Check, Shield, Ticket, Vote } from "lucide-react";

export default function CompetitionParticipantCard({
  participant,
  rank,
  tierName,
  metricLabel,
  metricValue,
  selected = false,
  selectionMode = false,
  displayNumber = false,
  showRankMedal = false,
  actionLabel,
  actionDisabled = false,
  onAction,
  actionType = "vote",
  children
}) {
  const teamName = participant.teamName || participant.participantName || participant.name || "Nama sekolah/tim belum tersedia";
  const logoUrl = participant.logoUrl || participant.teamLogoUrl;
  const displayValue = displayNumber ? participant.number ?? participant.scoringNumber : rank;
  const formattedDisplayValue = displayValue == null ? "—" : String(displayValue).padStart(2, "0");

  return <article className={`competition-participant-card hud-card${selected ? " is-selected" : ""}${children ? " has-inline-checkout" : ""}${showRankMedal ? " has-public-rank" : ""}`} style={{ "--leaderboard-card-delay": `${Math.min(rank - 1, 6) * 35}ms` }}>
    {showRankMedal && <span className="public-participant-rank" aria-label={`Peringkat ${rank}`}>
      {rank === 1 && <Award size={18} aria-hidden="true" />}
      <strong>{rank}</strong>
    </span>}
    <span className="competition-participant-rank font-mono tabular-nums" aria-label={`${displayNumber ? "Nomor tampil" : "Peringkat"} ${displayValue ?? "belum tersedia"}`}>
      {displayNumber
        ? <><small className="competition-participant-number-label">NO. TAMPIL</small><strong>{formattedDisplayValue}</strong></>
        : formattedDisplayValue}
    </span>
    <span className="competition-participant-logo" data-fallback={teamName.slice(0, 1).toLocaleUpperCase("id-ID")}>
      {logoUrl
        ? <img src={logoUrl} alt={`Logo ${teamName}`} loading="lazy" decoding="async" onError={(event) => { event.currentTarget.hidden = true; }} />
        : <Shield size={25} aria-hidden="true" />}
    </span>
    <div className="competition-participant-identity">
      {tierName && <span className="competition-participant-tier">{tierName}</span>}
      <strong>{teamName}</strong>
      {participant.teamName && participant.participantName && participant.teamName !== participant.participantName
        && <small>{participant.participantName}</small>}
      {!displayNumber && <span>No. Tampil: {participant.number ?? participant.scoringNumber ?? "—"}</span>}
    </div>
    {metricLabel && <div className="competition-participant-metric">
      <span>{metricLabel}</span>
      <strong className="font-mono tabular-nums">{typeof metricValue === "number" ? metricValue.toLocaleString("id-ID") : metricValue}</strong>
    </div>}
    {selectionMode
      ? <label className="competition-participant-select" aria-label={`${selected ? "Hapus" : "Tambahkan"} ${teamName} ${selectionMode}`}>
        <input type="checkbox" checked={selected} onChange={onAction} />
        <span>{selected ? <Check size={18} /> : null}</span>
      </label>
      : actionLabel && <button className="competition-participant-action" type="button" disabled={actionDisabled} onClick={onAction}>
        {actionType === "ticket" ? <Ticket size={16} aria-hidden="true" /> : <Vote size={16} aria-hidden="true" />}{actionLabel}
      </button>}
    {children && <div className="competition-participant-checkout">{children}</div>}
  </article>;
}
