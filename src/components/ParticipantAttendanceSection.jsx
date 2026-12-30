import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, Check, CheckCheck, LoaderCircle, MapPin, Users } from "lucide-react";
import { formatSchoolTeamName } from "../utils/ranking-awards.js";

async function requestAttendance(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: "include",
    cache: "no-store",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    ...options
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error || `Permintaan gagal (${response.status}).`);
  return data;
}

export default function ParticipantAttendanceSection({ events = [] }) {
  const router = useRouter();
  const [eventId, setEventId] = useState("");
  const [tiers, setTiers] = useState([]);
  const [tierId, setTierId] = useState("");
  const [list, setList] = useState(null);
  const [page, setPage] = useState(1);
  const [loadingTiers, setLoadingTiers] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const listRequest = useRef(0);
  const restoredLocation = useRef(false);
  const selectedEvent = events.find((event) => event.id === eventId);
  const selectedTier = tiers.find((tier) => tier.id === tierId);

  const loadList = async (nextPage = 1, nextTierId = tierId, nextEventId = eventId) => {
    const requestId = ++listRequest.current;
    setPage(nextPage);
    setLoadingList(true);
    setError("");
    try {
      const result = await requestAttendance(
        `/admin/events/${encodeURIComponent(nextEventId)}/attendance?tierId=${encodeURIComponent(nextTierId)}&page=${nextPage}`
      );
      if (requestId === listRequest.current) setList(result);
    } catch (requestError) {
      if (requestId === listRequest.current) setError(requestError.message);
    } finally {
      if (requestId === listRequest.current) setLoadingList(false);
    }
  };

  const chooseEvent = async (nextEventId) => {
    setEventId(nextEventId);
    setTierId("");
    setTiers([]);
    setList(null);
    setNotice("");
    setError("");
    setLoadingTiers(true);
    try {
      const result = await requestAttendance(`/admin/events/${encodeURIComponent(nextEventId)}/attendance`);
      setTiers(Array.isArray(result.tiers) ? result.tiers : []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoadingTiers(false);
    }
  };

  const chooseTier = (nextTierId) => {
    setTierId(nextTierId);
    setList(null);
    setNotice("");
    loadList(1, nextTierId);
  };

  useEffect(() => {
    if (restoredLocation.current || !events.length) return;
    const params = new URLSearchParams(window.location.search);
    const requestedEventId = params.get("eventId");
    const requestedTierId = params.get("tierId");
    const requestedPage = Number(params.get("page"));
    if (!events.some((event) => event.id === requestedEventId)) return;
    restoredLocation.current = true;
    setEventId(requestedEventId);
    if (!requestedTierId) return;

    const restoreAttendanceList = async () => {
      setLoadingTiers(true);
      setError("");
      try {
        const result = await requestAttendance(`/admin/events/${encodeURIComponent(requestedEventId)}/attendance`);
        const availableTiers = Array.isArray(result.tiers) ? result.tiers : [];
        setTiers(availableTiers);
        if (!availableTiers.some((tier) => tier.id === requestedTierId)) return;
        const restoredPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 10000
          ? requestedPage
          : 1;
        setTierId(requestedTierId);
        await loadList(restoredPage, requestedTierId, requestedEventId);
      } catch (requestError) {
        setError(requestError.message);
      } finally {
        setLoadingTiers(false);
      }
    };
    void restoreAttendanceList();
  }, [events]);

  const openDetail = (registrationId) => {
    const query = new URLSearchParams({
      eventId,
      tierId,
      page: String(page),
      menu: "peserta",
      tab: "attendance"
    });
    router.push(`/dashboard/absensi/${encodeURIComponent(registrationId)}?${query.toString()}`);
  };

  return <section className="participant-attendance">
    <header className="participant-attendance-heading">
      <div>
        <span className="eyebrow">ABSENSI EVENT</span>
        <h2>Absensi Peserta</h2>
        <p>Langkah 1 · Pilih Event <span>→</span> Langkah 2 · Pilih Tingkatan <span>→</span> Langkah 3 · Daftar Peserta</p>
      </div>
      {list && <span className="participant-attendance-summary">{list.attendedCount}/{list.total} tim sudah diabsen</span>}
    </header>

    {error && <div className="participant-attendance-alert" role="alert">{error}</div>}
    {notice && <div className="participant-attendance-notice" role="status">{notice}</div>}

    {!eventId && <div className="participant-attendance-event-grid">
      {events.map((event) => <button className="participant-attendance-event" type="button" key={event.id} onClick={() => chooseEvent(event.id)}>
        <span><CalendarDays size={16} /> Langkah 1 · Event</span>
        <strong>{event.name}</strong>
        <small><MapPin size={14} />{event.location || event.institution || "Lokasi belum ditentukan"}</small>
      </button>)}
      {!events.length && <p className="participant-attendance-empty">Belum ada event yang dapat dipilih.</p>}
    </div>}

    {eventId && <div className="participant-attendance-step">
      <button className="participant-attendance-back" type="button" onClick={() => {
        setEventId("");
        setTiers([]);
        setTierId("");
        setList(null);
        setError("");
        const params = new URLSearchParams(window.location.search);
        ["eventId", "tierId", "page"].forEach((key) => params.delete(key));
        const query = params.toString();
        window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
      }}><ArrowLeft size={15} /> Pilih event lain</button>
      <div className="participant-attendance-selected-event">
        <span>EVENT TERPILIH</span><strong>{selectedEvent?.name || "Event"}</strong>
      </div>
      {!tierId && <section>
        <h3>Langkah 2 · Pilih Tingkatan</h3>
        {loadingTiers ? <p className="participant-attendance-loading"><LoaderCircle size={17} /> Memuat tingkatan...</p>
          : <div className="participant-attendance-tier-grid">
            {tiers.map((tier) => <button type="button" key={tier.id} onClick={() => chooseTier(tier.id)}>
              <span>{tier.system === "GRAND_FINAL" ? "Grand Final" : "Tingkatan"}</span><strong>{tier.name}</strong><small>Pilih daftar peserta</small>
            </button>)}
            {!tiers.length && <p className="participant-attendance-empty">Event ini belum memiliki tingkatan.</p>}
          </div>}
      </section>}
    </div>}

    {tierId && selectedTier && <section className="participant-attendance-list-section">
      <div className="participant-attendance-list-heading">
        <div>
          <button className="participant-attendance-back" type="button" onClick={() => { setTierId(""); setList(null); setNotice(""); }}>
            <ArrowLeft size={15} /> Pilih tingkatan lain
          </button>
          <h3>Langkah 3 · Daftar Peserta</h3>
          <p>{selectedEvent?.name} · {selectedTier.name}</p>
        </div>
        {list && <span className="participant-attendance-summary"><CheckCheck size={16} />{list.attendedCount}/{list.total} tim sudah diabsen</span>}
      </div>
      {loadingList && !list ? <p className="participant-attendance-loading"><LoaderCircle size={17} /> Memuat peserta...</p>
        : list?.participants?.length ? <>
          <div className="participant-attendance-cards">
            {list.participants.map((participant) => <article
              className={`participant-attendance-card${participant.attended ? " is-attended" : ""}`}
              key={participant.registrationId}
            >
              <div className="participant-attendance-card-title">
                <span>No. Tampil <strong>{participant.displayNumber ?? "—"}</strong></span>
                {participant.attended && <span className="participant-attendance-tag"><Check size={13} />Sudah Diabsen</span>}
              </div>
              <strong className="participant-attendance-team">{formatSchoolTeamName({ teamName: participant.teamName })}</strong>
              <button type="button" onClick={() => openDetail(participant.registrationId)}>
                {participant.attended ? "Lihat Absensi" : "Absen"}
              </button>
            </article>)}
          </div>
          {(page > 1 || list.hasMore) && <div className="participant-attendance-pagination">
            <span>Halaman {list.page}</span>
            <button type="button" disabled={page <= 1 || loadingList} onClick={() => loadList(page - 1)}>Sebelumnya</button>
            <button type="button" disabled={loadingList} onClick={() => loadList(page + 1)}>Berikutnya</button>
          </div>}
          {loadingList && <p className="participant-attendance-loading"><LoaderCircle size={17} /> Memuat daftar berikutnya...</p>}
        </> : !loadingList ? <p className="participant-attendance-empty">Belum ada peserta pada tingkatan ini.</p> : null}
    </section>}

  </section>;
}
