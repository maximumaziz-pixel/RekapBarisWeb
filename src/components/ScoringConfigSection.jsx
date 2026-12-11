import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, MapPin, Minimize2, SlidersHorizontal, Trophy, Users } from "lucide-react";
import ScoringModule from "./ScoringModule.jsx";
import DashboardConfigModal from "./DashboardConfigModal.jsx";
import { formatEventCompetitionDates } from "../utils/eventDates.js";

export default function ScoringConfigSection({ events = [], saveActionRef, onSaveActionReady, initialCard = "", onReturnDashboard, variant = "scoring" }) {
  const isRanking = variant === "ranking";
  const activeEvents = events.filter((event) => event.status === "APPROVED");
  const [eventId, setEventId] = useState("");
  const selectedEvent = activeEvents.find((event) => event.id === eventId);
  const [minimized, setMinimized] = useState(false);
  const [savedEventIds, setSavedEventIds] = useState(() => new Set());

  useEffect(() => {
    if (!activeEvents.some((event) => event.id === eventId)) setEventId("");
  }, [activeEvents, eventId]);

  const closeConfiguration = () => {
    setMinimized(false);
    setEventId("");
  };
  const title = isRanking ? "Konfigurasi Peringkat" : "Konfigurasi Nilai";

  return <section className={`scoring-config-section scoring-config-dashboard${isRanking ? " ranking-config-dashboard" : ""}`}>
    <header className="event-management-heading">
      <div><span className="eyebrow">PENGATURAN PER EVENT</span><h2>{title}</h2><p>{isRanking ? "Pilih event untuk mengatur penyusunan peringkat dan kejuaraan." : "Pilih event untuk membuka pengaturan penilaian."}</p></div>
    </header>
    {activeEvents.length ? <div className="scoring-config-event-grid">
      {activeEvents.map((event) => {
        const configured = savedEventIds.has(event.id) || (isRanking
          ? Boolean(event.scoringConfiguration?.settings?.rankingAwards?.categories?.length
            || (Array.isArray(event.scoringConfiguration?.tiers) && event.scoringConfiguration.tiers.some((tier) => tier.configuration?.settings?.rankingAwards?.categories?.length))
            || event.scoringFormatData?.settings?.rankingAwards?.categories?.length)
          : Boolean(event.scoringFormatId || event.scoringConfiguration?.categories?.length || event.scoringFormatData));
        return <article className="scoring-config-event-card event-card-consistent" key={event.id}>
          <div className="scoring-config-event-art">
            {event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" /> : <CalendarDays size={25} aria-hidden="true" />}
          </div>
          <div className="scoring-config-event-copy">
            <span className={`scoring-config-status ${configured ? "is-configured" : ""}`}>
              {configured ? <CheckCircle2 size={13} /> : <SlidersHorizontal size={13} />}
              {configured ? "Sudah diatur" : "Belum diatur"}
            </span>
            <h3>{event.name}</h3>
            <p>{event.category || "Kategori event"} · {event.institution}</p>
            <div className="scoring-config-event-meta">
              <span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span>
              {event.location && <span><MapPin size={14} />{event.location}</span>}
              <span><Users size={14} />{event._count?.registrations ?? 0} regu terdaftar</span>
            </div>
            <button className="button button-outline button-small" type="button" onClick={() => setEventId(event.id)}>
              {isRanking ? configured ? "Edit konfigurasi peringkat" : "Atur konfigurasi peringkatnya" : configured ? "Edit konfigurasi" : "Atur penilaian"}
            </button>
          </div>
        </article>;
      })}
    </div> : <div className="event-empty-state"><CalendarDays size={22} /><p>Belum ada event aktif yang dapat dikonfigurasi.</p></div>}
    {eventId && selectedEvent && <DashboardConfigModal
      title={`${title} ${selectedEvent.name}`}
      description={isRanking
        ? "Atur tingkatan, nama kategori kejuaraan, jenis nilai, urutan peringkat, dan preview."
        : "Atur tingkatan, unsur, bagian, nilai, penalti, perhitungan, tie-break, penugasan juri, dan preview."}
      icon={Trophy}
      tone="gold"
      iconAnimation="bounce"
      onClose={closeConfiguration}
      minimized={minimized}
      onRestore={() => setMinimized(false)}
      headerControls={<button className="icon-button scoring-config-minimize" type="button" aria-label="Minimalkan konfigurasi" onClick={() => setMinimized(true)}><Minimize2 size={17} /></button>}
    >
      <ScoringModule
        key={`${isRanking ? "ranking" : "scoring"}-config-${eventId}-${initialCard}`}
        events={activeEvents}
        mode="configuration"
        initialEventId={eventId}
        initialConfigCard={isRanking ? "ranking" : initialCard}
        saveActionRef={saveActionRef}
        onSaveActionReady={onSaveActionReady}
        onReturnEventList={closeConfiguration}
        onConfigurationSaved={(savedEventId) => setSavedEventIds((current) => new Set([...current, savedEventId]))}
        onReturnDashboard={() => {
          closeConfiguration();
          onReturnDashboard?.();
        }}
      />
    </DashboardConfigModal>}
  </section>;
}
