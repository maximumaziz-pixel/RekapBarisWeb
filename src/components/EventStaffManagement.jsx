import { useEffect, useState } from "react";
import { Check, Pencil, Plus, Shield, Trash2, Users, X } from "lucide-react";
import IconButton from "./IconButton.jsx";

const permissionOptions = [
  ["registrations", "Pendaftaran"],
  ["registration-scanner", "QR daftar ulang"],
  ["score-edit", "Edit nilai & penalti"],
  ["leaderboard", "Leaderboard"],
  ["ticket-scanner", "QR tiket penonton"]
];
const divisionPermissions = {
  REGISTRATION_DESK: ["registrations", "registration-scanner"],
  SCORING: ["score-edit", "leaderboard"],
  TICKET_GATE: ["ticket-scanner"],
  CUSTOM: []
};

async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || "Permintaan tidak dapat diproses.");
  return data;
}

export default function EventStaffManagement({ events = [], onRefresh }) {
  const [eventId, setEventId] = useState(events[0]?.id || "");
  const [staff, setStaff] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", division: "REGISTRATION_DESK", permissions: [] });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!events.some((event) => event.id === eventId)) setEventId(events[0]?.id || "");
  }, [eventId, events]);

  useEffect(() => {
    if (!eventId) return;
    let active = true;
    setLoading(true);
    request(`/organizer/events/${encodeURIComponent(eventId)}/staff`)
      .then((data) => { if (active) setStaff(data.staff || []); })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [eventId]);

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/organizer/events/${encodeURIComponent(eventId)}/staff`, {
        method: "POST",
        body: JSON.stringify({
          ...form,
          permissions: form.division === "CUSTOM" ? form.permissions : divisionPermissions[form.division]
        })
      });
      setForm({ name: "", email: "", phone: "", password: "", division: "REGISTRATION_DESK", permissions: [] });
      const data = await request(`/organizer/events/${encodeURIComponent(eventId)}/staff`);
      setStaff(data.staff || []);
      setNotice("Akun staf event berhasil dibuat.");
      await onRefresh?.();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const changeDivision = (division) => setForm({
    ...form,
    division,
    permissions: divisionPermissions[division] || []
  });

  const revoke = async (accessId) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/organizer/events/${encodeURIComponent(eventId)}/staff/${encodeURIComponent(accessId)}`, { method: "DELETE" });
      setStaff((current) => current.filter((entry) => entry.id !== accessId));
      setNotice("Akses staf ke event ini telah dicabut.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const saveAccess = async (accessId) => {
    const values = editing[accessId];
    if (!values) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/organizer/events/${encodeURIComponent(eventId)}/staff/${encodeURIComponent(accessId)}`, {
        method: "PATCH",
        body: JSON.stringify(values)
      });
      setEditing((current) => { const next = { ...current }; delete next[accessId]; return next; });
      const data = await request(`/organizer/events/${encodeURIComponent(eventId)}/staff`);
      setStaff(data.staff || []);
      setNotice("Hak akses staf berhasil diperbarui.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return <section className="dashboard-panel event-staff-panel">
    <div className="panel-heading"><div><span className="eyebrow">AKSES BERDASARKAN EVENT</span><h2>Manajemen Staf Panitia</h2></div><Users size={20} /></div>
    {!events.length ? <p className="empty-inline">Buat event terlebih dahulu sebelum menambahkan akun staf.</p> : <>
      <label className="event-staff-event-select">Event
        <select value={eventId} onChange={(event) => { setEventId(event.target.value); setError(""); setNotice(""); }}>
          {events.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
        </select>
      </label>
      {error && <p className="form-alert form-alert-error" role="alert">{error}</p>}
      {notice && <p className="form-alert form-alert-success" role="status">{notice}</p>}
      <form className="event-staff-form" onSubmit={save}>
        <h3><Plus size={16} /> Buat akun staf</h3>
        <label>Nama staf<input required minLength="2" maxLength="120" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
        <label>Email login<input required type="email" maxLength="254" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
        <label>Nomor telepon<input type="tel" maxLength="30" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
        <label>Password awal<input required type="password" minLength="8" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /><small>Minimal 8 karakter, huruf, angka, dan simbol.</small></label>
        <label>Divisi / preset akses<select value={form.division} onChange={(event) => changeDivision(event.target.value)}>
          <option value="REGISTRATION_DESK">Staf Meja Daftar Ulang</option>
          <option value="SCORING">Staf Rekapitulasi Nilai</option>
          <option value="TICKET_GATE">Staf Tiket Pintu Masuk</option>
          <option value="CUSTOM">Kustom - pilih menu</option>
        </select></label>
        {form.division === "CUSTOM" && <fieldset className="event-staff-permissions"><legend>Pilih hak akses</legend>
          {permissionOptions.map(([permission, label]) => <label key={permission}>
            <input type="checkbox" checked={form.permissions.includes(permission)} onChange={(event) => setForm({
              ...form,
              permissions: event.target.checked
                ? [...form.permissions, permission]
                : form.permissions.filter((value) => value !== permission)
            })} />{label}
          </label>)}
        </fieldset>}
        <button className="button button-primary" type="submit" disabled={busy || !eventId}>{busy ? "Menyimpan..." : "Buat akun staf"}</button>
      </form>
      <div className="event-staff-list">
        <h3><Shield size={16} /> Staf terdaftar</h3>
        {loading ? <p className="empty-inline">Memuat daftar staf...</p> : staff.length ? staff.map((entry) => {
          const draft = editing[entry.id];
          return <article key={entry.id}>
            <div className="event-staff-entry-info"><strong>{entry.user.name}</strong><span>{entry.user.email}</span>
              <small>{entry.division} · {entry.permissions.map((permission) => permissionOptions.find(([value]) => value === permission)?.[1] || permission).join(", ")}</small>
              {draft && <div className="event-staff-edit-access">
                <select value={draft.division} onChange={(event) => setEditing((current) => ({
                  ...current,
                  [entry.id]: { division: event.target.value, permissions: divisionPermissions[event.target.value] || [] }
                }))}>
                  <option value="REGISTRATION_DESK">Staf Meja Daftar Ulang</option><option value="SCORING">Staf Rekapitulasi Nilai</option><option value="TICKET_GATE">Staf Tiket Pintu Masuk</option><option value="CUSTOM">Kustom</option>
                </select>
                {draft.division === "CUSTOM" && <div className="event-staff-permissions">
                  {permissionOptions.map(([permission, label]) => <label key={permission}><input type="checkbox" checked={draft.permissions.includes(permission)} onChange={(event) => setEditing((current) => ({
                    ...current,
                    [entry.id]: {
                      ...draft,
                      permissions: event.target.checked
                        ? [...draft.permissions, permission]
                        : draft.permissions.filter((value) => value !== permission)
                    }
                  }))} />{label}</label>)}
                </div>}
                <IconButton icon={Check} variant="approve" label={`Simpan akses staf ${entry.user.name}`} disabled={busy || !draft.permissions.length} onClick={() => saveAccess(entry.id)} />
              </div>}
            </div>
            <div className="event-staff-entry-actions">
              <IconButton icon={draft ? X : Pencil} variant={draft ? "neutral" : "edit"} label={draft ? `Batalkan edit akses staf ${entry.user.name}` : `Edit akses staf ${entry.user.name}`} disabled={busy} onClick={() => setEditing((current) => current[entry.id] ? (() => { const next = { ...current }; delete next[entry.id]; return next; })() : ({
                ...current,
                [entry.id]: { division: entry.division, permissions: [...entry.permissions] }
              }))} />
              <IconButton icon={Trash2} variant="danger" label={`Cabut akses staf ${entry.user.name}`} disabled={busy} onClick={() => revoke(entry.id)} />
            </div>
          </article>;
        }) : <p className="empty-inline">Belum ada staf untuk event ini.</p>}
      </div>
    </>}
  </section>;
}
