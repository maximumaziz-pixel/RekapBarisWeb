import { useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, CreditCard, MapPin, Ticket, Trophy, Users, Vote } from "lucide-react";
import { formatSchoolTeamName } from "../utils/ranking-awards.js";
import { formatEventCompetitionDates } from "../utils/eventDates.js";
import EventRowCard from "./EventRowCard.jsx";

function money(value) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value || 0);
}

function eventAvailability(event) {
  if (event.status === "COMPLETED") return "Selesai";
  const start = event.startsAt ? new Date(event.startsAt).getTime() : null;
  const end = event.endsAt ? new Date(event.endsAt).getTime() : start;
  const now = Date.now();
  if (start && start <= now && end >= now) return "Berlangsung";
  if (end && end < now) return "Selesai";
  return "Tersedia";
}

export default function EventSummaryDashboard({ events = [], onLoadSummary }) {
  const [selectedId, setSelectedId] = useState("");
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    setLoading(true);
    setError("");
    setSummary(null);
    onLoadSummary(selectedId).then((result) => {
      if (active) setSummary(result);
    }).catch((loadError) => {
      if (active) setError(loadError.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [selectedId, onLoadSummary]);

  const ticketSales = summary?.sales?.ticket || {};
  const votingSales = summary?.sales?.vote || {};
  const rankings = summary?.rankings?.find((ranking) => ranking.id === "overall")?.participants || [];

  if (!selectedId) return (
    <section className="event-summary-section">
      <header className="event-management-heading"><div><span className="eyebrow">RINGKASAN TERINTEGRASI</span><h2>Ringkasan Per Event</h2><p>Pilih event untuk melihat data peserta, hasil penilaian, tiket, dan e-voting dalam satu dashboard.</p></div></header>
      {events.length ? <div className="event-row-list">{events.map((event) => {
        const availability = eventAvailability(event);
        return <EventRowCard
          key={event.id}
          status={availability}
          statusTone={availability === "Selesai" ? "completed" : availability === "Berlangsung" ? "active" : "upcoming"}
          category={event.category || "Event"}
          title={event.name}
          metadata={[
            <><CalendarDays size={14} />{formatEventCompetitionDates(event)}</>,
            <><MapPin size={14} />{event.location || event.institution || "Lokasi belum ditentukan"}</>,
          ]}
          metrics={[{ label: "tim terdaftar", value: event._count?.registrations ?? 0 }]}
          actions={<button className="button button-primary event-row-cta" type="button" onClick={() => setSelectedId(event.id)}>Lihat ringkasan</button>}
        />;
      })}</div> : <div className="event-empty-state"><CalendarDays size={22} /><p>Belum ada event untuk diringkas.</p></div>}
    </section>
  );

  return (
    <section className="event-summary-section">
      <button className="text-link event-summary-back" type="button" onClick={() => { setSelectedId(""); setSummary(null); setError(""); }}><ArrowLeft size={15} /> Kembali ke semua event</button>
      {loading ? <div className="event-summary-loading"><span className="loader-orbit" /><span>Memuat ringkasan event...</span></div>
        : error ? <div className="form-alert form-alert-error" role="alert">{error}</div>
          : summary && <>
            <header className="event-summary-hero">
              {summary.event.posterUrl && <img src={summary.event.posterUrl} alt={`Poster ${summary.event.name}`} decoding="async" loading="lazy" />}
              <div><span className="eyebrow">DASHBOARD KHUSUS EVENT</span><h2>{summary.event.name}</h2><p>{summary.event.category || "Kategori belum ditentukan"} · {summary.event.institution}</p><small><MapPin size={14} />{summary.event.location || "Lokasi belum ditentukan"} <span>·</span> <CalendarDays size={14} />{eventAvailability(summary.event)}</small></div>
            </header>

            <div className="event-summary-metrics">
              <article className="event-summary-metric"><span><Users size={17} /> Peserta</span><strong>{summary.participants.length}</strong><small>{summary.participants.filter((participant) => participant.status === "APPROVED").length} disetujui · {summary.participants.filter((participant) => participant.status === "PENDING").length} menunggu</small></article>
              <article className="event-summary-metric"><span><Ticket size={17} /> Tiket terjual</span><strong>{ticketSales.quantity || 0}</strong><small>{ticketSales.settledTransactions || 0} transaksi lunas · {money(ticketSales.revenue)}</small></article>
              <article className="event-summary-metric"><span><Vote size={17} /> Vote terjual</span><strong>{votingSales.quantity || 0}</strong><small>{votingSales.settledTransactions || 0} transaksi lunas · {money(votingSales.revenue)}</small></article>
              <article className="event-summary-metric"><span><CreditCard size={17} /> Total pendapatan</span><strong>{money((ticketSales.revenue || 0) + (votingSales.revenue || 0))}</strong><small>Tiket dan voting berstatus lunas</small></article>
            </div>

            <div className="event-summary-panels">
              <article className="dashboard-panel event-summary-participants"><div className="panel-heading"><div><span className="eyebrow">PENDAFTARAN EVENT</span><h3>Peserta & nilai</h3></div><Users size={18} /></div>
                {summary.participants.length ? <div className="event-summary-table-wrap"><table className="event-summary-table"><thead><tr><th>NAMA SEKOLAH/TIM</th><th>Status</th><th>Nilai akhir</th><th>Peringkat</th></tr></thead><tbody>{summary.participants.map((participant) => <tr key={participant.id}><td><strong>{formatSchoolTeamName(participant) || "—"}</strong></td><td><span className={`state-badge state-${participant.status.toLowerCase()}`}>{participant.status}</span></td><td>{participant.totalScore === null ? "Belum dinilai" : participant.totalScore}</td><td>{participant.rank ? `#${participant.rank}` : "—"}</td></tr>)}</tbody></table></div> : <p className="empty-inline">Belum ada pendaftaran untuk event ini.</p>}
              </article>

              <article className="dashboard-panel event-summary-ranking"><div className="panel-heading"><div><span className="eyebrow">REKAP PENILAIAN</span><h3>Klasemen keseluruhan</h3></div><Trophy size={18} /></div>
                {rankings.length ? <ol>{rankings.slice(0, 10).map((participant) => <li key={participant.registrationId}><span>{participant.rank ? `#${participant.rank}` : "—"}</span><strong>{participant.teamName || participant.participantName}</strong><b>{participant.complete ? participant.total : "—"}</b></li>)}</ol> : <p className="empty-inline">Belum ada hasil penilaian yang dapat dirangkum.</p>}
              </article>
            </div>
          </>}
    </section>
  );
}
