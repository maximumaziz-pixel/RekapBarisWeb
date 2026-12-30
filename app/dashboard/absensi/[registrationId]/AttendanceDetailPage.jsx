"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCheck, LoaderCircle, RotateCcw } from "lucide-react";
import { formatSchoolTeamName } from "../../../../src/utils/ranking-awards.js";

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

export default function AttendanceDetailPage({ registrationId, eventId, tierId, page }) {
  const router = useRouter();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const backUrl = useMemo(() => {
    const query = new URLSearchParams({ menu: "peserta", tab: "attendance" });
    if (eventId) query.set("eventId", eventId);
    if (tierId) query.set("tierId", tierId);
    if (/^\d+$/.test(page) && Number(page) > 0) query.set("page", page);
    return `/dashboard?${query.toString()}`;
  }, [eventId, page, tierId]);

  const loadDetail = useCallback(async ({ showLoading = true } = {}) => {
    if (!eventId) {
      setError("Event absensi tidak ditemukan. Kembali ke daftar untuk memilih event.");
      setLoading(false);
      return null;
    }
    if (showLoading) setLoading(true);
    setError("");
    try {
      const result = await requestAttendance(
        `/admin/events/${encodeURIComponent(eventId)}/attendance/${encodeURIComponent(registrationId)}`
      );
      setDetail(result);
      return result;
    } catch (requestError) {
      setError(requestError.message);
      return null;
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [eventId, registrationId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const updateAttendance = async (attended) => {
    if (!detail || saving) return;
    if (!attended && !window.confirm(`Batalkan absensi ${detail.registration.teamName}?`)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await requestAttendance(
        `/admin/events/${encodeURIComponent(eventId)}/attendance/${encodeURIComponent(registrationId)}`,
        { method: "PATCH", body: JSON.stringify({ attended }) }
      );
      const updated = await loadDetail({ showLoading: false });
      if (updated) {
        setNotice(attended ? `${updated.registration.teamName} telah diabsen.` : "Status absensi dibatalkan.");
      }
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

  return <main className="participant-attendance participant-attendance-detail-page">
    <button className="participant-attendance-back" type="button" onClick={() => router.push(backUrl)}>
      <ArrowLeft size={16} /> Kembali ke Daftar Absensi
    </button>
    {error && <div className="participant-attendance-alert" role="alert">{error}</div>}
    {notice && <div className="participant-attendance-notice" role="status">{notice}</div>}
    {loading
      ? <p className="participant-attendance-loading" role="status"><LoaderCircle size={18} /> Memuat data personil...</p>
      : detail && <>
        <header className="participant-attendance-detail-heading">
          <span className="eyebrow">DAFTAR PERSONIL</span>
          <h1>{formatSchoolTeamName({ teamName: detail.registration.teamName })}</h1>
          <p>No. Tampil {detail.registration.displayNumber ?? "—"}</p>
        </header>
        <section className="participant-attendance-detail-card">
          <h2>Personil Pasukan</h2>
          {renderPersonnel(teamPersonnel)}
        </section>
        <section className="participant-attendance-detail-card">
          <h2>Pelatih &amp; Manajer</h2>
          {renderPersonnel(coachesAndManagers)}
        </section>
        <footer className="participant-attendance-detail-actions">
          {detail.registration.attended
            ? <>
              <span className="participant-attendance-detail-status"><CheckCheck size={18} />Sudah Diabsen</span>
              <button className="is-cancel" type="button" disabled={saving} onClick={() => updateAttendance(false)}>
                {saving ? <LoaderCircle size={17} className="animate-spin" /> : <RotateCcw size={16} />}
                {saving ? "Menyimpan..." : "Batalkan Absensi"}
              </button>
            </>
            : <button className="is-primary" type="button" disabled={saving} onClick={() => updateAttendance(true)}>
              {saving ? <LoaderCircle size={17} className="animate-spin" /> : <CheckCheck size={17} />}
              {saving ? "Menyimpan..." : "Tandai Telah Diabsen"}
            </button>}
        </footer>
      </>}
  </main>;
}
