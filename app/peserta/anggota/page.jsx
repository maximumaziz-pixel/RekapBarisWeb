'use client';

import { useEffect, useMemo, useState } from 'react';
import { Camera, Pencil, Plus, Search, Trash2, UsersRound, X } from 'lucide-react';
import ClientPortal from '../../../src/components/ClientPortal.jsx';

const positions = [
  ['DANTON', 'Danton'],
  ['PASUKAN', 'Pasukan'],
  ['PELATIH', 'Pelatih'],
  ['MANAJER', 'Manajer'],
];
const genders = [
  ['LAKI_LAKI', 'Laki-laki'],
  ['PEREMPUAN', 'Perempuan'],
];

const emptyForm = {
  id: '',
  fullName: '',
  nisn: '',
  gender: '',
  defaultPosition: 'PASUKAN',
  photoUrl: '',
  photoKey: '',
  photoFile: null,
  removePhoto: false,
};

function initials(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toLocaleUpperCase('id-ID') || '?';
}

function MemberPhoto({ src, name, alt }) {
  const [failedSrc, setFailedSrc] = useState('');
  return src && failedSrc !== src
    ? <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailedSrc(src)} />
    : <span aria-hidden="true">{initials(name)}</span>;
}

async function readResponse(response, fallback) {
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || fallback);
  return result;
}

export default function ParticipantMembersPage() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [positionFilter, setPositionFilter] = useState('ALL');
  const [form, setForm] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [formError, setFormError] = useState('');

  const loadMembers = async () => {
    setLoadError('');
    try {
      const response = await fetch('/api/participant/members', {
        credentials: 'include',
        cache: 'no-store',
      });
      const result = await readResponse(response, 'Data anggota tidak dapat dimuat.');
      setMembers(Array.isArray(result.members) ? result.members : []);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Data anggota tidak dapat dimuat.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMembers();
  }, []);

  useEffect(() => {
    if (!form?.photoFile) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(form.photoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [form?.photoFile]);

  const visibleMembers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id-ID');
    return members.filter((member) => {
      const matchesPosition = positionFilter === 'ALL' || member.defaultPosition === positionFilter;
      const matchesSearch = !query
        || member.fullName.toLocaleLowerCase('id-ID').includes(query)
        || String(member.nisn || '').toLocaleLowerCase('id-ID').includes(query);
      return matchesPosition && matchesSearch;
    });
  }, [members, positionFilter, search]);

  const openNewForm = () => {
    setForm({ ...emptyForm });
    setFormError('');
  };

  const openEditForm = (member) => {
    setForm({
      ...emptyForm,
      ...member,
      nisn: member.nisn || '',
      gender: member.gender || '',
      defaultPosition: member.defaultPosition || 'PASUKAN',
      photoFile: null,
      removePhoto: false,
    });
    setFormError('');
  };

  const closeForm = () => {
    if (saving) return;
    setForm(null);
    setFormError('');
  };

  const saveMember = async (event) => {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        fullName: form.fullName,
        nisn: form.nisn,
        gender: form.gender || null,
        defaultPosition: form.defaultPosition,
      };
      const isEditing = Boolean(form.id);
      const response = await fetch(isEditing
        ? `/api/participant/members/${encodeURIComponent(form.id)}`
        : '/api/participant/members', {
        method: isEditing ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await readResponse(response, 'Data anggota tidak dapat disimpan.');
      const savedMember = result.member;
      setForm((current) => ({ ...current, id: savedMember.id, photoUrl: savedMember.photoUrl || '' }));

      if (form.photoFile) {
        const photo = new FormData();
        photo.set('photo', form.photoFile);
        const photoResponse = await fetch(`/api/participant/members/${encodeURIComponent(savedMember.id)}/photo`, {
          method: 'POST',
          credentials: 'include',
          body: photo,
        });
        const photoResult = await readResponse(photoResponse, 'Data anggota tersimpan, tetapi foto gagal diunggah.');
        setForm((current) => ({ ...current, photoUrl: photoResult.photoUrl || '', photoKey: '' }));
      } else if (form.removePhoto && form.photoUrl) {
        const photoResponse = await fetch(`/api/participant/members/${encodeURIComponent(savedMember.id)}/photo`, {
          method: 'DELETE',
          credentials: 'include',
        });
        await readResponse(photoResponse, 'Foto anggota tidak dapat dihapus.');
        setForm((current) => ({ ...current, photoUrl: '', photoKey: '' }));
      }

      await loadMembers();
      setForm(null);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Data anggota tidak dapat disimpan.');
      await loadMembers();
    } finally {
      setSaving(false);
    }
  };

  const deleteMember = async (member) => {
    const confirmed = window.confirm(
      `Hapus ${member.fullName} dari Data Anggota?\nRiwayat event yang sudah terdaftar tidak akan berubah.`,
    );
    if (!confirmed) return;
    setDeletingId(member.id);
    setLoadError('');
    try {
      const response = await fetch(`/api/participant/members/${encodeURIComponent(member.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      await readResponse(response, 'Anggota tidak dapat dihapus.');
      await loadMembers();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Anggota tidak dapat dihapus.');
    } finally {
      setDeletingId('');
    }
  };

  const selectPhoto = (file) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setFormError('Foto harus berupa JPG, PNG, atau WebP dengan ukuran maksimal 2 MB.');
      return;
    }
    setForm((current) => ({ ...current, photoFile: file, removePhoto: false }));
    setFormError('');
  };

  return <section className="team-members-page">
    <header className="team-members-header">
      <div>
        <span className="team-members-eyebrow"><UsersRound size={15} /> BANK ANGGOTA</span>
        <h1>Data Anggota</h1>
        <p>Simpan data pasukan untuk digunakan kembali pada pendaftaran event berikutnya.</p>
      </div>
      <button type="button" className="button button-primary" onClick={openNewForm}>
        <Plus size={17} /> Tambah Anggota
      </button>
    </header>

    {loadError && <div className="form-alert form-alert-error" role="alert">{loadError}</div>}

    <section className="team-members-toolbar" aria-label="Cari dan filter anggota">
      <label className="team-members-search">
        <Search size={17} aria-hidden="true" />
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama atau NISN" aria-label="Cari nama atau NISN" />
      </label>
      <label className="team-members-filter">
        <span>Posisi</span>
        <select value={positionFilter} onChange={(event) => setPositionFilter(event.target.value)} aria-label="Filter posisi">
          <option value="ALL">Semua</option>
          {positions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <span className="team-members-count">{members.length} anggota</span>
    </section>

    {loading
      ? <div className="team-members-empty" role="status">Memuat Data Anggota...</div>
      : visibleMembers.length
        ? <div className="team-members-grid">
          {visibleMembers.map((member) => <article className="team-member-card" key={member.id}>
            <div className="team-member-card-top">
              <span className="team-member-photo">
                <MemberPhoto src={member.photoUrl} name={member.fullName} alt={`Foto ${member.fullName}`} />
              </span>
              <span className="team-member-position">{positions.find(([value]) => value === member.defaultPosition)?.[1] || 'Pasukan'}</span>
            </div>
            <h2 title={member.fullName}>{member.fullName}</h2>
            <p className="team-member-nisn">{member.nisn ? `NISN ${member.nisn}` : 'NISN belum diisi'}</p>
            <div className="team-member-card-actions">
              <button type="button" onClick={() => openEditForm(member)} aria-label={`Edit ${member.fullName}`}><Pencil size={14} /> Edit</button>
              <button type="button" className="is-danger" onClick={() => { void deleteMember(member); }} disabled={deletingId === member.id} aria-label={`Hapus ${member.fullName}`}>
                <Trash2 size={14} />{deletingId === member.id ? '...' : 'Hapus'}
              </button>
            </div>
          </article>)}
        </div>
        : <div className="team-members-empty">
          <UsersRound size={26} />
          <strong>{members.length ? 'Tidak ada anggota yang cocok' : 'Belum ada Data Anggota'}</strong>
          <span>{members.length ? 'Ubah kata pencarian atau filter posisi.' : 'Tambahkan anggota untuk mulai membangun bank data pasukan.'}</span>
        </div>}

    {form && <ClientPortal><div className="team-member-modal-layer" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) closeForm();
    }}>
      <section className="team-member-modal" role="dialog" aria-modal="true" aria-labelledby="team-member-form-title">
        <header>
          <div>
            <span className="team-members-eyebrow">BANK ANGGOTA</span>
            <h2 id="team-member-form-title">{form.id ? 'Edit Anggota' : 'Tambah Anggota'}</h2>
          </div>
          <button type="button" className="team-member-modal-close" onClick={closeForm} aria-label="Tutup form anggota" disabled={saving}><X size={19} /></button>
        </header>
        {formError && <div className="form-alert form-alert-error" role="alert">{formError}</div>}
        <form onSubmit={saveMember}>
          <div className="team-member-photo-control">
            <span className="team-member-photo team-member-photo-large">
              <MemberPhoto
                src={previewUrl || (form.photoUrl && !form.removePhoto ? form.photoUrl : '')}
                name={form.fullName}
                alt={previewUrl ? 'Pratinjau foto anggota' : 'Foto anggota tersimpan'}
              />
            </span>
            <div>
              <label className="team-member-photo-button"><Camera size={15} />{form.photoUrl ? 'Ganti Foto' : 'Unggah Foto'}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
                  selectPhoto(event.target.files?.[0] || null);
                  event.target.value = '';
                }} />
              </label>
              <small>JPG, PNG, WebP · maksimal 2 MB</small>
              {form.photoUrl && <button type="button" className="team-member-remove-photo" onClick={() => setForm((current) => ({ ...current, photoFile: null, removePhoto: true }))}>Hapus foto</button>}
            </div>
          </div>
          <label className="team-member-form-field">Nama Lengkap
            <input autoFocus required minLength="2" maxLength="120" value={form.fullName} onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))} placeholder="Nama sesuai identitas" />
          </label>
          <label className="team-member-form-field">NISN <span>Opsional</span>
            <input inputMode="numeric" maxLength="20" value={form.nisn || ''} onChange={(event) => setForm((current) => ({ ...current, nisn: event.target.value.replace(/\D/g, '') }))} placeholder="Nomor induk siswa" />
          </label>
          <label className="team-member-form-field">Jenis Kelamin <span>Opsional</span>
            <select value={form.gender || ''} onChange={(event) => setForm((current) => ({ ...current, gender: event.target.value }))}>
              <option value="">Pilih jenis kelamin</option>
              {genders.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="team-member-form-field">Posisi Default
            <select required value={form.defaultPosition} onChange={(event) => setForm((current) => ({ ...current, defaultPosition: event.target.value }))}>
              {positions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <footer>
            <button type="button" className="button button-outline" onClick={closeForm} disabled={saving}>Batal</button>
            <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Anggota'}</button>
          </footer>
        </form>
      </section>
    </div></ClientPortal>}
  </section>;
}
