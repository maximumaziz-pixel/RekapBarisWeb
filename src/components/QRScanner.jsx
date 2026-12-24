import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Check, CheckCircle2, Eye, QrCode, ScanLine, Search, X, XCircle } from "lucide-react";
import IconButton from "./IconButton.jsx";

export default function QRScanner({ onRequest, allowedTypes = ["registration", "ticket"] }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [tab, setTab] = useState(allowedTypes.includes("registration") ? "registration" : "ticket");
  const [token, setToken] = useState("");
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [matches, setMatches] = useState([]);
  const [searching, setSearching] = useState(false);

  const playFeedback = (success) => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = success ? "sine" : "triangle";
      oscillator.frequency.value = success ? 880 : 220;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.22, context.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + (success ? 0.18 : 0.34));
      oscillator.connect(gain);
      gain.connect(context.destination);
      void context.resume().then(() => {
        oscillator.start();
        oscillator.stop(context.currentTime + (success ? 0.18 : 0.34));
      }).catch((soundError) => {
        console.warn("Feedback suara QR diblokir oleh browser.", soundError);
        void context.close();
      });
      oscillator.onended = () => { void context.close(); };
    } catch (soundError) {
      console.warn("Feedback suara QR tidak tersedia.", soundError);
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setScanning(false);
  };

  const validate = async (rawToken = token) => {
    const value = rawToken.trim();
    if (!value) {
      setError("Pindai QR atau masukkan token terlebih dahulu.");
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const path = tab === "registration" ? "/scan/re-registration" : "/scan/ticket";
      const response = await onRequest(path, {
        method: "POST",
        body: JSON.stringify({ token: value })
      });
      setResult({ valid: true, message: response.message, details: response.registration || response.ticket });
      playFeedback(true);
      setToken("");
    } catch (requestError) {
      const message = requestError.message || "QR tidak dapat divalidasi.";
      const status = /kedaluwarsa|belum berlaku/i.test(message)
        ? "expired"
        : /sudah pernah|sudah di-scan|telah digunakan|baru saja di-scan/i.test(message)
          ? "already-used"
          : "invalid";
      setResult({ valid: false, status, message });
      playFeedback(false);
    } finally {
      setBusy(false);
    }
  };

  const searchManually = async () => {
    const query = searchQuery.trim();
    if (query.length < 2) {
      setError("Masukkan minimal 2 karakter untuk pencarian.");
      return;
    }
    setSearching(true);
    setError("");
    setMatches([]);
    try {
      const response = await onRequest("/scan/search", {
        method: "POST",
        body: JSON.stringify({ type: tab, query })
      });
      setMatches(response.matches || []);
      if (!response.matches?.length) setError("Tidak ada peserta atau tiket yang cocok dengan pencarian.");
    } catch (searchError) {
      setError(searchError.message || "Pencarian manual gagal.");
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    setError("");
    setResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Peramban ini tidak menyediakan akses kamera. Masukkan token QR secara manual.");
      return;
    }
    if (!("BarcodeDetector" in window)) {
      setError("Pemindaian QR kamera belum didukung peramban ini. Masukkan token QR secara manual.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      if (!videoRef.current) {
        stopCamera();
        return;
      }
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      setScanning(true);
      const detect = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes[0]?.rawValue) {
            const scanned = codes[0].rawValue;
            setToken(scanned);
            stopCamera();
            await validate(scanned);
            return;
          }
        } catch (scanError) {
          setError(`Kamera gagal membaca QR: ${scanError.message}`);
          stopCamera();
          return;
        }
        if (streamRef.current) window.setTimeout(detect, 250);
      };
      void detect();
    } catch (cameraError) {
      stopCamera();
      setError(`Kamera tidak dapat dibuka: ${cameraError.message}`);
    }
  };

  return <section className="dashboard-config-card qr-scanner-panel">
    <header className="dashboard-config-heading">
      <span className="dashboard-config-icon"><ScanLine size={19} /></span>
      <div><span className="eyebrow">PEMINDAIAN QR</span><h2>QR Scanner</h2><p>{tab === "registration" ? "Mode Daftar Ulang: pindai QR tim yang berkasnya telah disetujui." : "Mode Ticketing: pindai QR tiket penonton untuk check-in."}</p></div>
    </header>
    <div className="qr-scanner-tabs" role="tablist" aria-label="Jenis QR yang dipindai">
      {allowedTypes.includes("ticket") && <button type="button" role="tab" aria-selected={tab === "ticket"} className={tab === "ticket" ? "is-active" : ""} onClick={() => { stopCamera(); setTab("ticket"); setToken(""); setSearchQuery(""); setMatches([]); setResult(null); setError(""); }}>Ticketing</button>}
      {allowedTypes.includes("registration") && <button type="button" role="tab" aria-selected={tab === "registration"} className={tab === "registration" ? "is-active" : ""} onClick={() => { stopCamera(); setTab("registration"); setToken(""); setSearchQuery(""); setMatches([]); setResult(null); setError(""); }}>Daftar Ulang</button>}
    </div>
    <div className="qr-scanner-camera">
      <video ref={videoRef} className={scanning ? "is-active" : ""} muted playsInline aria-label="Tampilan kamera untuk pemindaian QR" />
      {!scanning && <div className="qr-scanner-placeholder"><QrCode size={32} /><span>Kamera belum aktif</span></div>}
    </div>
    <div className="qr-scanner-actions">
      {scanning
        ? <button className="button button-outline" type="button" onClick={stopCamera}><CameraOff size={16} />Matikan kamera</button>
        : <button className="button button-primary" type="button" onClick={startCamera}><Camera size={16} />Buka kamera</button>}
      <label>Atau masukkan token QR
        <input value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" />
      </label>
      <button className="button button-outline" type="button" disabled={busy || !token.trim()} onClick={() => void validate()}>{busy ? "Memvalidasi..." : "Validasi token"}</button>
    </div>
    <div className="qr-scanner-manual-search">
      <label htmlFor="qr-manual-search"><Search size={16} />Cari {tab === "registration" ? "nama tim/peserta atau kode daftar ulang" : "nama pembeli atau kode tiket"}</label>
      <div>
        <input id="qr-manual-search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void searchManually();
          }
        }} autoComplete="off" />
        <button className="button button-outline" type="button" disabled={searching || searchQuery.trim().length < 2} onClick={() => void searchManually()}>
          {searching ? "Mencari..." : "Cari"}
        </button>
      </div>
      {matches.length > 0 && <ul className="qr-scanner-search-results">
        {matches.map((match, index) => <li className="ui-account-row-card" key={`${match.code}-${index}`}>
          <div><strong>{match.name || match.code}</strong><span>{match.code} · {match.eventName}</span></div>
          <div className="ui-card-actions">
            <IconButton
              icon={match.alreadyUsed ? Eye : Check}
              variant={match.alreadyUsed ? "view" : "approve"}
              label={`${match.alreadyUsed ? "Periksa status" : "Validasi"} ${tab === "ticket" ? "tiket" : "peserta"}`}
              disabled={busy}
              onClick={() => {
                setToken(match.token);
                setMatches([]);
                void validate(match.token);
              }}
            />
          </div>
        </li>)}
      </ul>}
    </div>
    {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {result && <div className={`qr-scan-result${result.valid ? " is-valid" : result.status === "already-used" ? " is-already-used" : result.status === "expired" ? " is-expired" : " is-invalid"}`} role="status">
      {result.valid ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
      <div><strong>{result.valid ? tab === "registration" ? "Daftar ulang berhasil" : "Ticketing valid" : result.status === "already-used" ? "Sudah digunakan" : result.status === "expired" ? "Kedaluwarsa / belum berlaku" : "Tidak terdaftar atau tidak valid"}</strong><p>{result.message}</p>
        {result.details && <small>{tab === "registration"
          ? [result.details.institution, result.details.teamName].filter(Boolean).join(" · ") || "Nama tim belum tersedia"
          : result.details.buyerName || "Penonton"} · {result.details.event?.name || "Event"}</small>}
      </div>
      <div className="ui-card-actions">
        <IconButton icon={X} variant="neutral" label="Tutup hasil" onClick={() => setResult(null)} />
      </div>
    </div>}
    <button className="button button-outline button-small" type="button" onClick={() => { stopCamera(); setResult(null); setError(""); setToken(""); setSearchQuery(""); setMatches([]); }}>Siapkan pemindaian berikutnya</button>
  </section>;
}
