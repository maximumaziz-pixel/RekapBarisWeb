'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import ThemeSwitcher from '../../components/ThemeSwitcher';

const verificationMessage = 'Akun Anda sedang dalam proses verifikasi oleh Admin';

function safeReturnTo(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '';
  try {
    const target = new URL(value, window.location.origin);
    return target.origin === window.location.origin
      ? `${target.pathname}${target.search}${target.hash}`
      : '';
  } catch {
    return '';
  }
}

function loginErrorMessage(message) {
  const normalized = String(message || '').toLowerCase();
  if (normalized.includes('ditolak')) return 'Akun Anda ditolak. Silakan hubungi Admin Rekap Baris.';
  if (normalized.includes('verifikasi') || normalized.includes('menunggu persetujuan') || normalized.includes('belum disetujui')) return verificationMessage;
  if (normalized.includes('password salah') || normalized.includes('tidak sesuai')) {
    return 'Email, nomor WhatsApp, atau password tidak sesuai.';
  }
  return message || 'Login tidak dapat diproses. Periksa data dan status akun Anda.';
}

export default function LoginPage() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [resetPhone, setResetPhone] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetComplete, setResetComplete] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [returnTo, setReturnTo] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setReturnTo(safeReturnTo(params.get('returnTo')));
    const token = params.get('resetToken') || '';
    setResetToken(token);
    if (token) window.history.replaceState(null, '', `${window.location.pathname}${params.get('returnTo') ? `?returnTo=${encodeURIComponent(safeReturnTo(params.get('returnTo')))}` : ''}`);
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Login gagal (HTTP ${response.status}).`);
      window.location.assign(returnTo || '/auth/redirect');
    } catch (loginError) {
      setError(loginErrorMessage(loginError instanceof Error ? loginError.message : ''));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitForgotPassword(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: resetPhone.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Permintaan reset password gagal.');
      setForgotSent(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Permintaan reset password gagal.');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitResetPassword(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, password: newPassword }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Reset password gagal.');
      setResetComplete(true);
      setResetToken('');
      setNewPassword('');
      window.history.replaceState(null, '', '/login');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Reset password gagal.');
    } finally {
      setSubmitting(false);
    }
  }

  async function loginWithGoogle() {
    setError('');
    setSubmitting(true);
    try {
      window.sessionStorage.setItem('rb-google-return-to', returnTo || '/auth/redirect');
    } catch {
      // OAuth still works when browser storage is unavailable.
    }
    window.location.assign('/api/auth/google');
  }

  const isResetMode = Boolean(resetToken) && !resetComplete;

  return <main className="auth-page-shell">
    <section className="auth-page-card hud-card">
      <aside className="auth-page-aside">
        <Link href="/" className="auth-page-logo"><img src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" /><span>REKAP BARIS</span></Link>
        <div><span className="auth-page-eyebrow">RUANG UNTUK SEMUA BARIS</span><h1>Selamat Datang<br /><em>Kembali.</em></h1><p>Satu pintu untuk mengelola event, penilaian, tiket, dan komunitas Rekap Baris.</p></div>
        <div className="auth-page-trust"><ShieldCheck size={17} /> Akun dilindungi dan diverifikasi Admin</div>
      </aside>
      <section className="auth-page-form-panel">
        <div className="auth-page-heading-row">
          <span className="auth-page-eyebrow">REKAP BARIS / {isResetMode || forgotMode ? 'RESET PASSWORD' : 'MASUK'}</span>
          <ThemeSwitcher compact className="hud-theme-switcher--nav" />
        </div>
        <h2>{isResetMode ? 'Buat Password Baru' : resetComplete ? 'Password Diperbarui' : forgotMode ? 'Lupa Password?' : 'Masuk ke Akun'}</h2>
        <p className="auth-page-intro">{isResetMode ? 'Masukkan password baru untuk akun Anda.' : resetComplete ? 'Password berhasil diperbarui. Silakan masuk.' : forgotMode ? 'Masukkan nomor WhatsApp akun. Jika terdaftar, tautan reset akan dikirim.' : 'Gunakan email atau nomor WhatsApp yang terdaftar.'}</p>
        {error && <div className="auth-page-alert" role="alert">{error}</div>}
        {isResetMode ? <form className="auth-page-form" onSubmit={submitResetPassword}>
          <label>Password Baru
            <input className="hud-input" autoComplete="new-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required minLength={8} maxLength={128} />
          </label>
          <button className="auth-page-primary" type="submit" disabled={submitting}>{submitting ? 'Menyimpan...' : 'Simpan Password'}<ArrowRight size={17} /></button>
        </form> : resetComplete ? <p className="auth-page-switch"><Link href="/login">Kembali ke Login</Link></p> : forgotMode ? <form className="auth-page-form" onSubmit={submitForgotPassword}>
          <label>Nomor WhatsApp Terdaftar
            <input className="hud-input" autoComplete="tel" type="tel" value={resetPhone} onChange={(event) => { setResetPhone(event.target.value); setForgotSent(false); }} required minLength={8} maxLength={30} placeholder="08xxxxxxxxxx" />
          </label>
          <button className="auth-page-primary" type="submit" disabled={submitting}>{submitting ? 'Mengirim...' : 'Kirim Tautan Reset'}<ArrowRight size={17} /></button>
          {forgotSent && <div className="auth-page-success" role="status">Jika nomor terdaftar, instruksi reset password akan dikirim melalui WhatsApp.</div>}
          <p className="auth-page-switch"><button type="button" onClick={() => { setForgotMode(false); setError(''); }}>Kembali ke Login</button></p>
        </form> : <>
          <form className="auth-page-form" onSubmit={submit}>
            <label>Email atau Nomor WhatsApp
              <input className="hud-input" autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} required maxLength={254} placeholder="nama@email.com / 08xxxxxxxxxx" />
            </label>
            <label>Password
              <span className="auth-page-password">
                <input className="hud-input" autoComplete="current-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} required maxLength={128} />
                <button type="button" aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </span>
            </label>
            <button className="auth-page-forgot" type="button" onClick={() => { setForgotMode(true); setError(''); }}>Lupa Password?</button>
            <button className="auth-page-primary" type="submit" disabled={submitting}>{submitting ? 'Memeriksa akun...' : 'Masuk'}<ArrowRight size={17} /></button>
          </form>
          <div className="auth-page-divider"><span>atau</span></div>
          <button className="auth-page-google" type="button" onClick={loginWithGoogle} disabled={submitting}><b aria-hidden="true">G</b> Masuk dengan Akun Google</button>
          <p className="auth-page-switch">Belum memiliki akun? <Link href={returnTo ? `/register?returnTo=${encodeURIComponent(returnTo)}` : '/register'}>Daftar sekarang</Link></p>
        </>}
      </section>
    </section>
  </main>;
}
