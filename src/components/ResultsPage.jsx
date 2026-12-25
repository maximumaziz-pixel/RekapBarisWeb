import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, ArrowLeft, CalendarDays, Download, MapPin, Trophy, Users } from "lucide-react";
import { formatSchoolTeamName, rankingIdForAwardScoreType } from "../utils/ranking-awards.js";
import LeaderboardCards from "./LeaderboardCards.jsx";
import { formatEventCompetitionDates } from "../utils/eventDates.js";
import { startVisiblePolling } from "../utils/visible-polling.js";
import ThemeSwitcher from "../../components/ThemeSwitcher";

async function request(path) {
  const response = await fetch(`/api${path}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error || `Permintaan gagal (${response.status}).`);
  return data;
}

function readResultRoute() {
  const params = new URLSearchParams(window.location.search);
  return {
    eventId: params.get("eventId") || "",
    tierId: params.get("tierId") || "",
    mode: ["leaderboard", "announcement"].includes(params.get("mode")) ? params.get("mode") : ""
  };
}

export default function ResultsPage({ onHome, id }) {
  const [events, setEvents] = useState([]);
  const [route, setRoute] = useState(readResultRoute);
  const [result, setResult] = useState(null);
  const [activeRankingId, setActiveRankingId] = useState("");
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [error, setError] = useState("");
  const selectedEvent = events.find((event) => event.id === route.eventId);
  const selectedTier = selectedEvent?.tiers?.find((tier) => tier.id === route.tierId);
  const leaderboardRankings = (result?.rankings || [])
    .filter((ranking) => Boolean(ranking.formulaType));
  const activeRanking = leaderboardRankings.find((ranking) => ranking.id === activeRankingId)
    || leaderboardRankings[0];
  const stage = route.mode ? "result" : route.tierId ? "choices" : route.eventId ? "tiers" : "events";
  const isAnnouncement = route.mode === "announcement";
  const isPublished = isAnnouncement
    ? result?.publication?.announcementPublished === true
    : result?.publication?.leaderboardPublic === true;

  const navigate = (nextRoute, { replace = false } = {}) => {
    const params = new URLSearchParams();
    if (nextRoute.eventId) params.set("eventId", nextRoute.eventId);
    if (nextRoute.tierId) params.set("tierId", nextRoute.tierId);
    if (nextRoute.mode) params.set("mode", nextRoute.mode);
    const query = params.toString();
    window.history[replace ? "replaceState" : "pushState"]({}, "", `/results${query ? `?${query}` : ""}`);
    setRoute(nextRoute);
    setResult(null);
    setActiveRankingId("");
    setError("");
  };

  useEffect(() => {
    const onPopState = () => {
      setRoute(readResultRoute());
      setResult(null);
      setActiveRankingId("");
      setError("");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    request("/results")
      .then(({ events: availableEvents }) => {
        if (active) setEvents(availableEvents || []);
      })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoadingEvents(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!route.eventId || !route.tierId || !route.mode) {
      setResult(null);
      setLoadingResults(false);
      return undefined;
    }

    let active = true;
    let inFlight = false;
    const loadResult = async () => {
      if (inFlight) return;
      inFlight = true;
      const query = new URLSearchParams({
        eventId: route.eventId,
        tierId: route.tierId,
        mode: route.mode
      });
      setLoadingResults(true);
      try {
        const data = await request(`/results?${query}`);
        if (!active) return;
        setResult(data);
        setUpdatedAt(new Date());
        setError("");
      } catch (loadError) {
        if (!active) return;
        setResult(null);
        setError(loadError.message);
      } finally {
        inFlight = false;
        if (active) setLoadingResults(false);
      }
    };
    loadResult();
    const stopPolling = route.mode === "leaderboard"
      ? startVisiblePolling({ documentRef: document, windowRef: window, intervalMs: 15000, task: loadResult })
      : null;
    return () => {
      active = false;
      stopPolling?.();
    };
  }, [route.eventId, route.tierId, route.mode]);

  const backToChoices = () => navigate({ eventId: route.eventId, tierId: route.tierId });
  const goToEvents = () => navigate({});
  const announcementRows = (result?.announcementPlacements || []).map((placement, index) => {
    const manual = placement.manual || {};
    const rankingId = rankingIdForAwardScoreType(placement.scoreType);
    const participant = placement.scoreType === "manual" || placement.rankOrder === "manual"
      ? null
      : result.rankings?.find((ranking) => ranking.id === rankingId)
        ?.participants?.find((item) => Number(item.rank) === Number(placement.rankOrder));
    const schoolTeam = formatSchoolTeamName({
      ...(participant || {}),
      ...(manual.schoolName ? { teamName: manual.schoolName, participantName: "" } : {})
    });
    return {
      key: placement.id,
      rowNumber: index + 1,
      number: manual.displayNumber || participant?.number || placement.rankOrder || "—",
      schoolTeam,
      total: manual.totalScore || participant?.total || "—",
      placementName: placement.placementName
    };
  });

  return <section id={id} className={`results-page section-wrap public-results-page${id ? " home-anchor-section home-scroll-reveal" : ""}`}>
    {!id && <div className="public-home-navigation results-home-navigation">
      <Link className="public-home-return" href="/" aria-label="Kembali ke Home"><ArrowLeft size={17} /><span className="public-home-return-label">Kembali ke Home</span></Link>
      <ThemeSwitcher compact className="hud-theme-switcher--nav" />
    </div>}
    <header className="results-heading">
      <span className="eyebrow"><Award size={15} /> HASIL PERLOMBAAN</span>
      <h1>{stage === "events" ? "Result" : stage === "tiers" ? "Pilih Tingkatan" : stage === "choices" ? "Pilihan Hasil" : isAnnouncement ? "Pengumuman Perlombaan" : "Leaderboard (Live Score)"}</h1>
      <p>{stage === "events" ? "Pilih event untuk melihat tingkatan dan hasil perlombaannya." : selectedEvent?.name || "Hasil perlombaan"}</p>
    </header>
    <nav className="results-breadcrumb" aria-label="Lokasi halaman">
      {id && <><button type="button" onClick={onHome}>Home</button><span>›</span></>}
      <button type="button" onClick={goToEvents}>Result</button>
      {selectedEvent && <><span>›</span><button type="button" onClick={() => navigate({ eventId: route.eventId })}>{selectedEvent.name}</button></>}
      {selectedTier && <><span>›</span><span>{selectedTier.name}</span></>}
    </nav>
    {error && <p className="results-message results-error" role="alert">{error}</p>}

    {stage === "events" && (loadingEvents
      ? <div className="results-message">Memuat event...</div>
      : !events.length
        ? <div className="results-empty"><Trophy size={30} /><h2>Belum ada hasil kejuaraan</h2><p>Hasil akan ditampilkan setelah event tersedia.</p></div>
        : <div className="results-event-grid">{events.map((event) => <article className="results-event-card event-card-consistent hud-card" key={event.id}>
          <button className="results-event-select" type="button" onClick={() => navigate({ eventId: event.id })}>
            <span className="results-event-poster">
              {event.posterUrl ? <img src={event.posterUrl} alt={`Poster ${event.name}`} loading="lazy" decoding="async" /> : <Trophy size={32} aria-hidden="true" />}
              <span className="results-event-status">{event.status === "COMPLETED" ? "SELESAI" : "HASIL EVENT"}</span>
            </span>
            <span className="results-event-summary">
              <strong>{event.name}</strong>
              <span>{[event.category, event.institution].filter(Boolean).join(" · ") || "Penyelenggara belum tersedia"}</span>
              <span className="results-event-meta">
                <span><CalendarDays size={14} />{formatEventCompetitionDates(event)}</span>
                {event.location && <span><MapPin size={14} />{event.location}</span>}
                <span><Users size={14} />{event.participantCount || 0} regu</span>
              </span>
            </span>
          </button>
        </article>)}</div>)}

    {stage === "tiers" && <section className="results-stage-panel hud-card">
      <button className="button button-outline button-small" type="button" onClick={goToEvents}><ArrowLeft size={14} /> Kembali ke event</button>
      <h2>Pilih tingkatan perlombaan</h2>
      {!selectedEvent?.tiers?.length
        ? <p className="results-message">Event ini belum memiliki tingkatan.</p>
        : <div className="results-tier-grid">{selectedEvent.tiers.map((tier) => <button className="results-tier-card hud-card" type="button" key={tier.id}
          onClick={() => navigate({ eventId: route.eventId, tierId: tier.id })}>
          <Trophy size={20} /><strong>{tier.name}{tier.system === "GRAND_FINAL" ? " · Grand Final" : ""}</strong><span>Pilih tingkatan</span>
        </button>)}</div>}
    </section>}

    {stage === "choices" && selectedTier && <section className="results-stage-panel hud-card">
      <button className="button button-outline button-small" type="button" onClick={() => navigate({ eventId: route.eventId })}><ArrowLeft size={14} /> Kembali ke tingkatan</button>
      <h2>Pilih hasil yang ingin dilihat</h2>
      <div className="results-choice-grid">
        <article className="results-choice-card hud-card">
          <Trophy size={24} /><h3>Leaderboard (Live Score)</h3>
          <p>{selectedTier.leaderboardPublic === true ? "Leaderboard dapat dilihat publik." : "Data belum dipublikasikan oleh admin."}</p>
          <button className="button button-primary" type="button" disabled={selectedTier.leaderboardPublic !== true}
            onClick={() => navigate({ eventId: route.eventId, tierId: route.tierId, mode: "leaderboard" })}>Buka Leaderboard</button>
        </article>
        <article className="results-choice-card hud-card">
          <Download size={24} /><h3>Pengumuman Perlombaan</h3>
          <p>{selectedTier.announcementPublished === true ? "Hasil resmi sudah diumumkan." : "Data belum dipublikasikan oleh admin."}</p>
          <button className="button button-primary" type="button" disabled={selectedTier.announcementPublished !== true}
            onClick={() => navigate({ eventId: route.eventId, tierId: route.tierId, mode: "announcement" })}>Unduh Hasil</button>
        </article>
      </div>
    </section>}

    {stage === "result" && <section className="results-stage-panel hud-card">
      <div className="results-result-actions">
        <button className="button button-outline button-small" type="button" onClick={backToChoices}><ArrowLeft size={14} /> Kembali ke pilihan</button>
        {isAnnouncement && <button className="button button-primary" type="button" disabled={!isPublished || loadingResults} onClick={() => window.print()}>
          <Download size={15} /> Unduh Hasil PDF
        </button>}
      </div>
      {!isPublished
        ? <div className="results-not-published" role="status">Data belum dipublikasikan oleh admin. Akses hasil ini belum tersedia.</div>
        : loadingResults && !result
          ? <div className="results-message">Memuat hasil kejuaraan...</div>
          : isAnnouncement
            ? announcementRows.length
              ? <div className="public-result-print-area">
                <div className="public-result-heading"><span>PENGUMUMAN PERLOMBAAN</span><h2>{selectedEvent?.name}</h2><p>{selectedTier?.name}</p></div>
                <div className="results-table-scroll hud-card"><table className="public-announcement-table">
                  <thead><tr><th className="announcement-no-heading">No.</th><th className="announcement-display-number-heading">No. Tampil</th><th>NAMA SEKOLAH/TIM</th><th>Total</th><th className="championship-number-heading">NOMOR<br />KEJUARAAN</th></tr></thead>
                  <tbody>{announcementRows.map((row) => <tr key={row.key}><td className="announcement-no-cell">{row.rowNumber}</td><td className="announcement-display-number-cell">{row.number}</td><td>{row.schoolTeam || "—"}</td><td>{row.total}</td><td>{row.placementName}</td></tr>)}</tbody>
                </table></div>
              </div>
              : <div className="results-empty"><Trophy size={25} /><h2>Pengumuman belum tersedia</h2><p>Belum ada susunan hasil yang dapat diumumkan untuk tingkatan ini.</p></div>
            : !leaderboardRankings.length
              ? <div className="results-empty"><Trophy size={25} /><h2>Leaderboard formula belum tersedia</h2><p>Pengaturan penjumlahan nilai belum dikonfigurasi atau belum ada hasil peserta untuk event dan tingkatan ini.</p></div>
              : <div className="public-result-print-area">
                <div className="public-result-heading"><span>LEADERBOARD LIVE SCORE</span><h2>{selectedEvent?.name}</h2><p>{selectedTier?.name}</p></div>
                <p className="results-live-status">Pembaruan otomatis setiap 15 detik{updatedAt ? ` · Terakhir diperbarui ${updatedAt.toLocaleTimeString("id-ID")}` : ""}</p>
              <nav className="results-leaderboard-tabs" aria-label="Filter kategori leaderboard">
                {leaderboardRankings.map((ranking) => <button
                  type="button"
                  key={ranking.id}
                  className={activeRanking?.id === ranking.id ? "is-active" : ""}
                  aria-pressed={activeRanking?.id === ranking.id}
                  onClick={() => setActiveRankingId(ranking.id)}
                >{ranking.name}</button>)}
              </nav>
              <section className="results-ranking-card hud-card">
                <header><span><Trophy size={17} /></span><div><h2>{activeRanking.name}</h2><p>{activeRanking.comparisonLabel ? `Pembanding: ${activeRanking.comparisonLabel}` : "Peringkat berdasarkan hasil penilaian"}</p></div></header>
                <LeaderboardCards items={activeRanking.participants.map((participant) => ({
                  ...participant,
                  score: participant.total
                }))} />
              </section>
            </div>}
    </section>}
  </section>;
}
