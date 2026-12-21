import { ArrowRight, CalendarDays, Vote, TicketCheck, Clock3, Trophy } from "lucide-react";
import { formatWibDateTime } from "../utils/eventDates.js";
import ActionButton from "./ActionButton.jsx";

function tierDateLabel(tier) {
  return tier?.competitionDate || "Belum ditentukan";
}

function votingStatus(event) {
  if (!event?.votingClosedAt && !event?.votingClosed) {
    return { text: "Jadwal penutupan belum diatur", tone: "muted" };
  }
  const label = formatWibDateTime(event.votingClosedAt);
  if (event.votingClosed) return { text: label ? `E-Voting ditutup · ${label}` : "E-Voting telah ditutup", tone: "closed" };
  return { text: label ? `E-Voting ditutup ${label}` : "E-Voting dibuka", tone: "open" };
}

export default function HomeEventsSection({ events = [], loading, onSelect, onRegister, onOpenVoting, onOpenTicketing, onBrowse }) {
  return (
    <section className="section-wrap mx-auto !py-8 md:!py-12 lg:!py-16 home-active home-anchor-section" id="event" aria-labelledby="home-active-title">
      <div className="section-heading">
        <span className="eyebrow">EVENT AKTIF</span>
        <h2 id="home-active-title" className="text-xl font-bold md:text-2xl lg:text-3xl">Ikuti kompetisi yang sedang berjalan</h2>
        <p className="line-clamp-2">Setiap event menampilkan tingkatan lomba, tanggal perlombaan, jadwal penutupan E-Voting, dan akses langsung ke pendaftaran, voting, serta tiket.</p>
      </div>
      {loading ? (
        <div className="home-active-grid">{Array.from({ length: 3 }, (_, index) => <div className="home-active-card hud-card !p-4 md:!p-5 lg:!p-6" key={index} aria-hidden="true" />)}</div>
      ) : events.length ? (
        <div className="home-active-grid">
          {events.slice(0, 6).map((event) => {
            const status = votingStatus(event);
            const tiers = Array.isArray(event.tiers) ? event.tiers.filter((tier) => tier.system !== "GRAND_FINAL") : [];
            return (
              <article className="home-active-card hud-card !p-4 md:!p-5 lg:!p-6" key={event.id}>
                <header className="home-active-head">
                  <span className="home-active-state">{event.status === "COMPLETED" ? "Selesai" : "Aktif"}</span>
                  <h3>{event.name}</h3>
                  {event.institution && <p className="home-active-inst">{event.institution}</p>}
                </header>
                <div className="home-active-body">
                  <div className="home-active-block">
                    <span className="home-active-label"><Trophy size={14} /> Tingkatan &amp; tanggal</span>
                    {tiers.length ? (
                      <ul className="home-active-tiers">
                        {tiers.map((tier) => (
                          <li key={tier.id}>
                            <span className="tier-name">{tier.name}</span>
                            <span className="tier-date"><CalendarDays size={13} />{tierDateLabel(tier)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="home-active-empty">Tingkatan belum dipublikasikan.</p>}
                  </div>
                  <div className={`home-active-voting tone-${status.tone}`}>
                    <Clock3 size={14} />
                    <span>{status.text}</span>
                  </div>
                </div>
                <footer className="home-active-actions">
                  <ActionButton size="sm" type="button" onClick={() => onRegister(event)}>Pendaftaran <ArrowRight size={14} /></ActionButton>
                  <ActionButton variant="secondary" size="sm" type="button" onClick={() => (onOpenVoting ? onOpenVoting(event) : onSelect(event))} disabled={!event.votingEnabled && !event.votingClosed}><Vote size={14} /> E-Voting</ActionButton>
                  <ActionButton variant="accent" size="sm" type="button" onClick={() => (onOpenTicketing ? onOpenTicketing(event) : onSelect(event))}><TicketCheck size={14} /> E-Tiketing</ActionButton>
                </footer>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="home-active-empty-wrap"><CalendarDays size={26} /><h3>Belum ada event dipublikasikan</h3><p>Event akan tampil di sini setelah disetujui dan dipublikasikan.</p></div>
      )}
      {events.length > 6 && <div className="home-active-more"><ActionButton variant="secondary" type="button" onClick={onBrowse}>Lihat semua event <ArrowRight size={15} /></ActionButton></div>}
      {events.length > 0 && events.length <= 6 && <div className="home-active-more"><ActionButton variant="secondary" type="button" onClick={onBrowse}>Jelajahi semua event <ArrowRight size={15} /></ActionButton></div>}
    </section>
  );
}
