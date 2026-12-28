import { ArrowRight } from "lucide-react";

export default function EventDirectoryCard({
  event,
  index = 0,
  onClick,
  action = "Lihat detail",
  disabled = false,
  showDetails = false
}) {
  return (
    <article className={`event-directory-poster-card${disabled ? " is-disabled" : ""}`} style={{ animationDelay: `${index * 50}ms` }}>
      <div className={`event-directory-poster${event.posterUrl ? "" : " is-placeholder"}`}>
        {event.posterUrl
          ? <img src={event.posterUrl} alt={`Poster ${event.name}`} loading="lazy" decoding="async" />
          : <div className="public-event-poster-fallback" aria-hidden="true"><img src="/branding/rekap-baris-symbol.png" alt="" /><span>REKAP BARIS<br />KOMPETISI BARIS-BERBARIS</span></div>}
      </div>
      {showDetails && <div className="event-directory-poster-details">
        <strong>{event.name}</strong>
        <span>{event.institution || "Penyelenggara"}{event.location ? ` · ${event.location}` : ""}</span>
      </div>}
      <button className="event-directory-poster-action" type="button" onClick={onClick} disabled={disabled}>
        {action}<ArrowRight size={15} aria-hidden="true" />
      </button>
    </article>
  );
}
