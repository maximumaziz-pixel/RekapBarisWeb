import { useEffect, useRef, useState } from "react";
import { CalendarDays, CheckCircle2, MapPin, SlidersHorizontal, Users, ChevronLeft, ChevronRight, Save } from "lucide-react";
import ScoringModule from "./ScoringModule.jsx";
import DashboardConfigModal from "./DashboardConfigModal.jsx";
import { formatEventCompetitionDates } from "../utils/eventDates.js";

export default function ScoringConfigSection({ events = [], saveActionRef, onSaveActionReady, initialCard = "", onReturnDashboard, variant = "scoring" }) {
  const isRanking = variant === "ranking";
  const activeEvents = events.filter((event) => event.status === "APPROVED");
  const [eventId, setEventId] = useState("");
  const selectedEvent = activeEvents.find((event) => event.id === eventId);
  const [savedEventIds, setSavedEventIds] = useState(() => new Set());
  const [wizardState, setWizardState] = useState({ step: 1, total: 10, title: "" });
  const wizardActionsRef = useRef(null);

  useEffect(() => {
    if (!activeEvents.some((event) => event.id === eventId)) setEventId("");
  }, [activeEvents, eventId]);

  const closeConfiguration = () => {
    setEventId("");
  };
  const title = isRanking ? "Konfigurasi Peringkat" : "Konfigurasi Nilai";

  if (eventId && selectedEvent) return <>
    <DashboardConfigModal
      title={`${title} • ${selectedEvent.name}`}
      description="Perubahan pada setiap langkah disimpan ke event sebelum melanjutkan."
      icon={SlidersHorizontal}
      tone="blue"
      size="extra-large"
      compactHeader={!isRanking}
      onClose={closeConfiguration}
      headerContent={<div className="scoring-modal-step-indicator"><span>Langkah {wizardState.step} / {wizardState.total}</span><strong>— {wizardState.title}</strong></div>}
      footer={<>
        <button className="button button-outline" type="button" disabled={!wizardActionsRef.current || wizardState.step <= 1} onClick={() => wizardActionsRef.current?.previous?.()}>
          <ChevronLeft size={16} /> Sebelumnya
        </button>
        <button className="button button-primary" type="button" disabled={!wizardActionsRef.current} onClick={async () => {
          const actions = wizardActionsRef.current;
          if (!actions) return;
          if (actions.isLast) {
            if (await actions.save()) closeConfiguration();
            return;
          }
          await actions.advance();
        }}>
          {wizardState.step >= wizardState.total ? <><Save size={16} /> Selesai</> : <><Save size={16} /> Simpan &amp; Lanjut</>}
          {wizardState.step < wizardState.total && <ChevronRight size={16} />}
        </button>
      </>}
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
        wizardActionsRef={wizardActionsRef}
        onWizardStateChange={setWizardState}
        onConfigurationSaved={(savedEventId) => setSavedEventIds((current) => new Set([...current, savedEventId]))}
        onReturnDashboard={() => {
          closeConfiguration();
          onReturnDashboard?.();
        }}
      />
    </DashboardConfigModal>
  </>;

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
            {event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" decoding="async" /> : <CalendarDays size={25} aria-hidden="true" />}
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
  </section>;
}
