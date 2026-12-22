import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, Flag, Gavel, LoaderCircle, ShieldCheck, UserRound, X } from "lucide-react";

const roles = [
  { id: "PARTICIPANT", label: "Peserta", icon: UserRound },
  { id: "ORGANIZER", label: "Penyelenggara", icon: Flag },
  { id: "DEWAN_JURI", label: "Dewan Juri", icon: Gavel },
];

export default function AuthModal({ mode, setMode, close, error, resetToken, eventRegistration = false, joinedEventName = "", onCredentialAuth }) {
  const [role, setRole] = useState("PARTICIPANT");
  const [institution, setInstitution] = useState("");
  const [eventName, setEventName] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && !submitting) close();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [close, submitting]);

  const continueWithGoogle = () => {
    setFormError("");
    setSubmitting(true);
    window.location.assign("/api/auth/google");
  };

  const submitWithPassword = async (event) => {
    event.preventDefault();
    setFormError("");
    if (["register", "reset-password"].includes(mode) &&
        !/^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$/.test(password)) {
      setFormError("Password minimal 8 karakter dan harus mengandung huruf, angka, serta simbol.");
      return;
    }
    if (mode === "reset-password" && password !== confirmPassword) {
      setFormError("Konfirmasi password tidak sama.");
      return;
    }
    setSubmitting(true);
    try {
      const credentials = mode === "forgot-password"
        ? { phone: phone.trim() }
        : mode === "reset-password"
          ? { token: resetToken, password }
          : {
            ...(mode === "login" && email.includes("@") ? { role } : {}),
            ...(mode === "register" ? {
          name: name.trim(),
          role,
          phone: phone.trim(),
          ...(institution.trim() ? { institution: institution.trim() } : {}),
          ...(eventName.trim() ? { eventName: eventName.trim() } : {})
        } : {}),
        [mode === "login" ? "identifier" : "email"]: email.trim(),
        password
          };
      await onCredentialAuth(mode, credentials);
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = () => {
    setFormError("");
    setPassword("");
    setConfirmPassword("");
    setMode(mode === "register" ? "login" : "register");
  };

  const title = mode === "register" ? "Mulai baris yang baru."
    : mode === "forgot-password" ? "Lupa password?"
      : mode === "reset-password" ? "Buat password baru."
        : "Senang melihatmu lagi.";
  const passwordFieldLabel = mode === "reset-password" ? "Password baru" : "Password";
  const passwordHelp = "Minimal 8 karakter, dengan huruf, angka, dan simbol.";

  return <div className="modal-backdrop auth-backdrop" onMouseDown={(event) => {
    if (!submitting && event.target === event.currentTarget) close();
  }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-heading">
      <button className="modal-close min-h-11 min-w-11 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" onClick={close} type="button" aria-label="Tutup" disabled={submitting}><X size={19} /></button>
      <div className="auth-art">
        <div className="auth-brand"><img src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" /><span>Rekap Baris</span></div>
        <img className="auth-watermark" src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" />
        <div className="auth-art-copy"><span className="eyebrow">RUANG UNTUK SEMUA BARIS</span><h2>Yang penting,<br /><em>bergerak bersama.</em></h2><p>Satu platform untuk menyatukan energi di setiap event.</p></div>
        <div className="auth-art-footer"><ShieldCheck size={15} /> Login aman dengan username dan password</div>
      </div>
      <div className="auth-panel">
        <div className="auth-heading">
          <span className="eyebrow">REKAP BARIS / AKUN</span>
          <h2 id="auth-heading">{title}</h2>
          <p>{mode === "register" ? eventRegistration
            ? `Buat akun peserta untuk melanjutkan pendaftaran${joinedEventName ? ` ke ${joinedEventName}` : " event"}.`
            : "Lengkapi data sesuai peran, atau buat akun peserta melalui Google."
            : mode === "forgot-password" ? "Masukkan nomor WhatsApp yang terdaftar di akun Anda."
              : mode === "reset-password" ? "Tautan reset berlaku selama 60 menit."
              : "Masuk dengan username dan password. Akun peserta juga dapat memakai email atau nomor HP."}</p>
        </div>
        {(formError || error) && <div className="form-alert form-alert-error" role="alert">{formError || error}</div>}
        <form className="auth-form" onSubmit={submitWithPassword}>
          {mode === "register" && <>
            {!eventRegistration && <div className="role-picker">
              <span>Daftar sebagai</span>
              <div>{roles.map(({ id, label, icon: Icon }) => <button type="button" onClick={() => setRole(id)} className={`min-h-11 rounded-2xl transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${role === id ? "is-active !border-amber-400 !bg-amber-400/15" : ""}`} aria-pressed={role === id} key={id}><Icon size={17} />{label}</button>)}</div>
            </div>}
            <label className="auth-field">Nama lengkap<input autoComplete="name" maxLength="120" minLength="2" onChange={(event) => setName(event.target.value)} required value={name} /></label>
            <label className="auth-field">Nomor HP<input autoComplete="tel" maxLength="30" onChange={(event) => setPhone(event.target.value)} pattern="[+0-9 ()-]{8,30}" required title="Gunakan 8–15 digit nomor telepon." type="tel" value={phone} /></label>
            <small className="field-caption">Gunakan nomor WhatsApp aktif; format internasional disarankan, contoh +62812...</small>
            <label className="auth-field">{role === "DEWAN_JURI" ? "Asosiasi / Instansi Juri" : role === "ORGANIZER" ? "Instansi / Organisasi" : "Asal satuan"}<input autoComplete="organization" maxLength="120" onChange={(event) => setInstitution(event.target.value)} required value={institution} /></label>
            {role === "ORGANIZER" && <label className="auth-field">Nama event<input maxLength="150" onChange={(event) => setEventName(event.target.value)} required value={eventName} /></label>}
          </>}
          {mode === "login" && email.includes("@") && <div className="role-picker"><span>Jenis akun</span><div>{roles.map(({ id, label, icon: Icon }) => <button type="button" onClick={() => setRole(id)} className={`min-h-11 rounded-2xl transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${role === id ? "is-active !border-amber-400 !bg-amber-400/15" : ""}`} aria-pressed={role === id} key={id}><Icon size={17} />{label}</button>)}</div></div>}
          {(mode === "login" || mode === "register") && <label className="auth-field">
            {mode === "login" ? "Username / email / nomor HP" : "Email"}
            <input autoComplete={mode === "login" ? "username" : "email"} maxLength="254" onChange={(event) => setEmail(event.target.value)} placeholder={mode === "login" ? "Contoh: admin atau timrekap01" : ""} required type={mode === "login" ? "text" : "email"} value={email} />
          </label>}
          {mode === "forgot-password" && <label className="auth-field">Nomor WhatsApp terdaftar
            <input autoComplete="tel" maxLength="30" onChange={(event) => setPhone(event.target.value)} pattern="[+0-9 ()-]{8,30}" required title="Gunakan nomor HP terdaftar, idealnya dengan kode negara (contoh +62812...)." type="tel" value={phone} />
          </label>}
          {(mode === "login" || mode === "register" || mode === "reset-password") && <>
            <label className="auth-field">{passwordFieldLabel}
              <span className="password-input-wrap"><input autoComplete={mode === "login" ? "current-password" : "new-password"} maxLength="128" minLength={mode === "login" ? undefined : "8"} onChange={(event) => setPassword(event.target.value)} required type={showPassword ? "text" : "password"} value={password} /><button className="password-visibility !min-h-11 !min-w-11 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
            </label>
            {(mode === "register" || mode === "reset-password") && <small className="field-caption">{passwordHelp}</small>}
            {mode === "reset-password" && <label className="auth-field">Konfirmasi password<span className="password-input-wrap"><input autoComplete="new-password" maxLength="128" onChange={(event) => setConfirmPassword(event.target.value)} required type={showConfirmPassword ? "text" : "password"} value={confirmPassword} /><button className="password-visibility !min-h-11 !min-w-11 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" type="button" onClick={() => setShowConfirmPassword((visible) => !visible)} aria-label={showConfirmPassword ? "Sembunyikan konfirmasi password" : "Tampilkan konfirmasi password"} aria-pressed={showConfirmPassword}>{showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>}
          </>}
          <button className="button button-primary auth-submit !rounded-full !min-h-11 !bg-gradient-to-b !from-amber-300 !via-amber-400 !to-amber-500 !text-slate-950 !border !border-amber-300/70 !font-bold hover:!from-amber-200 hover:!via-amber-300 hover:!to-amber-400 hover:!shadow-gold active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" disabled={submitting} type="submit">
            {submitting ? <><LoaderCircle className="animate-spin" size={16} aria-hidden="true" /> Memproses...</> : <>{mode === "register" ? "Daftar" : mode === "forgot-password" ? "Kirim link via WhatsApp" : mode === "reset-password" ? "Simpan password" : "Masuk"}<ArrowRight size={16} /></>}
          </button>
          {mode === "login" && <p className="auth-switch"><button className="min-h-11 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" type="button" onClick={() => { setFormError(""); setMode("forgot-password"); }}>Lupa password?</button></p>}
          {(mode === "login" || mode === "register") && <>
            {mode === "login" && <div className="auth-divider"><span>atau</span></div>}
            {mode === "register" && <div className="auth-divider"><span>atau</span></div>}
            <button className="button google-submit !rounded-full !min-h-11 !bg-white !text-slate-900 !border !border-slate-300 hover:!border-amber-400 hover:!bg-slate-50 dark:!bg-slate-800 dark:!text-slate-100 dark:!border-white/20 dark:hover:!border-amber-400/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" disabled={submitting} onClick={continueWithGoogle} type="button">
              {submitting ? <LoaderCircle className="animate-spin" size={16} aria-hidden="true" /> : <span className="google-mark" aria-hidden="true">G</span>}{submitting ? "Mengalihkan..." : mode === "register" ? "Daftar dengan Google sebagai peserta" : "Masuk dengan Google"}
            </button>
          </>}
          {mode === "register" && <p className="auth-consent">{eventRegistration ? "Setelah masuk atau membuat akun, Anda akan mengisi data regu dan mengunggah bukti pembayaran untuk melanjutkan." : role === "PARTICIPANT" ? "Akun peserta langsung aktif; akun penyelenggara dan Dewan Juri menunggu persetujuan Admin/Tim Rekap." : "Akun " + (role === "DEWAN_JURI" ? "Dewan Juri" : "penyelenggara") + " menunggu persetujuan Admin/Tim Rekap."}</p>}
          {mode !== "reset-password" && <p className="auth-switch">
            {mode === "register" ? "Sudah punya akun?" : mode === "login" ? "Belum punya akun?" : "Ingat password?"}{" "}
            <button className="min-h-11 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" type="button" onClick={() => {
              if (mode === "register" || mode === "login") switchMode();
              else setMode("login");
            }}>{mode === "register" || mode === "login" ? mode === "register" ? "Masuk" : "Daftar" : "Kembali ke masuk"}</button>
          </p>}
        </form>
      </div>
    </section>
  </div>;
}
