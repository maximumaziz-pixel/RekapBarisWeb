'use client';

import { useEffect, useMemo, useState } from 'react';
import { Camera, LockKeyhole, Save, ShieldCheck, UserRound } from 'lucide-react';
import { compressImageFile } from '../../../src/utils/compress-image.js';
import { logoutWithExpress } from '../../../utils/express-auth-client.js';

export default function ParticipantProfilePage() {
  const [profile, setProfile] = useState(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [activeTab, setActiveTab] = useState('profile');
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const previewUrl = useMemo(() => photo ? URL.createObjectURL(photo) : '', [photo]);
  const logout = async () => {
    setLoggingOut(true);
    setError('');
    try {
      await logoutWithExpress();
      window.location.assign('/login');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Logout tidak dapat diproses.');
      setLoggingOut(false);
    }
  };
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    fetch('/api/participant/profile', { credentials: 'include' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Profil tidak dapat dimuat.');
        setProfile(data.profile);
      })
      .catch((requestError) => setError(requestError.message));
  }, []);

  async function saveProfile(event) {
    event.preventDefault();
    if (!profile) return;
    if (activeTab === 'security' && newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak sama.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (photo && activeTab === 'profile') {
        const compressedPhoto = await compressImageFile(photo);
        if (compressedPhoto.size > 5 * 1024 * 1024) {
          throw new Error('Foto profil setelah diproses masih melebihi 5 MB.');
        }
        const photoResponse = await fetch('/api/participant/profile/photo', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': compressedPhoto.type },
          body: compressedPhoto,
        });
        const photoResult = await photoResponse.json();
        if (!photoResponse.ok) throw new Error(photoResult.error || 'Foto profil tidak dapat disimpan.');
        setProfile((current) => ({ ...current, image: photoResult.image, avatarUrl: photoResult.avatarUrl || photoResult.image }));
        window.dispatchEvent(new CustomEvent('profile-image-updated', { detail: { image: photoResult.avatarUrl || photoResult.image } }));
        setPhoto(null);
      }
      const response = await fetch('/api/participant/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...profile, currentPassword, newPassword }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Profil gagal diperbarui.');
      setProfile(result.profile);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  if (!profile && !error) return <div className="participant-loading"><span className="loader-orbit" />Memuat profil...</div>;

  return <section className="participant-page participant-profile-page">
    {error && <div className="participant-alert" role="alert">{error}</div>}
    {notice && <div className="participant-success" role="status">{notice}</div>}
    {profile && <>
      <header className="participant-profile-banner">
        <div><h1>{profile.name || 'Peserta'}</h1><p>{profile.email}</p><span><UserRound size={12} /> PESERTA <i /> <ShieldCheck size={12} /> TERVERIFIKASI</span></div>
        <span className="participant-profile-banner-photo">{previewUrl ? <img src={previewUrl} alt="Pratinjau foto profil" decoding="async" loading="lazy" /> : profile.image ? <img src={profile.image} alt="" decoding="async" loading="lazy" /> : <UserRound size={44} />}</span>
      </header>
      <div className="participant-profile-tabs" role="tablist" aria-label="Pengaturan profil">
        <button type="button" className={activeTab === 'profile' ? 'is-active' : ''} onClick={() => { setActiveTab('profile'); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setError(''); setNotice(''); }} role="tab" aria-selected={activeTab === 'profile'}><UserRound size={14} />Profil</button>
        <button type="button" className={activeTab === 'security' ? 'is-active' : ''} onClick={() => { setActiveTab('security'); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setError(''); setNotice(''); }} role="tab" aria-selected={activeTab === 'security'}><LockKeyhole size={14} />Keamanan</button>
      </div>
      <form className="participant-profile-form" onSubmit={saveProfile}>
        {activeTab === 'profile' ? <section className="participant-panel participant-profile-card" role="tabpanel">
          <div className="participant-panel-heading"><div><span className="participant-eyebrow">PROFIL</span><h2>Data Akun</h2><p>Dipakai panitia untuk menghubungi dan memverifikasi pendaftaran Anda.</p></div><UserRound size={18} /></div>
          <div className="participant-profile-photo-row">
            <span className="participant-profile-photo">{previewUrl ? <img src={previewUrl} alt="Pratinjau foto profil" decoding="async" loading="lazy" /> : profile.image ? <img src={profile.image} alt="Foto profil peserta" decoding="async" loading="lazy" /> : <Camera size={24} />}</span>
            <label className="participant-photo-picker">Ubah Foto Profil<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
              const file = event.target.files?.[0] || null;
              if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)) {
                event.target.value = '';
                setPhoto(null);
                setError('Pilih foto JPG, PNG, atau WebP dengan ukuran maksimal 5 MB.');
                return;
              }
              setPhoto(file);
              setError('');
            }} /><small>JPG, PNG, WebP · maksimal 5 MB</small></label>
          </div>
          <div className="participant-form-grid">
            <label className="profile-form-wide">Nama Pasukan / Peserta<input value={profile.name || ''} onChange={(event) => setProfile({ ...profile, name: event.target.value })} required minLength={2} maxLength={120} /></label>
            <label>Email<input value={profile.email || ''} readOnly aria-readonly="true" /><small>Email tidak dapat diubah.</small></label>
            <label>Nomor Telepon<input type="tel" value={profile.phone || ''} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} required minLength={8} maxLength={30} /><small>Nomor aktif yang bisa dihubungi panitia.</small></label>
            <label className="profile-form-wide">Sekolah / Management<input value={profile.institution || ''} onChange={(event) => setProfile({ ...profile, institution: event.target.value })} maxLength={120} /></label>
          </div>
          <div className="participant-profile-submit"><button className="participant-button" type="submit" disabled={busy}>{busy ? 'Menyimpan...' : 'Simpan Perubahan'}<Save size={15} /></button></div>
        </section> : <section className="participant-panel participant-profile-card" role="tabpanel">
          <div className="participant-panel-heading"><div><span className="participant-eyebrow">KEAMANAN</span><h2>Ubah Password</h2><p>Gunakan kombinasi yang tidak kamu pakai di layanan lain.</p></div><LockKeyhole size={18} /></div>
          <div className="participant-form-grid">
            {profile.hasPassword && <label className="profile-form-wide">Password Saat Ini<input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required={Boolean(newPassword)} /></label>}
            <label>Password Baru<input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} maxLength={128} /><small>Minimal 8 karakter, berisi huruf, angka, dan simbol.</small></label>
            <label>Konfirmasi Password Baru<input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} maxLength={128} /></label>
          </div>
          <div className="participant-profile-submit"><button className="participant-button" type="submit" disabled={busy}>{busy ? 'Menyimpan...' : 'Ubah Password'}<Save size={15} /></button></div>
        </section>}
      </form>
      <section className="participant-account-card"><div><strong>Akun</strong><small>Keluar dari perangkat ini.</small></div><button type="button" onClick={logout} disabled={loggingOut}>{loggingOut ? 'Keluar...' : 'Keluar'}</button></section>
    </>}
  </section>;
}
