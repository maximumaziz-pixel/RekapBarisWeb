import { useEffect, useState } from "react";
import { Save, UserRound, X } from "lucide-react";
import { compressImageFile } from "../utils/compress-image.js";
import { normalizeIndonesianPhone } from "../../utils/phone.js";
import ActionButton from "./ActionButton.jsx";

function formatPhoneInput(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 15);
  if (!digits) return "";
  if (digits.startsWith("00")) return `62${digits.slice(2)}`;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  return `62${digits}`;
}

export default function ProfileSettingsModal({ user, onRequest, onClose, onSaved }) {
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(formatPhoneInput(user?.phone || ""));
  const [institution, setInstitution] = useState(user?.institution || "");
  const [photo, setPhoto] = useState(null);
  const [photoError, setPhotoError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [busy, onClose]);

  const choosePhoto = (file) => {
    setPhotoError("");
    setError("");
    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setPhoto(null);
      setPreviewUrl("");
      const message = "Pilih foto JPG, PNG, atau WebP dengan ukuran maksimal 5 MB.";
      setPhotoError(message);
      setError(message);
      return;
    }
    setPhoto(file);
    setPreviewUrl(file ? URL.createObjectURL(file) : "");
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (photoError) throw new Error(photoError);
      const normalizedPhone = phone.trim() ? normalizeIndonesianPhone(phone) : "";
      if (photo) {
        const compressedPhoto = await compressImageFile(photo);
        if (compressedPhoto.size > 5 * 1024 * 1024) {
          throw new Error("Foto profil setelah diproses masih melebihi 5 MB.");
        }
        const photoResult = await onRequest("/profile/photo", {
          method: "POST",
          headers: { "Content-Type": compressedPhoto.type },
          body: compressedPhoto
        });
        window.dispatchEvent(new CustomEvent("profile-image-updated", { detail: { image: photoResult.avatarUrl } }));
        onSaved({ avatarUrl: photoResult.avatarUrl, image: photoResult.avatarUrl });
        setPreviewUrl("");
        setPhoto(null);
      }
      const result = await onRequest("/profile", {
        method: "PATCH",
        body: JSON.stringify({ name, phone: normalizedPhone, institution })
      });
      onSaved(result.user);
      setNotice("Profil berhasil diperbarui.");
      setPhoto(null);
    } catch (requestError) {
      setError(requestError.message || "Profil tidak dapat diperbarui.");
    } finally {
      setBusy(false);
    }
  };

  return <div className="profile-settings-backdrop" onMouseDown={(event) => {
    if (event.target === event.currentTarget && !busy) onClose();
  }}>
    <section className="profile-settings-modal" role="dialog" aria-modal="true" aria-labelledby="profile-settings-title">
      <button className="profile-settings-close min-h-11 min-w-11 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" type="button" aria-label="Tutup pengaturan profil" disabled={busy} onClick={onClose}><X size={18} /></button>
      <span className="eyebrow">PROFIL AKUN</span>
      <h2 id="profile-settings-title">Edit profil</h2>
      {error && <div className="profile-settings-alert" role="alert">{error}</div>}
      {notice && <div className="profile-settings-success" role="status">{notice}</div>}
      <form className="profile-settings-form" onSubmit={save}>
        <div className="profile-settings-photo-row">
          <span className="profile-settings-photo">
            {previewUrl || user?.avatarUrl || user?.image
              ? <img src={previewUrl || user.avatarUrl || user.image} alt="Foto profil" decoding="async" loading={previewUrl ? "eager" : "lazy"} />
              : <UserRound size={25} />}
          </span>
          <label className="profile-settings-photo-picker">Unggah foto profil
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => choosePhoto(event.target.files?.[0] || null)} />
            <small>JPG, PNG, atau WebP · maksimal 5 MB</small>
            {photo && <small className="block truncate">{photo.name}</small>}
          </label>
        </div>
        <div className="profile-settings-grid">
          <label>Nama<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Email<input value={user?.email || ""} readOnly aria-readonly="true" /></label>
          <label>Nomor WhatsApp<input type="tel" inputMode="tel" maxLength={15} placeholder="6281234567890" value={phone} onChange={(event) => {
            setPhone(formatPhoneInput(event.target.value));
            setError("");
          }} onBlur={() => {
            if (!phone.trim()) return;
            try {
              setPhone(normalizeIndonesianPhone(phone));
              setError("");
            } catch {
              setError("Nomor WhatsApp tidak valid. Gunakan format 628xxxxxxxxxx.");
            }
          }} /></label>
          <label>Asal satuan / instansi<input maxLength={120} value={institution} onChange={(event) => setInstitution(event.target.value)} /></label>
        </div>
        <div className="profile-settings-actions">
          <ActionButton variant="secondary" type="button" onClick={onClose} disabled={busy}>Batal</ActionButton>
          <ActionButton variant="gold" type="submit" loading={busy}>{busy ? "Menyimpan..." : <><Save size={15} aria-hidden="true" /><span>Simpan perubahan</span></>}</ActionButton>
        </div>
      </form>
    </section>
  </div>;
}
