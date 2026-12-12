import { useRef, useState } from "react";
import { Camera, CameraOff, CheckCircle2, QrCode, ScanLine, XCircle } from "lucide-react";

export default function QRScanner({ onRequest }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [tab, setTab] = useState("registration");
  const [token, setToken] = useState("");
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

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
      setToken("");
    } catch (requestError) {
      setResult({ valid: false, message: requestError.message });
    } finally {
      setBusy(false);
    }
  };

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
      <div><span className="eyebrow">PEMINDAIAN QR</span><h2>QR Scanner</h2><p>Validasi daftar ulang peserta atau penukaran tiket dari kamera perangkat.</p></div>
    </header>
    <div className="qr-scanner-tabs" role="tablist" aria-label="Jenis QR yang dipindai">
      <button type="button" role="tab" aria-selected={tab === "registration"} className={tab === "registration" ? "is-active" : ""} onClick={() => { stopCamera(); setTab("registration"); setToken(""); setResult(null); setError(""); }}>Scan Daftar Ulang Peserta</button>
      <button type="button" role="tab" aria-selected={tab === "ticket"} className={tab === "ticket" ? "is-active" : ""} onClick={() => { stopCamera(); setTab("ticket"); setToken(""); setResult(null); setError(""); }}>Scan Penukaran Tiket</button>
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
    {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {result && <div className={`qr-scan-result${result.valid ? " is-valid" : " is-invalid"}`} role="status">
      {result.valid ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
      <div><strong>{result.valid ? "Valid" : "Tidak valid"}</strong><p>{result.message}</p>
        {result.details && <small>{result.details.teamName || result.details.buyerName || "Peserta"} · {result.details.event?.name || "Event"}</small>}
      </div>
      <button className="icon-button" type="button" aria-label="Tutup hasil" onClick={() => setResult(null)}><XCircle size={17} /></button>
    </div>}
    <button className="button button-outline button-small" type="button" onClick={() => { stopCamera(); setResult(null); setError(""); setToken(""); }}>Siapkan pemindaian berikutnya</button>
  </section>;
}
