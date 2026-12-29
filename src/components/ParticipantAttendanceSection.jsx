import { useRef, useState } from "react";
import { ArrowLeft, CalendarDays, Check, CheckCheck, LoaderCircle, MapPin, RotateCcw, Users, X } from "lucide-react";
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

function PersonnelPhoto({ person }) {
  const [failed, setFailed] = useState(false);
  if (!person.photoUrl || failed) {
    return <span className="participant-attendance-person-photo is-fallback" aria-hidden="true">
      {(person.name || "P").trim().slice(0, 1).toLocaleUpperCase("id-ID")}
    </span>;
  }
  return <img
    className="participant-attendance-person-photo"
    src={person.photoUrl}
    alt=""
    loading="lazy"
    decoding="async"
    onError={() => setFailed(true)}
  />;
}

export default function ParticipantAttendanceSection({ events = [] }) {
  const [eventId, setEventId] = useState("");
  const [tiers, setTiers] = useState([]);
  const [tierId, setTierId] = useState("");
  const [list, setList] = useState(null);
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);
  const [loadingTiers, setLoadingTiers] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const listRequest = useRef(0);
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
    setDetail(null);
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

  const openDetail = async (registrationId) => {
    setLoadingDetail(true);
    setError("");
    try {
      const result = await requestAttendance(
        `/admin/events/${encodeURIComponent(eventId)}/attendance/${encodeURIComponent(registrationId)}`
      );
      setDetail(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoadingDetail(false);
    }
  };

  const updateAttendance = async (attended) => {
    if (!detail || saving) return;
    if (!attended && !window.confirm(`Batalkan absensi ${detail.registration.teamName}?`)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await requestAttendance(
        `/admin/events/${encodeURIComponent(eventId)}/attendance/${encodeURIComponent(detail.registration.id)}`,
        { method: "PATCH", body: JSON.stringify({ attended }) }
      );
      const [updatedDetail] = await Promise.all([
        requestAttendance(`/admin/events/${encodeURIComponent(eventId)}/attendance/${encodeURIComponent(detail.registration.id)}`),
        loadList(page)
      ]);
      setDetail(updatedDetail);
      setNotice(attended ? `${updatedDetail.registration.teamName} telah diabsen.` : "Status absensi dibatalkan.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const personnel = detail?.personnel || [];
  const teamPersonnel = personnel.filter((person) => !["PELATIH", "MANAJER"].includes(person.position));
  const coachesAndManagers = personnel.filter((person) => ["PELATIH", "MANAJER"].includes(person.position));
  const renderPersonnel = (members) => members.length
    ? <div className="participant-attendance-roster-grid grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {members.map((person) => <article className="participant-attendance-person" key={person.id}>
        <PersonnelPhoto person={person} />
        <strong>{person.name}</strong>
        <small>{person.position === "KOMANDAN" ? "Danton" : person.position}</small>
      </article>)}
    </div>
    : <p className="participant-attendance-empty">Belum ada data personil.</p>;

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
              <button type="button" onClick={() => openDetail(participant.registrationId)} disabled={loadingDetail}>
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

    {loadingDetail && <div className="participant-attendance-loading" role="status"><LoaderCircle size={17} /> Membuka data personil...</div>}
    {detail && <div className="participant-attendance-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) setDetail(null);
    }}>
      <section className="participant-attendance-modal" role="dialog" aria-modal="true" aria-labelledby="attendance-detail-title">
        <header>
          <div><span className="eyebrow">DAFTAR PERSONIL</span><h2 id="attendance-detail-title">{detail.registration.teamName}</h2><p>No. Tampil {detail.registration.displayNumber ?? "—"} · {selectedTier?.name}</p></div>
          <button className="modal-close-button" type="button" aria-label="Tutup detail absensi" onClick={() => setDetail(null)} disabled={saving}><X size={20} /></button>
        </header>
        <div className="participant-attendance-modal-content">
          <section><h3>Personil Pasukan</h3>{renderPersonnel(teamPersonnel)}</section>
          <section><h3>Pelatih &amp; Manajer</h3>{renderPersonnel(coachesAndManagers)}</section>
        </div>
        <footer>
          {detail.registration.attended
            ? <><span className="participant-attendance-modal-status"><CheckCheck size={17} />Sudah Diabsen</span>
              <button className="is-cancel" type="button" disabled={saving} onClick={() => updateAttendance(false)}><RotateCcw size={16} />Batalkan Absensi</button></>
            : <button className="is-primary" type="button" disabled={saving} onClick={() => updateAttendance(true)}>
              {saving ? <LoaderCircle size={17} className="animate-spin" /> : <CheckCheck size={17} />}
              {saving ? "Menyimpan..." : "Tandai Telah Diabsen"}
            </button>}
        </footer>
      </section>
    </div>}
  </section>;
}
