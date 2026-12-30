import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Mic, RotateCcw, Send, Square, X } from "lucide-react";
import { io } from "socket.io-client";
import JuriScoreTable from "./JuriScoreTable.jsx";
import ParticipantAvatar from "./ParticipantAvatar.jsx";
import ClientPortal from "./ClientPortal.jsx";

const draftKey = (eventId, participantId, tierId) => `juri-score-draft:${eventId}:${participantId}:${tierId || "default"}`;

export default function JuriScoringForm({ eventId, participantId, tierId, onBack, onSaved }) {
  const [form, setForm] = useState(null);
  const [values, setValues] = useState({});
  const [reasons, setReasons] = useState({});
  const [reasonField, setReasonField] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [successOpen, setSuccessOpen] = useState(false);
  const [successCountdown, setSuccessCountdown] = useState(2);
  const [voiceNote, setVoiceNote] = useState(null);
  const [voiceNoteUrl, setVoiceNoteUrl] = useState("");
  const [voiceNoteError, setVoiceNoteError] = useState("");
  const [recording, setRecording] = useState(false);
  const [savingVoiceNote, setSavingVoiceNote] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [cardLayout, setCardLayout] = useState(false);
  const fieldRefs = useRef({});
  const mounted = useRef(false);
  const formTierId = useRef("");
  const mediaRecorder = useRef(null);
  const mediaStream = useRef(null);
  const recordingChunks = useRef([]);
  const recordingTimer = useRef(null);
  const recordingStartedAt = useRef(0);
  const recordingCompletion = useRef(null);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  const stopRecording = useCallback(() => {
    if (recordingTimer.current) {
      window.clearInterval(recordingTimer.current);
      recordingTimer.current = null;
    }
    if (mediaRecorder.current?.state === "recording") mediaRecorder.current.stop();
    else setRecording(false);
    mediaStream.current?.getTracks().forEach((track) => track.stop());
    mediaStream.current = null;
  }, []);

  const startRecording = async () => {
    setVoiceNoteError("");
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setVoiceNoteError("Browser ini belum mendukung perekaman suara. Gunakan browser versi terbaru.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 48000 }
      });
      mediaStream.current = stream;
      const mimeTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      const mimeType = typeof MediaRecorder.isTypeSupported === "function"
        ? mimeTypes.find((type) => MediaRecorder.isTypeSupported(type))
        : undefined;
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 40000
      });
      let resolveRecording;
      const completion = new Promise((resolve) => { resolveRecording = resolve; });
      recordingCompletion.current = { recorder, promise: completion, resolve: resolveRecording };
      recordingChunks.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) recordingChunks.current.push(event.data);
      };
      recorder.onstop = () => {
        setRecording(false);
        const type = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(recordingChunks.current, { type });
        recordingChunks.current = [];
        let completedFile = null;
        if (!blob.size) {
          setVoiceNoteError("Rekaman kosong. Coba rekam kembali.");
        } else if (blob.size > 5 * 1024 * 1024) {
          setVoiceNoteError("Ukuran voice note melebihi 5 MB. Rekam ulang dengan durasi lebih singkat.");
        } else {
          const extension = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
          completedFile = new File([blob], `koreksian-${Date.now()}.${extension}`, { type });
          setVoiceNote(completedFile);
          setVoiceNoteError("");
        }
        const completionState = recordingCompletion.current;
        if (completionState?.recorder === recorder) {
          completionState.resolve(completedFile);
          recordingCompletion.current = null;
        }
        if (mediaRecorder.current === recorder) mediaRecorder.current = null;
      };
      recorder.start(1000);
      mediaRecorder.current = recorder;
      recordingStartedAt.current = Date.now();
      setRecordingSeconds(0);
      setRecording(true);
      recordingTimer.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartedAt.current) / 1000);
        setRecordingSeconds(Math.min(elapsed, 600));
        if (elapsed >= 600) {
          setVoiceNoteError("Batas rekaman 10 menit tercapai.");
          stopRecording();
        }
      }, 1000);
    } catch (recordingError) {
      mediaStream.current?.getTracks().forEach((track) => track.stop());
      mediaStream.current = null;
      setVoiceNoteError(recordingError instanceof Error && recordingError.name === "NotAllowedError"
        ? "Izin mikrofon ditolak. Izinkan akses mikrofon pada browser, lalu coba lagi."
        : "Mikrofon tidak dapat diakses. Periksa perangkat dan izin browser.");
    }
  };

  useEffect(() => {
    if (!voiceNote) {
      setVoiceNoteUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(voiceNote);
    setVoiceNoteUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [voiceNote]);

  useEffect(() => () => {
    if (recordingTimer.current) window.clearInterval(recordingTimer.current);
    if (mediaRecorder.current?.state === "recording") mediaRecorder.current.stop();
    mediaStream.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (!successOpen) return undefined;
    const startedAt = Date.now();
    setSuccessCountdown(2);
    const countdownTimer = window.setInterval(() => {
      setSuccessCountdown(Math.max(0, 2 - Math.floor((Date.now() - startedAt) / 1000)));
    }, 100);
    const redirectTimer = window.setTimeout(() => onBackRef.current?.(), 2000);
    return () => {
      window.clearInterval(countdownTimer);
      window.clearTimeout(redirectTimer);
    };
  }, [successOpen]);

  const loadForm = useCallback(async ({ preserveCurrent = false } = {}) => {
    try {
      const response = await fetch(`/api/juri/scoring/${encodeURIComponent(eventId)}/${encodeURIComponent(participantId)}?tierId=${encodeURIComponent(tierId || "default")}`, {
        credentials: "include",
        cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Form penilaian tidak dapat dimuat.");
      if (!mounted.current) return;
      formTierId.current = result.event.tierId || tierId || "";
      const savedValues = Object.fromEntries((result.savedScores || []).map((score) => [score.criterionId, String(score.value)]));
      const savedReasons = Object.fromEntries((result.savedScores || [])
        .filter((score) => score.zeroReason)
        .map((score) => [score.criterionId, score.zeroReason]));
      let draftValues = {};
      let draftReasons = {};
      if (!preserveCurrent) {
        try {
          const draft = JSON.parse(localStorage.getItem(draftKey(eventId, participantId, tierId)) || "null");
          if (Array.isArray(draft?.scores)) {
            draftValues = Object.fromEntries(draft.scores.map((score) => [score.criterionId, String(score.value)]));
            draftReasons = Object.fromEntries(draft.scores.filter((score) => score.zeroReason)
              .map((score) => [score.criterionId, score.zeroReason]));
          }
        } catch (storageError) {
          console.error("Draft penilaian di perangkat tidak dapat dibaca.", storageError);
        }
      }
      const validIds = new Set((result.fields || []).map((field) => field.id));
      setValues((current) => ({
        ...savedValues,
        ...draftValues,
        ...(preserveCurrent ? Object.fromEntries(Object.entries(current).filter(([id]) => validIds.has(id))) : {})
      }));
      setReasons((current) => ({
        ...savedReasons,
        ...draftReasons,
        ...(preserveCurrent ? Object.fromEntries(Object.entries(current).filter(([id]) => validIds.has(id))) : {})
      }));
      setForm(result);
      setError("");
      if (preserveCurrent) setNotice("Konfigurasi penilaian terbaru dari Admin telah diterapkan.");
    } catch (requestError) {
      if (mounted.current) setError(requestError.message || "Form penilaian tidak dapat dimuat.");
    }
  }, [eventId, participantId, tierId]);

  useEffect(() => {
    mounted.current = true;
    loadForm();
    return () => { mounted.current = false; };
  }, [loadForm]);

  useEffect(() => {
    const compactLayout = window.matchMedia("(max-width: 1100px)");
    const updateLayout = () => setCardLayout(compactLayout.matches);
    updateLayout();
    compactLayout.addEventListener("change", updateLayout);
    return () => compactLayout.removeEventListener("change", updateLayout);
  }, []);

  useEffect(() => {
    const socket = io();
    const refreshConfiguration = (update) => {
      if (update?.eventId !== eventId
        || (update.tierId && formTierId.current && update.tierId !== formTierId.current)) return;
      loadForm({ preserveCurrent: true });
    };
    socket.on("scoring:configuration-updated", refreshConfiguration);
    return () => {
      socket.off("scoring:configuration-updated", refreshConfiguration);
      socket.disconnect();
    };
  }, [eventId, loadForm]);

  const total = useMemo(() => (form?.fields || []).reduce((sum, field) => (
    sum + (Number(values[field.id]) || 0) * field.weight
  ), 0), [form, values]);

  const selectScore = useCallback((field, option) => {
    setValues((current) => ({ ...current, [field.id]: String(option.value) }));
    setReasons((current) => {
      if (!current[field.id]) return current;
      const next = { ...current };
      delete next[field.id];
      return next;
    });
  }, []);

  const focusField = (id) => {
    const node = fieldRefs.current[id];
    node?.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    node?.focus({ preventScroll: true });
  };

  const validate = () => {
    for (const field of form.fields) {
      const value = values[field.id];
      if (value === undefined || value === "") {
        setError(`Lengkapi item penilaian "${field.name}" terlebih dahulu.`);
        focusField(field.id);
        return false;
      }
      if (Number(value) === 0 && !reasons[field.id]) {
        setError(`Pilih alasan nilai 0 untuk "${field.name}".`);
        focusField(field.id);
        setReasonField(field);
        return false;
      }
    }
    setError("");
    return true;
  };

  const makeScores = () => form.fields.map((field) => ({
    criterionId: field.id,
    value: Number(values[field.id]),
    ...(Number(values[field.id]) === 0 ? { zeroReason: reasons[field.id] } : {})
  }));

  const saveOffline = ({ returnToList = false } = {}) => {
    try {
      localStorage.setItem(draftKey(eventId, participantId), JSON.stringify({
        eventId,
        participantId,
        tierId,
        scores: makeScores(),
        totalScore: total,
        savedAt: new Date().toISOString()
      }));
      window.dispatchEvent(new Event("juri-score-drafts-updated"));
      setNotice("Penilaian tersimpan sementara di perangkat ini. Kirim ulang dari daftar peserta saat jaringan tersedia.");
      setError("");
      if (returnToList) onBack?.();
      return true;
    } catch (storageError) {
      console.error("Draft penilaian gagal disimpan pada perangkat.", storageError);
      setError("Penyimpanan perangkat gagal. Pastikan browser mengizinkan penyimpanan dan tersedia ruang.");
      return false;
    }
  };

  const submit = async ({ returnToList = true } = {}) => {
    setNotice("");
    if (!validate()) return;
    let submissionVoiceNote = voiceNote;
    const pendingRecording = recordingCompletion.current;
    if (pendingRecording) {
      setBusy(true);
      setSavingVoiceNote(true);
      setError("");
      setNotice("");
      if (pendingRecording.recorder.state === "recording") stopRecording();
      let timeoutId;
      try {
        submissionVoiceNote = await Promise.race([
          pendingRecording.promise,
          new Promise((_, reject) => {
            timeoutId = window.setTimeout(() => reject(new Error("Perekaman voice note tidak berhenti. Coba lagi.")), 10000);
          })
        ]);
      } catch (stopError) {
        setError(stopError.message || "Voice note tidak dapat diselesaikan.");
        setBusy(false);
        setSavingVoiceNote(false);
        return;
      } finally {
        if (timeoutId) window.clearTimeout(timeoutId);
      }
      if (!submissionVoiceNote) {
        setError("Voice note kosong atau tidak valid. Rekam ulang sebelum menyimpan penilaian.");
        setBusy(false);
        setSavingVoiceNote(false);
        return;
      }
      setVoiceNote(submissionVoiceNote);
    }
    if (!navigator.onLine) {
      if (submissionVoiceNote) {
        setError("Voice note belum dapat dikirim tanpa koneksi. Rekaman tetap tersimpan pada form ini; kirim saat koneksi tersedia.");
        setBusy(false);
        setSavingVoiceNote(false);
        return;
      }
      saveOffline();
      return;
    }
    if (!pendingRecording) setBusy(true);
    try {
      const body = submissionVoiceNote ? new FormData() : JSON.stringify({ scores: makeScores() });
      if (submissionVoiceNote) {
        body.set("scores", JSON.stringify(makeScores()));
        body.set("voiceNote", submissionVoiceNote, submissionVoiceNote.name);
      }
      const response = await fetch(`/api/juri/scoring/${encodeURIComponent(eventId)}/${encodeURIComponent(participantId)}?tierId=${encodeURIComponent(tierId || "default")}`, {
        method: "POST",
        credentials: "include",
        ...(!submissionVoiceNote ? { headers: { "Content-Type": "application/json" } } : {}),
        body
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status >= 500 && !submissionVoiceNote) {
          saveOffline();
          return;
        }
        throw new Error(result.error || "Penilaian tidak berhasil dikirim.");
      }
      localStorage.removeItem(draftKey(eventId, participantId, tierId));
      window.dispatchEvent(new Event("juri-score-drafts-updated"));
      if (submissionVoiceNote && result.voiceNote) {
        setForm((current) => current ? { ...current, voiceNote: result.voiceNote } : current);
      }
      setVoiceNote(null);
      if (returnToList) setSuccessOpen(true);
      else setNotice(result.message || "Penilaian tersimpan di server.");
      try {
        await onSaved?.();
      } catch (refreshError) {
        console.error("Penilaian tersimpan, tetapi daftar penilaian tidak dapat diperbarui.", refreshError);
      }
    } catch (requestError) {
      if (requestError instanceof TypeError) {
        if (submissionVoiceNote) {
          setError("Koneksi terputus. Voice note tetap tersimpan pada form ini; coba kirim lagi saat koneksi tersedia.");
        } else {
          saveOffline();
        }
      } else {
        setError(requestError.message || "Penilaian tidak berhasil dikirim.");
      }
    } finally {
      setBusy(false);
      setSavingVoiceNote(false);
    }
  };

  if (!form) {
    return <section className="juri-score-screen">
      <button className="button button-outline" type="button" onClick={onBack}><ArrowLeft size={16} /> Kembali ke peserta</button>
      {error ? <div className="form-alert form-alert-error" role="alert">{error}</div> : <div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat form penilaian...</span></div>}
    </section>;
  }

  const recordingTime = `${String(Math.floor(recordingSeconds / 60)).padStart(2, "0")}:${String(recordingSeconds % 60).padStart(2, "0")}`;

  return <section className="juri-score-screen">
    <div className="juri-score-toolbar"><button className="button button-outline" type="button" onClick={onBack}><ArrowLeft size={16} /> Kembali ke Peserta</button></div>
    <header className="juri-score-cover scoring-preview-juri-header hud-card">
      <img className="juri-score-cover-logo" src="/branding/rekap-baris-symbol.png" alt="Rekap Baris" decoding="async" />
      <div className="juri-score-cover-identity scoring-preview-juri-identity">
        <ParticipantAvatar
          participant={form.participant}
          name={form.participant.institution || form.participant.teamName || form.participant.name}
          alt={`Foto ${form.participant.institution || form.participant.teamName || form.participant.name || "peserta"}`}
          className="juri-participant-photo"
        />
        <div><strong>{form.event.name}</strong><span>{form.participant.institution || form.participant.teamName || form.participant.name || "Nama sekolah belum tersedia"}</span></div>
      </div>
      <div className="juri-score-cover-meta scoring-preview-juri-meta">
      <span className="juri-score-cover-number scoring-preview-number"><small>NOMOR TAMPIL</small><strong>{form.participant.number}</strong></span>
      </div>
    </header>
    <div className="juri-score-overview">
      <div className="juri-voice-note">
        {!recording && !voiceNote && !form.voiceNote && !form.event.scoresLocked && form.event.voiceNoteEnabled !== false && <button className="button button-outline" type="button" onClick={startRecording} disabled={busy}><Mic size={16} />Rekam Koreksian</button>}
        {recording && <div className="juri-voice-note-recording" role="status"><span className="juri-voice-note-indicator" />Merekam {recordingTime}<button className="button button-primary button-small" type="button" onClick={stopRecording}><Square size={13} />Selesai Rekam</button></div>}
        {voiceNote && <div className="juri-voice-note-preview"><audio className="w-full h-11" controls preload="metadata" src={voiceNoteUrl}>Browser tidak mendukung pemutar audio.</audio><span>{voiceNote.name} · {(voiceNote.size / 1024).toFixed(0)} KB</span>{form.event.voiceNoteEnabled !== false && <button className="button button-outline button-small" type="button" onClick={() => { setVoiceNote(null); setVoiceNoteError(""); }} disabled={busy || form.event.scoresLocked}><RotateCcw size={14} />Rekam Ulang</button>}</div>}
        {!voiceNote && form.voiceNote && <div className="juri-voice-note-preview"><audio className="w-full h-11" controls preload="metadata" src={form.voiceNote.audioUrl}>Browser tidak mendukung pemutar audio.</audio><span>{form.voiceNote.originalName} · tersimpan di server</span>{!form.event.scoresLocked && form.event.voiceNoteEnabled !== false && <button className="button button-outline button-small" type="button" onClick={startRecording} disabled={busy}><RotateCcw size={14} />Rekam Ulang</button>}</div>}
        {voiceNoteError && <p className="juri-voice-note-error" role="alert">{voiceNoteError}</p>}
      </div>
      <div className="juri-score-total hud-card">Total sementara: <strong className="font-mono tabular-nums">{total.toLocaleString("id-ID", { maximumFractionDigits: 2 })}</strong></div>
    </div>
    {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {savingVoiceNote && <div className="form-alert juri-score-notice" role="status">Menghentikan &amp; menyimpan voice note...</div>}
    {notice && <div className="form-alert juri-score-notice" role="status"><CheckCircle2 size={16} />{notice}</div>}

    <form className="juri-score-entry-form" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <JuriScoreTable
        categories={form.categories}
        scoreColumnCount={form.scoreColumnCount}
        scoreColumnLabels={form.scoreColumnLabels}
        values={values}
        reasons={reasons}
        fieldRefs={fieldRefs}
        cardLayout={cardLayout}
        showSubtotals
        onZero={setReasonField}
        onSelect={selectScore}
      />
      <div className="juri-score-submit-bar hud-card">
        <p>Setiap item wajib diisi satu kali. Pilihan hanya dapat satu nilai untuk setiap item.</p>
        <div><button className="button button-primary" type="submit" disabled={busy}><Send size={16} />{busy ? savingVoiceNote ? "Menyimpan voice note..." : "Menyimpan..." : "Kirim Penilaian"}</button></div>
      </div>
    </form>

    {reasonField && <ClientPortal><div className="juri-reason-overlay" role="presentation" onMouseDown={(event) => {
      if (event.currentTarget === event.target) setReasonField(null);
    }}>
      <section className="juri-reason-dialog" role="dialog" aria-modal="true" aria-labelledby="juri-reason-title">
        <button type="button" className="juri-reason-close modal-close-button" aria-label="Tutup alasan nilai" onClick={() => setReasonField(null)}><X size={18} /></button>
        <span className="eyebrow">ALASAN NILAI 0</span><h2 id="juri-reason-title">{reasonField.name}</h2>
        <p>Pilih alasan sebelum nilai disimpan.</p>
        {form.zeroScoreReasons.map((reason) => <button type="button" className="juri-reason-option" key={reason} onClick={() => {
          setValues((current) => ({ ...current, [reasonField.id]: "0" }));
          setReasons((current) => ({ ...current, [reasonField.id]: reason }));
          setReasonField(null);
          setError("");
        }}>{reason}</button>)}
      </section>
    </div></ClientPortal>}
    {successOpen && <ClientPortal><div className="juri-score-saved-backdrop">
      <section className="juri-score-saved-modal" role="dialog" aria-modal="true" aria-labelledby="juri-score-saved-title">
        <span className="juri-score-saved-icon"><CheckCircle2 size={32} aria-hidden="true" /></span>
        <h2 id="juri-score-saved-title">Penilaian Tersimpan</h2>
        <p>Nomor tampil <strong>{form.participant.number}</strong> · {form.participant.institution || form.participant.teamName || form.participant.name}</p>
        <small>Kembali ke daftar peserta dalam {successCountdown} detik...</small>
        <button type="button" className="button button-primary juri-score-saved-return" onClick={() => onBack?.()}>Kembali Sekarang</button>
      </section>
    </div></ClientPortal>}
  </section>;
}
