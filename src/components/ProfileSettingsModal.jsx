import { useEffect, useState } from "react";
import { Camera, Save, UserRound, X } from "lucide-react";
import { compressImageFile } from "../utils/compress-image.js";

export default function ProfileSettingsModal({ user, onRequest, onClose, onSaved }) {
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [institution, setInstitution] = useState(user?.institution || "");
  const [photo, setPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const choosePhoto = (file) => {
    setPhoto(file);
    setPreviewUrl(file ? URL.createObjectURL(file) : "");
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (photo) {
        const compressedPhoto = await compressImageFile(photo);
        const photoResult = await onRequest("/profile/photo", {
          method: "POST",
          headers: { "Content-Type": compressedPhoto.type },
          body: compressedPhoto
        });
        onSaved({ avatarUrl: photoResult.avatarUrl, image: photoResult.avatarUrl });
      }
      const result = await onRequest("/profile", {
        method: "PATCH",
        body: JSON.stringify({ name, phone, institution })
      });
      onSaved(result.user);
      setNotice("Profil berhasil diperbarui.");
      setPhoto(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return <div className="participant-modal-backdrop" onMouseDown={(event) => {
    if (event.target === event.currentTarget && !busy) onClose();
  }}>
    <section className="participant-modal profile-settings-modal" role="dialog" aria-modal="true" aria-labelledby="profile-settings-title">
      <button className="participant-modal-close" type="button" aria-label="Tutup pengaturan profil" disabled={busy} onClick={onClose}><X size={18} /></button>
      <span className="participant-eyebrow">PROFIL AKUN</span>
      <h2 id="profile-settings-title">Edit profil</h2>
      {error && <div className="participant-alert" role="alert">{error}</div>}
      {notice && <div className="participant-success" role="status">{notice}</div>}
      <form className="participant-profile-form" onSubmit={save}>
        <div className="participant-profile-photo-row">
          <span className="participant-profile-photo">
            {previewUrl || user?.avatarUrl || user?.image
              ? <img src={previewUrl || user.avatarUrl || user.image} alt="Foto profil" decoding="async" loading="lazy" />
              : <UserRound size={25} />}
          </span>
          <label className="participant-photo-picker">Unggah foto profil
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => choosePhoto(event.target.files?.[0] || null)} />
            <small>JPG, PNG, atau WebP · maksimal 5 MB</small>
          </label>
        </div>
        <div className="participant-form-grid">
          <label className="profile-form-wide">Nama<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Email<input value={user?.email || ""} readOnly aria-readonly="true" /></label>
          <label>Nomor telepon<input type="tel" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label className="profile-form-wide">Institusi / Sekolah<input maxLength={120} value={institution} onChange={(event) => setInstitution(event.target.value)} /></label>
        </div>
        <div className="participant-profile-submit">
          <button className="participant-button" type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan perubahan"}{busy ? <Camera size={15} /> : <Save size={15} />}</button>
        </div>
      </form>
    </section>
  </div>;
}
