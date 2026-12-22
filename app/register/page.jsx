'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, FileUp, Home, LoaderCircle, ShieldCheck } from 'lucide-react';
import ThemeSwitcher from '../../components/ThemeSwitcher';

async function parseJsonSafe(response) {
  if (!(response.headers.get('content-type') || '').toLowerCase().includes('application/json')) return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

const accountTypes = [
  { id: 'PARTICIPANT', label: 'Peserta', description: 'Mendaftar sebagai peserta lomba.' },
  { id: 'ORGANIZER', label: 'Penyelenggara', description: 'Mengelola dan mengajukan event.' },
  { id: 'DEWAN_JURI', label: 'Dewan Juri', description: 'Melakukan penilaian sebagai dewan juri event.' },
];

export default function RegisterPage() {
  const [role, setRole] = useState('PARTICIPANT');
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', institution: '', eventName: '' });
  const [identityDocument, setIdentityDocument] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [returnTo, setReturnTo] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const successRef = useRef(null);
  const identityDocumentRef = useRef(null);
  const passwordValid = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$/.test(form.password);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get('returnTo');
    if (value?.startsWith('/') && !value.startsWith('//')) setReturnTo(value);
  }, []);

  useEffect(() => {
    if (success) successRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [success]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError('');
    setSuccess('');
    if (!identityDocument) {
      setError('Unggah berkas identitas atau kartu pelajar untuk proses verifikasi.');
      return;
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$/.test(form.password)) {
      setError('Password minimal 8 karakter dan harus mengandung huruf, angka, serta simbol.');
      return;
    }
    const data = new FormData();
    Object.entries({ ...form, role }).forEach(([key, value]) => data.set(key, value));
    data.set('identityDocument', identityDocument);

    setSubmitting(true);
    try {
      const response = await fetch('/api/participant/register', { method: 'POST', body: data });
      const result = await parseJsonSafe(response);
      if (!response.ok) throw new Error(result?.error || 'Pendaftaran gagal. Periksa data Anda.');
      setSuccess(result?.message || 'Pendaftaran berhasil. Akun Anda sedang dalam proses verifikasi oleh Admin.');
      setForm({ name: '', email: '', password: '', phone: '', institution: '', eventName: '' });
      setIdentityDocument(null);
      if (identityDocumentRef.current) identityDocumentRef.current.value = '';
      formElement.reset();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Pendaftaran tidak dapat diproses.');
    } finally {
      setSubmitting(false);
    }
  }

  return <main className="auth-page-shell auth-register-shell">
    <section className="auth-page-card auth-register-card hud-card">
      <aside className="auth-page-aside">
        <Link href="/" className="auth-page-logo"><img src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" /><span>REKAP BARIS</span></Link>
        <div><span className="auth-page-eyebrow">GABUNG BERSAMA KAMI</span><h1>Setiap Baris<br /><em>Punya Cerita.</em></h1><p>Buat akun Rekap Baris dan ikut bergerak membangun kompetisi yang tertata, transparan, dan seru.</p></div>
        <div className="auth-page-trust"><ShieldCheck size={17} /> Identitas diverifikasi untuk menjaga kepercayaan</div>
      </aside>
      <section className="auth-page-form-panel auth-register-form-panel">
        <div className="auth-page-heading-row">
          <span className="auth-page-eyebrow">REKAP BARIS / REGISTRASI</span>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/" className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-slate-700 hover:bg-amber-400/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 dark:text-slate-200" aria-label="Kembali ke Beranda"><Home size={17} aria-hidden="true" /><span>Beranda</span></Link>
            <ThemeSwitcher compact className="hud-theme-switcher--nav" />
          </div>
        </div>
        <h2>Buat Akun Baru</h2>
        <p className="auth-page-intro">Pilih jenis akun dan lengkapi data. Akun peserta dan penyelenggara aktif langsung; akun Dewan Juri menunggu persetujuan Admin.</p>
        {error && <div className="auth-page-alert" role="alert">{error}</div>}
        {success && <div ref={successRef} className="auth-page-success" role="status" tabIndex={-1}>{success}<div><Link href={returnTo ? `/login?returnTo=${encodeURIComponent(returnTo)}` : '/login'}>Lanjut ke halaman login</Link></div></div>}
        <form className="auth-page-form" onSubmit={submit}>
          <fieldset className="auth-role-picker">
            <legend>Daftar sebagai</legend>
            <div className="!grid !grid-cols-1 gap-2.5 sm:!grid-cols-3">{accountTypes.map((type) => <button className={`min-h-11 rounded-2xl transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${role === type.id ? 'is-selected !border-amber-400 !bg-amber-400/15 dark:!bg-amber-400/15' : ''}`} type="button" key={type.id} aria-pressed={role === type.id} onClick={() => setRole(type.id)}><strong>{type.label}</strong><small>{type.description}</small></button>)}</div>
          </fieldset>
          <label>Nama Lengkap
            <input className="hud-input min-h-11" autoComplete="name" value={form.name} onChange={(event) => update('name', event.target.value)} required minLength={2} maxLength={120} />
          </label>
          <div className="auth-register-grid">
            <label>Email
              <input className="hud-input min-h-11" autoComplete="email" type="email" value={form.email} onChange={(event) => update('email', event.target.value)} required maxLength={254} />
            </label>
            <label>No. WhatsApp / Telepon
              <input className="hud-input min-h-11" autoComplete="tel" type="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} required minLength={8} maxLength={30} placeholder="08xxxxxxxxxx" />
            </label>
          </div>
          <label>Password
            <span className="relative flex items-center">
              <input className="hud-input min-h-11 pr-12" autoComplete="new-password" type={showPassword ? 'text' : 'password'} value={form.password} onChange={(event) => update('password', event.target.value)} required minLength={8} maxLength={128} />
              <button className="absolute right-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" type="button" aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </span>
            <small className={passwordValid ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'} aria-live="polite">Password {passwordValid ? 'memenuhi syarat' : 'memerlukan minimal 8 karakter, huruf, angka, dan simbol'}.</small>
          </label>
          {role === 'DEWAN_JURI' && <label>Asosiasi / Instansi Juri
            <input className="hud-input min-h-11" autoComplete="organization" value={form.institution} onChange={(event) => update('institution', event.target.value)} required minLength={2} maxLength={120} />
          </label>}
          {role !== 'ORGANIZER' && role !== 'DEWAN_JURI' && <label>Instansi / Sekolah <span className="auth-field-optional">(Opsional)</span>
            <input className="hud-input min-h-11" autoComplete="organization" value={form.institution} onChange={(event) => update('institution', event.target.value)} maxLength={120} />
          </label>}
          {role === 'ORGANIZER' && <>
            <label>Instansi / Organisasi
              <input className="hud-input min-h-11" autoComplete="organization" value={form.institution} onChange={(event) => update('institution', event.target.value)} required maxLength={120} />
            </label>
            <label>Nama Event yang Diajukan
              <input className="hud-input min-h-11" value={form.eventName} onChange={(event) => update('eventName', event.target.value)} required maxLength={150} />
            </label>
          </>}
          <label className="auth-document-upload">Berkas Identitas / Kartu Pelajar
            <span><FileUp size={19} /><strong>{identityDocument?.name || 'Pilih berkas untuk verifikasi'}</strong><small>JPG, PNG, WebP, atau PDF · Maksimal 5 MB</small></span>
            <input ref={identityDocumentRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required onChange={(event) => {
              const file = event.target.files?.[0] || null;
              if (!file) {
                setIdentityDocument(null);
                return;
              }
              const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
              if (!allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
                event.target.value = '';
                setIdentityDocument(null);
                setError('Pilih berkas identitas JPG, PNG, WebP, atau PDF dengan ukuran maksimal 5 MB.');
                return;
              }
              setError('');
              setIdentityDocument(file);
            }} />
          </label>
          <button className="auth-page-primary !rounded-full !min-h-11 sm:!min-h-12 !bg-gradient-to-b !from-amber-300 !via-amber-400 !to-amber-500 !text-slate-950 !border !border-amber-300/70 !font-bold hover:!from-amber-200 hover:!via-amber-300 hover:!to-amber-400 hover:!shadow-gold active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 disabled:!opacity-60" type="submit" disabled={submitting}>{submitting ? <><LoaderCircle className="animate-spin" size={17} aria-hidden="true" /> Membuat akun...</> : <>Daftar &amp; Buat Akun<ArrowRight size={17} /></>}</button>
          <p className="auth-register-consent">
            {role === 'DEWAN_JURI'
              ? 'Akun Dewan Juri menunggu verifikasi Admin/Tim Rekap sebelum dapat digunakan.'
              : role === 'ORGANIZER'
                ? 'Akun penyelenggara langsung aktif. Event yang diajukan tetap menunggu verifikasi Admin/Tim Rekap.'
                : 'Akun peserta langsung aktif setelah pendaftaran.'}
          </p>
        </form>
        <p className="auth-page-switch">Sudah memiliki akun? <Link href={returnTo ? `/login?returnTo=${encodeURIComponent(returnTo)}` : '/login'}>Masuk</Link></p>
      </section>
    </section>
  </main>;
}
