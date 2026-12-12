'use client';

import { useState } from 'react';
import { Plus, Save, Trash2, Upload, UserRound } from 'lucide-react';
import { compressImageFile } from '../../../src/utils/compress-image.js';

const maxMembers = 30;

export default function RegistrationRosterEditor({ registrationId, members, onSaved }) {
  const [roster, setRoster] = useState(() => members.map((member) => ({
    id: member.id,
    name: member.name,
    nisn: member.nisn || '',
    photo: null,
    updatedAt: member.updatedAt,
  })));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  function updateMember(index, updates) {
    setRoster((current) => current.map((member, memberIndex) => memberIndex === index
      ? { ...member, ...updates }
      : member));
  }

  async function saveRoster(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (roster.some((member) => member.name.trim().length < 2 || member.nisn.trim().length > 20)) {
      setError('Isi nama personil minimal 2 karakter dan pastikan NISN maksimal 20 digit.');
      return;
    }
    if (roster.some((member) => !member.id && !member.photo)) {
      setError('Foto wajib diunggah untuk personil baru.');
      return;
    }
    if (roster.length < 1 || roster.length > maxMembers) {
      setError(`Daftar personil harus berisi 1 sampai ${maxMembers} orang.`);
      return;
    }

    const formData = new FormData();
    formData.set('members', JSON.stringify(roster.map(({ id, name, nisn }) => ({ ...(id ? { id } : {}), name: name.trim(), nisn: nisn.trim() }))));
    setBusy(true);
    try {
      for (const [index, member] of roster.entries()) {
        if (member.photo) formData.set(`photo-${index}`, await compressImageFile(member.photo));
      }
      const response = await fetch(`/api/participant/registrations/${encodeURIComponent(registrationId)}/roster`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Data personil tidak dapat disimpan.');
      setNotice(result.message || 'Daftar personil berhasil disimpan.');
      if (Array.isArray(result.rosterMembers)) {
        setRoster(result.rosterMembers.map((member) => ({ id: member.id, name: member.name, nisn: member.nisn || '', photo: null, updatedAt: member.updatedAt })));
      }
      await onSaved?.();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Data personil tidak dapat disimpan.');
    } finally {
      setBusy(false);
    }
  }

  return <form className="participant-roster-editor hud-card" onSubmit={saveRoster}>
    <div className="participant-roster-heading"><div><span className="participant-eyebrow">DAFTAR ULANG</span><h3>Data peserta lomba</h3></div><span>{roster.length}/{maxMembers} personil</span></div>
    <p>Masukkan nama dan unggah foto setiap personil. Foto disimpan privat dan hanya dapat dibuka oleh akun pemilik pendaftaran.</p>
    {error && <div className="participant-alert" role="alert">{error}</div>}
    {notice && <div className="participant-success" role="status">{notice}</div>}
    <div className="participant-roster-list">
      {roster.map((member, index) => <div className="participant-roster-row hud-card" key={member.id || `new-${index}`}>
        <span className="participant-roster-avatar">
          {member.photo
            ? <span>{member.photo.name.slice(0, 3).toUpperCase()}</span>
            : member.id
              ? <img src={`/api/participant/roster/${encodeURIComponent(member.id)}/photo?v=${encodeURIComponent(member.updatedAt || '')}`} alt="" decoding="async" loading="lazy" />
              : <UserRound size={20} />}
        </span>
        <label>Nama personil<input className="hud-input" required minLength={2} maxLength={120} value={member.name} onChange={(event) => updateMember(index, { name: event.target.value })} placeholder="Nama lengkap peserta" /></label>
        <label>NISN<input className="hud-input" inputMode="numeric" maxLength={20} value={member.nisn} onChange={(event) => updateMember(index, { nisn: event.target.value.replace(/\D/g, '') })} placeholder="Nomor induk siswa nasional" /></label>
        <label className="participant-roster-upload"><span><Upload size={15} />{member.photo ? 'Ganti Foto' : member.id ? 'Ganti Foto' : 'Unggah Foto'}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
          const photo = event.target.files?.[0] || null;
          if (photo && photo.size > 2 * 1024 * 1024) {
            event.target.value = '';
            setError('Ukuran setiap foto maksimal 2 MB.');
            return;
          }
          updateMember(index, { photo });
          setError('');
        }} /><small>{member.photo?.name || (member.id ? 'Foto tersimpan · klik untuk mengganti' : 'JPEG, PNG, atau WebP · maks. 2 MB')}</small></label>
        <button className="participant-team-remove" type="button" aria-label={`Hapus personil ${index + 1}`} onClick={() => setRoster((current) => current.filter((_, memberIndex) => memberIndex !== index))}><Trash2 size={15} /></button>
      </div>)}
      {!roster.length && <div className="participant-empty participant-panel">Belum ada data personil. Tambahkan peserta lomba untuk melanjutkan daftar ulang.</div>}
    </div>
    <div className="participant-roster-actions">
      <button className="participant-outline-button" type="button" disabled={roster.length >= maxMembers} onClick={() => setRoster((current) => [...current, { name: '', nisn: '', photo: null }])}><Plus size={15} />Tambah Personil</button>
      <button className="participant-button" type="submit" disabled={busy || roster.length < 1}>{busy ? 'Menyimpan...' : 'Simpan Data Personil'}<Save size={15} /></button>
    </div>
  </form>;
}
