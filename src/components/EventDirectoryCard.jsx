import { ArrowRight, CalendarDays, Clock3, Heart, Trophy, Users } from "lucide-react";
import { formatEventCompetitionDates, formatWibDateTime } from "../utils/eventDates.js";

function getDefaultStatus(event) {
  if (event.isCompleted || event.status === "COMPLETED") return "Selesai";
  const now = Date.now();
  if (event.endsAt && new Date(event.endsAt).getTime() < now) return "Selesai";
  if (event.startsAt && new Date(event.startsAt).getTime() <= now) return "Berlangsung";
  return "Tersedia";
}

function getVotingStatus(event) {
  const closeAt = event?.votingClosedAt ? new Date(event.votingClosedAt) : null;
  const closeTime = closeAt?.getTime();
  const hasValidCloseTime = Number.isFinite(closeTime);
  const closeLabel = hasValidCloseTime ? formatWibDateTime(closeAt) : "";

  if (event?.votingClosed === true || (hasValidCloseTime && closeTime <= Date.now())) {
    return { text: closeLabel ? `E-Voting sudah ditutup · ${closeLabel}` : "E-Voting sudah ditutup", tone: "closed" };
  }
  if (event?.votingFeatureEnabled === false) {
    return { text: "E-Voting tidak aktif", tone: "muted" };
  }
  if (hasValidCloseTime) {
    return { text: `E-Voting ditutup ${closeLabel}`, tone: "open" };
  }
  if (event?.votingEnabled === true) {
    return { text: "E-Voting dibuka · jadwal penutupan belum diatur", tone: "open" };
  }
  return { text: "Jadwal penutupan E-Voting belum diatur", tone: "muted" };
}

export default function EventDirectoryCard({
  event,
  index = 0,
  onClick,
  action = "Lihat detail",
  statusLabel,
  disabled = false
}) {
  const state = statusLabel || getDefaultStatus(event);
  const palettes = ["poster-green", "poster-lime", "poster-cream"];
  const tiers = Array.isArray(event?.tiers)
    ? event.tiers.filter((tier) => tier && (tier.system || tier.systemType) !== "GRAND_FINAL")
    : [];
  const votingStatus = getVotingStatus(event);

  return (
    <article className={`event-card event-card-consistent min-w-0 border border-brand-border bg-brand-card text-brand-text shadow-sm transition-transform duration-150 hover:-translate-y-1${disabled ? " is-disabled" : ""}`} style={{ animationDelay: `${index * 50}ms` }}>
      <button type="button" className={`event-poster ${palettes[index % palettes.length]}`} onClick={onClick} disabled={disabled} aria-label={`Buka ${event.name}`}>
        {event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" decoding="async" /> : <><span className="poster-spark">✳</span><img className="poster-monogram" src="/branding/rekap-baris-symbol.png" alt="" decoding="async" /><span className="poster-caption">KOMPETISI<br />BARIS-BERBARIS</span></>}
        <span className={`event-status${state === "Berlangsung" ? " status-live" : ""}`}><i />{state}</span>
      </button>
      <div className="event-card-body">
        <div className="event-meta"><span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span><span><Users size={14} />{event.participants || 0} peserta</span></div>
        <h3>{event.name}</h3><p>{event.institution}{event.location ? ` · ${event.location}` : ""}</p>
        <div className="event-card-dynamic">
          {tiers.length > 0 && (
            <div>
              <span className="home-active-label"><Trophy size={13} /> Tingkatan</span>
              <ul className="home-active-tiers">
                {tiers.slice(0, 2).map((tier, tierIndex) => (
                  <li key={tier.id || `${tier.name || "tingkatan"}-${tierIndex}`}>
                    <span className="tier-name">{tier.name || `Tingkatan ${tierIndex + 1}`}</span>
                    <span className="tier-date"><CalendarDays size={12} />{tier.competitionDate || "Tanggal belum ditentukan"}</span>
                  </li>
                ))}
              </ul>
              {tiers.length > 2 && <span className="event-card-tier-more">+{tiers.length - 2} tingkatan lainnya</span>}
            </div>
          )}
          <div className={`home-active-voting event-card-voting tone-${votingStatus.tone}`}>
            <Clock3 size={13} aria-hidden="true" />
            <span>{votingStatus.text}</span>
          </div>
        </div>
        <div className="event-card-bottom">
          <span className="event-social"><Heart size={14} /> {event.votes || 0} dukungan</span>
          <button className="rounded border border-brand-sky/40 bg-brand-sky px-3 py-2 font-bold text-slate-950 shadow-sm duration-150 hover:bg-brand-sky/90 active:bg-brand-sky/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky" type="button" onClick={onClick} disabled={disabled}>{action} <ArrowRight size={14} /></button>
        </div>
      </div>
    </article>
  );
}
