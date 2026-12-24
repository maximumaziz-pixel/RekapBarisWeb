import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, MapPin, ChevronLeft, ChevronRight, Save } from "lucide-react";
import ScoringModule from "./ScoringModule.jsx";
import EventRowCard from "./EventRowCard.jsx";
import IconButton from "./IconButton.jsx";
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

  if (eventId && selectedEvent) return <section className="scoring-config-fullscreen w-full">
    <header className="scoring-config-fullscreen-header">
      <button className="button button-outline scoring-config-back" type="button" onClick={closeConfiguration}>
        <ArrowLeft size={17} /> Kembali ke daftar event
      </button>
      <div className="scoring-config-fullscreen-heading">
        <h1>{title} • {selectedEvent.name}</h1>
        <p>Langkah {wizardState.step} / {wizardState.total} — {wizardState.title}</p>
      </div>
    </header>
    <div className="scoring-config-fullscreen-content">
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
    </div>
    <footer className="scoring-config-fullscreen-footer">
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
    </footer>
  </section>;

  return <section className={`scoring-config-section scoring-config-dashboard${isRanking ? " ranking-config-dashboard" : ""}`}>
    <header className="event-management-heading">
      <div><span className="eyebrow">PENGATURAN PER EVENT</span><h2>{title}</h2><p>{isRanking ? "Pilih event untuk mengatur penyusunan peringkat dan kejuaraan." : "Pilih event untuk membuka pengaturan penilaian."}</p></div>
    </header>
    {activeEvents.length ? <div className="event-row-list">
      {activeEvents.map((event) => {
        const configured = savedEventIds.has(event.id) || (isRanking
          ? Boolean(event.scoringConfiguration?.settings?.rankingAwards?.categories?.length
            || (Array.isArray(event.scoringConfiguration?.tiers) && event.scoringConfiguration.tiers.some((tier) => tier.configuration?.settings?.rankingAwards?.categories?.length))
            || event.scoringFormatData?.settings?.rankingAwards?.categories?.length)
          : Boolean(event.scoringFormatId || event.scoringConfiguration?.categories?.length || event.scoringFormatData));
        return <EventRowCard
          key={event.id}
          status={configured ? "Sudah diatur" : "Belum diatur"}
          statusTone={configured ? "active" : "upcoming"}
          category={event.category || event.institution || "Event"}
          title={event.name}
          metadata={[
            <><CalendarDays size={14} />{formatEventCompetitionDates(event)}</>,
            <><MapPin size={14} />{event.location || event.institution || "Lokasi belum ditentukan"}</>,
          ]}
          metrics={[{ label: "regu terdaftar", value: event._count?.registrations ?? 0 }]}
          actions={<div className="ui-card-actions">
            <IconButton
              icon={ArrowRight}
              variant="view"
              label={isRanking
                ? configured ? "Edit konfigurasi peringkat" : "Atur konfigurasi peringkat"
                : configured ? "Edit konfigurasi penilaian" : "Atur penilaian"}
              onClick={() => setEventId(event.id)}
            />
          </div>}
        />;
      })}
    </div> : <div className="event-empty-state"><CalendarDays size={22} /><p>Belum ada event aktif yang dapat dikonfigurasi.</p></div>}
  </section>;
}
