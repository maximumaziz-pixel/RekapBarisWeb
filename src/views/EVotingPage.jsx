'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Building2, CalendarDays, Camera, CheckCircle2, Clock3, Image, MapPin, Medal, Minus, Plus, Search, Share2, ShieldCheck, Trash2, Trophy, Upload, Users, Volume2, VolumeX, Vote, X } from 'lucide-react';
import { formatPublicDate, formatPublicPrice, openMidtransSnap, requestPublicApi } from '../utils/publicCheckout.js';
import { formatEventCompetitionDates, formatWibDateTime, isEventCompleted } from '../utils/eventDates.js';
import { orderVotingParticipants } from '../utils/publicVotingLive.js';
import EventDirectoryCard from '../components/EventDirectoryCard.jsx';
import ParticipantAvatar from '../components/ParticipantAvatar.jsx';
import PublicNavigation from '../components/PublicNavigation.jsx';
import ClientPortal from '../components/ClientPortal.jsx';
import { formatSchoolTeamName } from '../utils/ranking-awards.js';

function getEventStatus(event) {
  if (isEventCompleted(event)) return { value: 'completed', label: 'Event Telah Terlaksana' };
  if (event.votingClosed) return { value: 'completed', label: 'Voting Ditutup' };
  const now = Date.now();
  const startsAt = event.startsAt ? new Date(event.startsAt).getTime() : null;
  if (startsAt && now < startsAt) return { value: 'upcoming', label: 'Akan Datang' };
  return { value: 'ongoing', label: 'Berlangsung' };
}

function getCountdownParts(target, now) {
  const distance = target ? Math.max(0, new Date(target).getTime() - now) : 0;
  const seconds = Math.floor(distance / 1000);
  return {
    days: Math.floor(seconds / 86400),
    hours: Math.floor((seconds % 86400) / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60
  };
}

function padCountdown(value) {
  return String(value).padStart(2, '0');
}

const MAX_PROOF_SIZE = 5 * 1024 * 1024;
const VALID_PROOF_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VOTE_QUANTITY_PRESETS = [10, 25, 50, 75, 100, 200, 500];

async function compressCameraProof(file) {
  if (typeof createImageBitmap !== 'function') throw new Error('Foto kamera melebihi 5 MB dan tidak dapat dikompres otomatis di browser ini.');
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    let scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 8; attempt += 1) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Foto kamera tidak dapat diproses di browser ini.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', Math.max(.45, .88 - attempt * .06)));
      if (blob && blob.size <= MAX_PROOF_SIZE) {
        return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'bukti-transfer'}.jpg`, {
          type: 'image/jpeg',
          lastModified: Date.now()
        });
      }
      scale *= .82;
    }
    throw new Error('Foto kamera tetap lebih dari 5 MB setelah dikompres. Silakan ambil foto dengan resolusi lebih rendah.');
  } finally {
    bitmap.close();
  }
}

export default function EVotingPage({ initialEventId = '', initialTab = 'home' }) {
  const router = useRouter();
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [leaderboardSearch, setLeaderboardSearch] = useState('');
  const [eventStatusFilter, setEventStatusFilter] = useState('all');
  const [eventSort, setEventSort] = useState('default');
  const [selectedEventId, setSelectedEventId] = useState(initialEventId);
  const [selectedTierId, setSelectedTierId] = useState('');
  const [activeTab, setActiveTab] = useState(initialTab);
  const [eventDetail, setEventDetail] = useState(null);
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [customer, setCustomer] = useState({ name: '', message: '' });
  const [buyerPhone, setBuyerPhone] = useState('');
  const [proofFile, setProofFile] = useState(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState('');
  const [proofUploadError, setProofUploadError] = useState('');
  const [manualPaymentSubmitted, setManualPaymentSubmitted] = useState(false);
  const manualPaymentSubmitLock = useRef(false);
  const [isQrisPreviewOpen, setIsQrisPreviewOpen] = useState(false);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [pageError, setPageError] = useState('');
  const [paymentMessage, setPaymentMessage] = useState('');
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [shareToast, setShareToast] = useState('');
  const [highlightedParticipantId, setHighlightedParticipantId] = useState('');
  const [speechEnabled, setSpeechEnabled] = useState(false);
  const [audioNotice, setAudioNotice] = useState(null);
  const [audioNoticeClosing, setAudioNoticeClosing] = useState(false);
  const audioSeenVoteIds = useRef(new Set());
  const eventAudioReadyRef = useRef(false);
  const speechEnabledRef = useRef(false);
  const speechQueueRef = useRef([]);
  const speechBusyRef = useRef(false);
  const speechRunIdRef = useRef(0);
  const speechAudioRef = useRef(null);
  const sadborAudioRef = useRef(null);
  const audioUnlockPromiseRef = useRef(Promise.resolve());
  const audioPrimedRef = useRef(false);
  const audioPrimingRef = useRef(false);
  const speechTimeoutRef = useRef(null);
  const speechNextTimerRef = useRef(null);
  const speechCloseTimerRef = useRef(null);
  const processSpeechQueueRef = useRef(null);
  const processedRealtimeVoteIds = useRef(new Set());
  const processedReversedVoteIds = useRef(new Set());
  const ownVoteIds = useRef(new Set());
  const participantCardRefs = useRef(new Map());
  const scrolledCandidateRef = useRef('');
  const galleryFileInputRef = useRef(null);
  const cameraFileInputRef = useRef(null);

  useEffect(() => () => {
    speechRunIdRef.current += 1;
    window.clearTimeout(speechTimeoutRef.current);
    window.clearTimeout(speechNextTimerRef.current);
    window.clearTimeout(speechCloseTimerRef.current);
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    speechAudioRef.current?.pause();
    sadborAudioRef.current?.pause();
    speechAudioRef.current = null;
    sadborAudioRef.current = null;
    speechQueueRef.current = [];
  }, []);

  useEffect(() => {
    if (!proofFile) {
      setProofPreviewUrl('');
      return undefined;
    }
    const previewUrl = URL.createObjectURL(proofFile);
    setProofPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [proofFile]);

  useEffect(() => {
    const controller = new AbortController();
    requestPublicApi('/api/events', { signal: controller.signal })
      .then(({ events: publicEvents = [] }) => {
        setEvents(publicEvents.filter((event) => ['APPROVED', 'COMPLETED'].includes(event.status)));
        const params = new URLSearchParams(window.location.search);
        const requestedEventId = !initialEventId && params.get('eventId');
        if (requestedEventId && publicEvents.some((event) => event.id === requestedEventId)) {
          const requestedTab = params.get('tab') === 'panggung' ? 'panggung' : 'home';
          setSelectedEventId(requestedEventId);
          setActiveTab(requestedTab);
          const requestedTierId = params.get('tierId');
          const routeParams = new URLSearchParams();
          if (requestedTierId) routeParams.set('tierId', requestedTierId);
          const requestedParticipantId = params.get('participantId');
          if (requestedParticipantId) routeParams.set('participantId', requestedParticipantId);
          const routeQuery = routeParams.toString();
          const query = routeQuery ? `?${routeQuery}` : '';
          router.replace(`/e-voting/${encodeURIComponent(requestedEventId)}${requestedTab === 'panggung' ? '/panggung' : ''}${query}`, { scroll: true });
        }
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setPageError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingEvents(false);
      });
    return () => controller.abort();
  }, [initialEventId, router]);

  useEffect(() => {
    if (!selectedEventId) {
      eventAudioReadyRef.current = false;
      setEventDetail(null);
      return undefined;
    }
    const controller = new AbortController();
    eventAudioReadyRef.current = false;
    setLoadingDetail(true);
    setEventDetail(null);
    requestPublicApi(`/api/events/${encodeURIComponent(selectedEventId)}`, { signal: controller.signal })
      .then(({ event }) => {
        for (const vote of event.recentVotes || []) {
          if (vote.id) audioSeenVoteIds.current.add(vote.id);
        }
        for (const message of event.supportMessages || []) {
          if (message.paymentId) audioSeenVoteIds.current.add(message.paymentId);
        }
        eventAudioReadyRef.current = true;
        setEventDetail(event);
        const params = new URLSearchParams(window.location.search);
        const requestedTierId = params.get('tierId');
        if (requestedTierId && event.tiers?.some((tier) => tier.id === requestedTierId)) {
          setSelectedTierId(requestedTierId);
        }
        const requestedParticipantId = params.get('participantId');
        const requestedParticipant = event.votingParticipants?.find((participant) => participant.id === requestedParticipantId);
        if (requestedParticipant) setSelectedParticipant(requestedParticipant);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setPageError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false);
      });
    return () => controller.abort();
  }, [selectedEventId]);

  useEffect(() => {
    if (!selectedEventId) return undefined;
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [selectedEventId]);

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = events.filter((event) => {
      const matchesSearch = !query || `${event.name} ${event.institution || ''} ${event.location || ''}`.toLowerCase().includes(query);
      return matchesSearch && (eventStatusFilter === 'all' || getEventStatus(event).value === eventStatusFilter);
    });
    if (eventSort === 'name') return filtered.sort((left, right) => left.name.localeCompare(right.name, 'id'));
    return filtered.sort((left, right) => new Date(right.startsAt || 0).getTime() - new Date(left.startsAt || 0).getTime());
  }, [events, eventSort, eventStatusFilter, search]);
  const upcomingEvents = filteredEvents.filter((event) => !isEventCompleted(event));
  const completedEvents = filteredEvents.filter((event) => isEventCompleted(event));

  const total = (eventDetail?.votePrice || 0) * (Number(quantity) || 0);
  const votingPaymentMode = eventDetail?.votingPaymentMode
    ?? eventDetail?.votingConfiguration?.paymentMode
    ?? eventDetail?.votingConfiguration?.votingPaymentMode;
  const usesManualQris = votingPaymentMode !== 'MIDTRANS';
  const qrisImageUrl = eventDetail?.qrisImageUrl || '/qris/qris-voting.png';
  const votingTiers = (eventDetail?.tiers || []).filter((tier) => (
    eventDetail?.votingParticipants?.some((participant) => participant.tierId === tier.id)
  ));
  const selectedTier = eventDetail?.tiers?.find((tier) => tier.id === selectedTierId);
  const countdownTier = selectedTier || votingTiers[0];
  const votingClosedAt = countdownTier?.votingClosedAt || eventDetail?.votingClosedAt;
  const votingClosedBySchedule = Boolean(votingClosedAt
    && currentTime >= new Date(votingClosedAt).getTime());
  const selectedTierClosed = Boolean(selectedTier?.votingClosed || votingClosedBySchedule);
  const allTiersClosed = Boolean(votingTiers.length
    && votingTiers.every((tier) => tier.votingClosed
      || (tier.votingClosedAt && currentTime >= new Date(tier.votingClosedAt).getTime())));
  const votingClosed = Boolean(eventDetail && (
    eventDetail.isCompleted
    || eventDetail.status === 'COMPLETED'
    || (selectedTier ? selectedTierClosed : votingClosedBySchedule || allTiersClosed)
  ));
  const votingUnavailable = Boolean(eventDetail && (
    votingClosed || eventDetail.votingFeatureEnabled === false || eventDetail.votingEnabled !== true
  ));
  const visibleParticipants = useMemo(() => {
    return orderVotingParticipants((eventDetail?.votingParticipants || [])
      .filter((participant) => selectedTierId && participant.tierId === selectedTierId));
  }, [eventDetail, selectedTierId]);
  const totalVotes = visibleParticipants.reduce((sum, participant) => sum + (Number(participant.votes) || 0), 0);
  const podiumParticipants = visibleParticipants.slice(0, 3);
  const leaderboardParticipants = visibleParticipants.slice(3);
  const countdown = getCountdownParts(votingClosedAt, currentTime);
  const countdownTotalSeconds = votingClosedAt
    ? Math.max(0, (new Date(votingClosedAt).getTime() - currentTime) / 1000)
    : 0;
  const countdownProgress = votingClosedAt
    ? Math.min(100, Math.max(0, 100 - countdownTotalSeconds / (7 * 24 * 60 * 60) * 100))
    : 0;

  function finishSpeechNotification(runId, delay = 1100) {
    if (runId !== speechRunIdRef.current) return;
    window.clearTimeout(speechTimeoutRef.current);
    speechTimeoutRef.current = null;
    speechAudioRef.current = null;
    window.clearTimeout(speechNextTimerRef.current);
    speechNextTimerRef.current = window.setTimeout(() => {
      if (runId !== speechRunIdRef.current) return;
      setAudioNoticeClosing(true);
      speechCloseTimerRef.current = window.setTimeout(() => {
        if (runId !== speechRunIdRef.current) return;
        setAudioNotice(null);
        setAudioNoticeClosing(false);
        speechBusyRef.current = false;
        if (speechEnabledRef.current && speechQueueRef.current.length) {
          processSpeechQueueRef.current?.();
        }
      }, 180);
    }, delay);
  }

  function primeSadborAudio() {
    if (audioPrimedRef.current || audioPrimingRef.current) return;
    if (!sadborAudioRef.current) {
      sadborAudioRef.current = new Audio('/audio/sadbor.mp3');
      sadborAudioRef.current.preload = 'auto';
    }
    const audio = sadborAudioRef.current;
    audioPrimingRef.current = true;
    audio.muted = true;
    audioUnlockPromiseRef.current = audio.play()
      .then(() => {
        audio.pause();
        audio.currentTime = 0;
        audio.muted = false;
        audioPrimedRef.current = true;
        audioPrimingRef.current = false;
      })
      .catch(() => {
        audio.muted = false;
        audioPrimingRef.current = false;
      });
  }

  async function playSadbor(runId) {
    if (runId !== speechRunIdRef.current) return;
    await audioUnlockPromiseRef.current;
    if (runId !== speechRunIdRef.current) return;
    setAudioNotice((current) => current && ({ ...current, status: 'music' }));
    const audio = sadborAudioRef.current || new Audio('/audio/sadbor.mp3');
    audio.muted = false;
    audio.currentTime = 0;
    speechAudioRef.current = audio;
    audio.preload = 'auto';
    audio.addEventListener('ended', () => finishSpeechNotification(runId), { once: true });
    audio.addEventListener('error', () => finishSpeechNotification(runId), { once: true });
    speechTimeoutRef.current = window.setTimeout(() => finishSpeechNotification(runId), 60000);
    audio.play().catch(() => finishSpeechNotification(runId, 0));
  }

  function processSpeechQueue() {
    if (speechBusyRef.current || !speechEnabledRef.current || !speechQueueRef.current.length) return;
    const notification = speechQueueRef.current.shift();
    const runId = ++speechRunIdRef.current;
    speechBusyRef.current = true;
    setAudioNoticeClosing(false);
    setAudioNotice({ ...notification, status: 'speaking' });
    const phrase = `${notification.supporterName} mendukung ${notification.teamName} sebanyak ${notification.quantity} vote.${notification.message ? ` Pesan dukungannya: ${notification.message}.` : ''}`;
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      playSadbor(runId);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(phrase);
    utterance.lang = 'id-ID';
    utterance.rate = 1;
    const indonesianVoice = window.speechSynthesis.getVoices()
      .find((voice) => voice.lang?.toLowerCase().startsWith('id'));
    if (indonesianVoice) utterance.voice = indonesianVoice;
    let speechFinished = false;
    const onSpeechFinished = () => {
      if (speechFinished || runId !== speechRunIdRef.current) return;
      speechFinished = true;
      window.clearTimeout(speechTimeoutRef.current);
      playSadbor(runId);
    };
    utterance.onend = onSpeechFinished;
    utterance.onerror = onSpeechFinished;
    speechTimeoutRef.current = window.setTimeout(() => {
      if (!speechFinished && runId === speechRunIdRef.current) {
        window.speechSynthesis.cancel();
        onSpeechFinished();
      }
    }, Math.max(12000, Math.min(50000, phrase.length * 140)));
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      onSpeechFinished();
    }
  }
  processSpeechQueueRef.current = processSpeechQueue;

  function stopSpeechNotification() {
    speechRunIdRef.current += 1;
    window.clearTimeout(speechTimeoutRef.current);
    window.clearTimeout(speechNextTimerRef.current);
    window.clearTimeout(speechCloseTimerRef.current);
    speechTimeoutRef.current = null;
    speechNextTimerRef.current = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    speechAudioRef.current?.pause();
    if (sadborAudioRef.current && sadborAudioRef.current !== speechAudioRef.current) sadborAudioRef.current.pause();
    speechAudioRef.current = null;
    setAudioNotice(null);
    setAudioNoticeClosing(false);
    speechBusyRef.current = false;
    if (speechEnabledRef.current && speechQueueRef.current.length) {
      processSpeechQueueRef.current?.();
    }
  }

  function toggleSpeech() {
    const enabled = !speechEnabledRef.current;
    speechEnabledRef.current = enabled;
    setSpeechEnabled(enabled);
    if (enabled) {
      primeSadborAudio();
      if ('speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.resume();
      }
    } else {
      speechQueueRef.current = [];
      stopSpeechNotification();
    }
  }

  function testSpeech() {
    if (!speechEnabledRef.current) {
      speechEnabledRef.current = true;
      setSpeechEnabled(true);
    }
    primeSadborAudio();
    speechQueueRef.current.push({
      id: `test-${Date.now()}`,
      supporterName: 'Contoh Pendukung',
      teamName: 'SMP Negeri',
      quantity: 5,
      message: 'Tetap semangat, kalian pasti bisa!'
    });
    processSpeechQueueRef.current?.();
  }

  useEffect(() => {
    if (activeTab === 'panggung' && !selectedTierId && votingTiers.length) {
      setSelectedTierId(votingTiers[0].id);
    }
  }, [activeTab, selectedTierId, votingTiers]);

  useEffect(() => {
    if (activeTab !== 'panggung' || !selectedTierId || !visibleParticipants.length) return;
    const params = new URLSearchParams(window.location.search);
    const candidateId = params.get('candidate') || params.get('team');
    if (!candidateId || candidateId === scrolledCandidateRef.current) return;
    const participant = visibleParticipants.find((item) => item.id === candidateId || item.teamName === candidateId);
    if (!participant) return;
    const card = participantCardRefs.current.get(participant.id);
    if (!card) return;
    scrolledCandidateRef.current = candidateId;
    setHighlightedParticipantId(participant.id);
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const timeout = window.setTimeout(() => setHighlightedParticipantId(''), 2600);
    return () => window.clearTimeout(timeout);
  }, [activeTab, selectedTierId, visibleParticipants]);

  function selectEvent(eventId) {
    router.push(`/e-voting/${encodeURIComponent(eventId)}`, { scroll: true });
  }

  function selectTab(tab) {
    if (!selectedEventId) return;
    const tierQuery = tab === 'panggung' && selectedTierId ? `?tierId=${encodeURIComponent(selectedTierId)}` : '';
    router.push(`/e-voting/${encodeURIComponent(selectedEventId)}${tab === 'panggung' ? '/panggung' : ''}${tierQuery}`, { scroll: true });
  }

  function backToEvents() {
    router.push('/e-voting', { scroll: true });
  }

  async function shareParticipant(event, participant) {
    event.stopPropagation();
    const teamName = formatSchoolTeamName(participant);
    const url = new URL(`/e-voting/${encodeURIComponent(eventDetail.id)}/panggung`, window.location.origin);
    url.searchParams.set('tierId', participant.tierId);
    url.searchParams.set('candidate', participant.id);
    const copyLink = async () => {
      await navigator.clipboard.writeText(url.toString());
      setShareToast('Link tim disalin');
      window.setTimeout(() => setShareToast(''), 2400);
    };
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Dukung ${teamName} di E-Voting ${eventDetail.name} — RekapBaris!`,
          text: `Dukung ${teamName} di E-Voting ${eventDetail.name} — RekapBaris!`,
          url: url.toString()
        });
      } else {
        await copyLink();
      }
    } catch (shareError) {
      if (shareError?.name === 'AbortError') return;
      try {
        await copyLink();
      } catch (copyError) {
        console.error('Link dukungan tidak dapat dibagikan atau disalin.', copyError);
        setShareToast('Link tim tidak dapat disalin');
        window.setTimeout(() => setShareToast(''), 2400);
      }
    }
  }

  useEffect(() => {
    if (!isQrisPreviewOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsQrisPreviewOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isQrisPreviewOpen]);

  useEffect(() => {
    if (!selectedEventId) return undefined;

    const socket = io();
    socket.emit('voting:subscribe', { eventId: selectedEventId });
    const handleVote = (vote) => {
      if (vote?.eventId !== selectedEventId || !vote.paymentId || !vote.registrationId) return;

      if (!processedRealtimeVoteIds.current.has(vote.paymentId)) {
        processedRealtimeVoteIds.current.add(vote.paymentId);
        setEventDetail((current) => current && ({
          ...current,
          votingParticipants: current.votingParticipants.map((participant) => (
            participant.id === vote.registrationId
              ? { ...participant, votes: (Number(participant.votes) || 0) + vote.quantity }
              : participant
          )),
          recentVotes: [
            {
              id: vote.paymentId,
              supporterName: vote.supporterName || 'Pendukung',
              teamName: vote.participantName || 'Pasukan pilihan',
              quantity: vote.quantity || 0,
              message: vote.supportMessage || '',
            },
            ...(current.recentVotes || []).filter((item) => item.id !== vote.paymentId),
          ].slice(0, 10),
        }));
      }

      if (!audioSeenVoteIds.current.has(vote.paymentId)) {
        audioSeenVoteIds.current.add(vote.paymentId);
        if (eventAudioReadyRef.current && speechEnabledRef.current) {
          speechQueueRef.current.push({
            id: vote.paymentId,
            supporterName: vote.supporterName || 'Pendukung',
            teamName: vote.participantName || 'Pasukan pilihan',
            quantity: vote.quantity || 0,
            message: vote.supportMessage || vote.message || ''
          });
          processSpeechQueueRef.current?.();
        }
      }

    };
    const handleVoteReversed = (vote) => {
      if (vote?.eventId !== selectedEventId || !vote.paymentId || !vote.registrationId) return;
      if (processedReversedVoteIds.current.has(vote.paymentId)) return;
      processedReversedVoteIds.current.add(vote.paymentId);
      setEventDetail((current) => current && ({
        ...current,
        votingParticipants: current.votingParticipants.map((participant) => (
          participant.id === vote.registrationId
            ? { ...participant, votes: Math.max(0, (Number(participant.votes) || 0) - vote.quantity) }
            : participant
        )),
        recentVotes: (current.recentVotes || []).filter((item) => item.id !== vote.paymentId),
      }));
    };
    const handleSupportMessage = (message) => {
      if (message?.eventId !== selectedEventId || !message.paymentId) return;
      setEventDetail((current) => current && ({
        ...current,
        supportMessages: [
          message,
          ...(current.supportMessages || []).filter((item) => item.id !== message.paymentId),
        ].slice(0, 30),
      }));
    };
    socket.on('public-voting:vote', handleVote);
    socket.on('public-voting:vote-reversed', handleVoteReversed);
    socket.on('public-support:message', handleSupportMessage);

    return () => {
      socket.off('public-voting:vote', handleVote);
      socket.off('public-voting:vote-reversed', handleVoteReversed);
      socket.off('public-support:message', handleSupportMessage);
      socket.disconnect();
    };
  }, [selectedEventId]);

  function announceOwnVote(paymentId, participantName, voteQuantity) {
    if (!paymentId || audioSeenVoteIds.current.has(paymentId)) return;
    audioSeenVoteIds.current.add(paymentId);
    if (!eventAudioReadyRef.current || !speechEnabledRef.current) return;
    speechQueueRef.current.push({
      id: paymentId,
      supporterName: customer.name.trim() || 'Pendukung',
      teamName: participantName || 'Pasukan pilihan',
      quantity: voteQuantity,
      message: customer.message.trim()
    });
    processSpeechQueueRef.current?.();
  }

  async function payVote(event) {
    event.preventDefault();
    if (usesManualQris && manualPaymentSubmitLock.current) return;
    setError('');
    setPaymentMessage('');
    if (!Number.isInteger(Number(quantity)) || Number(quantity) < 1 || Number(quantity) > 1000) {
      setError('Jumlah vote harus berupa bilangan bulat antara 1 dan 1000.');
      return;
    }
    if (votingClosed) {
      setError('Sesi E-Voting telah ditutup. Vote baru tidak dapat diproses.');
      return;
    }
    if (!customer.name.trim() || customer.name.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (usesManualQris) {
      if (!buyerPhone.trim()) {
        setError('Nomor WhatsApp wajib diisi untuk verifikasi pembayaran.');
        return;
      }
      if (!proofFile) {
        setError('Unggah bukti transaksi terlebih dahulu.');
        return;
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(proofFile.type) || proofFile.size > 5 * 1024 * 1024) {
        setError('Bukti transaksi harus berupa JPG, PNG, atau WebP maksimal 5 MB.');
        return;
      }
    }
    if (usesManualQris) manualPaymentSubmitLock.current = true;
    setProcessing(true);
    try {
      if (usesManualQris) {
        const formData = new FormData();
        formData.append('eventId', eventDetail.id);
        formData.append('registrationId', selectedParticipant.id);
        formData.append('tierId', selectedTierId);
        formData.append('quantity', String(quantity));
        formData.append('buyerName', customer.name.trim());
        formData.append('buyerPhone', buyerPhone.trim());
        formData.append('supportMessage', customer.message.trim());
        formData.append('proof', proofFile);
        const result = await requestPublicApi('/api/payments/vote/manual', { method: 'POST', body: formData });
        setManualPaymentSubmitted(true);
        setPaymentMessage(`Bukti pembayaran ${formatPublicPrice(result.amount)} berhasil dikirim. Admin sedang memverifikasi transaksi; vote baru dihitung setelah disetujui.`);
        return;
      }
      const checkout = await requestPublicApi('/api/payments/vote', {
        method: 'POST',
        body: JSON.stringify({
          eventId: eventDetail.id,
          registrationId: selectedParticipant.id,
          tierId: selectedTierId,
          quantity: Number(quantity),
          buyerName: customer.name.trim(),
          supportMessage: customer.message.trim(),
        }),
      });
      if (checkout.paymentId) ownVoteIds.current.add(checkout.paymentId);
      await openMidtransSnap(checkout.token, checkout.clientKey, checkout.isProduction, {
        onSuccess: () => {
          setPaymentMessage('Pembayaran berhasil diterima. Terima kasih telah memberikan suara!');
          announceOwnVote(checkout.paymentId, selectedParticipant.teamName || selectedParticipant.name, Number(quantity));
        },
        onPending: () => setPaymentMessage('Pembayaran menunggu konfirmasi. Selesaikan QRIS pada jendela pembayaran.'),
        onError: () => {
          ownVoteIds.current.delete(checkout.paymentId);
          setError('Pembayaran gagal diproses. Silakan coba kembali atau pilih metode pembayaran lain.');
        },
        onClose: () => setPaymentMessage('Jendela pembayaran ditutup. Anda dapat melanjutkan pembayaran kembali.'),
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      manualPaymentSubmitLock.current = false;
      setProcessing(false);
    }
  }

  function chooseParticipant(participant) {
    setSelectedParticipant(participant);
    setQuantity(1);
    setCustomer((current) => ({ ...current, message: '' }));
    setBuyerPhone('');
    setProofFile(null);
    setProofUploadError('');
    setManualPaymentSubmitted(false);
    setIsQrisPreviewOpen(false);
    setError('');
    setPaymentMessage('');
  }

  async function chooseProofFile(file, source) {
    if (galleryFileInputRef.current) galleryFileInputRef.current.value = '';
    if (cameraFileInputRef.current) cameraFileInputRef.current.value = '';
    if (!file) return;
    setProofUploadError('');
    setError('');
    if (!VALID_PROOF_TYPES.has(file.type)) {
      setProofFile(null);
      setProofUploadError('Bukti harus berupa JPG, PNG, atau WebP.');
      return;
    }
    let selectedFile = file;
    if (selectedFile.size > MAX_PROOF_SIZE && source === 'camera') {
      try {
        selectedFile = await compressCameraProof(selectedFile);
      } catch (compressionError) {
        setProofFile(null);
        setProofUploadError(compressionError.message);
        return;
      }
    }
    if (selectedFile.size > MAX_PROOF_SIZE) {
      setProofFile(null);
      setProofUploadError('Bukti transaksi maksimal 5 MB.');
      return;
    }
    setProofFile(selectedFile);
  }

  function openCameraPicker() {
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches;
    const isMobileOrTablet = isCoarsePointer || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const picker = isMobileOrTablet ? cameraFileInputRef.current : galleryFileInputRef.current;
    picker?.click();
  }

  return (
    <>
    <PublicNavigation />
    <main className="public-voting-page public-route-page evoting-redesign">
      <div className="public-page-shell evoting-shell">
        {!selectedEventId ? (
          <>
            <header className="evoting-directory-heading">
              <p className="evoting-kicker">REKAP BARIS · E-VOTING</p>
              <h1>Dukung pasukan pilihanmu.</h1>
              <p>Pilih event untuk melihat kontestan dan memberikan dukungan.</p>
              <span className="evoting-directory-count">{filteredEvents.length} event tersedia</span>
            </header>
            {pageError && <p role="alert" className="public-page-error">{pageError}</p>}
            <div className="public-event-toolbar evoting-event-toolbar">
              <label className="public-search-field"><Search size={19} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari event atau penyelenggara..." /></label>
              <label className="public-filter-field">Status
                <select value={eventStatusFilter} onChange={(event) => setEventStatusFilter((event) => event.target.value)}>
                  <option value="all">Semua</option><option value="ongoing">Berlangsung</option><option value="upcoming">Akan Datang</option><option value="completed">Selesai</option>
                </select>
              </label>
              <label className="public-filter-field">Urutkan
                <select value={eventSort} onChange={(event) => setEventSort((event) => event.target.value)}>
                  <option value="default">Tanggal</option><option value="name">Nama Event</option>
                </select>
              </label>
            </div>
            {loadingEvents && <p className="public-empty-state">Memuat daftar event...</p>}
            {!loadingEvents && filteredEvents.length > 0 && <div className="public-event-list-sections">
              {[
                { title: 'Event Belum Terlaksana', items: upcomingEvents },
                { title: 'Event Sudah Terlaksana', items: completedEvents }
              ].filter((section) => section.items.length > 0).map((section) => (
                <section className="public-event-list-section" key={section.title}>
                  <header className="public-event-list-heading"><h2>{section.title}</h2><span>{section.items.length} event</span></header>
                  <div className="voting-event-choices event-grid public-event-card-grid">
                    {section.items.map((event, index) => <EventDirectoryCard
                      key={event.id}
                      event={event}
                      index={index}
                      action="Lihat Event"
                      disabled={event.votingFeatureEnabled === false}
                      showDetails
                      onClick={() => selectEvent(event.id)}
                    />)}
                  </div>
                </section>
              ))}
            </div>}
            {!loadingEvents && filteredEvents.length === 0 && <p className="public-empty-state">Event voting belum tersedia.</p>}
          </>
        ) : loadingDetail ? <p className="public-empty-state">Memuat detail event...</p> : eventDetail && (
          <>
            <header className="evoting-event-nav">
              <button type="button" className="evoting-back-button" onClick={backToEvents}><ArrowLeft size={17} /> Semua Voting</button>
              <nav className="evoting-tabs" aria-label="Navigasi E-Voting">
                <button type="button" className={activeTab === 'home' ? 'is-active' : ''} onClick={() => selectTab('home')}>Home</button>
                <button type="button" className={activeTab === 'panggung' ? 'is-active' : ''} onClick={() => selectTab('panggung')}>Panggung{!votingClosed && <i aria-label="Voting aktif" />}</button>
              </nav>
              <div className="evoting-nav-status">
                <span className={`evoting-live-badge${votingUnavailable ? ' is-closed' : ''}`}><i /> {votingUnavailable ? 'DITUTUP' : 'LIVE'}</span>
                <div className="evoting-audio-controls" aria-label="Kontrol suara dukungan">
                  <span>{speechEnabled ? 'Suara aktif' : 'Suara nonaktif'}</span>
                  <button type="button" className={speechEnabled ? 'is-enabled' : ''} onClick={toggleSpeech} aria-label={speechEnabled ? 'Nonaktifkan suara dukungan' : 'Aktifkan suara dukungan'} title={speechEnabled ? 'Nonaktifkan suara dukungan' : 'Aktifkan suara dukungan'}>
                    {speechEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                  </button>
                  <button type="button" className="evoting-audio-test" onClick={testSpeech}>Coba Suara</button>
                </div>
              </div>
            </header>
            {pageError && <p role="alert" className="public-page-error">{pageError}</p>}
            {activeTab === 'home' ? (
              <section className="evoting-home">
                <div className="evoting-poster-card">
                  {eventDetail.posterUrl
                    ? <img src={eventDetail.posterUrl} alt={`Poster ${eventDetail.name}`} />
                    : <div className="evoting-poster-placeholder"><img src="/branding/rekap-baris-symbol.png" alt="" /><span>REKAP BARIS</span></div>}
                </div>
                <div className="evoting-home-content">
                  <article className="evoting-panel evoting-event-info">
                    <div className="evoting-status-row">
                      <span className={votingUnavailable ? 'evoting-state closed' : 'evoting-state'}><i />{votingUnavailable ? 'Ditutup' : 'Buka'}</span>
                      <span className="evoting-price">{formatPublicPrice(eventDetail.votePrice)} / vote</span>
                      <span><Users size={15} /> {new Set((eventDetail.votingParticipants || []).map((participant) => participant.id)).size} kontestan</span>
                    </div>
                    <p className="evoting-kicker">PANGGUNG DUKUNGAN</p>
                    <h1>{eventDetail.name}</h1>
                    <p className="evoting-description">{eventDetail.description || 'Dukung kontestan favoritmu dan ikuti perolehan suara secara langsung.'}</p>
                    <div className="evoting-event-facts">
                      <div><CalendarDays size={18} /><span>Tanggal Event<strong>{formatEventCompetitionDates(eventDetail) || 'Jadwal segera diumumkan'}</strong></span></div>
                      <div><MapPin size={18} /><span>Lokasi<strong>{eventDetail.location || 'Lokasi belum tersedia'}</strong></span></div>
                      <div><Building2 size={18} /><span>Penyelenggara<strong>{eventDetail.institution || eventDetail.organizerName || 'Penyelenggara event'}</strong></span></div>
                      <div><Clock3 size={18} /><span>Periode Voting<strong>{votingClosedAt ? formatPublicDate(votingClosedAt) : 'Sesuai jadwal event'}</strong></span></div>
                    </div>
                  </article>
                  <article className="evoting-panel evoting-countdown-panel">
                    <div className="evoting-countdown-heading"><span>Voting Berakhir Dalam</span><strong>{votingClosed ? 'Voting telah berakhir' : votingClosedAt ? formatWibDateTime(votingClosedAt) : 'Jadwal segera diumumkan'}</strong></div>
                    <div className="evoting-countdown">
                      {[['Hari', countdown.days], ['Jam', countdown.hours], ['Menit', countdown.minutes], ['Detik', countdown.seconds]].map(([label, value]) => <div key={label}><strong>{padCountdown(value)}</strong><span>{label}</span></div>)}
                    </div>
                    <div className="evoting-progress"><span style={{ width: `${countdownProgress}%` }} /></div>
                    <button type="button" className="evoting-primary-button" disabled={!votingTiers.length} onClick={() => selectTab('panggung')}>Masuk Panggung &amp; Vote <ArrowRight size={18} /></button>
                  </article>
                </div>
              </section>
            ) : (
              <section className="evoting-stage">
                <div className="evoting-category-tabs" role="tablist" aria-label="Tingkatan kompetisi">
                  {votingTiers.map((tier) => {
                    const count = eventDetail.votingParticipants.filter((participant) => participant.tierId === tier.id).length;
                    return <button type="button" role="tab" aria-selected={selectedTierId === tier.id} className={selectedTierId === tier.id ? 'is-active' : ''} key={tier.id} onClick={() => { setSelectedTierId(tier.id); setSelectedParticipant(null); }}>
                      {tier.name} <span>· {count} kontestan</span>
                    </button>;
                  })}
                </div>
                {votingUnavailable && <p className="evoting-closed-note" role="status">Voting ditutup. Rekap suara akhir tetap ditampilkan.</p>}
                <header className="evoting-panel evoting-category-header">
                  <div><p className="evoting-kicker">TINGKATAN KOMPETISI</p><h1>{selectedTier?.name || 'Panggung'}</h1><span>{votingClosedAt ? `Voting ditutup ${formatWibDateTime(votingClosedAt)}` : 'Voting berlangsung sesuai jadwal event'}</span></div>
                  <div className="evoting-category-countdown">{[['Hari', countdown.days], ['Jam', countdown.hours], ['Menit', countdown.minutes], ['Detik', countdown.seconds]].map(([label, value]) => <div key={label}><strong>{padCountdown(value)}</strong><span>{label}</span></div>)}</div>
                  <div className="evoting-stat-cards"><div><Users size={18} /><span>Kontestan<strong>{visibleParticipants.length}</strong></span></div><div><Vote size={18} /><span>Total Vote<strong>{totalVotes.toLocaleString('id-ID')}</strong></span></div></div>
                </header>
                <div className={`evoting-ticker${(eventDetail.recentVotes || []).length ? '' : ' is-empty'}`} aria-label="Vote terbaru">
                  <span className="evoting-ticker-label"><i /> VOTE MASUK</span>
                  <div className="evoting-ticker-track">
                    {(eventDetail.recentVotes || []).length
                      ? <div className="evoting-ticker-content">{[...eventDetail.recentVotes, ...eventDetail.recentVotes].map((vote, index) => <span key={`${vote.id}-${index}`}>{vote.supporterName} mendukung {vote.teamName} · {vote.quantity} vote{vote.message ? ` — “${vote.message}”` : ''}</span>)}</div>
                      : <p className="evoting-ticker-empty">Belum ada dukungan masuk — jadilah yang pertama mendukung!</p>}
                  </div>
                </div>
                {!visibleParticipants.length ? <p className="public-empty-state">Belum ada peserta yang dikonfigurasi untuk tingkatan ini.</p> : (
                  <>
                    <div className="evoting-stage-layout">
                      <div className="evoting-main-column">
                        {!!podiumParticipants.length && <div className="evoting-podium">
                          {[podiumParticipants[1], podiumParticipants[0], podiumParticipants[2]].filter(Boolean).map((participant) => {
                            const rank = visibleParticipants.indexOf(participant) + 1;
                            const votes = Number(participant.votes) || 0;
                            const leaderVotes = Number(podiumParticipants[0]?.votes) || 0;
                            const secondPlaceVotes = Number(podiumParticipants[1]?.votes) || 0;
                            const difference = rank === 1 ? leaderVotes - secondPlaceVotes : votes - leaderVotes;
                            const teamName = formatSchoolTeamName(participant);
                            const progress = leaderVotes ? Math.max(5, votes / leaderVotes * 100) : 0;
                            return <article
                              className={`evoting-podium-card rank-${rank}${highlightedParticipantId === participant.id ? ' is-highlighted' : ''}`}
                              key={participant.id}
                              ref={(node) => {
                                if (node) participantCardRefs.current.set(participant.id, node);
                                else participantCardRefs.current.delete(participant.id);
                              }}
                            >
                              <div className="evoting-podium-rank">{rank === 1 ? <Trophy size={20} /> : <Medal size={19} />} <span>#{rank}</span></div>
                              <ParticipantAvatar participant={participant} name={teamName} className="evoting-avatar" alt={`Foto ${teamName}`} />
                              <h2>{teamName}</h2>
                              <strong className="evoting-podium-votes">{votes.toLocaleString('id-ID')} <small>vote</small></strong>
                              <span className="evoting-vote-difference">{difference > 0 ? '+' : ''}{difference.toLocaleString('id-ID')} dari {rank === 1 ? 'juara 2' : 'juara 1'}</span>
                              <div className="evoting-progress"><span style={{ width: `${progress}%` }} /></div>
                              <div className="evoting-podium-block">#{rank}</div>
                              <div className="evoting-podium-actions">
                                <button className="evoting-share-button" type="button" onClick={(event) => shareParticipant(event, participant)} aria-label={`Bagikan ${teamName}`} title={`Bagikan ${teamName}`}>
                                  <Share2 size={15} />
                                </button>
                                <button className="evoting-vote-button" type="button" disabled={votingUnavailable} onClick={() => chooseParticipant(participant)}>Beri Vote</button>
                              </div>
                            </article>;
                          })}
                        </div>}
                        <section className="evoting-panel evoting-leaderboard">
                          <header><div><p className="evoting-kicker">PERINGKAT BERIKUTNYA</p><h2>Leaderboard #4+</h2></div>
                          </header>
                          <label className="evoting-search"><Search size={17} /><input value={leaderboardSearch} onChange={(event) => setLeaderboardSearch(event.target.value)} placeholder="Cari peserta..." /></label>
                          <div className="evoting-leaderboard-list">
                            {leaderboardParticipants.filter((participant) => formatSchoolTeamName(participant).toLocaleLowerCase('id-ID').includes(leaderboardSearch.trim().toLocaleLowerCase('id-ID'))).map((participant) => {
                              const rank = visibleParticipants.indexOf(participant) + 1;
                              return <article
                                className={`evoting-leaderboard-row${highlightedParticipantId === participant.id ? ' is-highlighted' : ''}`}
                                key={participant.id}
                                ref={(node) => {
                                  if (node) participantCardRefs.current.set(participant.id, node);
                                  else participantCardRefs.current.delete(participant.id);
                                }}
                              >
                                <span className="evoting-row-rank">#{rank}</span>
                                <ParticipantAvatar participant={participant} name={formatSchoolTeamName(participant)} className="evoting-row-avatar" />
                                <strong>{formatSchoolTeamName(participant)}</strong><span className="evoting-row-votes">{Number(participant.votes || 0).toLocaleString('id-ID')} vote</span>
                                <div className="evoting-row-actions">
                                  <button className="evoting-row-share" type="button" onClick={(event) => shareParticipant(event, participant)} aria-label={`Bagikan ${formatSchoolTeamName(participant)}`} title={`Bagikan ${formatSchoolTeamName(participant)}`}><Share2 size={15} /></button>
                                  <button className="evoting-vote-button" type="button" disabled={votingUnavailable} onClick={() => chooseParticipant(participant)}>Beri Vote</button>
                                </div>
                              </article>;
                            })}
                            {!leaderboardParticipants.length && <p className="evoting-empty">Belum ada peringkat #4 atau berikutnya.</p>}
                            {!!leaderboardParticipants.length && !leaderboardParticipants.some((participant) => formatSchoolTeamName(participant).toLocaleLowerCase('id-ID').includes(leaderboardSearch.trim().toLocaleLowerCase('id-ID'))) && <p className="evoting-empty">Peserta tidak ditemukan.</p>}
                          </div>
                        </section>
                      </div>
                      <aside className="evoting-side-column">
                        <section className="evoting-panel evoting-supporters">
                          <header><ShieldCheck size={19} /><h2>Top 10 Pendukung</h2></header>
                          {(eventDetail.topSupporters || []).length ? <ol>{eventDetail.topSupporters.map((supporter, index) => <li key={`${supporter.name}-${index}`}><span>{index + 1}</span><strong>{supporter.name}</strong><b>{Number(supporter.votes || 0).toLocaleString('id-ID')}</b></li>)}</ol> : <p className="evoting-empty">Pendukung akan tampil setelah vote disetujui.</p>}
                        </section>
                        <section className="evoting-panel evoting-recent-votes">
                          <header><Vote size={19} /><h2>Vote Masuk</h2></header>
                          {(eventDetail.recentVotes || []).length ? <ol>{eventDetail.recentVotes.map((vote) => <li key={vote.id}><div className="evoting-recent-vote-copy"><span>{vote.supporterName} mendukung <strong>{vote.teamName}</strong></span>{vote.message && <p>{vote.message}</p>}</div><b>+{vote.quantity}</b></li>)}</ol> : <p className="evoting-empty">Belum ada dukungan masuk — jadilah yang pertama mendukung!</p>}
                        </section>
                      </aside>
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {selectedParticipant && eventDetail && !votingUnavailable && (
        <ClientPortal><div className="public-checkout-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !processing) setSelectedParticipant(null); }}>
          <section className="public-checkout-panel" role="dialog" aria-modal="true" aria-labelledby="vote-checkout-title">
            <header className="public-checkout-heading">
              <div><p className="text-xs font-bold uppercase tracking-wider text-brand-gold">Guest Checkout · Tanpa Login</p><h2 id="vote-checkout-title">Beri Vote</h2></div>
              <button type="button" aria-label="Tutup form vote" disabled={processing} onClick={() => setSelectedParticipant(null)} className="public-checkout-close modal-close-button"><X size={20} /></button>
            </header>
            <form onSubmit={payVote}>
              <section className="evoting-checkout-card evoting-checkout-team">
                <div className="public-checkout-choice">
                  <span>Beri Vote:</span>
                  <strong>{selectedParticipant.teamName || selectedParticipant.name}</strong>
                  <small>No. Tampil: {selectedParticipant.number == null ? '—' : String(selectedParticipant.number).padStart(2, '0')} · {selectedParticipant.tierName}</small>
                </div>
                <div className="public-quantity-section">
                  <span>Jumlah Vote</span>
                  <div className="public-quantity-control" role="group" aria-label="Jumlah vote">
                    <button type="button" aria-label="Kurangi jumlah vote" disabled={quantity <= 1 || processing} onClick={() => setQuantity((current) => Math.max(1, current - 1))}><Minus size={16} /></button>
                    <input
                      type="number"
                      min="1"
                      max="1000"
                      step="1"
                      inputMode="numeric"
                      aria-label="Jumlah vote"
                      value={quantity}
                      disabled={processing}
                      onChange={(event) => setQuantity(event.target.value)}
                      onBlur={() => setQuantity((current) => {
                        const value = Number(current);
                        return Number.isInteger(value) ? Math.min(1000, Math.max(1, value)) : 1;
                      })}
                    />
                    <button type="button" aria-label="Tambah jumlah vote" disabled={Number(quantity) >= 1000 || processing} onClick={() => setQuantity((current) => Math.min(1000, (Number(current) || 0) + 1))}><Plus size={16} /></button>
                    <span>Vote</span>
                  </div>
                  <div className="public-vote-presets" role="group" aria-label="Pilihan cepat jumlah vote">
                    {VOTE_QUANTITY_PRESETS.map((preset) => <button
                      key={preset}
                      type="button"
                      className={Number(quantity) === preset ? 'is-active' : ''}
                      aria-pressed={Number(quantity) === preset}
                      disabled={processing}
                      onClick={() => setQuantity(preset)}
                    >{preset}</button>)}
                  </div>
                  <small>Harga per Vote: {formatPublicPrice(eventDetail.votePrice)}</small>
                </div>
              </section>
              {usesManualQris && <section className="public-manual-qris-payment">
                <div className="public-manual-qris-heading">
                  <div><strong>Pembayaran QRIS Manual</strong><small>{eventDetail.qrisMerchantName || 'Pindai barcode untuk membayar'}</small></div>
                </div>
                <div className="evoting-qris-frame">
                  <button type="button" className="public-manual-qris-image-button" onClick={() => setIsQrisPreviewOpen(true)} aria-label="Perbesar barcode QRIS">
                    <img src={qrisImageUrl} alt="Barcode pembayaran QRIS" />
                  </button>
                </div>
                <div className="evoting-qris-actions">
                  <button type="button" onClick={() => setIsQrisPreviewOpen(true)}>Ketuk Barcode Untuk Memperbesar</button>
                  <a className="public-qris-download" href={qrisImageUrl} download>Unduh Barcode QRIS</a>
                </div>
                {eventDetail.qrisInstructions && <p className="evoting-qris-instructions">{eventDetail.qrisInstructions}</p>}
                <ol className="evoting-qris-steps">
                  <li>Pindai QRIS dan transfer tepat sebesar total pembayaran.</li>
                  <li>Isi nama pengirim dan nomor WhatsApp, lalu unggah bukti transaksi.</li>
                  <li>Vote masuk setelah pembayaran diverifikasi admin.</li>
                </ol>
              </section>}
              <section className="evoting-checkout-card evoting-checkout-form">
                <h3>Data Pendukung</h3>
                <div className="public-checkout-fields">
                <label>Nama Lengkap (Pembeli/Pendukung)
                  <input autoComplete="name" required minLength="2" maxLength="120" value={customer.name} onChange={(event) => setCustomer((current) => ({ ...current, name: event.target.value }))} placeholder="Masukkan nama Anda" className="hud-input" />
                </label>
                {usesManualQris && <>
                  <label>Nomor WhatsApp
                    <input type="tel" autoComplete="tel" required minLength="8" maxLength="30" value={buyerPhone} onChange={(event) => setBuyerPhone(event.target.value)} placeholder="08xxxxxxxxxx" className="hud-input" />
                  </label>
                  <label>Bukti transaksi (JPG, PNG, WebP · maks. 5 MB)
                    <input
                      ref={galleryFileInputRef}
                      className="evoting-proof-hidden-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={manualPaymentSubmitted || processing}
                      onChange={(event) => void chooseProofFile(event.target.files?.[0] || null, 'gallery')}
                    />
                    <input
                      ref={cameraFileInputRef}
                      className="evoting-proof-hidden-input"
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={manualPaymentSubmitted || processing}
                      onChange={(event) => void chooseProofFile(event.target.files?.[0] || null, 'camera')}
                    />
                    {!proofFile ? <div className="evoting-proof-actions">
                      <button type="button" disabled={manualPaymentSubmitted || processing} onClick={() => galleryFileInputRef.current?.click()}><Image size={16} />Pilih dari Galeri</button>
                      <button type="button" disabled={manualPaymentSubmitted || processing} onClick={openCameraPicker}><Camera size={16} />Foto dengan Kamera</button>
                    </div> : <div className="evoting-proof-preview">
                      {proofPreviewUrl && <img src={proofPreviewUrl} alt="Pratinjau bukti transaksi" />}
                      <div><strong>{proofFile.name}</strong><small>{(proofFile.size / (1024 * 1024)).toFixed(2)} MB</small></div>
                      <div className="evoting-proof-preview-actions">
                        <button type="button" disabled={manualPaymentSubmitted || processing} onClick={() => galleryFileInputRef.current?.click()}><Upload size={14} />Ganti</button>
                        <button type="button" disabled={manualPaymentSubmitted || processing} onClick={() => {
                          setProofFile(null);
                          setProofUploadError('');
                          if (galleryFileInputRef.current) galleryFileInputRef.current.value = '';
                          if (cameraFileInputRef.current) cameraFileInputRef.current.value = '';
                        }}><Trash2 size={14} />Hapus</button>
                      </div>
                    </div>}
                    {proofUploadError && <small className="evoting-proof-error" role="alert">{proofUploadError}</small>}
                  </label>
                </>}
                <label>Pesan Dukungan
                  <textarea maxLength={280} value={customer.message} onChange={(event) => setCustomer((current) => ({ ...current, message: event.target.value }))} placeholder="Tulis pesan dukungan untuk pasukan" className="hud-input" rows={3} />
                </label>
                </div>
              </section>
              <section className="evoting-checkout-card evoting-checkout-summary">
                <div className="public-checkout-total"><span>Total Pembayaran:</span><strong>{formatPublicPrice(total)}</strong></div>
                <p className="public-checkout-validation">{usesManualQris ? 'Pastikan jumlah transfer sesuai total di atas. Admin akan memverifikasi bukti sebelum vote dihitung.' : 'Total akhir dihitung dan divalidasi Express dari harga vote event.'}</p>
                {error && <p role="alert" className="mt-4 rounded-md bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
                {paymentMessage && <p role="status" className="mt-4 rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700">{paymentMessage}</p>}
                <button type="submit" disabled={processing || manualPaymentSubmitted || !eventDetail.votePrice || !selectedTierId} className="public-checkout-submit">
                  <CheckCircle2 size={18} />{processing ? 'Mengirim Bukti...' : manualPaymentSubmitted ? 'Bukti Terkirim' : usesManualQris ? 'Kirim Bukti Pembayaran' : 'Lanjutkan Pembayaran'}
                </button>
              </section>
            </form>
          </section>
        </div></ClientPortal>
      )}
      {isQrisPreviewOpen && <ClientPortal><div className="public-qris-preview-overlay" role="presentation" onClick={() => setIsQrisPreviewOpen(false)}>
        <section role="dialog" aria-modal="true" aria-label="Barcode QRIS ukuran besar" onClick={(event) => event.stopPropagation()}>
          <button className="modal-close-button" type="button" aria-label="Tutup barcode QRIS" onClick={() => setIsQrisPreviewOpen(false)}><X size={20} /></button>
          <strong>{eventDetail?.qrisMerchantName || eventDetail?.name}</strong>
          <img src={qrisImageUrl} alt="Barcode QRIS untuk pembayaran vote" />
          <a href={qrisImageUrl} download>Unduh barcode</a>
        </section>
      </div></ClientPortal>}
      {audioNotice && <aside className={`evoting-audio-toast${audioNoticeClosing ? ' is-closing' : ''}`} role="status" aria-live="polite">
        <button type="button" className="evoting-audio-toast-close modal-close-button" aria-label="Hentikan suara" onClick={stopSpeechNotification}><X size={15} /></button>
        <div className="evoting-audio-toast-status"><span className="evoting-audio-wave"><i /><i /><i /><i /></span>{audioNotice.status === 'music' ? 'Memutar musik...' : 'Membacakan pesan...'}</div>
        <strong>{audioNotice.supporterName} · {audioNotice.quantity} vote <span>→</span> {audioNotice.teamName}</strong>
        {audioNotice.message && <q>{audioNotice.message}</q>}
      </aside>}
      {shareToast && <div className="evoting-share-toast" role="status" aria-live="polite">{shareToast}</div>}
    </main>
    </>
  );
}
