import { useState } from "react";
import { FileText, Plus, Save, Trash2, Upload, UserRound } from "lucide-react";
import IconButton from "./IconButton.jsx";
import { compressImageFile } from "../utils/compress-image.js";

const maxMembers = 30;
const positions = [
  ["KOMANDAN", "Komandan"],
  ["DANTON", "Danton"],
  ["PASUKAN", "Pasukan"],
  ["PELATIH", "Pelatih"],
  ["MANAJER", "Manajer"],
  ["OFFICIAL", "Official"]
];

export default function ParticipantRosterEditor({
  registrationId,
  institutionName = "",
  teamLogoKey = "",
  supportingDocumentKey = "",
  reRegistrationStatus = "",
  members = [],
  onSaved
}) {
  const [roster, setRoster] = useState(() => members.map((member) => ({
    id: member.id,
    name: member.name,
    nisn: member.nisn || "",
    gender: member.gender || "",
    position: member.position || "PASUKAN",
    photo: null,
    updatedAt: member.updatedAt
  })));
  const [teamLogo, setTeamLogo] = useState(null);
  const [supportingDocument, setSupportingDocument] = useState(null);
  const [submittedStatus, setSubmittedStatus] = useState(reRegistrationStatus);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const updateMember = (index, updates) => setRoster((current) => current.map((member, memberIndex) => (
    memberIndex === index ? { ...member, ...updates } : member
  )));

  const saveRoster = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (roster.length < 1 || roster.length > maxMembers) {
      setError(`Daftar personil harus berisi 1 sampai ${maxMembers} orang.`);
      return;
    }
    if (roster.some((member) => member.name.trim().length < 2 || member.nisn.trim().length > 20)) {
      setError("Isi nama setiap personil minimal 2 karakter dan pastikan NISN maksimal 20 karakter.");
      return;
    }
    if (roster.some((member) => !member.gender || !member.position)) {
      setError("Pilih jenis kelamin dan posisi setiap personil.");
      return;
    }
    if (roster.some((member) => !member.id && !member.photo)) {
      setError("Foto wajib diunggah untuk personil baru.");
      return;
    }
    if (!teamLogoKey && !teamLogo) {
      setError("Logo atau foto pasukan wajib diunggah.");
      return;
    }

    const formData = new FormData();
    formData.set("members", JSON.stringify(roster.map(({ id, name, nisn, gender, position }) => ({
      ...(id ? { id } : {}),
      name: name.trim(),
      nisn: nisn.trim(),
      gender,
      position
    }))));
    setBusy(true);
    try {
      for (const [index, member] of roster.entries()) {
        if (member.photo) formData.set(`photo-${index}`, await compressImageFile(member.photo));
      }
      if (teamLogo) formData.set("teamLogo", await compressImageFile(teamLogo));
      if (supportingDocument?.type.startsWith("image/")) {
        formData.set("supportingDocument", await compressImageFile(supportingDocument));
      } else if (supportingDocument) {
        formData.set("supportingDocument", supportingDocument);
      }
      const response = await fetch(`/api/participant/registrations/${encodeURIComponent(registrationId)}/roster`, {
        method: "POST",
        credentials: "include",
        body: formData
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Data personil tidak dapat disimpan.");
      setNotice(result.message || "Daftar personil berhasil disimpan.");
      if (result.reRegistrationStatus) setSubmittedStatus(result.reRegistrationStatus);
      if (Array.isArray(result.rosterMembers)) {
        setRoster(result.rosterMembers.map((member) => ({
          id: member.id,
          name: member.name,
          nisn: member.nisn || "",
          gender: member.gender || "",
          position: member.position || "PASUKAN",
          photo: null,
          updatedAt: member.updatedAt
        })));
      }
      setTeamLogo(null);
      setSupportingDocument(null);
      await onSaved?.();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Data personil tidak dapat disimpan.");
    } finally {
      setBusy(false);
    }
  };

  return <form className="participant-roster-editor" onSubmit={saveRoster}>
    {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {notice && <div className="form-alert form-alert-success" role="status">{notice}</div>}
    {submittedStatus && <div className={`participant-reregistration-status status-${submittedStatus.toLowerCase()}`} role="status">
      Status daftar ulang: {submittedStatus === "PENDING" ? "menunggu persetujuan penyelenggara. Data saat ini tetap aktif sampai perubahan disetujui."
        : submittedStatus === "APPROVED" ? "perubahan terakhir telah disetujui."
          : "perubahan terakhir ditolak. Data saat ini tetap aktif; Anda dapat mengajukan perubahan baru."}
    </div>}
    <section className="participant-roster-identity">
      <div className="participant-roster-section-heading"><span>1</span><div><h3>Identitas &amp; Berkas Pasukan</h3><p>Berlaku untuk seluruh tim pada pendaftaran ini.</p></div></div>
      <div className="participant-roster-identity-grid">
        <div className="participant-roster-logo-preview">
          {teamLogo
            ? <span className="participant-roster-file-preview"><FileText size={22} />{teamLogo.name}</span>
            : teamLogoKey
              ? <img src={`/api/participant/registrations/${encodeURIComponent(registrationId)}/file/logo?v=${encodeURIComponent(teamLogoKey)}`} alt="Logo pasukan" decoding="async" loading="lazy" />
              : <TrophyFallback />}
        </div>
        <label className="participant-roster-identity-field">Logo / foto pasukan <strong>*</strong>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
            const file = event.target.files?.[0] || null;
            if (file && (file.size > 3 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
              event.target.value = "";
              setTeamLogo(null);
              setError("Logo pasukan harus JPEG, PNG, atau WebP dengan ukuran maksimal 3 MB.");
              return;
            }
            setTeamLogo(file);
            setError("");
          }} />
          <small>{teamLogo?.name || (teamLogoKey ? "Logo tersimpan · pilih file untuk mengganti" : "JPG, PNG, atau WebP · maks. 3 MB")}</small>
        </label>
        <label className="participant-roster-identity-field">Nama organisasi / sekolah
          <input value={institutionName} readOnly placeholder="Lengkapi asal satuan di profil akun" />
          <small>Diisi otomatis dari profil akun Anda.</small>
        </label>
        <label className="participant-roster-identity-field participant-roster-document">Dokumen pendukung <small>Opsional</small>
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => {
            const file = event.target.files?.[0] || null;
            if (file && (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type))) {
              event.target.value = "";
              setSupportingDocument(null);
              setError("Dokumen harus JPEG, PNG, WebP, atau PDF dengan ukuran maksimal 5 MB.");
              return;
            }
            setSupportingDocument(file);
            setError("");
          }} />
          <small>{supportingDocument?.name || (supportingDocumentKey ? "Dokumen tersimpan · pilih file untuk mengganti" : "Surat rekomendasi / tugas · maks. 5 MB")}</small>
          {supportingDocumentKey && <a href={`/api/participant/registrations/${encodeURIComponent(registrationId)}/file/document`} target="_blank" rel="noreferrer">Lihat dokumen tersimpan</a>}
        </label>
      </div>
    </section>
    <section className="participant-roster-members">
      <div className="participant-roster-heading"><div><span className="eyebrow">2 · DATA PERSONIL</span><h3>Daftar personil pasukan</h3><p>Isi nama, jenis kelamin, posisi, dan foto setiap anggota.</p></div><span>{roster.length}/{maxMembers} personil</span></div>
    <div className="participant-roster-list">
      {roster.map((member, index) => <div className="participant-roster-row" key={member.id || `new-${index}`}>
        <span className="participant-roster-avatar">
          {member.photo
            ? <span>{member.photo.name.slice(0, 3).toUpperCase()}</span>
            : member.id
              ? <img src={`/api/participant/roster/${encodeURIComponent(member.id)}/photo?v=${encodeURIComponent(member.updatedAt || "")}`} alt="" decoding="async" loading="lazy" />
              : <UserRound size={20} />}
        </span>
        <div className="participant-roster-member-fields">
          <label>Nama personil<input required minLength="2" maxLength="120" value={member.name} onChange={(event) => updateMember(index, { name: event.target.value })} placeholder="Nama lengkap peserta" /></label>
          <label>NISN<input inputMode="numeric" maxLength="20" value={member.nisn} onChange={(event) => updateMember(index, { nisn: event.target.value.replace(/\D/g, "") })} placeholder="Nomor induk siswa nasional" /></label>
          <div className="participant-roster-choice"><span>Jenis kelamin</span><div role="group" aria-label={`Jenis kelamin personil ${index + 1}`}>
            {[["LAKI_LAKI", "Laki-laki"], ["PEREMPUAN", "Perempuan"]].map(([value, label]) => <button key={value} type="button" className={member.gender === value ? "is-selected" : ""} aria-pressed={member.gender === value} onClick={() => updateMember(index, { gender: value })}>{label}</button>)}
          </div></div>
          <div className="participant-roster-choice"><span>Posisi</span><div role="group" aria-label={`Posisi personil ${index + 1}`}>
            {positions.map(([value, label]) => <button key={value} type="button" className={member.position === value ? "is-selected" : ""} aria-pressed={member.position === value} onClick={() => updateMember(index, { position: value })}>{label}</button>)}
          </div></div>
          <label className="participant-roster-upload"><span><Upload size={15} />{member.id ? "Ganti Foto" : "Unggah Foto"}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
          const photo = event.target.files?.[0] || null;
          if (photo && photo.size > 2 * 1024 * 1024) {
            event.target.value = "";
            updateMember(index, { photo: null });
            setError("Ukuran setiap foto maksimal 2 MB.");
            return;
          }
          updateMember(index, { photo });
          setError("");
        }} /><small>{member.photo?.name || (member.id ? "Foto tersimpan · klik untuk mengganti" : "JPEG, PNG, atau WebP · maks. 2 MB")}</small></label>
        </div>
        <IconButton
          icon={Trash2}
          label={`Hapus personil ${member.name || index + 1}`}
          variant="danger"
          className="participant-roster-remove"
          type="button"
          disabled={busy}
          onClick={() => setRoster((current) => current.filter((_, memberIndex) => memberIndex !== index))}
        />
      </div>)}
      {!roster.length && <div className="participant-roster-empty">Belum ada data personil. Tambahkan peserta untuk mengisi daftar ulang.</div>}
    </div>
    <div className="participant-roster-actions">
      <button className="button button-outline" type="button" disabled={roster.length >= maxMembers} onClick={() => setRoster((current) => [...current, { name: "", nisn: "", gender: "", position: "PASUKAN", photo: null }])}><Plus size={15} />Tambah Personil</button>
      <button className="button button-primary" type="submit" disabled={busy || roster.length < 1}>{busy ? "Menyimpan..." : "Simpan Data Personil"}<Save size={15} /></button>
    </div>
    </section>
  </form>;
}

function TrophyFallback() {
  return <span className="participant-roster-logo-placeholder"><UserRound size={23} /><small>Pilih logo pasukan</small></span>;
}
