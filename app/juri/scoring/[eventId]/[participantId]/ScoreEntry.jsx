'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import {
  ArrowLeft, CheckCircle2, Mic, RotateCcw, Save, Send,
  ShieldCheck, Square, X,
} from 'lucide-react';
import ActionButton from '../../../../../src/components/ActionButton.jsx';
import ClientPortal from '../../../../../src/components/ClientPortal.jsx';
import LoadingScreen from '../../../../../src/components/LoadingScreen.jsx';
import JuriScoreTable from '../../../../../src/components/JuriScoreTable.jsx';
import {
  getJuriScoreDraft,
  getJuriScoreDraftKey,
  markJuriScoreSubmitted,
  removeJuriScoreDraft,
} from '../../../score-drafts.js';

export default function ScoreEntry({ eventId, participantId, tierId }) {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [values, setValues] = useState({});
  const [zeroReasons, setZeroReasons] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [hasLocalChanges, setHasLocalChanges] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [successCountdown, setSuccessCountdown] = useState(2);
  const [reasonFieldId, setReasonFieldId] = useState('');
  const [voiceNote, setVoiceNote] = useState(null);
  const [voiceNoteUrl, setVoiceNoteUrl] = useState('');
  const [voiceNoteError, setVoiceNoteError] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [cardLayout, setCardLayout] = useState(false);
  const fieldRefs = useRef({});
  const mounted = useRef(false);
  const syncingDraft = useRef(false);
  const formTierId = useRef('');
  const mediaRecorder = useRef(null);
  const mediaStream = useRef(null);
  const recordingChunks = useRef([]);
  const recordingTimer = useRef(null);
  const recordingStartedAt = useRef(0);
  const requestedTierId = tierId || '';

  const syncPendingDraft = useCallback(async () => {
    if (!mounted.current || !navigator.onLine || !data || data.event.scoresLocked || voiceNote || syncingDraft.current) return;
    const scoringTierId = formTierId.current || requestedTierId;
    let draft;
    try {
      draft = JSON.parse(window.localStorage.getItem(getJuriScoreDraftKey(eventId, participantId, scoringTierId)) || 'null');
    } catch (storageError) {
      console.error('Antrean penilaian lokal tidak dapat dibaca.', storageError);
      return;
    }
    if (!draft?.queued || !Array.isArray(draft.scores)
      || data.fields.some((field) => !draft.scores.some((score) => score.criterionId === field.id))
      || data.fields.some((field) => {
        const score = draft.scores.find((item) => item.criterionId === field.id);
        return score.value === 0 && !score.zeroReason;
      })) return;

    let legacyDraftKey;
    try {
      legacyDraftKey = getJuriScoreDraft(
        window.localStorage,
        eventId,
        participantId,
        scoringTierId
      )?.legacyKey;
    } catch (storageError) {
      console.error('Draft legacy tidak dapat dibaca untuk dibersihkan setelah submission.', storageError);
    }

    syncingDraft.current = true;
    setSaving(true);
    try {
      const response = await fetch('/api/juri/score', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, participantId, tierId: scoringTierId, scores: draft.scores }),
        signal: AbortSignal.timeout(10000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Antrean penilaian tidak dapat dikirim.');
      try {
        markJuriScoreSubmitted(window.localStorage, eventId, participantId, scoringTierId);
      } catch (storageError) {
        console.error('Submission tersimpan, tetapi draft lokal lama tidak dapat ditandai.', storageError);
      }
      removeJuriScoreDraft(window.localStorage, eventId, participantId, scoringTierId, legacyDraftKey);
      window.dispatchEvent(new Event('juri-draft-updated'));
      window.dispatchEvent(new CustomEvent('juri-score-submitted', { detail: { eventId, participantId, tierId: scoringTierId } }));
      setNotice(result.message || 'Antrean nilai berhasil disinkronkan.');
      setError('');
      setHasLocalChanges(false);
      router.refresh();
    } catch (syncError) {
      if (syncError instanceof TypeError || syncError?.name === 'TimeoutError' || syncError?.name === 'AbortError') {
        setNotice('Koneksi belum stabil. Nilai tetap tersimpan lokal dan akan dicoba lagi saat online.');
        return;
      }
      setError(syncError instanceof Error ? syncError.message : 'Antrean penilaian tidak dapat dikirim.');
    } finally {
      syncingDraft.current = false;
      setSaving(false);
    }
  }, [data, eventId, participantId, requestedTierId, router, voiceNote]);

  const loadForm = useCallback(async ({ preserveCurrent = false } = {}) => {
    if (!preserveCurrent) {
      setLoading(true);
      setData(null);
      setHasLocalChanges(false);
    }
    try {
      const tierQuery = requestedTierId ? `&tierId=${encodeURIComponent(requestedTierId)}` : '';
      const response = await fetch(`/api/juri/score?eventId=${encodeURIComponent(eventId)}&participantId=${encodeURIComponent(participantId)}${tierQuery}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Data dan konfigurasi penilaian gagal dimuat.');
      if (!mounted.current) return;
      formTierId.current = result.event.tierId || requestedTierId;
      const savedValues = Object.fromEntries(result.savedScores.map((score) => [score.criterionId, String(score.value)]));
      const savedReasons = Object.fromEntries(result.savedScores
        .filter((score) => score.zeroReason)
        .map((score) => [score.criterionId, score.zeroReason]));
      let draftValues = {};
      let draftReasons = {};
      if (!preserveCurrent) {
        try {
          const draft = getJuriScoreDraft(
            window.localStorage,
            eventId,
            participantId,
            formTierId.current || 'default'
          );
          if (draft && Array.isArray(draft.scores)) {
            draftValues = Object.fromEntries(draft.scores.map((score) => [score.criterionId, String(score.value)]));
            draftReasons = Object.fromEntries(draft.scores
              .filter((score) => score.zeroReason)
              .map((score) => [score.criterionId, score.zeroReason]));
          }
        } catch (storageError) {
          console.error('Draft penilaian lokal tidak dapat dibaca.', storageError);
        }
      }
      const validIds = new Set(result.fields.map((field) => field.id));
      setValues((current) => ({
        ...savedValues,
        ...draftValues,
        ...(preserveCurrent ? Object.fromEntries(Object.entries(current).filter(([id]) => validIds.has(id))) : {}),
      }));
      setZeroReasons((current) => ({
        ...savedReasons,
        ...draftReasons,
        ...(preserveCurrent ? Object.fromEntries(Object.entries(current).filter(([id]) => validIds.has(id))) : {}),
      }));
      setData(result);
      setError('');
      if (preserveCurrent) setNotice('Konfigurasi penilaian terbaru dari Admin telah diterapkan.');
    } catch (requestError) {
      if (mounted.current) setError(requestError instanceof Error ? requestError.message : 'Data dan konfigurasi penilaian gagal dimuat.');
    } finally {
      if (mounted.current && !preserveCurrent) setLoading(false);
    }
  }, [eventId, participantId, requestedTierId]);

  useEffect(() => {
    mounted.current = true;
    setIsOnline(navigator.onLine);
    const compactLayout = window.matchMedia('(max-width: 599px)');
    const updateLayout = () => setCardLayout(compactLayout.matches);
    updateLayout();
    compactLayout.addEventListener('change', updateLayout);
    loadForm();
    const updateNetworkStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', updateNetworkStatus);
    return () => {
      mounted.current = false;
      compactLayout.removeEventListener('change', updateLayout);
      window.removeEventListener('online', updateNetworkStatus);
      window.removeEventListener('offline', updateNetworkStatus);
    };
  }, [loadForm]);

  useEffect(() => {
    if (!data || !mounted.current || !hasLocalChanges) return;
    const scores = data.fields
      .filter((field) => values[field.id] !== undefined && values[field.id] !== '')
      .map((field) => ({
        criterionId: field.id,
        value: Number(values[field.id]),
        ...(Number(values[field.id]) === 0 && zeroReasons[field.id] ? { zeroReason: zeroReasons[field.id] } : {}),
      }));
    try {
      const scoringTierId = formTierId.current || requestedTierId;
      const key = getJuriScoreDraftKey(eventId, participantId, scoringTierId);
      const existing = JSON.parse(window.localStorage.getItem(key) || 'null');
      window.localStorage.setItem(key, JSON.stringify({
        eventId,
        participantId,
        tierId: scoringTierId,
        scores,
        queued: Boolean(existing?.queued),
        savedAt: new Date().toISOString(),
      }));
      window.dispatchEvent(new Event('juri-draft-updated'));
    } catch (storageError) {
      console.error('Nilai juri tidak dapat dicadangkan ke penyimpanan lokal.', storageError);
      setError('Cadangan lokal gagal disimpan. Periksa ruang penyimpanan browser sebelum melanjutkan.');
    }
  }, [data, eventId, hasLocalChanges, participantId, requestedTierId, values, zeroReasons]);

  useEffect(() => {
    if (!isOnline || !data) return undefined;
    void syncPendingDraft();
    const retryTimer = window.setInterval(() => void syncPendingDraft(), 15000);
    return () => window.clearInterval(retryTimer);
  }, [data, isOnline, syncPendingDraft]);

  useEffect(() => {
    const socket = io();
    const refreshConfiguration = (update) => {
      if (update?.eventId !== eventId
        || (update.tierId && formTierId.current && update.tierId !== formTierId.current)) return;
      loadForm({ preserveCurrent: true });
    };
    socket.on('scoring:configuration-updated', refreshConfiguration);
    return () => {
      socket.off('scoring:configuration-updated', refreshConfiguration);
      socket.disconnect();
    };
  }, [eventId, loadForm]);

  const stopRecording = useCallback(() => {
    if (recordingTimer.current) {
      window.clearInterval(recordingTimer.current);
      recordingTimer.current = null;
    }
    if (mediaRecorder.current?.state === 'recording') mediaRecorder.current.stop();
    else setRecording(false);
    mediaStream.current?.getTracks().forEach((track) => track.stop());
    mediaStream.current = null;
  }, []);

  const startRecording = async () => {
    setVoiceNoteError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceNoteError('Browser ini belum mendukung perekaman suara. Gunakan browser versi terbaru.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 48000 },
      });
      mediaStream.current = stream;
      const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mimeType = typeof MediaRecorder.isTypeSupported === 'function'
        ? mimeTypes.find((type) => MediaRecorder.isTypeSupported(type))
        : undefined;
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 40000,
      });
      recordingChunks.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) recordingChunks.current.push(event.data);
      };
      recorder.onstop = () => {
        setRecording(false);
        const type = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(recordingChunks.current, { type });
        recordingChunks.current = [];
        if (!blob.size) {
          setVoiceNoteError('Rekaman kosong. Coba rekam kembali.');
        } else if (blob.size > 5 * 1024 * 1024) {
          setVoiceNoteError('Ukuran voice note melebihi 5 MB. Rekam ulang dengan durasi lebih singkat.');
        } else {
          const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
          setVoiceNote(new File([blob], `koreksian-${Date.now()}.${extension}`, { type }));
          setVoiceNoteError('');
        }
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
          setVoiceNoteError('Batas rekaman 10 menit tercapai.');
          stopRecording();
        }
      }, 1000);
    } catch (recordingError) {
      mediaStream.current?.getTracks().forEach((track) => track.stop());
      mediaStream.current = null;
      setVoiceNoteError(recordingError instanceof Error && recordingError.name === 'NotAllowedError'
        ? 'Izin mikrofon ditolak. Izinkan akses mikrofon pada browser, lalu coba lagi.'
        : 'Mikrofon tidak dapat diakses. Periksa perangkat dan izin browser.');
    }
  };

  useEffect(() => {
    if (!voiceNote) {
      setVoiceNoteUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(voiceNote);
    setVoiceNoteUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [voiceNote]);

  useEffect(() => () => {
    if (recordingTimer.current) window.clearInterval(recordingTimer.current);
    if (mediaRecorder.current?.state === 'recording') mediaRecorder.current.stop();
    mediaStream.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (!confirmOpen && !reasonFieldId) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape' && !saving) {
        setConfirmOpen(false);
        setReasonFieldId('');
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [confirmOpen, reasonFieldId, saving]);

  useEffect(() => {
    if (!successOpen) return undefined;
    const startedAt = Date.now();
    const tier = formTierId.current || requestedTierId || 'default';
    const destination = `/juri/penilaian/peserta?eventId=${encodeURIComponent(eventId)}&tierId=${encodeURIComponent(tier)}`;
    setSuccessCountdown(2);
    const countdownTimer = window.setInterval(() => {
      setSuccessCountdown(Math.max(0, 2 - Math.floor((Date.now() - startedAt) / 1000)));
    }, 100);
    const redirectTimer = window.setTimeout(() => router.push(destination), 2000);
    return () => {
      window.clearInterval(countdownTimer);
      window.clearTimeout(redirectTimer);
    };
  }, [eventId, requestedTierId, router, successOpen]);

  const total = useMemo(() => (data?.fields || []).reduce((sum, field) => (
    sum + (Number(values[field.id]) || 0) * field.weight
  ), 0), [data, values]);
  const tableCategories = useMemo(() => (data?.sections || []).map((section) => ({
    id: section.id,
    name: section.name,
    fields: data.fields.filter((field) => field.categoryId === section.id).map((field) => ({
      ...field,
      scoreColumns: Array.from({ length: data.scoreColumnCount }, (_, index) => {
        const option = (field.scoreOptions || [])[index];
        return !option || option.value === 0 ? null : option;
      }),
    })),
  })), [data]);

  function focusField(fieldId) {
    const field = fieldRefs.current[fieldId];
    field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    field?.focus({ preventScroll: true });
  }

  function validateAndFocus() {
    for (const field of data.fields) {
      const currentValue = values[field.id];
      if (currentValue === undefined || currentValue === '') {
        setError(`Item "${field.name}" belum dinilai. Lengkapi item yang ditandai.`);
        focusField(field.id);
        return false;
      }
      const value = Number(currentValue);
      if (!Number.isSafeInteger(value) || (value !== 0 && value < field.minScore) || value > field.maxScore) {
        setError(`Nilai untuk "${field.name}" tidak sesuai rentang yang dikonfigurasi.`);
        focusField(field.id);
        return false;
      }
      if (value === 0 && !zeroReasons[field.id]) {
        setError(`Pilih alasan nilai 0 untuk "${field.name}".`);
        focusField(field.id);
        setReasonFieldId(field.id);
        return false;
      }
    }
    return true;
  }

  function buildScores() {
    return data.fields.map((field) => ({
      criterionId: field.id,
      value: Number(values[field.id]),
      ...(Number(values[field.id]) === 0 ? { zeroReason: zeroReasons[field.id] } : {}),
    }));
  }

  function saveLocalDraft(message = 'Penilaian tersimpan sementara di perangkat ini.') {
    try {
      const scores = buildScores();
      const scoringTierId = formTierId.current || requestedTierId;
      window.localStorage.setItem(getJuriScoreDraftKey(eventId, participantId, scoringTierId), JSON.stringify({
        eventId,
        participantId,
        tierId: scoringTierId,
        scores,
        queued: true,
        savedAt: new Date().toISOString(),
      }));
      window.dispatchEvent(new Event('juri-draft-updated'));
      setNotice(message);
      setError('');
      setConfirmOpen(false);
      return true;
    } catch (storageError) {
      console.error('Draft penilaian tidak dapat disimpan ke perangkat.', storageError);
      setError('Penyimpanan lokal gagal. Periksa ruang penyimpanan browser dan coba lagi.');
      return false;
    }
  }

  function saveDraft() {
    setError('');
    setNotice('');
    if (data.event.scoresLocked) {
      setError(`Nilai tingkat ${data.event.tierName} sedang terkunci final.`);
      return;
    }
    if (!validateAndFocus()) return;
    if (!navigator.onLine) {
      if (voiceNote) {
        setError('Voice note belum dapat dikirim tanpa koneksi. Rekaman tetap tersimpan pada form ini; kirim saat koneksi tersedia.');
      } else {
        saveLocalDraft('Jaringan offline. Penilaian tersimpan di perangkat dan dapat dikirim ulang dari dashboard saat online.');
      }
      return;
    }
    submitScores();
  }

  function requestSend(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (data.event.scoresLocked) {
      setError(`Nilai tingkat ${data.event.tierName} sedang terkunci final.`);
      return;
    }
    if (recording) {
      setError('Selesaikan rekaman koreksian sebelum mengirim penilaian.');
      return;
    }
    if (!validateAndFocus()) return;
    if (!navigator.onLine) {
      if (voiceNote) {
        setError('Voice note belum dapat dikirim tanpa koneksi. Rekaman tetap tersimpan pada form ini; kirim saat koneksi tersedia.');
      } else {
        saveLocalDraft('Jaringan offline. Penilaian tersimpan di perangkat dan dapat dikirim ulang dari dashboard saat online.');
      }
      return;
    }
    setConfirmOpen(true);
  }

  async function submitScores() {
    if (data.event.scoresLocked) {
      setError(`Nilai tingkat ${data.event.tierName} sedang terkunci final.`);
      setConfirmOpen(false);
      return;
    }
    if (recording) {
      setError('Selesaikan rekaman koreksian sebelum mengirim penilaian.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const scoringTierId = formTierId.current || requestedTierId;
      let legacyDraftKey;
      try {
        legacyDraftKey = getJuriScoreDraft(
          window.localStorage,
          eventId,
          participantId,
          scoringTierId
        )?.legacyKey;
      } catch (storageError) {
        console.error('Draft legacy tidak dapat dibaca untuk dibersihkan setelah submission.', storageError);
      }
      let body;
      if (voiceNote) {
        body = new FormData();
        body.set('eventId', eventId);
        body.set('participantId', participantId);
        body.set('tierId', scoringTierId);
        body.set('scores', JSON.stringify(buildScores()));
        body.set('voiceNote', voiceNote, voiceNote.name);
      } else {
        body = JSON.stringify({
          eventId,
          participantId,
          tierId: scoringTierId,
          scores: buildScores(),
        });
      }
      const response = await fetch('/api/juri/score', {
        method: 'POST',
        credentials: 'include',
        ...(!voiceNote ? { headers: { 'Content-Type': 'application/json' } } : {}),
        body,
        signal: AbortSignal.timeout(10000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status >= 500 && !voiceNote) {
          saveLocalDraft('Server tidak tersedia. Penilaian tersimpan di perangkat dan dapat dikirim ulang nanti.');
          return;
        }
        throw new Error(result.error || 'Nilai tidak dapat disimpan.');
      }
      try {
        markJuriScoreSubmitted(window.localStorage, eventId, participantId, scoringTierId);
      } catch (storageError) {
        console.error('Submission tersimpan, tetapi draft lokal lama tidak dapat ditandai.', storageError);
      }
      removeJuriScoreDraft(window.localStorage, eventId, participantId, scoringTierId, legacyDraftKey);
      window.dispatchEvent(new Event('juri-draft-updated'));
      window.dispatchEvent(new CustomEvent('juri-score-submitted', { detail: { eventId, participantId, tierId: scoringTierId } }));
      if (voiceNote && result.voiceNote) {
        setData((current) => current ? { ...current, voiceNote: result.voiceNote } : current);
      }
      setVoiceNote(null);
      setVoiceNoteError('');
      setHasLocalChanges(false);
      setNotice(result.message || 'Nilai berhasil disimpan.');
      setConfirmOpen(false);
      setSuccessOpen(true);
    } catch (requestError) {
      if (requestError instanceof TypeError || requestError?.name === 'TimeoutError' || requestError?.name === 'AbortError') {
        if (voiceNote) {
          setError('Koneksi terputus. Voice note tetap tersimpan pada form ini; coba kirim lagi saat koneksi tersedia.');
        } else {
          saveLocalDraft('Koneksi terputus. Penilaian tersimpan di perangkat dan dapat dikirim ulang saat jaringan pulih.');
        }
      } else {
        setError(requestError instanceof Error ? requestError.message : 'Nilai tidak dapat disimpan.');
        setConfirmOpen(false);
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <section className="juri-score-page"><LoadingScreen visible label="Memuat Form Penilaian..." /></section>;
  if (error && !data) return <section className="juri-score-page"><Link className="juri-back-link" href={eventId ? `/juri/penilaian/peserta?eventId=${encodeURIComponent(eventId)}` : '/juri/penilaian/peserta'}><ArrowLeft size={16} />Kembali ke Peserta</Link><div className="participant-alert" role="alert">{error}</div></section>;

  const activeReasonField = data.fields.find((field) => field.id === reasonFieldId);
  const zeroScoreReasons = data.zeroScoreReasons || [];
  const recordingTime = `${String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:${String(recordingSeconds % 60).padStart(2, '0')}`;

  return <section className="juri-score-page">
    <div className="juri-score-toolbar flex flex-wrap items-center justify-between gap-2">
      <Link className="juri-back-link min-h-12" href={eventId ? `/juri/penilaian/peserta?eventId=${encodeURIComponent(eventId)}` : '/juri/penilaian/peserta'}><ArrowLeft size={16} />Kembali ke Peserta</Link>
      <span className={`juri-connection-status${isOnline ? ' is-online' : ' is-offline'}`} role="status">
        <span aria-hidden="true" />{isOnline ? 'Online' : 'Offline — Tersimpan Lokal'}
      </span>
    </div>
    <header className="juri-score-identity hud-card">
      <img className="juri-score-cover-logo" src="/branding/rekap-baris-symbol.png" alt="Rekap Baris" decoding="async" />
      <div className="juri-score-cover-identity">
        <strong>{data.event.name}</strong>
        <span>{data.event.tierName} · {data.participant.teamName || data.participant.name}</span>
      </div>
      <div className="juri-score-cover-meta">
        <span className="juri-score-display-number"><small>NOMOR TAMPIL</small><strong className="font-mono tabular-nums">{data.participant.number}</strong></span>
      </div>
    </header>

    {data.event.scoresLocked && <div className="participant-alert" role="status">Nilai tingkat ini terkunci final. Nilai yang sudah tersimpan tetap dapat dilihat, tetapi perubahan dan pengiriman baru dinonaktifkan.</div>}
    <form className="participant-panel juri-score-form" onSubmit={requestSend}>
      <div className="juri-score-overview">
        <div className="juri-voice-note">
          {!recording && !voiceNote && !data.voiceNote && !data.event.scoresLocked && <ActionButton variant="secondary" size="lg" className="participant-button juri-voice-note-button !h-12 !min-h-12 !w-fit" type="button" onClick={startRecording} disabled={saving}><Mic size={16} />Rekam Koreksian</ActionButton>}
          {recording && <div className="juri-voice-note-recording" role="status"><span className="juri-voice-note-indicator" />Merekam {recordingTime}<ActionButton variant="danger" size="md" className="participant-button juri-voice-note-button !h-12 !min-h-12" type="button" onClick={stopRecording}><Square size={13} />Selesai Rekam</ActionButton></div>}
          {voiceNote && <div className="juri-voice-note-preview"><audio className="w-full h-11" controls preload="metadata" src={voiceNoteUrl}>Browser tidak mendukung pemutar audio.</audio><span>{voiceNote.name} · {(voiceNote.size / 1024).toFixed(0)} KB</span><ActionButton variant="secondary" size="md" className="juri-save-local !h-12 !min-h-12" type="button" onClick={() => { setVoiceNote(null); setVoiceNoteError(''); }} disabled={saving || data.event.scoresLocked}><RotateCcw size={14} />Rekam Ulang</ActionButton></div>}
          {!voiceNote && data.voiceNote && <div className="juri-voice-note-preview"><audio className="w-full h-11" controls preload="metadata" src={data.voiceNote.audioUrl}>Browser tidak mendukung pemutar audio.</audio><span>{data.voiceNote.originalName} · tersimpan di server</span>{!data.event.scoresLocked && <ActionButton variant="secondary" size="md" className="juri-save-local !h-12 !min-h-12" type="button" onClick={startRecording} disabled={saving}><RotateCcw size={14} />Rekam Ulang</ActionButton>}</div>}
          {voiceNoteError && <p className="juri-voice-note-error" role="alert">{voiceNoteError}</p>}
        </div>
        <div className="juri-score-total hud-card">Total sementara: <strong className="font-mono tabular-nums">{total.toLocaleString('id-ID', { maximumFractionDigits: 2 })}</strong></div>
      </div>
      {error && <div className="participant-alert" role="alert">{error}</div>}
      {notice && <div className="participant-success" role="status"><CheckCircle2 size={16} />{notice}</div>}
      <JuriScoreTable
        categories={tableCategories}
        scoreColumnCount={data.scoreColumnCount}
        scoreColumnLabels={data.scoreColumnLabels}
        values={values}
        reasons={zeroReasons}
        fieldRefs={fieldRefs}
        readOnly={data.event.scoresLocked}
        cardLayout={cardLayout}
        showSubtotals
        onZero={(field) => setReasonFieldId(field.id)}
        onSelect={(field, option) => {
          setHasLocalChanges(true);
          setValues((current) => ({ ...current, [field.id]: String(option.value) }));
          setZeroReasons((current) => {
            const next = { ...current };
            delete next[field.id];
            return next;
          });
        }}
      />

      <p className="juri-score-help">Pilih satu nilai pada setiap item. Nilai 0 memerlukan alasan. Penilaian tersimpan di server saat memilih Simpan Penilaian atau Kirim Penilaian.</p>
      <div className="juri-score-actions flex flex-wrap items-center gap-2">
        <ActionButton variant="primary" size="lg" className="participant-button juri-save-score !h-12 !min-h-12" type="submit" disabled={saving || recording || data.event.scoresLocked}><Send size={16} />Kirim Penilaian</ActionButton>
        <ActionButton variant="secondary" size="lg" className="juri-save-local !h-12 !min-h-12" type="button" onClick={saveDraft} disabled={saving || recording || data.event.scoresLocked}><Save size={16} />Simpan Penilaian</ActionButton>
      </div>
    </form>

    {reasonFieldId && activeReasonField && <ClientPortal><div className="juri-modal-backdrop juri-reason-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) setReasonFieldId('');
    }}>
      <section className="juri-modal juri-reason-modal" role="dialog" aria-modal="true" aria-labelledby="juri-zero-reason-title">
        <button className="juri-modal-close modal-close-button" type="button" aria-label="Tutup pilihan alasan" disabled={saving} onClick={() => setReasonFieldId('')}><X size={19} /></button>
        <span className="participant-eyebrow">NILAI 0 · {activeReasonField.name}</span>
        <h2 id="juri-zero-reason-title">Pilih alasan nilai nol</h2>
        <div className="juri-zero-reason-options">{zeroScoreReasons.map((reason) => <ActionButton variant="secondary" size="md" className="!h-12 !min-h-12" key={reason} type="button" onClick={() => {
          setHasLocalChanges(true);
          setValues((current) => ({ ...current, [reasonFieldId]: '0' }));
          setZeroReasons((current) => ({ ...current, [reasonFieldId]: reason }));
          setReasonFieldId('');
          setError('');
        }}>{reason}</ActionButton>)}</div>
      </section>
    </div></ClientPortal>}

    {confirmOpen && <ClientPortal><div className="juri-modal-backdrop juri-confirm-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) setConfirmOpen(false);
    }}>
      <section className="juri-modal juri-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="juri-confirm-title">
        <button className="juri-modal-close modal-close-button" type="button" aria-label="Tutup konfirmasi" disabled={saving} onClick={() => setConfirmOpen(false)}><X size={19} /></button>
        <div className="juri-modal-heading">
          <span className="juri-modal-icon"><ShieldCheck size={21} /></span>
          <div><span className="participant-eyebrow">KONFIRMASI NILAI</span><h2 id="juri-confirm-title">Kirim Penilaian?</h2><p>Pastikan setiap nilai dan alasan nilai 0 sudah benar.</p></div>
        </div>
        <div className="juri-confirm-participant"><strong>{data.participant.teamName || data.participant.name}</strong><small>{data.event.name} · {data.judge.label}</small></div>
        <div className="juri-confirm-list">{data.fields.map((field) => <div key={field.id}>
          <span>{field.name}{Number(values[field.id]) === 0 ? ` · ${zeroReasons[field.id]}` : ''}</span><strong>{values[field.id]}</strong>
        </div>)}</div>
        <div className="juri-confirm-actions">
          <ActionButton variant="secondary" size="lg" className="juri-confirm-cancel !h-12 !min-h-12" type="button" disabled={saving} onClick={() => setConfirmOpen(false)}>Kembali Periksa</ActionButton>
          <ActionButton variant="primary" size="lg" className="participant-button juri-confirm-submit !h-12 !min-h-12" type="button" disabled={saving} loading={saving} onClick={submitScores}>
            {!saving && <Send size={16} />}
            {saving ? 'Mengirim Nilai...' : 'Konfirmasi & Kirim'}
          </ActionButton>
        </div>
      </section>
    </div></ClientPortal>}
    {successOpen && <ClientPortal><div className="juri-score-saved-backdrop">
      <section className="juri-score-saved-modal" role="dialog" aria-modal="true" aria-labelledby="juri-score-saved-title">
        <span className="juri-score-saved-icon"><CheckCircle2 size={32} aria-hidden="true" /></span>
        <h2 id="juri-score-saved-title">Penilaian Tersimpan</h2>
        <p>Nomor tampil <strong>{data.participant.number}</strong> · {data.participant.teamName || data.participant.name}</p>
        <small>Kembali ke daftar peserta dalam {successCountdown} detik...</small>
        <ActionButton
          variant="primary"
          size="lg"
          type="button"
          className="participant-button juri-score-saved-return !h-12 !min-h-12"
          onClick={() => router.push(`/juri/penilaian/peserta?eventId=${encodeURIComponent(eventId)}&tierId=${encodeURIComponent(formTierId.current || requestedTierId || 'default')}`)}
        >
          Kembali Sekarang
        </ActionButton>
      </section>
    </div></ClientPortal>}
  </section>;
}
