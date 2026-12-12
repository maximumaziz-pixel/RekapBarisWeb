import { ArrowRight, CalendarDays, Heart, Users } from "lucide-react";
import { formatEventCompetitionDates } from "../utils/eventDates.js";

function getDefaultStatus(event) {
  if (event.isCompleted || event.status === "COMPLETED") return "Selesai";
  const now = Date.now();
  if (event.endsAt && new Date(event.endsAt).getTime() < now) return "Selesai";
  if (event.startsAt && new Date(event.startsAt).getTime() <= now) return "Berlangsung";
  return "Tersedia";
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
  return (
    <article className={`event-card event-card-consistent min-w-0 border border-brand-border bg-brand-card text-brand-text shadow-sm transition-transform duration-150 hover:-translate-y-1${disabled ? " is-disabled" : ""}`} style={{ animationDelay: `${index * 50}ms` }}>
      <button type="button" className={`event-poster ${palettes[index % palettes.length]}`} onClick={onClick} disabled={disabled} aria-label={`Buka ${event.name}`}>
        {event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" decoding="async" /> : <><span className="poster-spark">✳</span><span className="poster-monogram">RB</span><span className="poster-caption">KOMPETISI<br />BARIS-BERBARIS</span></>}
        <span className={`event-status${state === "Berlangsung" ? " status-live" : ""}`}><i />{state}</span>
      </button>
      <div className="event-card-body">
        <div className="event-meta"><span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span><span><Users size={14} />{event.participants || 0} peserta</span></div>
        <h3>{event.name}</h3><p>{event.institution}{event.location ? ` · ${event.location}` : ""}</p>
        <div className="event-card-bottom">
          <span className="event-social"><Heart size={14} /> {event.votes || 0} dukungan</span>
          <button className="rounded border border-brand-sky/40 bg-brand-sky px-3 py-2 font-bold text-slate-950 shadow-sm duration-150 hover:bg-brand-sky/90 active:bg-brand-sky/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky" type="button" onClick={onClick} disabled={disabled}>{action} <ArrowRight size={14} /></button>
        </div>
      </div>
    </article>
  );
}
