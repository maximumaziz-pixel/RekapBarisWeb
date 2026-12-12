'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';

const verificationMessage = 'Akun Anda sedang dalam proses verifikasi oleh Admin';

export default function LoginPage() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [resetPhone, setResetPhone] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await signIn('credentials', {
        identifier: identifier.trim(),
        password,
        redirect: false,
        callbackUrl: '/auth/redirect',
      });
      if (result?.error) {
        const code = result.code || (result.url ? new URL(result.url).searchParams.get('code') : '');
        setError(code === 'account_rejected'
          ? 'Akun Anda ditolak. Silakan hubungi Admin Rekap Baris.'
          : code === 'verification_pending' || result.error.toLowerCase().includes('verifikasi')
            ? verificationMessage
            : decodeURIComponent(result.error).includes('CredentialsSignin')
          ? 'Email, nomor WhatsApp, atau password tidak sesuai.'
          : 'Login tidak dapat diproses. Periksa data dan status akun Anda.');
      } else if (result?.url) {
        window.location.assign(result.url);
      }
    } catch (loginError) {
      const message = loginError instanceof Error ? loginError.message : '';
      setError(message.toLowerCase().includes('ditolak')
        ? 'Akun Anda ditolak. Silakan hubungi Admin Rekap Baris.'
        : message.toLowerCase().includes('verifikasi') ? verificationMessage : 'Login tidak dapat diproses. Silakan coba kembali.');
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: resetPhone.trim(), method: 'whatsapp' }),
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

  async function loginWithGoogle() {
    setError('');
    setSubmitting(true);
    try {
      await signIn('google', { callbackUrl: '/auth/redirect' });
    } catch {
      setError('Login Google tidak dapat dimulai. Silakan coba kembali.');
      setSubmitting(false);
    }
  }

  return <main className="auth-page-shell">
    <section className="auth-page-card hud-card">
      <aside className="auth-page-aside">
        <Link href="/" className="auth-page-logo"><img src="/assets/logo.png" alt="Rekap Baris" decoding="async" /></Link>
        <div><span className="auth-page-eyebrow">RUANG UNTUK SEMUA BARIS</span><h1>Selamat Datang<br /><em>Kembali.</em></h1><p>Satu pintu untuk mengelola event, penilaian, tiket, dan komunitas Rekap Baris.</p></div>
        <div className="auth-page-trust"><ShieldCheck size={17} /> Akun dilindungi dan diverifikasi Admin</div>
      </aside>
      <section className="auth-page-form-panel">
        <span className="auth-page-eyebrow">REKAP BARIS / {forgotMode ? 'RESET PASSWORD' : 'MASUK'}</span>
        <h2>{forgotMode ? 'Lupa Password?' : 'Masuk ke Akun'}</h2>
        <p className="auth-page-intro">{forgotMode ? 'Masukkan nomor WhatsApp akun. Jika terdaftar, tautan reset akan dikirim.' : 'Gunakan email atau nomor WhatsApp yang terdaftar.'}</p>
        {error && <div className="auth-page-alert" role="alert">{error}</div>}
        {forgotMode ? <form className="auth-page-form" onSubmit={submitForgotPassword}>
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
          <p className="auth-page-switch">Belum memiliki akun? <Link href="/register">Daftar sekarang</Link></p>
        </>}
      </section>
    </section>
  </main>;
}
