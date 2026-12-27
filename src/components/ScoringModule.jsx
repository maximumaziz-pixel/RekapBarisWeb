import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import ActionButton from "./ActionButton.jsx";
import IconButton from "./IconButton.jsx";
import ToggleSwitch from "./ToggleSwitch.jsx";
import JuriScoreTable from "./JuriScoreTable.jsx";
import ScoringFormatConfiguration from "./ScoringFormatConfiguration.jsx";
import RankingConfiguration from "./RankingConfiguration.jsx";
import {
  buildRankingAwardCards,
  announcementTableColumnCount,
  formatSchoolTeamName,
  rankingIdForAwardScoreType,
  placementNameForRank,
  sortParticipantsByConfiguredRank
} from "../utils/ranking-awards.js";
import LeaderboardCards from "./LeaderboardCards.jsx";
import {
  ArrowLeft, ArrowRight, CalendarDays, Check, ChevronRight, ClipboardList, Clock3, Download,
  Eraser, ExternalLink, Eye, FileText, Megaphone, Pencil, Printer, Redo2, RotateCcw,
  MapPin, Search, Trophy, Undo2, UsersRound, X, UnlockKeyhole, History
} from "lucide-react";
import { formatDateDdMmYyyy, formatEventCompetitionDates } from "../utils/eventDates.js";
import { buildParticipantScorePdf, buildZipArchive } from "../utils/scoring-export.js";
import { formatTimeInput } from "./TimeInput.jsx";
import EventRowCard from "./EventRowCard.jsx";
import {
  filterCriteriaForJudge,
  isCriterionAssignedToCategories,
  judgeScoreMatchesJudge
} from "../utils/scoring-assignment.js";

async function request(path, options = {}) {
  const { timeoutMs = 0, ...requestOptions } = options;
  const controller = timeoutMs > 0 ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  let response;
  let data;
  try {
    response = await fetch(`/api${path}`, {
      credentials: "include",
      headers: { "Content-Type": "application/json", ...requestOptions.headers },
      ...requestOptions,
      ...(controller ? { signal: controller.signal } : {})
    });
    data = response.status === 204 ? null : await response.json();
  } catch (requestError) {
    if (controller?.signal.aborted) {
      throw new Error("Server terlalu lama memuat konfigurasi. Periksa koneksi lalu coba lagi.");
    }
    throw requestError;
  } finally {
    if (timeout !== null) clearTimeout(timeout);
  }
  if (!response.ok) throw new Error(data?.error || `Permintaan gagal (${response.status}).`);
  return data;
}

const labelOf = (judge) => judge.label || judge.name;
const judgeIdentity = (judgeId, judgeLabel) => judgeId ? `id:${judgeId}` : `label:${judgeLabel}`;
const scoreDraftKey = (registrationId, criterionId, judge) => (
  `${registrationId}:${criterionId}:${judgeIdentity(judge.id, labelOf(judge))}`
);
const scoreEntryKey = (entry) => (
  `${entry.registrationId}:${entry.criterionId}:${judgeIdentity(entry.judgeId, entry.judgeLabel)}`
);
const scoreEntryMatchesJudge = (entry, judge) => judgeScoreMatchesJudge(entry, judge);
const scoreEntryKeyForJudges = (entry, judges) => {
  const judge = judges.find((item) => scoreEntryMatchesJudge(entry, item));
  return judge
    ? scoreDraftKey(entry.registrationId, entry.criterionId, judge)
    : scoreEntryKey(entry);
};
function judgesForParticipant(registrationId, criteria, judges, scoreEntries, categories) {
  const candidates = new Map();
  const participantEntries = scoreEntries.filter((item) => item.registrationId === registrationId);
  for (const judge of judges.filter((item) => (
    filterCriteriaForJudge(criteria, item, categories, participantEntries).length > 0
  ))) {
    candidates.set(judgeIdentity(judge.id, labelOf(judge)), judge);
  }
  for (const entry of participantEntries.filter((item) => criteria.some((criterion) => criterion.id === item.criterionId))) {
    const assigned = judges.find((judge) => scoreEntryMatchesJudge(entry, judge));
    const judge = assigned || { id: entry.judgeId || "", label: entry.judgeLabel, categoryIds: [] };
    candidates.set(judgeIdentity(judge.id, labelOf(judge)), judge);
  }
  return [...candidates.values()];
}
const scoreText = (value) => value === null || value === undefined ? "—" : String(Math.round(value));
const timeText = (seconds) => seconds === null || seconds === undefined
  ? "—"
  : `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
const parseTimeSeconds = (value) => {
  const match = /^(\d{2}):([0-5]\d)$/.exec(value || "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
const performanceTimeWarning = (value, maximumTime) => {
  const actualSeconds = parseTimeSeconds(value);
  const maximumSeconds = parseTimeSeconds(maximumTime);
  if (actualSeconds === null || maximumSeconds === null || actualSeconds <= maximumSeconds) return "";
  return `Melebihi batas waktu ${maximumTime} (+${timeText(actualSeconds - maximumSeconds)}) — tetap dapat disimpan.`;
};
  const comparisonText = (value, group) => {
    const values = Array.isArray(value) ? value : [value];
    return values.map((item, index) => group?.comparisonTypes?.[index] === "time" ? timeText(item) : scoreText(item)).join(" / ");
  };
const announcementTab = { id: "announcement", label: "Pengumuman lomba", icon: Megaphone };
const eventLatestDate = (event) => {
  const tiers = Array.isArray(event?.tiers)
    ? event.tiers
    : Array.isArray(event?.scoringConfiguration?.tiers)
      ? event.scoringConfiguration.tiers
      : Array.isArray(event?.scoringConfiguration?.eventDetails?.registrationTiers)
        ? event.scoringConfiguration.eventDetails.registrationTiers
        : [];
  const dates = tiers.map((tier) => tier.competitionDate).filter(Boolean);
  if (!dates.length) dates.push(event?.startsAt || event?.date);
  return dates.reduce((latest, value) => {
    const formatted = formatDateDdMmYyyy(value);
    if (!formatted) return latest;
    const [day, month, year] = formatted.split("-").map(Number);
    return Math.max(latest, Date.UTC(year, month - 1, day));
  }, 0);
};
const safeFilePart = (value) => String(value || "peserta")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/gi, "_")
  .replace(/^_+|_+$/g, "")
  .slice(0, 72) || "peserta";
const defaultScoreLevels = [
  { name: "KS", color: "#e36b6b", columnCount: 1 },
  { name: "K", color: "#e6c94b", columnCount: 2 },
  { name: "C", color: "#91a4f5", columnCount: 2 },
  { name: "B", color: "#7cdb91", columnCount: 2 },
  { name: "BS", color: "#66c957", columnCount: 1 }
];

function expandScoreLevels(levels = []) {
  const expanded = [];
  for (const level of levels) {
    const count = Math.max(0, Math.min(101 - expanded.length, Number(level.columnCount) || 1));
    for (let index = 0; index < count; index += 1) expanded.push(level);
    if (expanded.length >= 101) break;
  }
  return expanded.length ? expanded : defaultScoreLevels;
}

function rankingGroupOfCategory(category) {
  const name = `${category.name || ""} ${category.id || ""}`.toLocaleLowerCase("id-ID");
  if (name.includes("danton")) return "danton";
  if (["pbb", "danton", "varfor", "kostum"].includes(category.rankingGroup)) return category.rankingGroup;
  if (name.includes("kostum") || name.includes("make up")) return "kostum";
  if (name.includes("varfor")) return "varfor";
  if (name.includes("pbb")) return "pbb";
  return null;
}

function rankingIdForType(scoreType, rankings = []) {
  return rankingIdForAwardScoreType(scoreType, rankings.map((ranking) => ranking.id));
}

function mergeDantonCategories(categories) {
  const dantonCategories = categories.filter((category) => rankingGroupOfCategory(category) === "danton");
  if (!dantonCategories.length) return categories;
  const dantonJudges = [...new Map(dantonCategories.flatMap((category) => category.judges)
    .map((judge) => [labelOf(judge), judge])).values()];
  let inserted = false;
  return categories.flatMap((category) => {
    if (rankingGroupOfCategory(category) !== "danton") return [category];
    if (inserted) return [];
    inserted = true;
    return [{
      id: "danton",
      name: "Danton",
      rankingGroup: "danton",
      sourceCategories: dantonCategories,
      judges: dantonJudges
    }];
  });
}

function categoryDraftTotal(category, registrationId, drafts) {
  return category.criteria.reduce((sum, criterion) => sum + category.judges.reduce((judgeSum, judge) => {
    return judgeSum + (Number(drafts[scoreDraftKey(registrationId, criterion.id, judge)]) || 0);
  }, 0) * criterion.weight, 0);
}

export default function ScoringModule({
  events = [], mode = "recap", initialEventId = "", initialTab = "", initialConfigCard = "",
  saveActionRef, onSaveActionReady, onReturnEventList, onConfigurationSaved, onReturnDashboard,
  wizardActionsRef, onWizardStateChange, canUnlockSubmissions = false,
  judgeScoresReadOnly = false, canManageTierLocks = true, syncQuery = false, isAdmin = false
}) {
  const isAdminLeaderboard = mode === "recap" && initialTab === "overall";
  const isAnnouncementView = mode === "recap" && initialTab === "announcement";
  const isRankedResultView = isAdminLeaderboard || isAnnouncementView;

  const isAdminScoreEditor = mode === "recap" && initialTab === "master";
  const [eventId, setEventId] = useState(initialEventId || (mode === "configuration" || isAdminScoreEditor ? "" : events[0]?.id || ""));
  const [tierId, setTierId] = useState("");
  const [tierNameDraft, setTierNameDraft] = useState("");
  const [tierDrafts, setTierDrafts] = useState([]);
  const [tierBusy, setTierBusy] = useState(false);
  const [tierLockBusyId, setTierLockBusyId] = useState("");
  const [rankingPublicationBusyId, setRankingPublicationBusyId] = useState("");
  const [tab, setTab] = useState(() => {
    if (syncQuery && initialTab === "overall" && typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("menu") === "hasil-lomba" && params.get("tab") === "leaderboard") {
        return params.get("resultTab") || initialTab;
      }
    }
    return initialTab || (mode === "configuration" ? "configuration" : "recap");
  });
  const [rankingStage, setRankingStage] = useState("tiers");
  const [eventDetailOpen, setEventDetailOpen] = useState(false);
  const [selectedParticipantId, setSelectedParticipantId] = useState("");
  const [scoreEditorStage, setScoreEditorStage] = useState(() => (
    isAdminScoreEditor && initialEventId ? "tiers" : "events"
  ));
  const [scoreEventSearch, setScoreEventSearch] = useState("");
  const [scoreParticipantSearch, setScoreParticipantSearch] = useState("");
  const [bundleBusy, setBundleBusy] = useState(false);
  const [bundleProgress, setBundleProgress] = useState(0);
  const [bundleResult, setBundleResult] = useState(null);
  const [selectedJudgeId, setSelectedJudgeId] = useState("");
  const [selectedScoreJudgeId, setSelectedScoreJudgeId] = useState("");
  const [scoreZeroReasons, setScoreZeroReasons] = useState({});
  const [zeroReasonFieldId, setZeroReasonFieldId] = useState("");
  const [cardLayout, setCardLayout] = useState(false);
  const scoreDraftEditsRef = useRef(new Set());
  const [scoreEditHistory, setScoreEditHistory] = useState([]);
  const [scoreEditFuture, setScoreEditFuture] = useState([]);
  const [scoring, setScoring] = useState(null);
  const [scoringLoadBusy, setScoringLoadBusy] = useState(false);
  const [scoreAuditEntries, setScoreAuditEntries] = useState([]);
  const [scoreAuditLoading, setScoreAuditLoading] = useState(false);
  const [unlockReasonBySubmission, setUnlockReasonBySubmission] = useState({});
  const [unlockBusyId, setUnlockBusyId] = useState("");
  const [formats, setFormats] = useState([]);
  const [formatId, setFormatId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [drafts, setDrafts] = useState({});
  const [penaltyDrafts, setPenaltyDrafts] = useState({});
  const [performanceTimeDrafts, setPerformanceTimeDrafts] = useState({});
  const [manualRankingDraft, setManualRankingDraft] = useState([]);
  const [manualAnnouncementEditing, setManualAnnouncementEditing] = useState(false);
  const [deviceSaved, setDeviceSaved] = useState(false);
  const [dirtyDraft, setDirtyDraft] = useState(false);
  const [leaderboardStage, setLeaderboardStage] = useState("events");
  const scoringLoadSequence = useRef(0);
  const socketRefreshTimer = useRef(null);
  const isScoreReviewFullscreen = isAdminScoreEditor
    && ["participants", "participant-sheet"].includes(scoreEditorStage);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 599px)");
    const updateLayout = () => setCardLayout(mediaQuery.matches);
    updateLayout();
    mediaQuery.addEventListener("change", updateLayout);
    return () => mediaQuery.removeEventListener("change", updateLayout);
  }, []);

  useEffect(() => {
    if (!syncQuery) return undefined;
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get("menu") !== "hasil-lomba") return;
      const selectedTab = params.get("tab");
      if (selectedTab === "leaderboard") setTab(params.get("resultTab") || "overall");
      else if (selectedTab === "score-edit") setTab("master");
      else if (selectedTab === "announcement") setTab("announcement");
    };
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, [syncQuery]);

  useEffect(() => {
    if (!syncQuery || initialTab !== "overall" || !scoring) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("menu") !== "hasil-lomba" || params.get("tab") !== "leaderboard") return;
    const resultTab = params.get("resultTab");
    if (resultTab && !(scoring.rankings || []).some((ranking) => ranking.id === resultTab && Boolean(ranking.formulaType))) {
      setTab("overall");
    }
  }, [initialTab, scoring, syncQuery]);

  useEffect(() => {
    if (!syncQuery || initialTab !== "overall") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("menu") !== "hasil-lomba" || params.get("tab") !== "leaderboard") return;
    if (tab !== "overall" && !(scoring?.rankings || []).some((ranking) => ranking.id === tab && Boolean(ranking.formulaType))) return;
    const nextResultTab = tab === "overall" ? "" : tab;
    if ((params.get("resultTab") || "") === nextResultTab) return;
    if (nextResultTab) params.set("resultTab", nextResultTab);
    else params.delete("resultTab");
    const query = params.toString();
    window.history.pushState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, [initialTab, scoring, syncQuery, tab]);

  useEffect(() => {
    if (isAdminScoreEditor && scoreEditorStage === "events" && !initialEventId) return;
    if (!events.some((event) => event.id === eventId)) {
      setEventId(mode === "configuration" ? "" : events[0]?.id || "");
    }
  }, [events, eventId, mode, isAdminScoreEditor, scoreEditorStage, initialEventId]);

  const scoringLoadMode = mode === "configuration"
    ? "config"
    : isRankedResultView && (!eventDetailOpen || leaderboardStage === "tiers")
      ? "score-edit"
      : isRankedResultView
        ? "results"
    : isAdminScoreEditor && scoreEditorStage === "tiers"
      ? "score-edit"
      : isAdminScoreEditor && scoreEditorStage === "roster"
        ? "score-roster"
      : isAdminScoreEditor && scoreEditorStage === "penalties"
        ? "penalties"
        : "full";
  const scoringLoadRegistrationId = scoringLoadMode === "penalties" ? selectedParticipantId : "";

  const load = useCallback(async ({ preserveDrafts = false } = {}) => {
    if (mode === "configuration") {
      const formatResult = await request("/admin/scoring-formats", { timeoutMs: 30_000 });
      setFormats(formatResult.formats || []);
    }
    if (!eventId) {
      setScoring(null);
      return;
    }
    const scoringParams = new URLSearchParams();
    scoringParams.set("mode", scoringLoadMode);
    if (tierId) scoringParams.set("tierId", tierId);
    if (scoringLoadRegistrationId) {
      scoringParams.set("registrationId", scoringLoadRegistrationId);
    }
    const scoringQuery = scoringParams.toString();
    const result = await request(`/admin/scoring/${eventId}${scoringQuery ? `?${scoringQuery}` : ""}`, {
      timeoutMs: mode === "configuration" ? 30_000 : 0
    });
    setScoring(result);
    setFormatId(result.activeTier?.formatId || "");
    if (result.activeTier?.id && result.activeTier.id !== tierId) setTierId(result.activeTier.id);
    if (Array.isArray(result.tiers)) setTierDrafts(result.tiers.map(({ id, name, maxPerformanceTime, system, parentTierId, configuration }) => ({
      id, name, maxPerformanceTime: maxPerformanceTime || "", system, parentTierId, configuration
    })));
    let deviceDraft = null;
    const storedDraft = localStorage.getItem(`scoring-draft:${eventId}:${result.activeTier?.id || "default"}`);
    if (storedDraft) {
      try {
        deviceDraft = JSON.parse(storedDraft);
      } catch {
        throw new Error("Data nilai tersimpan di perangkat tidak dapat dibaca. Hapus data browser untuk event ini atau hubungi administrator.");
      }
      if (!deviceDraft || typeof deviceDraft !== "object"
        || !deviceDraft.drafts || typeof deviceDraft.drafts !== "object"
        || !deviceDraft.penaltyDrafts || typeof deviceDraft.penaltyDrafts !== "object"
        || !deviceDraft.performanceTimeDrafts || typeof deviceDraft.performanceTimeDrafts !== "object") {
        throw new Error("Struktur draft nilai di perangkat tidak valid. Data belum diubah atau dihapus.");
      }
    }
    const savedDrafts = Object.fromEntries((result.scoreEntries || []).map((entry) => [
      scoreEntryKeyForJudges(entry, result.judges || []),
      String(entry.value)
    ]));
    const savedReasons = Object.fromEntries((result.scoreEntries || [])
      .filter((entry) => entry.zeroReason)
      .map((entry) => [scoreEntryKeyForJudges(entry, result.judges || []), entry.zeroReason]));
    const localDrafts = { ...(deviceDraft?.drafts || {}) };
    for (const participant of result.participants || []) {
      for (const criterion of result.criteria || []) {
        for (const judge of result.judges || []) {
          if (!isCriterionAssignedToCategories(
            criterion,
            new Set(judge.categoryIds || []),
            result.configuration?.categories || []
          )) continue;
          const legacyKey = `${participant.registrationId}:${criterion.id}:${labelOf(judge)}`;
          const currentKey = scoreDraftKey(participant.registrationId, criterion.id, judge);
          if (localDrafts[legacyKey] !== undefined && localDrafts[currentKey] === undefined) {
            localDrafts[currentKey] = localDrafts[legacyKey];
          }
        }
      }
    }
    if (!preserveDrafts) scoreDraftEditsRef.current.clear();
    const savedPenalties = Object.fromEntries((result.participants || []).map((participant) => [
      participant.registrationId,
      Object.fromEntries((participant.penalties || []).map((penalty) => [penalty.id, penalty.quantity]))
    ]));
    const savedTimes = Object.fromEntries((result.participants || []).map((participant) => [
      participant.registrationId,
      participant.performanceTime || ""
    ]));
    setDrafts((current) => {
      const next = isAdminScoreEditor ? { ...savedDrafts } : { ...localDrafts, ...savedDrafts };
      if (preserveDrafts) {
        for (const key of scoreDraftEditsRef.current) {
          if (Object.hasOwn(current, key)) next[key] = current[key];
        }
      }
      return next;
    });
    setScoreZeroReasons((current) => preserveDrafts ? { ...savedReasons, ...current } : savedReasons);
    setPenaltyDrafts((current) => preserveDrafts ? { ...savedPenalties, ...(deviceDraft?.penaltyDrafts || {}), ...current } : { ...savedPenalties, ...(deviceDraft?.penaltyDrafts || {}) });
    setPerformanceTimeDrafts((current) => preserveDrafts ? { ...savedTimes, ...(deviceDraft?.performanceTimeDrafts || {}), ...current } : { ...savedTimes, ...(deviceDraft?.performanceTimeDrafts || {}) });
    if (!preserveDrafts) {
      setDeviceSaved(Boolean(deviceDraft));
      setDirtyDraft(false);
    }
  }, [eventId, tierId, mode, isAdminScoreEditor, scoringLoadMode, scoringLoadRegistrationId]);

  const runScoringLoad = useCallback(() => {
    const sequence = ++scoringLoadSequence.current;
    setScoringLoadBusy(true);
    setError("");
    load().catch((loadError) => {
      if (sequence === scoringLoadSequence.current) {
        setError(loadError instanceof Error ? loadError.message : "Konfigurasi event tidak dapat dimuat.");
      }
    }).finally(() => {
      if (sequence === scoringLoadSequence.current) setScoringLoadBusy(false);
    });
  }, [load]);

  useEffect(() => {
    setDrafts({});
    setScoreZeroReasons({});
    scoreDraftEditsRef.current.clear();
    setPenaltyDrafts({});
    setPerformanceTimeDrafts({});
    setDeviceSaved(false);
    setDirtyDraft(false);
    setSelectedParticipantId("");
  }, [eventId, tierId]);

  useEffect(() => {
    setError("");
    setScoring(null);
    runScoringLoad();
    return () => {
      scoringLoadSequence.current += 1;
    };
  }, [runScoringLoad]);

  useEffect(() => {
    if (!isAdminScoreEditor || scoreEditorStage !== "participant-sheet" || !eventId || !tierId || !selectedParticipantId) {
      setScoreAuditEntries([]);
      setScoreAuditLoading(false);
      return undefined;
    }
    let active = true;
    setScoreAuditLoading(true);
    request(`/admin/scoring/${eventId}/audit?tierId=${encodeURIComponent(tierId)}&registrationId=${encodeURIComponent(selectedParticipantId)}`)
      .then((result) => {
        if (active) setScoreAuditEntries(result.entries || []);
      })
      .catch((auditError) => {
        if (active) {
          setScoreAuditEntries([]);
          setError(`Riwayat perubahan nilai gagal dimuat: ${auditError.message}`);
        }
      })
      .finally(() => {
        if (active) setScoreAuditLoading(false);
      });
    return () => { active = false; };
  }, [eventId, isAdminScoreEditor, scoreEditorStage, selectedParticipantId, tierId]);

  useEffect(() => {
    if (mode !== "recap" || !eventId) return undefined;
    const socket = io();
    const shouldRefreshForUpdate = (update) => {
      if (update?.eventId !== eventId) return;
      if (update.tierId && tierId && update.tierId !== tierId) return;
      if ((isRankedResultView && (!eventDetailOpen || leaderboardStage === "tiers"))
        || (isAdminScoreEditor && scoreEditorStage === "tiers")) return;
      return true;
    };
    const scheduleRefresh = (update, message) => {
      if (!shouldRefreshForUpdate(update)) return;
      if (socketRefreshTimer.current) window.clearTimeout(socketRefreshTimer.current);
      socketRefreshTimer.current = window.setTimeout(() => {
        socketRefreshTimer.current = null;
        load({ preserveDrafts: true }).catch((loadError) => {
          setError(`${message}: ${loadError.message}`);
        });
      }, 1700);
    };
    const refreshMasterForEvent = (update) => {
      if (isAdminScoreEditor && scoreEditorStage === "penalties") return;
      scheduleRefresh(update, "Nilai tersimpan, tetapi rekap belum dapat diperbarui");
    };
    const refreshConfigurationForEvent = (update) => {
      scheduleRefresh(update, "Konfigurasi berubah, tetapi rekap belum dapat diperbarui");
    };
    socket.on("scoring:master-updated", refreshMasterForEvent);
    socket.on("scoring:configuration-updated", refreshConfigurationForEvent);
    return () => {
      socket.off("scoring:master-updated", refreshMasterForEvent);
      socket.off("scoring:configuration-updated", refreshConfigurationForEvent);
      socket.disconnect();
      if (socketRefreshTimer.current) {
        window.clearTimeout(socketRefreshTimer.current);
        socketRefreshTimer.current = null;
      }
    };
  }, [eventDetailOpen, eventId, isAdminScoreEditor, isRankedResultView, leaderboardStage, load, mode, scoreEditorStage, tierId]);

  const judges = scoring?.judges || scoring?.configuration?.judges || [];
  const criteria = scoring?.criteria || [];
  const participants = scoring?.participants || [];
  const resultParticipantsById = new Map(participants.map((participant) => [participant.registrationId, participant]));
  const attachResultParticipant = (participant) => ({
    ...(resultParticipantsById.get(participant.registrationId) || {}),
    ...participant
  });
  const config = scoring?.configuration;
  const activeTier = scoring?.activeTier;
  const canEditJudgeScores = isAdmin && !judgeScoresReadOnly && activeTier?.scoresLocked !== true;
  const participantAssignments = scoring?.participantAssignments || [];
  const penalties = config?.penalties || [];
  const columnNames = config?.settings?.columnNames || {};
  const scoreCategories = useMemo(() => {
    const categories = config?.categories || [];
    const categoryJudges = (categoryCriteria) => {
      const byIdentity = new Map();
      for (const judge of judges.filter((item) => categoryCriteria.some((criterion) => isCriterionAssignedToCategories(
        criterion,
        new Set(item.categoryIds || []),
        categories
      )))) {
        byIdentity.set(judgeIdentity(judge.id, labelOf(judge)), judge);
      }
      const criterionIds = new Set(categoryCriteria.map((criterion) => criterion.id));
      for (const entry of scoring?.scoreEntries || []) {
        if (!criterionIds.has(entry.criterionId)) continue;
        const assigned = judges.find((judge) => scoreEntryMatchesJudge(entry, judge));
        const judge = assigned || { id: entry.judgeId || "", label: entry.judgeLabel, categoryIds: [] };
        byIdentity.set(judgeIdentity(judge.id, labelOf(judge)), judge);
      }
      return [...byIdentity.values()];
    };
    if (categories.length) {
      return categories.map((category) => {
        const categoryCriteria = criteria.filter((criterion) => criterion.categoryId === category.id);
        const validGroups = Array.isArray(category.itemGroups)
          ? category.itemGroups.filter((group) => group && typeof group === "object").map((group, index) => ({
            ...group,
            id: typeof group.id === "string" && group.id ? group.id : `group-${category.id}-${index}`,
            name: typeof group.name === "string" && group.name.trim() ? group.name : `Bagian ${index + 1}`,
            items: Array.isArray(group.items) ? group.items.filter((item) => typeof item === "string") : []
          }))
          : [];
        const sourceGroups = validGroups.length
          ? validGroups
          : [{ id: `group-${category.id}-default`, name: category.name, items: categoryCriteria.map((criterion) => criterion.name) }];
        const assignedNames = new Set();
        const itemGroups = sourceGroups.map((group) => {
          const groupCriteria = categoryCriteria.filter((criterion) => group.items.includes(criterion.name) && !assignedNames.has(criterion.name));
          groupCriteria.forEach((criterion) => assignedNames.add(criterion.name));
          return { ...group, criteria: groupCriteria };
        }).filter((group) => group.criteria.length);
        const ungroupedCriteria = categoryCriteria.filter((criterion) => !assignedNames.has(criterion.name));
        if (ungroupedCriteria.length) itemGroups.push({ id: `group-${category.id}-other`, name: "Lainnya", criteria: ungroupedCriteria });
        return {
          ...category,
          criteria: categoryCriteria,
          itemGroups,
          judges: categoryJudges(categoryCriteria)
        };
      });
    }
    return [...new Map(criteria.map((criterion) => [criterion.categoryId, criterion.categoryName])).entries()]
      .map(([id, name]) => {
        const categoryCriteria = criteria.filter((criterion) => criterion.categoryId === id);
        return {
          id,
          name,
          criteria: categoryCriteria,
          itemGroups: [{ id: `group-${id}-default`, name, criteria: categoryCriteria }],
          judges: categoryJudges(categoryCriteria)
        };
      });
  }, [config, criteria, judges, scoring?.scoreEntries]);
  const scoreSheetJudges = useMemo(() => judgesForParticipant(
    selectedParticipantId,
    criteria,
    judges,
    scoring?.scoreEntries || [],
    config?.categories || []
  ), [selectedParticipantId, criteria, judges, scoring?.scoreEntries, config?.categories]);
  const selectedScoreJudge = scoreSheetJudges.find((judge) => (
    judgeIdentity(judge.id, labelOf(judge)) === selectedScoreJudgeId
  )) || scoreSheetJudges[0] || null;

  useEffect(() => {
    if (!selectedParticipantId) return;
    const activeExists = scoreSheetJudges.some((judge) => (
      judgeIdentity(judge.id, labelOf(judge)) === selectedScoreJudgeId
    ));
    if (!activeExists) {
      const firstJudge = scoreSheetJudges[0];
      setSelectedScoreJudgeId(firstJudge ? judgeIdentity(firstJudge.id, labelOf(firstJudge)) : "");
    }
  }, [scoreSheetJudges, selectedParticipantId, selectedScoreJudgeId]);
  const dantonCategories = scoreCategories.filter((category) => rankingGroupOfCategory(category) === "danton");
  const leaderboardTypes = (scoring?.rankings || []).filter((ranking) => Boolean(ranking.formulaType));
  const selectedLeaderboardType = leaderboardTypes.find((item) => item.id === tab)
    || (isAnnouncementView && tab === "manual" ? { id: "manual", name: "Input Manual" } : null);
  const isResultTab = Boolean(selectedLeaderboardType);
  const resultTabLabel = selectedLeaderboardType?.name
    || (tab === announcementTab.id ? announcementTab.label : "");
  const leaderboardTypeCards = leaderboardTypes.map((ranking) => ({
    id: ranking.id,
    tabId: ranking.id,
    categoryName: ranking.name
  }));
  const resultCategoryIds = selectedLeaderboardType?.categoryIds;
  const resultCategories = mergeDantonCategories(scoreCategories.filter((category) => {
    if (tab === "master" || tab === "overall") return true;
    if (Array.isArray(resultCategoryIds)) return resultCategoryIds.includes(category.id);
    return rankingGroupOfCategory(category) === tab;
  }));

  const exportResults = (group) => {
    const rankedGroup = (scoring?.rankings || []).find((item) => item.id === tab);
    const columnNames = config?.settings?.columnNames || {};
    const rows = [];
    const header = [
      columnNames.number || "No.",
      columnNames.rank || "Peringkat",
      "No. tampil",
      "NAMA SEKOLAH/TIM"
    ];
    resultCategories.forEach((category) => {
      const categoryJudges = judges.filter((judge) => (judge.categoryIds || []).includes(category.id));
      const displayedJudges = category.sourceCategories ? category.judges : categoryJudges;
      header.push(category.name, ...displayedJudges.map(labelOf), `Total ${category.name}`);
    });
    if (tab !== "master") header.push(columnNames.comparison || rankedGroup?.comparisonLabel || "Pembanding", "Nilai pembanding");
    header.push(columnNames.performanceTime || "Waktu tampil");
    header.push("Pinalti");
    header.push(columnNames.total || "Nilai akhir");
    rows.push(header);
    group.forEach((participant, index) => {
      const row = [
        index + 1,
        tab === "master" ? "" : participant.rank ?? "",
        participant.number || index + 1,
        formatSchoolTeamName(participant)
      ];
      resultCategories.forEach((category) => {
        const sourceCategories = category.sourceCategories || [category];
        const sourceCategoryIds = new Set(sourceCategories.map((item) => item.id));
        const categoryTotal = participant.categoryTotals.filter((item) => sourceCategoryIds.has(item.id)).reduce((sum, item) => sum + item.total, 0);
        const categoryCriteria = participant.scores.filter((item) => sourceCategoryIds.has(item.categoryId));
        const categoryJudges = category.sourceCategories ? category.judges : judges.filter((judge) => (judge.categoryIds || []).includes(category.id));
        row.push(category.name);
        categoryJudges.forEach((judge) => row.push(categoryCriteria.reduce((sum, criterion) => {
          return sum + (criterion.judgeScores.find((score) => score.label === labelOf(judge))?.value || 0) * criterion.weight;
        }, 0)));
        row.push(categoryTotal);
      });
      if (tab !== "master") row.push(rankedGroup?.comparisonLabel || "", comparisonText(participant.comparisonValue, rankedGroup));
      row.push(participant.performanceTime || "");
      row.push(participant.penaltyTotal ?? 0);
      row.push((tab === "master" ? participant.total : participant.rankingTotal) ?? "");
      rows.push(row);
    });
    const content = rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(scoring?.event.name || "hasil-lomba").replace(/[^a-z0-9-_]+/gi, "-")}-${tab}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const saveFormat = async (name, configuration, selectedFormatId = "") => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await request(selectedFormatId
        ? `/admin/scoring-formats/${encodeURIComponent(selectedFormatId)}`
        : "/admin/scoring-formats", {
        method: selectedFormatId ? "PUT" : "POST",
        body: JSON.stringify({ name, configuration })
      });
      setFormats((current) => [saved.format, ...current.filter((format) => format.id !== saved.format.id)]);
      setFormatId(saved.format.id);
      if (eventId && scoring) {
        await request("/admin/scoring-formats/apply", {
          method: "POST",
          body: JSON.stringify({ eventId, formatId: saved.format.id, tierId: tierId || activeTier?.id })
        });
        await load({ preserveDrafts: true });
        setNotice("Konfigurasi tersimpan dan langsung diterapkan. Nilai pada item yang tetap digunakan dipertahankan.");
      } else {
        setNotice("Format penilaian berhasil disimpan.");
      }
    } catch (saveError) {
      setError(saveError.message);
      throw saveError;
    } finally {
      setBusy(false);
    }
  };

  const applyFormat = async () => {
    if (!eventId || !formatId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/admin/scoring-formats/apply", {
        method: "POST",
        body: JSON.stringify({ eventId, formatId, tierId: tierId || activeTier?.id })
      });
      await load({ preserveDrafts: true });
      setNotice("Format berhasil diterapkan ke event.");
    } catch (applyError) {
      setError(applyError.message);
    } finally {
      setBusy(false);
    }
  };

  const copyTierConfiguration = async (source, targetTier) => {
    if (!eventId || !source?.configuration || !targetTier?.id) {
      throw new Error("Pilih konfigurasi sumber dan tingkatan tujuan yang valid.");
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      let copiedConfiguration = structuredClone(source.configuration);
      if (source.eventId !== eventId) {
        const stripJudgeAssignments = (value) => {
          if (Array.isArray(value)) return value.map(stripJudgeAssignments);
          if (!value || typeof value !== "object") return value;
          return Object.fromEntries(Object.entries(value)
            .filter(([key]) => !["assignedJudges", "judgeAssignments", "judgeIds", "judgeId", "judges"].includes(key))
            .map(([key, nestedValue]) => [key, stripJudgeAssignments(nestedValue)]));
        };
        copiedConfiguration = stripJudgeAssignments(copiedConfiguration);
      }
      const saved = await request("/admin/scoring-formats", {
        method: "POST",
        body: JSON.stringify({
          name: `Salinan ${source.tierName} - ${source.eventName}`.slice(0, 100),
          configuration: copiedConfiguration
        })
      });
      setFormats((current) => [saved.format, ...current.filter((format) => format.id !== saved.format.id)]);
      await request("/admin/scoring-formats/apply", {
        method: "POST",
        body: JSON.stringify({
          eventId,
          formatId: saved.format.id,
          tierId: targetTier.id,
          preserveTierPerformanceTime: true
        })
      });
      await load({ preserveDrafts: true });
      setNotice(`Konfigurasi nilai berhasil disalin dari ${source.eventName} • ${source.tierName}.`);
    } catch (copyError) {
      setError(copyError.message);
      throw copyError;
    } finally {
      setBusy(false);
    }
  };

  const saveManualAnnouncementResults = async (placements = manualPlacementsForType) => {
    if (!eventId || !tierId) {
      setError("Pilih event dan tingkatan sebelum menyimpan hasil manual.");
      return;
    }
    const incompleteManualResult = placements.find((placement) => {
      const result = manualRankingDraft.find((item) => item.placementId === placement.id);
      return !result?.displayNumber?.trim()
        || !result?.schoolName?.trim()
        || !String(result?.totalScore ?? "").trim()
        || !Number.isFinite(Number(result.totalScore));
    });
    if (incompleteManualResult) {
      setError(`Lengkapi nomor tampil, nama sekolah, dan total nilai untuk ${incompleteManualResult.name || incompleteManualResult.placementName}.`);
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/admin/scoring/${eventId}/settings`, {
        method: "PATCH",
        body: JSON.stringify({
          tierId,
          settings: {
            rankingAwards: {
              ...(config?.settings?.rankingAwards || {}),
              manualResults: manualRankingDraft
            }
          }
        })
      });
      await load({ preserveDrafts: true });
      setManualAnnouncementEditing(false);
      setNotice("Hasil pengumuman manual berhasil disimpan.");
    } catch (saveError) {
      setError(`Hasil pengumuman manual gagal disimpan: ${saveError.message}`);
    } finally {
      setBusy(false);
    }
  };

  const savePublicationSetting = async (tier, setting) => {
    if (!eventId || !tier?.id) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { tier: updatedTier } = await request(`/admin/scoring/${eventId}/publication`, {
        method: "PATCH",
        body: JSON.stringify({ tierId: tier.id, [setting]: tier[setting] !== true })
      });
      setScoring((current) => current ? {
        ...current,
        tiers: (current.tiers || []).map((item) => item.id === updatedTier.id ? updatedTier : item),
        activeTier: current.activeTier?.id === updatedTier.id ? updatedTier : current.activeTier
      } : current);
      setNotice("Status publikasi berhasil disimpan.");
    } catch (saveError) {
      setError(`Status publikasi gagal disimpan: ${saveError.message}`);
    } finally {
      setBusy(false);
    }
  };

  const toggleTierFeature = async (tier, setting) => {
    const enabled = tier[setting] === false;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { tier: updatedTier } = await request(`/admin/scoring/${eventId}/publication`, {
        method: "PATCH",
        body: JSON.stringify({ tierId: tier.id, [setting]: enabled })
      });
      setScoring((current) => current ? {
        ...current,
        tiers: (current.tiers || []).map((item) => item.id === updatedTier.id ? updatedTier : item),
        activeTier: current.activeTier?.id === updatedTier.id ? updatedTier : current.activeTier
      } : current);
      setNotice(`${setting === "voiceNoteEnabled" ? "Voice Note Juri" : "Rincian Nilai Peserta"} ${enabled ? "diaktifkan" : "dinonaktifkan"} untuk ${tier.name}.`);
    } catch (featureError) {
      setError(`Pengaturan tingkatan gagal disimpan: ${featureError.message}`);
    } finally {
      setBusy(false);
    }
  };

  const saveTiers = async () => {
    if (!eventId || !tierDrafts.length || tierDrafts.some((tier) => !tier.name.trim())) {
      setError("Buat minimal satu tingkatan dan isi semua namanya.");
      return false;
    }
    setTierBusy(true);
    setError("");
    try {
      const result = await request(`/admin/scoring/${eventId}/tiers`, {
        method: "PATCH",
        body: JSON.stringify({ tiers: tierDrafts.map((tier) => ({
          id: tier.id,
          name: tier.name.trim(),
          ...(tier.system ? { system: tier.system } : {}),
          ...(tier.parentTierId ? { parentTierId: tier.parentTierId } : {}),
          maxPerformanceTime: tier.maxPerformanceTime || ""
        })) })
      });
      setTierDrafts(result.tiers);
      const nextActiveTier = result.tiers.find((tier) => tier.id === tierId) || result.tiers[0];
      if (nextActiveTier.id !== tierId) setTierId(nextActiveTier.id);
      setScoring((current) => current ? {
        ...current,
        tiers: result.tiers,
        activeTier: nextActiveTier
      } : current);
      setNotice("Tingkatan event berhasil disimpan.");
      return true;
    } catch (saveError) {
      setError(saveError.message);
      return false;
    } finally {
      setTierBusy(false);
    }
  };

  const assignParticipantTier = async (registrationId, nextTierId) => {
    setTierBusy(true);
    setError("");
    try {
      await request(`/admin/scoring/${eventId}/participants/${registrationId}/tier`, {
        method: "PATCH",
        body: JSON.stringify({ tierId: nextTierId })
      });
      await load({ preserveDrafts: true });
      setNotice("Tingkatan peserta berhasil diperbarui.");
    } catch (assignError) {
      setError(assignError.message);
    } finally {
      setTierBusy(false);
    }
  };

  const deleteFormat = async (selectedFormatId) => {
    setBusy(true);
    setError("");
    try {
      await request(`/admin/scoring-formats/${encodeURIComponent(selectedFormatId)}`, { method: "DELETE" });
      setFormats((current) => current.filter((format) => format.id !== selectedFormatId));
      setFormatId("");
      setNotice("Format berhasil dihapus.");
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setBusy(false);
    }
  };

  const saveToDevice = () => {
    setError("");
    setBusy(true);
    try {
      localStorage.setItem(`scoring-draft:${eventId}:${tierId || "default"}`, JSON.stringify({
        drafts,
        penaltyDrafts,
        performanceTimeDrafts,
        savedAt: new Date().toISOString()
      }));
      setDeviceSaved(true);
      setDirtyDraft(true);
      setNotice("Draft nilai tersimpan aman di perangkat ini. Tekan “Upload nilai” untuk mengirimkannya ke data event.");
    } catch (storageError) {
      setError(`Draft tidak dapat disimpan di perangkat: ${storageError.message}`);
    } finally {
      setBusy(false);
    }
  };

  const uploadScores = async ({ requireDeviceDraft = true } = {}) => {
    if (requireDeviceDraft && !deviceSaved) {
      setError("Simpan draft di perangkat terlebih dahulu sebelum upload.");
      return;
    }
    const scores = [];
    const savedEntries = scoring?.scoreEntries || [];
    for (const participant of participants) {
      for (const criterion of criteria) {
        const criterionJudges = new Map();
        for (const judge of judges.filter((item) => isCriterionAssignedToCategories(
          criterion,
          new Set(item.categoryIds || []),
          config?.categories || []
        ))) {
          criterionJudges.set(judgeIdentity(judge.id, labelOf(judge)), judge);
        }
        for (const entry of savedEntries.filter((item) => (
          item.registrationId === participant.registrationId && item.criterionId === criterion.id
        ))) {
          const assignedJudge = judges.find((item) => scoreEntryMatchesJudge(entry, item));
          const identity = judgeIdentity(assignedJudge?.id || entry.judgeId, assignedJudge ? labelOf(assignedJudge) : entry.judgeLabel);
          if (!criterionJudges.has(identity)) {
            criterionJudges.set(identity, assignedJudge || {
              id: entry.judgeId || "",
              label: entry.judgeLabel,
              categoryIds: []
            });
          }
        }
        for (const judge of criterionJudges.values()) {
          const judgeLabel = labelOf(judge);
          const scoreKey = scoreDraftKey(participant.registrationId, criterion.id, judge);
          const rawValue = drafts[scoreKey];
          if (rawValue === "" || rawValue === undefined) {
            const existing = savedEntries.find((entry) => (
              entry.registrationId === participant.registrationId
              && entry.criterionId === criterion.id
              && scoreEntryMatchesJudge(entry, judge)
            ));
            if (rawValue === undefined || !existing) continue;
            scores.push({
              registrationId: participant.registrationId,
              criterionId: criterion.id,
              judgeId: judge.id || undefined,
              judgeLabel,
              value: null,
              zeroReason: null
            });
            continue;
          }
          const value = Number(rawValue);
          const scoreScale = config?.categories
            ?.find((category) => category.id === criterion.categoryId)
            ?.scoreScales?.[criterion.name];
          const valueIncrement = scoreScale?.increment || 1;
          const minimumScore = Number.isInteger(scoreScale?.minScore) ? scoreScale.minScore : criterion.minScore;
          const existing = savedEntries.find((entry) => (
            entry.registrationId === participant.registrationId
            && entry.criterionId === criterion.id
            && scoreEntryMatchesJudge(entry, judge)
          ));
          const zeroReason = value === 0
            ? scoreZeroReasons[scoreKey] || existing?.zeroReason || null
            : null;
          if (!Number.isInteger(value) || (value !== 0 && value < minimumScore) || value > criterion.maxScore
            || (value !== 0 && (value - minimumScore) % valueIncrement !== 0)) {
            setError(`Nilai ${criterion.categoryName} — ${criterion.name} untuk ${formatSchoolTeamName(participant)} harus 0 (tidak dilaksanakan) atau bilangan bulat antara ${minimumScore} sampai ${criterion.maxScore}.`);
            return;
          }
          if (value === 0 && !zeroReason && (!existing || Number(existing.value) !== 0)) {
            setError(`Pilih alasan nilai 0 untuk ${criterion.name} (${judgeLabel}).`);
            return;
          }
          if (!existing || Number(existing.value) !== value || (existing.zeroReason || null) !== zeroReason
            || existing.judgeLabel !== judgeLabel) {
            scores.push({
              registrationId: participant.registrationId,
              criterionId: criterion.id,
              judgeId: judge.id || undefined,
              judgeLabel,
              value,
              zeroReason
            });
          }
        }
      }
    }
    if (scores.length && !isAdmin) {
      setError("Perubahan nilai Juri hanya dapat disimpan langsung oleh Admin.");
      return;
    }
    if (scores.length && activeTier?.scoresLocked === true) {
      setError(`Nilai tingkat ${activeTier.name} terkunci final. Buka kunci sebelum menyimpan koreksi nilai Juri.`);
      return;
    }
    const hasRecapData = participants.some((participant) => {
      const savedPenalties = Object.fromEntries((participant.penalties || [])
        .map((penalty) => [penalty.id, Number(penalty.quantity) || 0]));
      const draftPenalties = penaltyDrafts[participant.registrationId] || {};
      const penaltiesChanged = Object.entries(draftPenalties).some(([penaltyId, quantity]) =>
        (Number(quantity) || 0) !== (savedPenalties[penaltyId] || 0));
      const timeChanged = (performanceTimeDrafts[participant.registrationId] || "").trim()
        !== (participant.performanceTime || "").trim();
      return penaltiesChanged || timeChanged;
    });
    if (!scores.length && !hasRecapData) {
      setError("Belum ada nilai, penalti, atau waktu tampil untuk di-upload.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await request(`/admin/scoring/${eventId}/upload?tierId=${encodeURIComponent(tierId || activeTier?.id || "")}`, {
        method: "POST",
        body: JSON.stringify({
          scores,
          recaps: hasRecapData ? participants.map((participant) => ({
            registrationId: participant.registrationId,
            penaltyQuantities: Object.fromEntries(Object.entries(penaltyDrafts[participant.registrationId] || {})
              .map(([penaltyId, quantity]) => [penaltyId, Number(quantity) || 0])),
            performanceTime: performanceTimeDrafts[participant.registrationId] || ""
          })) : []
        })
      });
      localStorage.removeItem(`scoring-draft:${eventId}:${tierId || "default"}`);
      setDeviceSaved(false);
      setDirtyDraft(false);
      setScoreEditHistory([]);
      setScoreEditFuture([]);
      await load();
      setNotice(result.uploadedScores
        ? `${result.uploadedScores} koreksi nilai Juri dan ${result.uploadedRecaps} rekap penalti/waktu berhasil disimpan.`
        : `Rekap penalti dan waktu untuk ${result.uploadedRecaps} peserta berhasil disimpan. Nilai Juri tetap tidak berubah.`);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const addManualParticipant = async (participant) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await request(`/admin/scoring/${eventId}/participants`, {
        method: "POST",
        body: JSON.stringify({ ...participant, tierId: tierId || activeTier?.id })
      });
      await load({ preserveDrafts: true });
      setNotice("Peserta manual berhasil ditambahkan ke event.");
      return result;
    } catch (participantError) {
      setError(participantError.message);
      throw participantError;
    } finally {
      setBusy(false);
    }
  };

  const totals = useMemo(() => Object.fromEntries(participants.map((participant) => {
    const scoreFormula = config?.settings?.scoreFormula;
    const finalFormula = scoreFormula?.formulas?.find((formula) => formula.type === "Nilai Akhir");
    const formulaTerms = Array.isArray(finalFormula?.terms) ? finalFormula.terms : [];
    const includedCategories = new Set(Array.isArray(scoreFormula?.categoryIds)
      ? scoreFormula.categoryIds
      : (config?.categories || []).map((category) => category.id));
    const categoryScore = (categoryId) => {
      const category = scoreCategories.find((item) => item.id === categoryId);
      return category ? categoryDraftTotal(category, participant.registrationId, drafts) : 0;
    };
    const penaltyTotal = Object.entries(penaltyDrafts[participant.registrationId] || {}).reduce((sum, [penaltyId, quantity]) => {
      return sum + (Number(quantity || 0) * (penalties.find((penalty) => penalty.id === penaltyId)?.value || 0));
    }, 0);
    const scoreTotal = formulaTerms.length
      ? formulaTerms.reduce((sum, term) => {
        if (term.kind === "penalty" && term.value === "total") return sum - penaltyTotal;
        if (term.kind === "category") return sum + categoryScore(term.value);
        return sum;
      }, 0)
      : scoreCategories.reduce((sum, category) => (
        includedCategories.has(category.id)
          ? sum + categoryDraftTotal(category, participant.registrationId, drafts)
          : sum
      ), 0);
    return [participant.registrationId, formulaTerms.length
      ? scoreTotal
      : scoreTotal - (scoreFormula?.subtractPenalties === false ? 0 : penaltyTotal)];
  })), [config, criteria, drafts, judges, participants, penaltyDrafts, penalties, scoreCategories]);

  const statusFor = (participant) => {
    const savedCount = typeof participant.savedScoreCount === "number"
      ? participant.savedScoreCount
      : (scoring?.scoreEntries || []).filter((entry) => entry.registrationId === participant.registrationId).length;
    const expectedCount = typeof participant.expectedScoreCount === "number"
      ? participant.expectedScoreCount
      : criteria.reduce((count, criterion) => count + judges.filter((judge) => isCriterionAssignedToCategories(
        criterion,
        new Set(judge.categoryIds || []),
        config?.categories || []
      )).length, 0);
    const draftedCount = criteria.reduce((count, criterion) => count + judges.filter((judge) => {
      const value = drafts[scoreDraftKey(participant.registrationId, criterion.id, judge)];
      return isCriterionAssignedToCategories(criterion, new Set(judge.categoryIds || []), config?.categories || [])
        && value !== "" && value !== undefined;
    }).length, 0);
    if (!dirtyDraft && expectedCount > 0 && savedCount >= expectedCount) return { label: "SUDAH", className: "is-done" };
    if (dirtyDraft || savedCount > 0 || draftedCount > 0) return { label: "PROSES", className: "is-progress" };
    return { label: "BELUM", className: "is-pending" };
  };
  const selectedEvent = events.find((event) => event.id === eventId);
  const sortedEvents = useMemo(() => [...events].sort((left, right) => (
    eventLatestDate(right) - eventLatestDate(left)
    || String(left.name || "").localeCompare(String(right.name || ""), "id")
  )), [events]);
  const sortedParticipants = useMemo(() => [...participants].sort((left, right) => (
    (Number(left.number) || Number.MAX_SAFE_INTEGER) - (Number(right.number) || Number.MAX_SAFE_INTEGER)
    || String(left.teamName || left.participantName || "").localeCompare(String(right.teamName || right.participantName || ""), "id")
  )), [participants]);
  const reportParticipant = participants.find((participant) => participant.registrationId === selectedParticipantId);
  const savedManualRankingResults = config?.settings?.rankingAwards?.manualResults;
  useEffect(() => {
    setManualRankingDraft(Array.isArray(savedManualRankingResults) ? savedManualRankingResults : []);
  }, [eventId, tierId, savedManualRankingResults]);
  const manualRankingPlacements = (config?.settings?.rankingAwards?.categories || []).flatMap((category) => (
    (category.placements || [])
      .filter((placement) => placement.scoreType === "manual" || placement.rankOrder === "manual")
      .map((placement) => ({ ...placement, categoryName: category.name }))
  ));
  const rankingAwardCards = buildRankingAwardCards(config?.settings?.rankingAwards?.categories, scoring?.rankings || []);
  const configuredLeaderboardTypes = scoring?.rankings || [];
  const selectableLeaderboardTypes = isAnnouncementView ? rankingAwardCards : leaderboardTypeCards;
  const announcementLeaderboardTypes = isAnnouncementView && manualRankingPlacements.some((placement) => placement.scoreType === "manual")
    ? [...configuredLeaderboardTypes, { id: "manual", name: "Input Manual", participants: [], comparisonLabel: "" }]
    : configuredLeaderboardTypes;
  const manualPlacementsForType = isAnnouncementView ? manualRankingPlacements.filter((placement) => (
    placement.scoreType === "manual"
      ? tab === "manual"
      : placement.rankOrder === "manual" && rankingIdForType(placement.scoreType, scoring?.rankings || []) === tab
  )) : [];
  const updateManualRankingField = (placementId, field, value) => setManualRankingDraft((current) => {
    const existing = current.find((result) => result.placementId === placementId);
    const nextResult = {
      placementId,
      displayNumber: "",
      schoolName: "",
      totalScore: "",
      ...existing,
      [field]: value
    };
    return existing
      ? current.map((result) => result.placementId === placementId ? nextResult : result)
      : [...current, nextResult];
  });
  const updateScoreDrafts = (updater) => {
    if (activeTier?.scoresLocked === true) {
      setError(`Nilai tingkat ${activeTier.name} terkunci final. Buka kunci sebelum melakukan perubahan.`);
      return;
    }
    setDrafts((current) => {
      setScoreEditHistory((history) => [...history.slice(-19), current]);
      setScoreEditFuture([]);
      const next = typeof updater === "function" ? updater(current) : updater;
      for (const key of new Set([...Object.keys(current), ...Object.keys(next)])) {
        if (current[key] !== next[key]) scoreDraftEditsRef.current.add(key);
      }
      return next;
    });
    setDeviceSaved(false);
    setDirtyDraft(true);
  };
  const undoScoreEdit = () => {
    if (!scoreEditHistory.length) return;
    setScoreEditFuture((future) => [drafts, ...future]);
    setDrafts(scoreEditHistory.at(-1));
    setScoreEditHistory((history) => history.slice(0, -1));
    setDeviceSaved(false);
    setDirtyDraft(true);
  };
  const redoScoreEdit = () => {
    if (!scoreEditFuture.length) return;
    setScoreEditHistory((history) => [...history, drafts]);
    setDrafts(scoreEditFuture[0]);
    setScoreEditFuture((future) => future.slice(1));
    setDeviceSaved(false);
    setDirtyDraft(true);
  };

  const reportDataFor = (participant) => {
    const displayName = formatSchoolTeamName(participant);
    return {
      displayName,
      number: participant.number || "—",
      total: participant.total,
      performanceTime: participant.performanceTime || "",
      criteria: participant.scores || [],
      penalties: participant.penalties || [],
      status: statusFor(participant).label
    };
  };
  const toggleTierLock = async (tier) => {
    setTierLockBusyId(tier.id);
    setError("");
    setNotice("");
    try {
      const result = await request(`/admin/scoring/${eventId}/tiers/${encodeURIComponent(tier.id)}/lock`, {
        method: "PATCH",
        body: JSON.stringify({ locked: tier.scoresLocked !== true })
      });
      setScoring((current) => current ? {
        ...current,
        tiers: (current.tiers || []).map((item) => item.id === result.tier.id ? result.tier : item),
        activeTier: current.activeTier?.id === result.tier.id ? result.tier : current.activeTier
      } : current);
      setNotice(tier.scoresLocked === true
        ? `Kunci final nilai ${tier.name} berhasil dibuka.`
        : `Nilai ${tier.name} berhasil dikunci final.`);
    } catch (lockError) {
      setError(`Status kunci nilai tidak dapat diperbarui: ${lockError.message}`);
    } finally {
      setTierLockBusyId("");
    }
  };
  const toggleParticipantRanking = async (tier) => {
    const published = tier.participantRankingPublished !== true;
    setRankingPublicationBusyId(tier.id);
    setError("");
    setNotice("");
    try {
      const result = await request(`/admin/scoring/${eventId}/tiers/${encodeURIComponent(tier.id)}/participant-ranking`, {
        method: "PATCH",
        body: JSON.stringify({ published })
      });
      setScoring((current) => current ? {
        ...current,
        tiers: (current.tiers || []).map((item) => item.id === result.tier.id ? result.tier : item),
        activeTier: current.activeTier?.id === result.tier.id ? result.tier : current.activeTier
      } : current);
      setNotice(published
        ? `Peringkat peserta ${tier.name} berhasil dibuka.`
        : `Peringkat peserta ${tier.name} berhasil ditutup.`);
    } catch (publicationError) {
      setError(`Status peringkat peserta tidak dapat diperbarui: ${publicationError.message}`);
    } finally {
      setRankingPublicationBusyId("");
    }
  };
  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const downloadParticipantPdf = async (participant) => {
    if (!participant) return;
    setBusy(true);
    setError("");
    try {
      const report = reportDataFor(participant);
      const pdf = await buildParticipantScorePdf({
        eventName: scoring?.event.name || selectedEvent?.name || "Event",
        tierName: activeTier?.name || "Tingkatan",
        participant: report,
        criteria: report.criteria,
        judges,
        penalties: report.penalties,
        eventLogoUrl: selectedEvent?.posterUrl,
        status: report.status
      });
      downloadBlob(new Blob([pdf], { type: "application/pdf" }), `${safeFilePart(report.number)}_${safeFilePart(report.displayName)}.pdf`);
    } catch (downloadError) {
      setError(`PDF peserta tidak dapat dibuat: ${downloadError.message}`);
    } finally {
      setBusy(false);
    }
  };
  const downloadAllParticipantPdfs = async () => {
    if (!sortedParticipants.length) {
      setError("Belum ada peserta pada tingkatan ini untuk dibuatkan PDF.");
      return;
    }
    setBundleBusy(true);
    setBundleProgress(0);
    setBundleResult(null);
    setError("");
    try {
      const files = [];
      for (let index = 0; index < sortedParticipants.length; index += 1) {
        const participant = sortedParticipants[index];
        const report = reportDataFor(participant);
        const pdf = await buildParticipantScorePdf({
          eventName: scoring?.event.name || selectedEvent?.name || "Event",
          tierName: activeTier?.name || "Tingkatan",
          participant: report,
          criteria: report.criteria,
          judges,
          penalties: report.penalties,
          eventLogoUrl: selectedEvent?.posterUrl,
          status: report.status
        });
        const number = String(participant.number || index + 1).padStart(2, "0");
        files.push({
          name: `${number}_${safeFilePart(report.displayName)}.pdf`,
          data: pdf
        });
        setBundleProgress(Math.round(((index + 1) / sortedParticipants.length) * 100));
        await new Promise((resolve) => window.requestAnimationFrame(resolve));
      }
      const archive = buildZipArchive(files);
      setBundleResult({
        blob: new Blob([archive], { type: "application/zip" }),
        files: files.map(({ name, data }) => ({ name, size: data.byteLength })),
        size: archive.byteLength,
        filename: `Nilai_Peserta_${safeFilePart(activeTier?.name)}_${safeFilePart(scoring?.event.name)}.zip`
      });
    } catch (downloadError) {
      setError(`Bundle PDF tidak dapat dibuat: ${downloadError.message}`);
    } finally {
      setBundleBusy(false);
    }
  };

  const printScoringSheet = (selector, title, detail) => {
    const source = document.querySelector(selector);
    if (!source) {
      setError("Lembar penilaian belum siap untuk dicetak.");
      return;
    }
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      setError("Izinkan pop-up untuk mencetak atau menyimpan lembar penilaian sebagai PDF.");
      return;
    }
    const printDocument = printWindow.document;
    printDocument.open();
    printDocument.write("<!doctype html><html lang=\"id\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title></title></head><body></body></html>");
    printDocument.close();
    printDocument.title = title;
    const base = printDocument.createElement("base");
    base.href = `${window.location.origin}/`;
    printDocument.head.prepend(base);
    const style = printDocument.createElement("style");
    style.textContent = `
      @font-face { font-family: "Cascadia Code"; src: url("/fonts/CascadiaCode-Regular-VTT.ttf") format("truetype"); }
      @page { size: A4 landscape; margin: 24mm 12mm 12mm; }
      * { box-sizing: border-box; }
      body { margin: 0; color: #172b43; font: 9px/1.45 "Cascadia Code", monospace; }
      .print-header { position: fixed; top: -19mm; right: 0; left: 0; display: flex; align-items: center; gap: 7mm; height: 17mm; padding-bottom: 2mm; border-bottom: 1px solid #cbd5e1; }
      .print-header img { width: 32mm; max-height: 14mm; object-fit: contain; object-position: left center; }
      .print-header div { display: grid; gap: 1mm; }
      .print-header strong { font-size: 12px; }
      .print-header span { color: #53677d; font-size: 8px; }
      h1 { margin: 0 0 4mm; font-size: 14px; }
      table { width: 100%; border-collapse: collapse; table-layout: auto; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; page-break-inside: avoid; }
      th, td { padding: 4px 5px; border: 1px solid #aebdca; text-align: center; overflow-wrap: anywhere; }
      th { color: #fff; background: #135ba4; }
      img { max-width: 100%; }
      .print-content { width: 100%; }
      #admin-score-sheet .admin-score-print-only { display: block !important; }
      #admin-score-sheet .admin-score-print-only section { margin: 0 0 8mm; break-inside: avoid; }
      #admin-score-sheet .admin-score-print-only h4 { margin: 0 0 2mm; color: #172b43; }
      #admin-score-sheet .admin-score-print-only th { color: #172b43; background: #e8eef5; }
      #admin-score-sheet .admin-score-print-only td { color: #172b43; background: #fff; }
      #admin-score-sheet .admin-score-print-only tr:last-child th,
      #admin-score-sheet .admin-score-print-only tr:last-child td { font-weight: 800; white-space: nowrap; }
      @media screen { body { padding: 24mm 20px 20px; } .print-header { top: 5mm; right: 20px; left: 20px; } }
    `;
    printDocument.head.append(style);
    const header = printDocument.createElement("header");
    header.className = "print-header";
    const logo = printDocument.createElement("img");
    logo.src = "/branding/rekap-baris-symbol.png";
    logo.alt = "Logo Rekap Baris";
    const heading = printDocument.createElement("div");
    const brand = printDocument.createElement("strong");
    brand.textContent = "REKAP BARIS";
    const description = printDocument.createElement("span");
    description.textContent = `${scoring?.event.name || selectedEvent?.name || "Event"} · ${activeTier?.name || "Tingkatan"} · ${detail}`;
    heading.append(brand, description);
    header.append(logo, heading);
    const content = printDocument.createElement("main");
    content.className = "print-content";
    const contentTitle = printDocument.createElement("h1");
    contentTitle.textContent = title;
    content.append(contentTitle, printDocument.importNode(source, true));
    printDocument.body.append(header, content);
    const waitForLogo = logo.complete
      ? Promise.resolve()
      : new Promise((resolve) => {
        logo.addEventListener("load", resolve, { once: true });
        logo.addEventListener("error", resolve, { once: true });
        window.setTimeout(resolve, 3000);
      });
    waitForLogo.then(() => {
      if (!logo.naturalWidth) {
        printWindow.close();
        setError("Logo Rekap Baris gagal dimuat. Lembar PDF belum dibuat.");
        return;
      }
      printWindow.focus();
      printWindow.print();
    }).catch((printError) => {
      printWindow.close();
      setError(`Lembar penilaian tidak dapat disiapkan untuk PDF: ${printError.message}`);
    });
  };

  const printLeaderboard = () => {
    const resultTitle = isAnnouncementView ? "Pengumuman" : "Leaderboard";
    const printsAllAnnouncementTables = isAnnouncementView && tab === "all";
    const announcementSections = printsAllAnnouncementTables
      ? Array.from(document.querySelectorAll(".leaderboard-print-sheet .announcement-all-table-section"))
      : [];
    const table = printsAllAnnouncementTables
      ? announcementSections[0]?.querySelector(".scoring-result-grid")
      : document.querySelector(".leaderboard-print-sheet .scoring-result-grid");
    if (!(table instanceof HTMLTableElement) || (printsAllAnnouncementTables && !announcementSections.length)) {
      setError(`Tabel ${resultTitle.toLocaleLowerCase("id-ID")} belum siap untuk dicetak.`);
      return;
    }
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      setError(`Izinkan pop-up untuk mencetak atau mengekspor ${resultTitle.toLocaleLowerCase("id-ID")} sebagai PDF.`);
      return;
    }

    const printDocument = printWindow.document;
    printDocument.open();
    printDocument.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${resultTitle} Rekap Baris</title></head><body></body></html>`);
    printDocument.close();
    printDocument.title = `${scoring?.event.name || selectedEvent?.name || resultTitle} - ${selectedLeaderboardType?.name || "Hasil"}`;

    const base = printDocument.createElement("base");
    base.href = `${window.location.origin}/`;
    printDocument.head.prepend(base);
    const style = printDocument.createElement("style");
    style.textContent = `
      @font-face { font-family: "Cascadia Code"; src: url("/fonts/CascadiaCode-Regular-VTT.ttf") format("truetype"); font-style: normal; font-weight: 400; }
      @page { size: A4 landscape; margin: 8mm; }
      * { box-sizing: border-box; }
      body { margin: 0; color: #172b43; font: 9px/1.35 Arial, sans-serif; }
      h1 { margin: 0 0 2mm; font-size: 13px; font-weight: 700; }
      p { margin: 0 0 2mm; color: #53677d; font-size: 8px; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; page-break-inside: avoid; }
      th, td { padding: 2px 2px; border: 1px solid #aebdca; text-align: center; overflow-wrap: anywhere; word-break: normal; white-space: normal; vertical-align: middle; font-size: 6.5pt; }
      th { color: #fff; background: #135ba4; font-weight: 700; }
      tbody tr:nth-child(even) { background: #f1f6fa; }
      tbody td:last-child { font-weight: 700; }
      .leaderboard-print-heading th { padding: 0 0 3mm; color: #172b43; background: #fff; border: 0; text-align: left; }
      .leaderboard-print-brand { display: flex; align-items: center; gap: 5mm; margin-bottom: 2mm; }
      .leaderboard-print-brand img { width: 25mm; max-height: 12mm; object-fit: contain; object-position: left center; }
      .leaderboard-print-brand div { display: grid; gap: 1mm; }
      .leaderboard-print-brand strong { font-size: 12px; }
      .leaderboard-print-brand span { font-size: 8px; font-weight: 400; }
      .scoring-result-table-head { display: flex; justify-content: space-between; gap: 8mm; margin: 0 0 1.5mm; padding: 1mm 2mm; border: 1px solid #aebdca; background: #edf4fa; font-size: 8px; font-weight: 700; }
      .announcement-print-section { margin-top: 3mm; break-inside: auto; page-break-inside: auto; }
      .announcement-print-section:first-of-type { margin-top: 0; }
      .announcement-no-heading, .announcement-no-cell { width: 10mm; min-width: 10mm; white-space: nowrap !important; overflow-wrap: normal !important; }
      .announcement-display-number-heading, .announcement-display-number-cell { width: 15mm; min-width: 15mm; white-space: nowrap !important; overflow-wrap: normal !important; }
      .announcement-col-no { width: 5%; }
      .announcement-col-display-number { width: 7%; }
      .announcement-col-team { width: 18%; }
      .announcement-col-score { width: auto; }
      .announcement-col-time { width: 8%; }
      .announcement-col-penalty { width: 7%; }
      .announcement-col-total { width: 8%; }
      .announcement-col-award { width: 14%; }
      .announcement-result-table th:nth-child(3), .announcement-result-table td:nth-child(3),
      .announcement-result-table th:nth-child(4), .announcement-result-table td:nth-child(4) { text-align: left; }
      .leaderboard-result-table th:nth-child(1), .leaderboard-result-table td:nth-child(1) { width: 4%; }
      .leaderboard-result-table th:nth-child(2), .leaderboard-result-table td:nth-child(2) { width: 5%; }
      .leaderboard-result-table th:nth-child(3), .leaderboard-result-table td:nth-child(3) { width: 6%; }
      .leaderboard-result-table th:nth-child(4), .leaderboard-result-table td:nth-child(4) { width: 17%; text-align: left; }
      .leaderboard-result-table th:nth-child(5), .leaderboard-result-table td:nth-child(5) { width: 16%; text-align: left; }
      .championship-number-heading { white-space: normal; }
      @media screen { body { padding: 20px; } main { max-width: 1100px; margin: auto; } }
    `;
    printDocument.head.append(style);

    const main = printDocument.createElement("main");
    const title = printDocument.createElement("h1");
    title.textContent = printsAllAnnouncementTables ? "PENGUMUMAN PERLOMBAAN" : (scoring?.event.name || selectedEvent?.name || `${resultTitle} Event`);
    const detail = printDocument.createElement("p");
    detail.textContent = `Tingkatan: ${activeTier?.name || scoring?.tiers?.find((tier) => tier.id === tierId)?.name || "—"} · Jenis penilaian: ${selectedLeaderboardType?.name || "—"}`;
    main.append(title, detail);
    if (printsAllAnnouncementTables) {
      const brand = announcementSections[0].querySelector(".leaderboard-print-brand");
      if (brand) main.append(printDocument.importNode(brand, true));
      announcementSections.forEach((section) => {
        const tableElement = section.querySelector(".scoring-result-grid");
        if (!(tableElement instanceof HTMLTableElement)) return;
        const printSection = printDocument.createElement("section");
        printSection.className = "announcement-print-section";
        const heading = section.querySelector(".scoring-result-table-head");
        if (heading) printSection.append(printDocument.importNode(heading, true));
        const clonedTable = printDocument.importNode(tableElement, true);
        clonedTable.querySelectorAll(".leaderboard-print-heading").forEach((row) => row.remove());
        printSection.append(clonedTable);
        main.append(printSection);
      });
    } else {
      const heading = document.querySelector(".leaderboard-print-sheet .scoring-result-table-head");
      const clonedHeading = heading ? printDocument.importNode(heading, true) : null;
      const clonedTable = printDocument.importNode(table, true);
      if (clonedHeading) main.append(clonedHeading);
      main.append(clonedTable);
    }
    main.querySelectorAll("img[src]").forEach((image) => {
      image.src = new URL(image.getAttribute("src"), window.location.href).href;
    });
    printDocument.body.append(main);

    const images = Array.from(printDocument.images);
    const printLogo = images.find((image) => image.alt === "Logo Rekap Baris");
    if (!printLogo) {
      printWindow.close();
      setError("Logo Rekap Baris tidak ditemukan pada lembar leaderboard.");
      return;
    }
    Promise.all(images.map((image) => image.complete
      ? Promise.resolve()
      : new Promise((resolve) => {
        image.addEventListener("load", resolve, { once: true });
        image.addEventListener("error", resolve, { once: true });
        window.setTimeout(resolve, 3000);
      }))).then(() => {
      if (!printLogo.naturalWidth) {
        printWindow.close();
        setError("Logo Rekap Baris gagal dimuat. PDF belum dibuat.");
        return;
      }
      printWindow.focus();
      printWindow.print();
    }).catch((printError) => {
      printWindow.close();
      setError(`${resultTitle} tidak dapat disiapkan untuk PDF: ${printError.message}`);
    });
  };
  const handleScoreChoiceNavigation = (event) => {
    const direction = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1
    }[event.key];
    if (!direction) return;
    event.preventDefault();
    const choices = Array.from(event.currentTarget.parentElement.querySelectorAll('[role="radio"]'));
    const currentIndex = choices.indexOf(event.currentTarget);
    const nextIndex = (currentIndex + direction + choices.length) % choices.length;
    choices[nextIndex].focus();
    choices[nextIndex].click();
  };

  const leaderboardTitle = isAdminLeaderboard ? "Leaderboard" : isAnnouncementView ? "Pengumuman" : isAdminScoreEditor
    ? judgeScoresReadOnly ? "Rekap Nilai, Waktu & Penalti" : "Edit Nilai & Penalti"
    : "Rekap penilaian";
  const isRankingConfiguration = mode === "configuration" && initialConfigCard === "ranking";

  return <div className={`scoring-module${isRankedResultView ? " admin-leaderboard-module" : ""}${isAdminScoreEditor ? " admin-score-editor-module" : ""}${isScoreReviewFullscreen ? " is-score-review-fullscreen" : ""}`}>
    <div className="panel-title">
      <h2>{mode === "configuration" ? isRankingConfiguration ? "Konfigurasi Peringkat" : "Konfigurasi penilaian" : leaderboardTitle}</h2>
      <p>{mode === "configuration" ? isRankingConfiguration
        ? "Atur tingkatan, kategori kejuaraan, dan urutan peringkat."
        : "Atur tingkatan, kategori, item, dan bobot penilaian."
        : isAdminLeaderboard ? "Pilih event dan tingkatan untuk melihat leaderboard." : isAnnouncementView ? "Pilih event dan tingkatan untuk melihat pengumuman." : isAdminScoreEditor
          ? judgeScoresReadOnly ? "Kelola waktu dan penalti event yang ditugaskan." : "Pilih event dan tingkatan untuk mengelola nilai."
          : "Hasil dihitung sesuai konfigurasi aktif event."}</p>
    </div>
    {mode !== "configuration" && !isAdminLeaderboard && !isAnnouncementView && !isAdminScoreEditor && <nav className="member-dashboard-tabs scoring-tabs" aria-label="Menu rekapitulasi penilaian">
      {[{ id: "recap", label: "Rekap nilai", icon: ClipboardList }, announcementTab].map(({ id, label, icon: Icon }) => <button
        className={tab === id ? "is-active" : ""}
        type="button"
        key={id}
        onClick={() => { setTab(id); setEventDetailOpen(false); }}
      ><Icon size={15} aria-hidden="true" />{label}</button>)}
      {leaderboardTypeCards.map((item) => <button
        className={tab === item.id ? "is-active" : ""}
        type="button"
        key={item.id}
        onClick={() => { setTab(item.id); setEventDetailOpen(false); }}
      ><Trophy size={15} aria-hidden="true" />{item.categoryName}</button>)}
    </nav>}

    {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {notice && <div className="form-alert" role="status">{notice}</div>}

    {(isRankedResultView || isAdminScoreEditor || tab === "recap" || isResultTab || tab === announcementTab.id) && !eventDetailOpen && (!isAdminScoreEditor || scoreEditorStage === "events") && (
      <section className="dashboard-panel scoring-panel hud-card">
        <div className="panel-heading"><div><span className="eyebrow">{tab === "recap" || isRankedResultView || isAdminScoreEditor ? "PILIH EVENT" : resultTabLabel}</span><h3>{isAdminLeaderboard ? "Leaderboard penilaian per event" : isAnnouncementView ? "Pilih event untuk melihat pengumuman" : isAdminScoreEditor ? "Pilih event yang akan dikelola" : tab === "recap" ? "Rekap nilai per event" : tab === announcementTab.id ? "Pilih event untuk melihat pengumuman" : `Pilih event untuk melihat ${resultTabLabel.toLocaleLowerCase("id-ID")}`}</h3></div></div>
        {isAdminScoreEditor && <label className="score-review-search score-event-search">
          <Search size={18} aria-hidden="true" />
          <input value={scoreEventSearch} onChange={(event) => setScoreEventSearch(event.target.value)} placeholder="Cari nama event..." aria-label="Cari nama event" />
        </label>}
        {!events.length ? <p className="empty-inline">Belum ada event tersedia.</p> : isAdminScoreEditor ? <div className="score-event-list">
          {sortedEvents.filter((event) => `${event.name} ${event.institution || ""} ${event.location || ""}`.toLocaleLowerCase("id-ID").includes(scoreEventSearch.trim().toLocaleLowerCase("id-ID"))).map((event) => <article className="score-event-list-row ui-account-row-card" key={event.id}>
            <div className="score-event-row-identity">
              <span className="score-event-list-icon"><Trophy size={21} /></span>
              <div className="score-event-list-copy">
                <strong>{event.name}</strong>
                <span><CalendarDays size={14} />{formatEventCompetitionDates(event)}{event.location ? ` · ${event.location}` : ""}</span>
                <small>{(event.tiers || []).map((tier) => tier.name).filter(Boolean).join(", ") || event.institution || "Tingkatan mengikuti konfigurasi nilai"}</small>
              </div>
            </div>
            <div className="score-event-row-controls">
              <span className={`score-event-status${event.isCompleted || event.status === "COMPLETED" ? " is-completed" : ""}`}>{event.isCompleted || event.status === "COMPLETED" ? "COMPLETED" : event.status || "APPROVED"}</span>
              <div className="ui-card-actions">
                <IconButton icon={ArrowRight} variant="view" label={`Pilih event ${event.name}`} onClick={() => {
              setEventId(event.id);
              setTierId("");
              setSelectedParticipantId("");
              setScoreParticipantSearch("");
              setEventDetailOpen(true);
              setScoreEditorStage("tiers");
                }} />
              </div>
            </div>
          </article>)}
          {!sortedEvents.some((event) => `${event.name} ${event.institution || ""} ${event.location || ""}`.toLocaleLowerCase("id-ID").includes(scoreEventSearch.trim().toLocaleLowerCase("id-ID"))) && <p className="empty-inline">Tidak ada event yang cocok dengan pencarian.</p>}
        </div> : isRankedResultView ? <div className="event-row-list">
          {sortedEvents.map((event) => <EventRowCard
            key={event.id}
            status={event.isCompleted || event.status === "COMPLETED" ? "COMPLETED" : event.status || "APPROVED"}
            statusTone={event.isCompleted || event.status === "COMPLETED" ? "completed" : event.status === "APPROVED" ? "active" : "upcoming"}
            category={event.category || event.institution || "Event"}
            title={event.name}
            metadata={[
              <><CalendarDays size={14} />{formatEventCompetitionDates(event)}</>,
              <><MapPin size={14} />{event.location || event.institution || "Lokasi belum ditentukan"}</>,
            ]}
            actions={<div className="ui-card-actions">
              <IconButton
                icon={ArrowRight}
                variant="view"
                label={`${isAnnouncementView ? "Lihat pengumuman" : "Lihat leaderboard"} ${event.name}`}
                onClick={() => {
                  setEventId(event.id);
                  setTierId("");
                  setSelectedParticipantId("");
                  setEventDetailOpen(true);
                  setLeaderboardStage("tiers");
                }}
              />
            </div>}
          />)}
        </div> : <div className="scoring-event-cards">
          {events.map((event) => <article className="scoring-event-card event-card-consistent hud-card ui-account-row-card" key={event.id}>
            <span className="scoring-event-identity">
              <span className="scoring-event-logo">{event.posterUrl ? <img src={event.posterUrl} alt="" decoding="async" loading="lazy" /> : <img src="/branding/rekap-baris-symbol.png" alt="Rekap Baris" decoding="async" />}</span>
              <span className="scoring-event-copy"><strong>{event.name}</strong><small>{event.status}</small></span>
            </span>
            <div className="ui-card-actions">
              <IconButton
                icon={ArrowRight}
                variant="view"
                label={isRankedResultView
                  ? `${isAnnouncementView ? "Lihat pengumuman" : "Lihat leaderboard"} ${event.name}`
                  : `Pilih event ${event.name}`}
                onClick={() => {
                  setEventId(event.id);
                  setTierId("");
                  setSelectedParticipantId("");
                  setEventDetailOpen(true);
                  if (isRankedResultView) setLeaderboardStage("tiers");
                  if (isAdminScoreEditor) setScoreEditorStage("tiers");
                }}
              />
            </div>
          </article>)}
        </div>}
      </section>
    )}

    {isAdminScoreEditor && eventDetailOpen && scoreEditorStage === "tiers" && <section className="dashboard-panel scoring-panel leaderboard-selection-panel hud-card">
      <div className="leaderboard-page-heading">
        <div><span className="eyebrow">PILIH TINGKATAN</span><h3>{scoring?.event.name || selectedEvent?.name || "Event"}</h3></div>
        <button className="button button-outline button-small" type="button" onClick={() => { setEventDetailOpen(false); setScoreEditorStage("events"); }}><ArrowLeft size={14} /> Kembali ke event</button>
      </div>
      {!scoring ? <p className="empty-inline">Memuat tingkatan event...</p> : !(scoring.tiers || []).length
        ? <p className="empty-inline">Belum ada tingkatan penilaian untuk event ini.</p>
        : <div className="leaderboard-selection-grid leaderboard-tier-grid">
          {scoring.tiers.map((tier) => <article className="leaderboard-selection-card ui-account-row-card" key={tier.id}>
            <div className="leaderboard-selection-copy">
              <span className="leaderboard-selection-icon"><ClipboardList size={21} /></span>
              <h4>{tier.name}{tier.system === "GRAND_FINAL" && <span className="grand-final-badge">GRAND FINAL</span>}</h4>
              <div className="score-tier-management-toolbar">
                <div className="score-tier-toggle-list">
                  {canManageTierLocks && <ToggleSwitch
                    checked={tier.scoresLocked === true}
                    disabled={tierLockBusyId === tier.id}
                    label="Kunci Nilai"
                    ariaLabel={tier.scoresLocked === true ? `Buka kunci nilai ${tier.name}` : `Kunci nilai ${tier.name}`}
                    onChange={() => void toggleTierLock(tier)}
                  />}
                  {isAdmin && <ToggleSwitch
                    checked={tier.participantRankingPublished === true}
                    disabled={rankingPublicationBusyId === tier.id}
                    label="Peringkat Peserta"
                    ariaLabel={tier.participantRankingPublished === true
                      ? `Tutup peringkat peserta ${tier.name}`
                      : `Buka peringkat peserta ${tier.name}`}
                    onChange={() => void toggleParticipantRanking(tier)}
                  />}
                  {canManageTierLocks && <>
                    <ToggleSwitch
                      checked={tier.voiceNoteEnabled !== false}
                      disabled={busy}
                      label="Voice Note Juri"
                      ariaLabel={`${tier.voiceNoteEnabled === false ? "Aktifkan" : "Nonaktifkan"} Voice Note Juri ${tier.name}`}
                      onChange={() => void toggleTierFeature(tier, "voiceNoteEnabled")}
                    />
                    <ToggleSwitch
                      checked={tier.participantScoreDetailsEnabled !== false}
                      disabled={busy}
                      label="Rincian Nilai Peserta"
                      ariaLabel={`${tier.participantScoreDetailsEnabled === false ? "Buka" : "Tutup"} rincian nilai peserta ${tier.name}`}
                      onChange={() => void toggleTierFeature(tier, "participantScoreDetailsEnabled")}
                    />
                  </>}
                </div>
                <div className="admin-score-tier-actions ui-card-actions">
                  <IconButton
                    icon={judgeScoresReadOnly ? Eye : Pencil}
                    variant={judgeScoresReadOnly ? "view" : "edit"}
                    label={judgeScoresReadOnly ? "Lihat nilai dan rekap waktu/penalti" : "Input nilai dan penalti"}
                    onClick={() => { setTierId(tier.id); setSelectedParticipantId(""); setTab("recap"); setScoreEditorStage("roster"); }}
                  />
                  <IconButton icon={ClipboardList} variant="view" label="Lihat data keseluruhan" onClick={() => { setTierId(tier.id); setTab("master"); setScoreEditorStage("master"); }} />
                  <IconButton icon={UsersRound} variant="view" label="Lihat data per juri" onClick={() => { setTierId(tier.id); setTab("master"); setScoreEditorStage("judge-selection"); }} />
                  <IconButton icon={FileText} variant="view" label="Lihat nilai setiap peserta" onClick={() => {
                    setTierId(tier.id);
                    setSelectedParticipantId("");
                    setScoreParticipantSearch("");
                    setScoreEditorStage("participants");
                  }} />
                </div>
              </div>
            </div>
          </article>)}
        </div>}
    </section>}

    {isAdminScoreEditor && eventDetailOpen && ["participants", "participant-sheet"].includes(scoreEditorStage) && <section className="score-review-screen">
      {scoreEditorStage === "participants" ? <div className="score-review-page score-review-roster">
        <div className="score-review-breadcrumb"><span>PENGELOLAAN NILAI EVENT</span><ChevronRight size={15} /><strong>{scoring?.event.name || selectedEvent?.name || "Event"}</strong><ChevronRight size={15} /><span>{activeTier?.name || "Tingkatan"}</span></div>
        <div className="score-review-page-heading">
          <button className="button button-outline score-review-back" type="button" onClick={() => setScoreEditorStage("tiers")}><ArrowLeft size={16} /> Kembali ke Tingkatan</button>
          <div className="score-review-heading-row flex flex-wrap items-center justify-between gap-3 mb-5">
            <div><h2>Daftar Peserta — Tingkat {activeTier?.name || "..."}</h2><p>Pilih peserta untuk melihat rincian nilai dari masing-masing juri.</p></div>
            <ActionButton variant="accent" size="md" className="score-review-download-all !h-12 !min-h-12 md:!h-11 md:!min-h-11" type="button" disabled={bundleBusy || !sortedParticipants.length} loading={bundleBusy} onClick={() => void downloadAllParticipantPdfs()}>
              <Download size={17} /> {bundleBusy ? `Menyiapkan PDF... ${bundleProgress}%` : "Download Semua Nilai (ZIP/PDF)"}
            </ActionButton>
          </div>
        </div>
        {!scoring || scoring.activeTier?.id !== tierId
          ? <p className="empty-inline">Memuat daftar peserta...</p>
          : <div className="score-review-roster-content">
            <label className="score-review-search">
              <Search size={18} aria-hidden="true" />
              <input value={scoreParticipantSearch} onChange={(event) => setScoreParticipantSearch(event.target.value)} placeholder="Cari nama tim/peserta atau nomor urut..." aria-label="Cari nama peserta atau nomor urut" />
            </label>
            <div className="score-review-table-wrap rounded-2xl border border-slate-200/80 dark:border-white/10 [&_.score-review-roster-table_th]:px-4 [&_.score-review-roster-table_th]:py-3 [&_.score-review-roster-table_td]:px-4 [&_.score-review-roster-table_td]:py-3">
              <table className="score-review-roster-table">
                <thead><tr><th className="score-sticky-number">No. Urut</th><th className="score-sticky-name">Nama Tim / Peserta</th><th>Status Penilaian</th><th>Aksi</th></tr></thead>
                <tbody>
                  {sortedParticipants.filter((participant) => `${formatSchoolTeamName(participant)} ${participant.number || ""}`.toLocaleLowerCase("id-ID").includes(scoreParticipantSearch.trim().toLocaleLowerCase("id-ID"))).map((participant, index) => {
                    const status = statusFor(participant);
                    return <tr key={participant.registrationId}>
                      <td className="score-review-number score-sticky-number" data-label="No. Urut">{String(participant.number || index + 1).padStart(2, "0")}</td>
                      <td className="score-review-name score-sticky-name" data-label="Nama Tim / Peserta">{formatSchoolTeamName(participant) || participant.participantName || "Peserta"}</td>
                      <td data-label="Status Penilaian"><span className={`score-review-status ${status.className}`}><Check size={14} />{status.label === "SUDAH" ? "Selesai Dinilai" : status.label === "PROSES" ? "Dalam Proses" : "Belum Dinilai"}</span></td>
                      <td data-label="Aksi"><ActionButton variant="secondary" size="md" className="score-review-open !h-12 !min-h-12" type="button" onClick={() => {
                        setSelectedParticipantId(participant.registrationId);
                        setScoreEditorStage("participant-sheet");
                      }}>Lihat Nilai <ChevronRight size={16} /></ActionButton></td>
                    </tr>;
                  })}
                  {!sortedParticipants.length && <tr className="score-review-empty-row"><td colSpan="4" className="score-review-empty">Belum ada peserta pada tingkatan ini.</td></tr>}
                  {sortedParticipants.length > 0 && !sortedParticipants.some((participant) => `${formatSchoolTeamName(participant)} ${participant.number || ""}`.toLocaleLowerCase("id-ID").includes(scoreParticipantSearch.trim().toLocaleLowerCase("id-ID"))) && <tr className="score-review-empty-row"><td colSpan="4" className="score-review-empty">Tidak ada peserta yang cocok dengan pencarian.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>}
      </div> : <div className="score-review-page score-review-detail">
        <div className="score-review-breadcrumb"><span>PENGELOLAAN NILAI EVENT</span><ChevronRight size={15} /><strong>{scoring?.event.name || selectedEvent?.name || "Event"}</strong><ChevronRight size={15} /><span>{activeTier?.name || "Tingkatan"}</span></div>
        <div className="score-review-page-heading">
          <div className="score-review-heading-row flex flex-wrap items-center justify-between gap-3 mb-5">
            <div><h2>Lembar Rincian Nilai Peserta</h2><p>Rekapitulasi penilaian peserta untuk tingkat perlombaan {activeTier?.name || "—"}.</p></div>
            <ActionButton variant="accent" size="md" className="!h-12 !min-h-12 md:!h-11 md:!min-h-11" type="button" disabled={busy || !reportParticipant} loading={busy} onClick={() => void downloadParticipantPdf(reportParticipant)}><Download size={17} /> Download PDF Peserta Ini</ActionButton>
          </div>
          <button className="button button-outline score-review-back" type="button" onClick={() => setScoreEditorStage("participants")}><ArrowLeft size={16} /> Kembali ke Daftar Peserta</button>
        </div>
        {!reportParticipant || !scoring || scoring.activeTier?.id !== tierId ? <p className="empty-inline">Memuat lembar rincian nilai...</p> : (() => {
          const report = reportDataFor(reportParticipant);
          const reportJudges = judges.filter((judge) => report.criteria.some((criterion) => (judge.categoryIds || []).includes(criterion.categoryId)));
          const grossTotal = report.criteria.reduce((sum, criterion) => sum + (Number(criterion.total) || 0) * (Number(criterion.weight) || 0), 0);
          const penaltyTotal = report.penalties.reduce((sum, penalty) => sum + (Number(penalty.total) || 0), 0);
          const participantSubmissions = (scoring.judgeSubmissions || [])
            .filter((submission) => submission.registrationId === reportParticipant.registrationId);
          const unlockSubmission = async (submission) => {
            const reason = (unlockReasonBySubmission[submission.id] || "").trim();
            if (!reason) {
              setError("Alasan pembukaan wajib diisi.");
              return;
            }
            setUnlockBusyId(submission.id);
            setError("");
            setNotice("");
            try {
              await request(`/admin/scoring/${encodeURIComponent(eventId)}/submissions/${encodeURIComponent(submission.registrationId)}/${encodeURIComponent(submission.judgeId)}/unlock`, {
                method: "POST",
                body: JSON.stringify({ tierId, reason })
              });
              setUnlockReasonBySubmission((current) => ({ ...current, [submission.id]: "" }));
              await load({ preserveDrafts: true });
              const audit = await request(`/admin/scoring/${encodeURIComponent(eventId)}/audit?tierId=${encodeURIComponent(tierId)}&registrationId=${encodeURIComponent(reportParticipant.registrationId)}`);
              setScoreAuditEntries(audit.entries || []);
              setNotice(`Submission ${submission.judgeLabel} dibuka untuk koreksi.`);
            } catch (unlockError) {
              setError(unlockError.message);
            } finally {
              setUnlockBusyId("");
            }
          };
          return <>
          {canUnlockSubmissions && <article className="dashboard-panel score-review-submission-admin">
            <div className="panel-heading"><div><span className="eyebrow">LIFECYCLE SUBMISSION JURI</span><h3>Status dan riwayat pengiriman</h3></div><History size={18} /></div>
            {!participantSubmissions.length
              ? <p className="empty-inline">Belum ada submission Juri untuk peserta dan tingkatan ini.</p>
              : participantSubmissions.map((submission) => {
                const history = scoreAuditEntries.filter((entry) => (
                  entry.actorId === submission.judgeId
                  || entry.oldValue?.judgeId === submission.judgeId
                  || entry.newValue?.judgeId === submission.judgeId
                ));
                return <section className="score-review-submission-row" key={submission.id}>
                  <div><strong>{submission.judgeLabel}</strong><span>{submission.locked ? "Terkunci" : "Terbuka untuk koreksi"}</span>
                    <small>Pengiriman terakhir: {new Date(submission.submittedAt).toLocaleString("id-ID")}</small></div>
                  {submission.locked
                    ? <div className="score-review-unlock-control">
                      <label>Alasan pembukaan
                        <input
                          type="text"
                          maxLength={500}
                          required
                          value={unlockReasonBySubmission[submission.id] || ""}
                          onChange={(event) => setUnlockReasonBySubmission((current) => ({
                            ...current,
                            [submission.id]: event.target.value
                          }))}
                          placeholder="Tuliskan alasan koreksi"
                        />
                      </label>
                      <button className="button button-outline button-small" type="button" disabled={Boolean(unlockBusyId)}
                        onClick={() => void unlockSubmission(submission)}>
                        <UnlockKeyhole size={14} /> {unlockBusyId === submission.id ? "Membuka..." : "Buka submission ini"}
                      </button>
                    </div>
                    : <span className="score-review-status is-progress">Menunggu Juri mengirim ulang</span>}
                  {history.length > 0 && <ol className="score-review-submission-history">
                    {history.map((entry) => <li key={entry.id}>
                      <strong>{entry.field}</strong> · {entry.actorName} ({entry.actorRole}) · {new Date(entry.createdAt).toLocaleString("id-ID")}
                      {entry.newValue?.reason ? <span>Alasan: {entry.newValue.reason}</span> : null}
                    </li>)}
                  </ol>}
                </section>;
              })}
          </article>}
          <article className="score-review-official-sheet">
            <header className="score-review-official-header">
              <img src="/branding/rekap-baris-symbol.png" alt="Logo Rekap Baris / Panitia" decoding="async" />
              <div><span>PANITIA PELAKSANA {scoring.event.name}</span><strong>LEMBAR REKAPITULASI NILAI PESERTA</strong><b>TINGKAT {activeTier?.name || "—"}{activeTier?.system === "GRAND_FINAL" ? " — GRAND FINAL" : ""}</b></div>
              {selectedEvent?.posterUrl ? <img src={selectedEvent.posterUrl} alt={`Logo ${scoring.event.name}`} decoding="async" loading="lazy" /> : <span className="score-review-event-mark">{(scoring.event.name || "EVENT").slice(0, 3).toUpperCase()}</span>}
            </header>
            <div className="score-review-identity">
              <span>Nama Tim / Peserta: <strong>{report.displayName}</strong></span>
              <span>Nomor Tampil: <strong>{report.number}</strong></span>
              <span>Tingkat: <strong>{activeTier?.name || "—"}</strong></span>
            </div>
            <div className="score-review-table-wrap">
              <table className="score-review-detail-table">
                <thead><tr><th>No.</th><th>Aspek Penilaian</th>{reportJudges.map((judge) => <th key={judge.id}>{labelOf(judge)}</th>)}<th>Total Nilai</th></tr></thead>
                <tbody>
                  {report.criteria.map((criterion, index) => <tr key={criterion.criterionId}>
                    <td>{index + 1}</td><td><strong>{criterion.categoryName}</strong><span>{criterion.name}</span></td>
                    {reportJudges.map((judge) => {
                      const judgeScore = criterion.judgeScores.find((score) => score.label === labelOf(judge));
                      return <td key={judge.id}>{scoreText(judgeScore?.value)}</td>;
                    })}
                    <td><strong>{scoreText((Number(criterion.total) || 0) * (Number(criterion.weight) || 0))}</strong></td>
                  </tr>)}
                  {!report.criteria.length && <tr><td colSpan={reportJudges.length + 3} className="score-review-empty">Belum ada rincian nilai untuk peserta ini.</td></tr>}
                </tbody>
                <tfoot><tr><th colSpan={reportJudges.length + 2}>TOTAL NILAI KOTOR</th><th>{scoreText(grossTotal)}</th></tr></tfoot>
              </table>
            </div>
            <div className="score-review-summary">
              <div className="score-review-penalty-breakdown">
                <h3>Rincian Pengurangan Penalti</h3>
                {report.penalties.length ? report.penalties.map((penalty) => <div key={penalty.id}><span>{penalty.name} ({penalty.quantity} × {penalty.value})</span><strong>-{scoreText(penalty.total)}</strong></div>) : <p>Tidak ada pengurangan penalti.</p>}
                <div className="score-review-penalty-total"><span>Total Pengurangan Penalti</span><strong>-{scoreText(penaltyTotal)}</strong></div>
                <p>Waktu tampil: <strong>{report.performanceTime || "—"}</strong></p>
              </div>
              <div className="score-review-final-total"><span>TOTAL NILAI AKHIR</span><strong>{report.total === null || report.total === undefined ? "Belum lengkap" : scoreText(report.total)}</strong></div>
            </div>
            <section className="score-audit-history" aria-labelledby="score-audit-history-title">
              <h3 id="score-audit-history-title"><History size={17} /> Riwayat Perubahan Nilai &amp; Penalti</h3>
              {scoreAuditLoading ? <p>Memuat riwayat perubahan...</p>
                : !scoreAuditEntries.length ? <p>Belum ada perubahan nilai atau penalti yang tercatat.</p>
                  : <ol>{scoreAuditEntries.map((entry) => {
                    const [kind, fieldId, judgeLabel] = String(entry.field || "").split(":");
                    const fieldName = kind === "score"
                      ? criteria.find((criterion) => criterion.id === fieldId)?.name || "Nilai"
                      : kind === "judge-submission"
                        ? fieldId === "unlocked" ? "Submission Juri dibuka" : "Submission Juri"
                        : penalties.find((penalty) => penalty.id === fieldId)?.name || "Penalti";
                    const oldValue = entry.oldValue && typeof entry.oldValue === "object" ? entry.oldValue : {};
                    const newValue = entry.newValue && typeof entry.newValue === "object" ? entry.newValue : {};
                    const valueText = (value) => "value" in value
                      ? `${value.value ?? "Kosong"}${value.zeroReason ? ` (${value.zeroReason})` : ""}`
                      : "quantity" in value ? String(value.quantity) : JSON.stringify(value);
                    return <li key={entry.id}>
                      <div><strong>{fieldName}</strong>{judgeLabel && <span> · {judgeLabel}</span>}</div>
                      <p>{valueText(oldValue)} → {valueText(newValue)}</p>
                      <small>{entry.actorName || "Pengguna"} ({entry.actorRole || "—"}) · {new Intl.DateTimeFormat("id-ID", { dateStyle: "short", timeStyle: "short" }).format(new Date(entry.createdAt))}</small>
                    </li>;
                  })}</ol>}
            </section>
          </article></>;
        })()}
      </div>}
      {bundleBusy || bundleResult ? <div className="score-review-modal-backdrop">
        <section className="score-review-bundle-modal" role="dialog" aria-modal="true" aria-labelledby="score-review-bundle-title">
          <button className="score-review-modal-close" type="button" aria-label="Tutup" disabled={bundleBusy} onClick={() => setBundleResult(null)}><X size={20} /></button>
          <h2 id="score-review-bundle-title">Unduh Bundle Nilai Peserta (ZIP)</h2>
          <p>Langkah 5 dari 5: Mengompres dan menyiapkan berkas</p>
          <div className={`score-review-bundle-state${bundleResult ? " is-complete" : ""}`} role="status">
            <Check size={17} /> {bundleResult ? `Pembuatan bundle berkas selesai! (${bundleResult.files.length} PDF)` : `Membuat lembar PDF... ${bundleProgress}%`}
          </div>
          <div className="score-review-progress"><span style={{ width: `${bundleResult ? 100 : bundleProgress}%` }} /></div>
          {bundleResult && <>
            <p><strong>File:</strong> {bundleResult.filename}<br /><strong>Format:</strong> ZIP Archive<br /><strong>Total:</strong> {bundleResult.files.length} dokumen PDF</p>
            <div className="score-review-bundle-files">{bundleResult.files.map((file) => <div key={file.name}><FileText size={18} /><span><strong>{file.name}</strong><small>{(file.size / 1024).toFixed(1)} KB · Siap</small></span></div>)}</div>
          </>}
          <div className="score-review-bundle-actions">
            {bundleResult && <button className="button button-primary" type="button" onClick={() => downloadBlob(bundleResult.blob, bundleResult.filename)}><Download size={16} /> Download File ZIP ({(bundleResult.size / (1024 * 1024)).toFixed(1)} MB)</button>}
            <button className="button button-outline" type="button" disabled={bundleBusy} onClick={() => setBundleResult(null)}>Tutup</button>
          </div>
        </section>
      </div> : null}
    </section>}

    {isAdminScoreEditor && eventDetailOpen && scoreEditorStage === "roster" && <section className="dashboard-panel scoring-panel hud-card">
      <div className="leaderboard-page-heading">
        <div><span className="eyebrow">{activeTier?.name || "TINGKATAN"}</span><h3>{scoring?.event.name || selectedEvent?.name || "Daftar peserta"}</h3></div>
        <button className="button button-outline button-small" type="button" onClick={() => setScoreEditorStage("tiers")}><ArrowLeft size={14} /> Kembali ke tingkatan</button>
      </div>
      {!scoring || scoring.activeTier?.id !== tierId ? <p className="empty-inline">Memuat daftar peserta...</p> : !participants.length
        ? <p className="empty-inline">Belum ada peserta pada tingkatan ini.</p>
        : <div className="scoring-participant-list">
          {activeTier?.scoresLocked === true && <p className="score-tier-locked-notice" role="status">
            Nilai Juri tingkat ini terkunci final. Waktu tampil dan penalti tetap dapat diperbarui.
          </p>}
          {participants.map((participant) => {
            const status = statusFor(participant);
            return <div className="scoring-participant-row ui-account-row-card" key={participant.registrationId}>
              <div><strong>{formatSchoolTeamName(participant)}</strong><small>Nomor tampil: {participant.number || "—"}</small></div>
              <span className={`scoring-entry-status ${status.className}`}>{status.label}</span>
              <div className="admin-score-row-actions ui-card-actions">
                <IconButton
                  icon={canEditJudgeScores ? Pencil : Eye}
                  variant={canEditJudgeScores ? "edit" : "view"}
                  label={`${canEditJudgeScores ? "Edit nilai" : "Lihat nilai"} ${formatSchoolTeamName(participant)}`}
                  onClick={() => { setSelectedParticipantId(participant.registrationId); setTab("recap"); setScoreEditHistory([]); setScoreEditFuture([]); setScoreEditorStage("scores"); }}
                />
                <IconButton
                  icon={Clock3}
                  variant="edit"
                  label={`Input waktu dan penalti ${formatSchoolTeamName(participant)}`}
                  onClick={() => { setSelectedParticipantId(participant.registrationId); setScoreEditorStage("penalties"); }}
                />
              </div>
            </div>;
          })}
        </div>}
    </section>}

    {isAdminScoreEditor && eventDetailOpen && scoreEditorStage === "judge-selection" && <section className="dashboard-panel scoring-panel leaderboard-selection-panel hud-card">
      <div className="leaderboard-page-heading">
        <div><span className="eyebrow">MASTER DATA PER JURI</span><h3>{scoring?.event.name || selectedEvent?.name || "Pilih juri"}</h3></div>
        <button className="button button-outline button-small" type="button" onClick={() => setScoreEditorStage("tiers")}><ArrowLeft size={14} /> Kembali ke tingkatan</button>
      </div>
      {!scoring || scoring.activeTier?.id !== tierId ? <p className="empty-inline">Memuat daftar juri...</p> : !judges.length
        ? <p className="empty-inline">Belum ada juri yang ditugaskan.</p>
        : <div className="leaderboard-selection-grid leaderboard-tier-grid">
          {judges.map((judge) => <article className="leaderboard-selection-card ui-account-row-card" key={judge.id}>
            <div className="leaderboard-selection-copy">
              <span className="leaderboard-selection-icon"><ClipboardList size={21} /></span>
              <h4>{labelOf(judge)}</h4>
              <p>{(judge.categoryIds || []).map((categoryId) => config?.categories?.find((category) => category.id === categoryId)?.name).filter(Boolean).join(", ")}</p>
            </div>
            <div className="ui-card-actions">
              <IconButton icon={Eye} variant="view" label={`Tampilkan master data juri ${labelOf(judge)}`} onClick={() => { setSelectedJudgeId(judge.id); setScoreEditorStage("judge-master"); }} />
            </div>
          </article>)}
        </div>}
    </section>}

    {isRankedResultView && eventDetailOpen && leaderboardStage === "tiers" && <section className="dashboard-panel scoring-panel leaderboard-selection-panel hud-card">
      <div className="leaderboard-page-heading">
        <div><span className="eyebrow">PILIH TINGKATAN</span><h3>{isAnnouncementView ? "Pengumuman penilaian" : "Leaderboard penilaian"} {scoring?.event.name || selectedEvent?.name || "event"}</h3></div>
        <button className="button button-outline button-small" type="button" onClick={() => { setEventDetailOpen(false); setLeaderboardStage("events"); }}>Kembali</button>
      </div>
      <p className="leaderboard-selection-description">{isAnnouncementView
        ? <>Pengumuman <strong>{scoring?.event.name || selectedEvent?.name || "event"}</strong> per tingkatan.</>
        : "Leaderboard event per tingkatan."}</p>
      {!scoring ? <p className="empty-inline">Memuat tingkatan event...</p> : !(scoring.tiers || []).length
        ? <p className="empty-inline">Belum ada tingkatan penilaian untuk event ini.</p>
        : <div className="leaderboard-selection-grid leaderboard-tier-grid">
          {scoring.tiers.map((tier) => <article className={`leaderboard-selection-card hud-card ui-account-row-card${isAdminLeaderboard ? " leaderboard-tier-admin-card" : ""}`} key={tier.id}>
            <div className="leaderboard-selection-copy">
              <span className="leaderboard-selection-icon"><Trophy size={21} /></span>
              <h4>{tier.name}{tier.system === "GRAND_FINAL" && <span className="grand-final-badge">GRAND FINAL</span>}</h4>
            </div>
            {isAdminLeaderboard ? <div className="leaderboard-tier-controls">
              <div className="leaderboard-publication-settings">
                <div>
                  <span>Leaderboard {tier.leaderboardPublic === true ? "publik" : "privat"}</span>
                  <ToggleSwitch
                    checked={tier.leaderboardPublic === true}
                    disabled={busy}
                    label="Publik"
                    ariaLabel={tier.leaderboardPublic === true ? `Jadikan leaderboard ${tier.name} privat` : `Aktifkan leaderboard publik ${tier.name}`}
                    onChange={() => savePublicationSetting(tier, "leaderboardPublic")}
                  />
                </div>
                <div>
                  <span>{tier.announcementPublished === true ? "Hasil sudah diumumkan" : "Hasil belum diumumkan"}</span>
                  <ToggleSwitch
                    checked={tier.announcementPublished === true}
                    disabled={busy}
                    label="Umumkan hasil"
                    ariaLabel={tier.announcementPublished === true ? `Batalkan pengumuman ${tier.name}` : `Umumkan hasil ${tier.name}`}
                    onChange={() => savePublicationSetting(tier, "announcementPublished")}
                  />
                </div>
              </div>
              <div className="ui-card-actions">
                <IconButton icon={Eye} variant="view" label={`${isAnnouncementView ? "Tampilkan pengumuman" : "Tampilkan leaderboard"} ${tier.name}`} onClick={() => { setTierId(tier.id); setLeaderboardStage("types"); }} />
              </div>
            </div> : <div className="ui-card-actions">
              <IconButton icon={Eye} variant="view" label={`${isAnnouncementView ? "Tampilkan pengumuman" : "Tampilkan leaderboard"} ${tier.name}`} onClick={() => { setTierId(tier.id); setLeaderboardStage("types"); }} />
            </div>}
          </article>)}
        </div>}
    </section>}

    {isRankedResultView && eventDetailOpen && leaderboardStage === "types" && <section className="dashboard-panel scoring-panel leaderboard-selection-panel hud-card">
      <div className="leaderboard-page-heading">
        <div><span className="eyebrow">{isAnnouncementView ? "PILIH KATEGORI PENGUMUMAN" : "PILIH JENIS NILAI"}</span><h3>{isAnnouncementView ? "Pengumuman penilaian" : "Leaderboard penilaian"} {scoring?.event.name || selectedEvent?.name || "event"}</h3></div>
        <button className="button button-outline button-small" type="button" onClick={() => setLeaderboardStage("tiers")}>Kembali</button>
      </div>
      <p className="leaderboard-selection-description">{isAnnouncementView
        ? "Kategori dan tie-break mengikuti Konfigurasi Peringkat."
        : "Kategori, formula, dan tie-break mengikuti Konfigurasi Nilai."}</p>
        {!scoring || scoring.activeTier?.id !== tierId ? <p className="empty-inline">Memuat kategori peringkat untuk tingkatan yang dipilih...</p> : !selectableLeaderboardTypes.length
          ? <p className="empty-inline">{isAnnouncementView
            ? "Belum ada susunan kategori peringkat yang dikonfigurasi untuk tingkatan ini."
            : "Pengaturan penjumlahan nilai belum dikonfigurasi."}</p>
        : <div className="leaderboard-selection-grid leaderboard-type-grid">
          {isAnnouncementView && <article className="leaderboard-selection-card ui-account-row-card">
            <div className="leaderboard-selection-copy"><h4>Pengumuman Seluruh Kejuaraan</h4></div>
            <div className="ui-card-actions">
              <IconButton icon={Eye} variant="view" label="Tampilkan pengumuman seluruh kejuaraan" onClick={() => { setTab("all"); setLeaderboardStage("table"); }} />
            </div>
          </article>}
          {selectableLeaderboardTypes.map((card) => <article className="leaderboard-selection-card hud-card ui-account-row-card" key={card.id}>
            <div className="leaderboard-selection-copy"><h4>{card.categoryName}</h4></div>
            <div className="ui-card-actions">
              <IconButton icon={Eye} variant="view" label={`${isAnnouncementView ? "Tampilkan pengumuman" : "Tampilkan leaderboard"} ${card.categoryName}`} onClick={() => { setTab(card.tabId); setLeaderboardStage("table"); }} />
            </div>
          </article>)}
        </div>}
    </section>}

    {tab === "configuration" && <>
      {eventId && !scoring && !error && <p className="empty-inline">{scoringLoadBusy ? "Memuat konfigurasi event..." : "Menyiapkan konfigurasi event..."}</p>}
      {eventId && !scoring && error && <div className="scoring-config-load-retry">
        <p>Konfigurasi event belum berhasil dimuat.</p>
        <button className="button button-outline button-small" type="button" disabled={scoringLoadBusy} onClick={runScoringLoad}>
          {scoringLoadBusy ? "Memuat ulang..." : "Coba Lagi"}
        </button>
      </div>}
      {eventId && scoring && tierId && scoring.activeTier?.id !== tierId && <p className="empty-inline">Memuat konfigurasi tingkatan...</p>}
      {eventId && scoring && (!tierId || scoring.activeTier?.id === tierId) && (isRankingConfiguration ? <RankingConfiguration
        events={events}
        key={`${eventId}:${tierId || activeTier?.id || "default"}`}
        eventId={eventId}
        eventName={scoring.event.name}
        configuration={config}
        formats={formats}
        tiers={tierDrafts}
        activeTier={activeTier}
        scoringRankings={scoring.rankings || []}
        formatId={formatId}
        onSave={saveFormat}
        onTierSelect={(nextTierId) => {
          setRankingStage("categories");
          if (nextTierId !== tierId) {
            setTierId(nextTierId);
            setFormatId("");
          }
        }}
        onTiersChange={setTierDrafts}
        onSaveTiers={saveTiers}
        tierBusy={tierBusy}
        busy={busy}
        onReturnEventList={onReturnEventList}
        onReturnDashboard={onReturnDashboard}
        onConfigurationSaved={onConfigurationSaved}
        wizardActionsRef={wizardActionsRef}
        onWizardStateChange={onWizardStateChange}
        initialStage={rankingStage}
        onStageChange={setRankingStage}
      /> : <ScoringFormatConfiguration
        key={`${eventId}:${tierId || activeTier?.id || "default"}`}
        configuration={config}
        eventName={scoring.event.name}
        initialCard={initialConfigCard}
        formats={formats}
        tiers={tierDrafts}
        sourceTiers={scoring.tiers || []}
        events={events}
        activeTier={activeTier}
        eventId={eventId}
        formatId={formatId}
        onFormatChange={setFormatId}
        onDeleteFormat={deleteFormat}
        onSave={saveFormat}
        onApply={applyFormat}
        onCopyTierConfiguration={copyTierConfiguration}
        participants={participants}
        onAddParticipant={addManualParticipant}
        busy={busy}
        onTiersChange={setTierDrafts}
        onTierSelect={(nextTierId) => {
          if (nextTierId !== tierId) {
            setTierId(nextTierId);
            setFormatId("");
          }
        }}
        onSaveTiers={saveTiers}
        tierBusy={tierBusy}
        saveActionRef={saveActionRef}
        onSaveActionReady={onSaveActionReady}
        onConfigurationSaved={onConfigurationSaved}
        onReturnEventList={onReturnEventList}
        onReturnDashboard={onReturnDashboard}
        wizardActionsRef={wizardActionsRef}
        onWizardStateChange={onWizardStateChange}
      />)}
    </>}

    {(tab === "recap" || (isAdminScoreEditor && scoreEditorStage === "scores")) && eventDetailOpen && (!isAdminScoreEditor || scoreEditorStage === "scores") && <section className="dashboard-panel scoring-panel hud-card">
      <div className="panel-heading"><div><span className="eyebrow">{isAdminScoreEditor ? judgeScoresReadOnly ? "NILAI JURI · HANYA LIHAT" : "EDIT NILAI" : "REKAP NILAI EVENT"}</span><h3>{scoring?.event.name || selectedEvent?.name || "Input nilai"}</h3></div><button className="button button-outline button-small" type="button" onClick={() => {
        if (isAdminScoreEditor) { setSelectedParticipantId(""); setScoreEditorStage("roster"); }
        else { setEventDetailOpen(false); setSelectedParticipantId(""); }
      }}>{isAdminScoreEditor ? "Kembali ke daftar peserta" : "Kembali ke daftar event"}</button></div>
      {!eventId && <p className="empty-inline">Pilih atau buat event terlebih dahulu.</p>}
      {eventId && !scoring && !error && <p className="empty-inline">Memuat konfigurasi penilaian...</p>}
      {scoring && <>
        {!isAdminScoreEditor && <div className="scoring-tier-picker" role="tablist" aria-label="Pilih tingkatan rekap nilai">
          {(scoring.tiers || []).map((tier) => <button className={tier.id === tierId ? "is-active" : ""} key={tier.id} type="button" role="tab" aria-selected={tier.id === tierId} onClick={() => { setSelectedParticipantId(""); setTierId(tier.id); }}>{tier.name}{tier.system === "GRAND_FINAL" ? " · Grand Final" : ""}</button>)}
        </div>}
        {!isAdminScoreEditor && participantAssignments.length > 0 && <details className="scoring-tier-assignment">
          <summary>Atur tingkatan peserta ({participantAssignments.length})</summary>
          <div>{participantAssignments.map((participant) => <label key={participant.registrationId}>
            <span>{formatSchoolTeamName(participant)}</span>
            <select value={participant.tierId} disabled={tierBusy} onChange={(event) => assignParticipantTier(participant.registrationId, event.target.value)}>
              {(scoring.tiers || []).map((tier) => <option key={tier.id} value={tier.id}>{tier.name}{tier.system === "GRAND_FINAL" ? " · Grand Final" : ""}</option>)}
            </select>
          </label>)}</div>
        </details>}
        {!participants.length
          ? <p className="empty-inline">Belum ada peserta pada tingkatan ini.</p>
          : !criteria.length || !judges.length
            ? <p className="empty-inline">Terapkan konfigurasi kategori dan label juri terlebih dahulu.</p>
            : <>
          {!isAdminScoreEditor && <div className="scoring-upload-actions">
              <p>{deviceSaved ? "Draft sudah tersimpan di perangkat." : "Simpan draft di perangkat sebelum meng-upload nilai ke data event."}</p>
              <button className="button button-outline" type="button" disabled={busy} onClick={saveToDevice}>Simpan di perangkat</button>
              <button className="button button-primary" type="button" disabled={busy || !deviceSaved} onClick={uploadScores}>Upload nilai</button>
          </div>}
          {!selectedParticipantId && !isAdminScoreEditor ? <div className="scoring-participant-list">
              {participants.map((participant) => {
                const status = statusFor(participant);
                return <div className="scoring-participant-row ui-account-row-card" key={participant.registrationId}>
                  <div><strong>{formatSchoolTeamName(participant)}</strong><small>Nomor tampil: {participant.number || "—"}</small></div>
                  <span className={`scoring-entry-status ${status.className}`}>{status.label}</span>
                  <div className="ui-card-actions">
                    <IconButton icon={Pencil} variant="edit" label={`Input nilai ${formatSchoolTeamName(participant)}`} onClick={() => setSelectedParticipantId(participant.registrationId)} />
                  </div>
                </div>;
              })}
            </div> : <div className="scoring-rows">
            {!isAdminScoreEditor && <button className="text-link scoring-back-to-roster" type="button" onClick={() => setSelectedParticipantId("")}>← Kembali ke daftar peserta</button>}
            {isAdminScoreEditor && <div className="admin-score-editor-toolbar" aria-label={canEditJudgeScores ? "Aksi edit nilai" : "Nilai juri hanya dapat dilihat"}>
              {!canEditJudgeScores && <p className="score-tier-locked-notice" role="status">{activeTier?.scoresLocked === true
                ? "Nilai tingkat ini terkunci. Admin harus membuka kunci tingkatan sebelum mengoreksi nilai."
                : "Nilai Juri hanya dapat dikoreksi dan disimpan oleh Admin. Pengelolaan waktu dan penalti tetap tersedia melalui menu rekap."}</p>}
              {canEditJudgeScores && <>
              <button className="button button-outline button-small" type="button" disabled={!scoreEditHistory.length} onClick={undoScoreEdit} title="Batalkan edit terakhir"><Undo2 size={14} /> Undo</button>
              <button className="button button-outline button-small" type="button" disabled={!scoreEditFuture.length} onClick={redoScoreEdit} title="Ulangi edit"><Redo2 size={14} /> Redo</button>
              <button className="button button-outline button-small" type="button" disabled={!selectedScoreJudge} onClick={() => updateScoreDrafts((current) => {
                const next = { ...current };
                const participantEntries = (scoring?.scoreEntries || []).filter((entry) => entry.registrationId === selectedParticipantId);
                for (const criterion of criteria) {
                  const key = scoreDraftKey(selectedParticipantId, criterion.id, selectedScoreJudge);
                  if (filterCriteriaForJudge([criterion], selectedScoreJudge, config?.categories || [], participantEntries).length) next[key] = "";
                }
                return next;
              })}><Eraser size={14} /> Kosongkan form</button>
              <button className="button button-outline button-small" type="button" disabled={!selectedScoreJudge} onClick={() => updateScoreDrafts((current) => {
                const next = { ...current };
                const participantEntries = (scoring?.scoreEntries || []).filter((entry) => entry.registrationId === selectedParticipantId);
                for (const criterion of criteria) {
                  const key = scoreDraftKey(selectedParticipantId, criterion.id, selectedScoreJudge);
                  if (!filterCriteriaForJudge([criterion], selectedScoreJudge, config?.categories || [], participantEntries).length) continue;
                  const saved = participantEntries.find((entry) => entry.criterionId === criterion.id
                    && scoreEntryMatchesJudge(entry, selectedScoreJudge));
                  next[key] = saved ? String(saved.value) : "";
                }
                return next;
              })}><RotateCcw size={14} /> Reset ke hasil input juri</button>
              </>}
              <button className="button button-outline button-small" type="button" onClick={() => printScoringSheet("#admin-score-sheet", "Lembar Edit Nilai", "Edit nilai")}>
                <Printer size={14} /> Cetak / PDF
              </button>
              {canEditJudgeScores && <button className="button button-primary button-small" type="button" disabled={busy} onClick={() => uploadScores({ requireDeviceDraft: false })}>
                <Download size={14} /> Simpan editan
              </button>}
            </div>}
            {participants.filter((participant) => participant.registrationId === selectedParticipantId).map((participant) => {
              const activeJudge = selectedScoreJudge;
              const scoreEntries = (scoring?.scoreEntries || []).filter((entry) => entry.registrationId === participant.registrationId);
              const judgeCategories = config?.categories || [];
              const activeJudgeCriteria = activeJudge
                ? new Set(filterCriteriaForJudge(criteria, activeJudge, judgeCategories, scoreEntries).map((criterion) => criterion.id))
                : new Set();
              const rawFields = activeJudge ? scoreCategories.flatMap((category) => category.criteria
                .filter((criterion) => activeJudgeCriteria.has(criterion.id))
                .map((criterion) => {
                  const scale = category.scoreScales?.[criterion.name];
                  const minScore = Number.isInteger(scale?.minScore) ? scale.minScore : 12;
                  const increment = Number.isInteger(scale?.increment) && scale.increment > 0 ? scale.increment : 3;
                  const columnCount = Number.isInteger(scale?.columnCount) && scale.columnCount > 0
                    ? Math.min(scale.columnCount, 101)
                    : 8;
                  return { criterion, category, minScore, increment, columnCount };
                })) : [];
              const tableScoreColumnCount = Math.max(1, ...rawFields.map((field) => field.columnCount));
              const scoreLevels = expandScoreLevels(columnNames.scoreLevels);
              const tableScoreColumnLabels = Array.from({ length: tableScoreColumnCount }, (_, index) => ({
                name: scoreLevels[index]?.name || `Nilai ${index + 1}`,
                color: scoreLevels[index]?.color || ""
              }));
              const tableCategories = scoreCategories.map((category) => ({
                id: category.id,
                name: category.name,
                fields: rawFields.filter((item) => item.category.id === category.id).map(({ criterion, minScore, increment, columnCount }) => ({
                  id: criterion.id,
                  name: criterion.name,
                  weight: criterion.weight,
                  scoreColumns: Array.from({ length: tableScoreColumnCount }, (_, index) => {
                    if (index >= columnCount) return null;
                    const value = minScore + index * increment;
                    if (value < criterion.minScore || value > criterion.maxScore || value === 0) return null;
                    const level = scoreLevels[index];
                    return {
                      value,
                      levelName: level?.name || `Nilai ${index + 1}`,
                      color: level?.color || ""
                    };
                  })
                }))
              })).filter((category) => category.fields.length);
              const tableValues = Object.fromEntries(rawFields.map(({ criterion }) => [
                criterion.id,
                drafts[scoreDraftKey(participant.registrationId, criterion.id, activeJudge)] ?? ""
              ]));
              const tableReasons = Object.fromEntries(rawFields.map(({ criterion }) => {
                const key = scoreDraftKey(participant.registrationId, criterion.id, activeJudge);
                const saved = scoreEntries.find((entry) => entry.criterionId === criterion.id
                  && scoreEntryMatchesJudge(entry, activeJudge));
                return [criterion.id, scoreZeroReasons[key] || saved?.zeroReason || ""];
              }));
              const selectedJudgeTotal = rawFields.reduce((sum, { criterion }) => (
                sum + (Number(tableValues[criterion.id]) || 0) * (Number(criterion.weight) || 0)
              ), 0);
              const zeroScoreReasons = scoring?.zeroScoreReasons || [
                "Gerakan tidak dilakukan",
                "Gerakan salah",
                "Danton salah aba-aba"
              ];
              return (
              <article className="scoring-participant-card" id={isAdminScoreEditor ? "admin-score-sheet" : undefined} key={participant.registrationId}>
                {isAdminScoreEditor && <div className="admin-score-participant-meta">
                  <span>Event: <strong>{scoring.event.name}</strong></span>
                  <span>Tingkatan: <strong>{activeTier?.name || "—"}</strong></span>
                  <span>Nomor tampil: <strong>{participant.number ?? "—"}</strong></span>
                  <span>Asal sekolah / tim: <strong>{participant.teamName || "—"}</strong></span>
                  <span>Nama peserta: <strong>{participant.participantName}</strong></span>
                </div>}
                <div className="panel-heading">
                  <div><span className="eyebrow">PESERTA</span><h3>{formatSchoolTeamName(participant)}</h3></div>
                  <div className="admin-score-total-summary">
                    <strong><span className={`scoring-entry-status ${statusFor(participant).className}`}>{statusFor(participant).label}</span> Total gabungan semua Juri: {scoreText(totals[participant.registrationId] ?? 0)}</strong>
                    {isAdminScoreEditor && activeJudge && <span>Subtotal {labelOf(activeJudge)}: {scoreText(selectedJudgeTotal)}</span>}
                  </div>
                </div>
                {isAdminScoreEditor && <>
                  {scoreSheetJudges.length > 1 && <div className="juri-score-judge-tabs" role="tablist" aria-label="Pilih juri untuk koreksi nilai">
                    {scoreSheetJudges.map((judge) => {
                      const judgeId = judgeIdentity(judge.id, labelOf(judge));
                      const assignedFields = filterCriteriaForJudge(criteria, judge, judgeCategories, scoreEntries);
                      const filledCount = assignedFields.filter((criterion) => scoreEntries.some((entry) => (
                        entry.criterionId === criterion.id && scoreEntryMatchesJudge(entry, judge)
                      ))).length;
                      const taskCategories = [...new Set(assignedFields.map((criterion) => criterion.categoryName))];
                      return <button
                        type="button"
                        role="tab"
                        aria-selected={judgeId === judgeIdentity(activeJudge?.id, activeJudge ? labelOf(activeJudge) : "")}
                        className={judgeId === judgeIdentity(activeJudge?.id, activeJudge ? labelOf(activeJudge) : "") ? "is-active" : ""}
                        key={judgeId}
                        onClick={() => setSelectedScoreJudgeId(judgeId)}
                      ><strong>{labelOf(judge)}</strong><small>{taskCategories.join(", ") || "Skor tersimpan"} · {filledCount}/{assignedFields.length} terisi</small></button>;
                    })}
                  </div>}
                  {!canEditJudgeScores && <p className="score-tier-locked-notice" role="status">{activeTier?.scoresLocked
                    ? "Tingkat penilaian terkunci. Admin perlu membuka kunci sebelum mengubah nilai."
                    : "Form ini hanya dapat diedit dan disimpan oleh Admin. Nilai Juri tetap dapat dilihat."}</p>}
                  {tableCategories.length
                    ? <JuriScoreTable
                      categories={tableCategories}
                      scoreColumnCount={tableScoreColumnCount}
                      scoreColumnLabels={tableScoreColumnLabels}
                      values={tableValues}
                      reasons={tableReasons}
                      readOnly={!canEditJudgeScores}
                      showSubtotals
                      subtotalLabel={(tableCategory) => {
                        const sourceCategory = scoreCategories.find((category) => category.id === tableCategory.id);
                        const assignedJudges = scoreSheetJudges.filter((judge) => filterCriteriaForJudge(
                          sourceCategory?.criteria || [],
                          judge,
                          judgeCategories,
                          scoreEntries
                        ).length > 0);
                        return assignedJudges.length > 1
                          ? `Subtotal ${tableCategory.name} · ${labelOf(activeJudge)}`
                          : `Subtotal ${tableCategory.name}`;
                      }}
                      cardLayout={cardLayout}
                      onSelect={(field, option) => {
                        const key = scoreDraftKey(participant.registrationId, field.id, activeJudge);
                        updateScoreDrafts((current) => ({ ...current, [key]: String(option.value) }));
                        setScoreZeroReasons((current) => {
                          const next = { ...current };
                          delete next[key];
                          return next;
                        });
                      }}
                      onZero={(field) => setZeroReasonFieldId(field.id)}
                    />
                    : <p className="empty-inline">Juri ini belum memiliki kategori atau skor pada peserta ini.</p>}
                  {zeroReasonFieldId && activeJudge && <div className="juri-score-zero-reason-picker" role="group" aria-label="Pilih alasan nilai nol">
                    <strong>Alasan nilai 0 · {rawFields.find(({ criterion }) => criterion.id === zeroReasonFieldId)?.criterion.name || ""}</strong>
                    <div>{zeroScoreReasons.map((reason) => <button
                      type="button"
                      key={reason}
                      className={tableReasons[zeroReasonFieldId] === reason ? "is-active" : ""}
                      onClick={() => {
                        const key = scoreDraftKey(participant.registrationId, zeroReasonFieldId, activeJudge);
                        setScoreZeroReasons((current) => ({ ...current, [key]: reason }));
                        updateScoreDrafts((current) => ({ ...current, [key]: "0" }));
                        setZeroReasonFieldId("");
                      }}
                    >{reason}</button>)}</div>
                    <button className="button button-outline button-small" type="button" onClick={() => setZeroReasonFieldId("")}>Batal</button>
                  </div>}
                  <div className="admin-score-print-only">
                    {scoreCategories.map((category) => <section key={category.id}>
                      <h4>{category.name}</h4>
                      <table><thead><tr><th>NO</th><th>GERAKAN / KRITERIA</th>{category.judges.map((judge) => <th key={judgeIdentity(judge.id, labelOf(judge))}>{labelOf(judge)}</th>)}</tr></thead>
                        <tbody>{category.criteria.map((criterion, index) => <tr key={criterion.id}>
                          <td>{index + 1}</td><td>{criterion.name}</td>
                          {category.judges.map((judge) => <td key={judgeIdentity(judge.id, labelOf(judge))}>{drafts[scoreDraftKey(participant.registrationId, criterion.id, judge)] ?? "—"}</td>)}
                        </tr>)}
                          <tr><th colSpan={2}>SUBTOTAL {category.name.toLocaleUpperCase("id-ID")}</th>
                            <td colSpan={Math.max(1, category.judges.length)}>{scoreText(categoryDraftTotal(category, participant.registrationId, drafts))}</td></tr>
                        </tbody>
                      </table>
                    </section>)}
                  </div>
                </>}
                <div className="scoring-sheet-grid" style={isAdminScoreEditor ? { display: "none" } : undefined}>
                  {scoreCategories.map((category) => {
                        const categoryTotal = categoryDraftTotal(category, participant.registrationId, drafts);
                        return <Fragment key={category.id}><section className="scoring-sheet-section">
                          <h4>{category.name}</h4>
                          <div className="scoring-table-scroll">
                            <table className="scoring-sheet-table">
                              <colgroup>
                                <col style={{ width: "5%" }} />
                                <col style={{ width: "38%" }} />
                                {category.judges.map((judge) => <col key={judge.id} />)}
                                <col style={{ width: "10%" }} />
                              </colgroup>
                              <thead><tr><th>No</th><th>Gerakan / Kriteria</th>{category.judges.map((judge) => <th key={judge.id}>{labelOf(judge)}</th>)}<th>JML</th></tr></thead>
                          <tbody>
                            {(() => {
                              let rowNumber = 0;
                              return category.itemGroups.map((group) => {
                                const groupTotal = group.criteria.reduce((sum, criterion) => sum + category.judges.reduce((judgeSum, judge) => {
                                  return judgeSum + (Number(drafts[`${participant.registrationId}:${criterion.id}:${labelOf(judge)}`]) || 0) * criterion.weight;
                                }, 0), 0);
                                return <Fragment key={group.id}>
                                  <tr className="scoring-table-group"><th colSpan={category.judges.length + 3}>{group.name}</th></tr>
                                  {group.criteria.map((criterion) => {
                                    const index = rowNumber++;
                                    const itemTotal = category.judges.reduce((sum, judge) => sum + (Number(drafts[`${participant.registrationId}:${criterion.id}:${labelOf(judge)}`]) || 0), 0);
                                    return <tr key={criterion.id}>
                                      <td>{index + 1}</td>
                                      <td>{criterion.name}</td>
                                      {category.judges.map((judge) => {
                                        const judgeLabel = labelOf(judge);
                                        const key = `${participant.registrationId}:${criterion.id}:${judgeLabel}`;
                                        const categorySettings = config?.categories?.find((item) => item.id === criterion.categoryId);
                                        const minScore = Number.isFinite(Number(criterion.minScore)) ? Number(criterion.minScore) : 0;
                                        const maxScore = Number.isFinite(Number(criterion.maxScore)) ? Number(criterion.maxScore) : 100000;
                                        const scale = categorySettings?.scoreScales?.[criterion.name] || {
                                          minScore,
                                          columnCount: Math.max(1, Math.min(101, maxScore - minScore + 1)),
                                          increment: 1
                                        };
                                        const levels = expandScoreLevels(columnNames.scoreLevels);
                                        const scaleMinimum = Number.isFinite(Number(scale.minScore)) ? Number(scale.minScore) : minScore;
                                        const scaleIncrement = Number.isInteger(Number(scale.increment)) && Number(scale.increment) > 0
                                          ? Number(scale.increment) : 1;
                                        const scoreChoices = [
                                          { value: 0, level: null },
                                          ...Array.from({ length: Math.max(1, Math.min(101, Number(scale.columnCount) || 1)) }, (_, scoreIndex) => ({
                                            value: scaleMinimum + scoreIndex * scaleIncrement,
                                            level: levels[scoreIndex % levels.length]
                                          })).filter((choice) => choice.value > 0 && choice.value <= maxScore)
                                        ];
                                        const currentValue = drafts[key];
                                        const hasCurrentValue = currentValue !== "" && currentValue !== undefined;
                                        const selectedChoice = scoreChoices.findIndex((choice) => hasCurrentValue && Number(currentValue) === choice.value);
                                        return <td key={judge.id} className="scoring-score-choice-cell">
                                          <div className="scoring-score-choice-grid" role="radiogroup" aria-label={`${criterion.name}, juri ${judgeLabel}`}>
                                            {scoreChoices.map(({ value, level }, choiceIndex) => {
                                              const selected = hasCurrentValue && Number(currentValue) === value;
                                              return <button
                                                key={value}
                                                type="button"
                                                role="radio"
                                                aria-checked={selected}
                                                aria-label={`Nilai ${value} untuk ${criterion.name}, juri ${judgeLabel}`}
                                                tabIndex={selected ? 0 : selectedChoice < 0 && choiceIndex === 0 ? 0 : -1}
                                                data-score-input
                                                disabled={judgeScoresReadOnly || activeTier?.scoresLocked === true}
                                                className={`scoring-score-choice${selected ? " is-selected" : ""}${level ? "" : " is-zero"}`}
                                                style={{ "--score-choice-color": level?.color || "#e5e7eb" }}
                                                onClick={() => updateScoreDrafts((current) => ({ ...current, [key]: String(value) }))}
                                                onKeyDown={handleScoreChoiceNavigation}
                                              ><span className="scoring-score-choice-level">{level?.name || "NOL"}</span><span>{value}</span></button>;
                                            })}
                                          </div>
                                        </td>;
                                      })}
                                      <td className="scoring-table-total">{itemTotal}</td>
                                    </tr>;
                                  })}
                                  <tr className="scoring-table-group-total">
                                    <th colSpan={2}>TOTAL {group.name.toLocaleUpperCase("id-ID")}</th>
                                    {category.judges.map((judge) => <td key={judge.id}>{group.criteria.reduce((sum, criterion) => {
                                      return sum + (Number(drafts[`${participant.registrationId}:${criterion.id}:${labelOf(judge)}`]) || 0) * criterion.weight;
                                    }, 0)}</td>)}
                                    <td>{scoreText(groupTotal)}</td>
                                  </tr>
                                </Fragment>;
                              });
                            })()}
                            {!category.criteria.length && <tr><td colSpan={category.judges.length + 3} className="scoring-table-empty">Belum ada item penilaian.</td></tr>}
                            <tr className="scoring-table-summary">
                              <th colSpan={2}>TOTAL {category.name.toLocaleUpperCase("id-ID")}</th>
                              {category.judges.map((judge) => <td key={judge.id}>{category.criteria.reduce((sum, criterion) => {
                                return sum + (Number(drafts[`${participant.registrationId}:${criterion.id}:${labelOf(judge)}`]) || 0) * criterion.weight;
                                }, 0)}</td>)}
                              <td>{scoreText(categoryTotal)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </section>{category.id === dantonCategories.at(-1)?.id && <div className="scoring-table-scroll">
                      <table className="scoring-sheet-table scoring-danton-total-table">
                        <tbody><tr className="scoring-table-summary">
                          <th colSpan={category.judges.length + 2}>TOTAL DANTON PBB + DANTON VARIASI DAN FORMASI</th>
                          <td>{scoreText(dantonCategories.reduce((sum, item) => sum + categoryDraftTotal(item, participant.registrationId, drafts), 0))}</td>
                        </tr></tbody>
                      </table>
                    </div>}</Fragment>;
                  })}
                </div>
                {!isAdminScoreEditor && <div className="scoring-sheet-footer">
                  <section className="scoring-penalty-sheet">
                    <h4>PINALTI / INPUT MANUAL ADMIN</h4>
                    <div className="scoring-table-scroll">
                      <table className="scoring-sheet-table scoring-penalty-table">
                        <thead><tr><th>Jenis</th><th>QTY</th><th>JML MINUS</th></tr></thead>
                        <tbody>
                          {penalties.map((penalty) => {
                            const quantity = Number(penaltyDrafts[participant.registrationId]?.[penalty.id] || 0);
                            return <tr key={penalty.id}>
                              <td>{penalty.name}<small>{penalty.value} poin/kejadian</small></td>
                              <td><input type="number" min="0" step="1" value={penaltyDrafts[participant.registrationId]?.[penalty.id] ?? 0} onChange={(event) => {
                                setPenaltyDrafts((current) => ({
                                  ...current,
                                  [participant.registrationId]: {
                                    ...(current[participant.registrationId] || {}),
                                    [penalty.id]: event.target.value
                                  }
                                }));
                                setDeviceSaved(false);
                                setDirtyDraft(true);
                              }} aria-label={`Jumlah ${penalty.name}`} /></td>
                              <td className="scoring-table-total">{quantity * penalty.value}</td>
                            </tr>;
                          })}
                          {!penalties.length && <tr><td colSpan="3" className="scoring-table-empty">Belum ada jenis penalti.</td></tr>}
                          <tr className="scoring-table-summary"><th colSpan="2">TOTAL PENALTI</th><th>{Object.entries(penaltyDrafts[participant.registrationId] || {}).reduce((sum, [penaltyId, quantity]) => sum + (Number(quantity || 0) * (penalties.find((penalty) => penalty.id === penaltyId)?.value || 0)), 0)}</th></tr>
                        </tbody>
                      </table>
                    </div>
                  </section>
                  <div className="scoring-final-summary">
                    <label>Waktu tampil <small>Input manual Admin</small>
                      <input type="text" inputMode="numeric" placeholder="09:45" value={performanceTimeDrafts[participant.registrationId] || ""} onChange={(event) => {
                        const nextTime = formatTimeInput(event.target.value);
                        setError("");
                        setPerformanceTimeDrafts((current) => ({ ...current, [participant.registrationId]: nextTime }));
                        setDeviceSaved(false);
                        setDirtyDraft(true);
                      }} />
                    </label>
                    {performanceTimeWarning(performanceTimeDrafts[participant.registrationId], config?.settings?.maxPerformanceTime)
                      && <p className="performance-time-warning" role="status">{performanceTimeWarning(performanceTimeDrafts[participant.registrationId], config?.settings?.maxPerformanceTime)}</p>}
                    <p>Nilai akhir sementara <strong>{scoreText(totals[participant.registrationId] ?? 0)}</strong></p>
                  </div>
                </div>}
              </article>
            );
            })}
          </div>}
          </>}
      </>}
    </section>}

    {isAdminScoreEditor && eventDetailOpen && scoreEditorStage === "penalties" && <section className="dashboard-panel scoring-panel admin-penalty-editor hud-card">
      <div className="panel-heading">
        <div><span className="eyebrow">{judgeScoresReadOnly ? "INPUT WAKTU & PENALTI" : "INPUT MANUAL ADMIN"} · {activeTier?.name || "TINGKATAN"}</span><h3>{scoring?.event.name || selectedEvent?.name || "Waktu tampil & penalti"}</h3></div>
        <button className="button button-outline button-small" type="button" onClick={() => setScoreEditorStage("roster")}><ArrowLeft size={14} /> Kembali ke daftar peserta</button>
      </div>
      {activeTier?.scoresLocked === true && <p className="score-tier-locked-notice" role="status">
        Nilai Juri tingkat ini terkunci final. Waktu tampil dan penalti tetap dapat diperbarui.
      </p>}
      {!scoring || scoring.activeTier?.id !== tierId ? <p className="empty-inline">Memuat data peserta...</p>
        : !participants.some((participant) => participant.registrationId === selectedParticipantId)
          ? <p className="empty-inline" role="status">Data peserta untuk tingkatan ini tidak tersedia. Kembali ke daftar peserta lalu pilih ulang.</p>
        : participants.filter((participant) => participant.registrationId === selectedParticipantId).map((participant) => {
          const currentPenalties = penaltyDrafts[participant.registrationId] || {};
          const penaltyTotal = penalties.reduce((sum, penalty) => sum + (Number(currentPenalties[penalty.id] || 0) * penalty.value), 0);
          return <div key={participant.registrationId} className="admin-penalty-sheet" id="admin-penalty-sheet">
            <div className="admin-penalty-participant">
              <span>Event: <strong>{scoring.event.name}</strong></span>
              <span>Tingkatan: <strong>{activeTier?.name || "—"}</strong></span>
              <span>Nomor tampil: <strong>{participant.number ?? "—"}</strong></span>
              <span>Asal sekolah / tim: <strong>{participant.teamName || "—"}</strong></span>
              <span>Nama peserta: <strong>{participant.participantName}</strong></span>
            </div>
            <label className="admin-performance-time">Waktu tampil (MM:SS)
              <input type="text" inputMode="numeric" placeholder="09:45" value={performanceTimeDrafts[participant.registrationId] || ""} onChange={(event) => {
                const nextTime = formatTimeInput(event.target.value);
                setError("");
                setPerformanceTimeDrafts((current) => ({ ...current, [participant.registrationId]: nextTime }));
                setDeviceSaved(false);
                setDirtyDraft(true);
              }} />
            </label>
            {performanceTimeWarning(performanceTimeDrafts[participant.registrationId], config?.settings?.maxPerformanceTime)
              && <p className="performance-time-warning" role="status">{performanceTimeWarning(performanceTimeDrafts[participant.registrationId], config?.settings?.maxPerformanceTime)}</p>}
            <div className="scoring-table-scroll">
              <table className="scoring-sheet-table scoring-penalty-table">
                <thead><tr><th>Jenis penalti</th><th>Jumlah kejadian</th><th>Pengurangan nilai</th></tr></thead>
                <tbody>
                  {penalties.map((penalty) => {
                    const quantity = Number(currentPenalties[penalty.id] || 0);
                    return <tr key={penalty.id}>
                      <td>{penalty.name}<small>{penalty.value} poin per kejadian</small></td>
                      <td><input type="number" min="0" step="1" value={currentPenalties[penalty.id] ?? 0} aria-label={`Jumlah ${penalty.name}`} onChange={(event) => {
                        setPenaltyDrafts((current) => ({
                          ...current,
                          [participant.registrationId]: {
                            ...(current[participant.registrationId] || {}),
                            [penalty.id]: event.target.value
                          }
                        }));
                        setDeviceSaved(false);
                        setDirtyDraft(true);
                      }} /></td>
                      <td>{quantity * penalty.value}</td>
                    </tr>;
                  })}
                  {!penalties.length && <tr><td colSpan="3" className="scoring-table-empty">Belum ada jenis penalti pada konfigurasi event.</td></tr>}
                  <tr className="scoring-table-summary"><th colSpan="2">TOTAL PENGURANGAN NILAI</th><th>{penaltyTotal}</th></tr>
                </tbody>
              </table>
            </div>
            <div className="admin-score-editor-toolbar">
              <button className="button button-outline button-small" type="button" onClick={() => {
                setPerformanceTimeDrafts((current) => ({ ...current, [participant.registrationId]: "" }));
                setPenaltyDrafts((current) => ({ ...current, [participant.registrationId]: Object.fromEntries(penalties.map((penalty) => [penalty.id, 0])) }));
                setDeviceSaved(false);
                setDirtyDraft(true);
              }}><Eraser size={14} /> Kosongkan form</button>
              <button className="button button-outline button-small" type="button" onClick={() => printScoringSheet("#admin-penalty-sheet", "Lembar Waktu Tampil & Penalti", "Input manual admin")}>
                <Printer size={14} /> Cetak / PDF
              </button>
              <button className="button button-primary button-small" type="button" disabled={busy} onClick={() => uploadScores({ requireDeviceDraft: false })}>
                <Download size={14} /> Simpan editan
              </button>
            </div>
          </div>;
        })}
    </section>}

    {(isAdminScoreEditor ? ["master", "judge-master"].includes(scoreEditorStage) : (isResultTab || isRankedResultView)) && eventDetailOpen && (!isRankedResultView || leaderboardStage === "table") && <section className={`dashboard-panel scoring-panel hud-card${isRankedResultView ? " leaderboard-print-sheet" : ""}`}>
      <div className="panel-heading leaderboard-screen-heading"><div><span className="eyebrow">{isAdminScoreEditor ? scoreEditorStage === "judge-master" ? "MASTER DATA PER JURI" : "MASTER DATA KESELURUHAN" : isRankedResultView ? selectedLeaderboardType?.name || resultTabLabel : resultTabLabel}</span><h3>{scoring?.event.name || selectedEvent?.name || resultTabLabel}</h3></div><div className="scoring-result-actions">
        {isRankedResultView ? <button className="button button-outline button-small" type="button" onClick={() => setLeaderboardStage("types")}><ArrowLeft size={14} /> Kembali ke jenis nilai</button> : <>
          {isAdminScoreEditor ? <>
            <button className="button button-outline button-small" type="button" onClick={() => setScoreEditorStage("tiers")}><ArrowLeft size={14} /> Kembali ke tingkatan</button>
            <button className="button button-outline button-small" type="button" onClick={() => printScoringSheet("#admin-master-table", scoreEditorStage === "judge-master" ? "Master Data Per Juri" : "Master Data Keseluruhan", scoreEditorStage === "judge-master" ? `Master data juri ${labelOf(judges.find((judge) => judge.id === selectedJudgeId) || {})}` : "Master data keseluruhan")}><Printer size={15} /> Cetak / PDF</button>
          </> : <>
            <ActionButton variant="accent" size="md" type="button" onClick={() => exportResults(tab === "master" ? scoring?.masterParticipants || participants : (scoring?.rankings || []).find((item) => item.id === tab)?.participants || [])}><Download size={15} /> Unduh CSV</ActionButton><a className="button button-outline button-small" href="/?view=account" target="_blank" rel="noreferrer"><ExternalLink size={15} /> Akun peserta</a><button className="button button-outline button-small" type="button" onClick={() => setEventDetailOpen(false)}>Kembali ke daftar event</button>
          </>}
        </>}
      </div></div>
      {!isRankedResultView && !isAdminScoreEditor && <div className="scoring-tier-picker" role="tablist" aria-label="Pilih tingkatan hasil">
        {(scoring?.tiers || []).map((tier) => <button className={tier.id === tierId ? "is-active" : ""} key={tier.id} type="button" role="tab" aria-selected={tier.id === tierId} onClick={() => setTierId(tier.id)}>{tier.name}{tier.system === "GRAND_FINAL" ? " · Grand Final" : ""}</button>)}
      </div>}
      {!scoring || scoring.activeTier?.id !== tierId ? <p className="empty-inline">Memuat hasil penilaian...</p> : !participants.length && !(isAnnouncementView && (manualPlacementsForType.length || (tab === "all" && manualRankingPlacements.length))) ? <p className="empty-inline">Belum ada data peserta untuk ditampilkan.</p> : (() => {
          const resultParticipants = tab === "master"
            ? scoring.masterParticipants || participants
            : ((scoring.rankings || []).find((item) => item.id === tab)?.participants || []).map(attachResultParticipant);
          const group = (scoring.rankings || []).find((item) => item.id === tab);
          const shownCategories = isAdminScoreEditor && scoreEditorStage === "judge-master"
            ? resultCategories.map((category) => ({
              ...category,
              judges: category.judges.filter((judge) => judge.id === selectedJudgeId),
              sourceCategories: category.sourceCategories?.map((sourceCategory) => ({
                ...sourceCategory,
                judges: sourceCategory.judges.filter((judge) => judge.id === selectedJudgeId)
              }))
            }))
            : resultCategories;
          const categoryJudges = (category) => judges.filter((judge) => (judge.categoryIds || []).includes(category.id));
          const categoryValueForJudge = (participant, category, judge) => {
            const sourceCategoryIds = new Set((category.sourceCategories || [category]).map((item) => item.id));
            return participant.scores
            .filter((criterion) => sourceCategoryIds.has(criterion.categoryId))
            .reduce((sum, criterion) => sum + (criterion.judgeScores.find((score) => score.label === labelOf(judge))?.value || 0) * criterion.weight, 0);
          };
          const categoryTotalFor = (participant, category) => {
            const sourceCategoryIds = new Set((category.sourceCategories || [category]).map((item) => item.id));
            if (isAdminScoreEditor && scoreEditorStage === "judge-master") {
              const selectedJudge = judges.find((judge) => judge.id === selectedJudgeId);
              const selectedLabel = selectedJudge ? labelOf(selectedJudge) : "";
              return participant.scores.filter((criterion) => sourceCategoryIds.has(criterion.categoryId))
                .reduce((sum, criterion) => sum + (criterion.judgeScores.find((score) => score.label === selectedLabel)?.value || 0) * criterion.weight, 0);
            }
            return participant.categoryTotals.filter((item) => sourceCategoryIds.has(item.id)).reduce((sum, item) => sum + item.total, 0);
          };
          if (isAnnouncementView) {
            const rankingAwards = config?.settings?.rankingAwards?.categories || [];
            const showPerformanceDetails = announcementTableColumnCount(tab, 0) > 6;
            const orderedResultParticipants = sortParticipantsByConfiguredRank(resultParticipants);
            const getManualResult = (placement) => manualRankingDraft.find((result) => result.placementId === placement.id) || {};
            if (tab === "all") {
              const isManualPlacement = (placement) => placement.scoreType === "manual" || placement.rankOrder === "manual";
              const allManualPlacements = rankingAwardCards.flatMap((card) => card.placements.filter(isManualPlacement));
              const announcementTables = rankingAwardCards.map((card) => {
                const placements = [...card.placements].sort((a, b) => {
                  const rankA = Number(a.rankOrder === "manual" ? getManualResult(a).displayNumber : a.rankOrder);
                  const rankB = Number(b.rankOrder === "manual" ? getManualResult(b).displayNumber : b.rankOrder);
                  return (Number.isFinite(rankA) ? rankA : Number.MAX_SAFE_INTEGER)
                    - (Number.isFinite(rankB) ? rankB : Number.MAX_SAFE_INTEGER);
                });
                const tableCategories = [...new Map(placements.flatMap((placement) => {
                  const typeId = rankingIdForType(placement.scoreType, scoring?.rankings || []);
                  const ranking = (scoring.rankings || []).find((item) => item.id === typeId);
                  if (typeId === "overall") return scoreCategories;
                  if (Array.isArray(ranking?.categoryIds)) {
                    return mergeDantonCategories(scoreCategories.filter((category) => ranking.categoryIds.includes(category.id)));
                  }
                  return mergeDantonCategories(scoreCategories.filter((category) => rankingGroupOfCategory(category) === typeId));
                }).map((category) => [category.id, category])).values()];
                const includesOverall = placements.some((placement) => rankingIdForType(placement.scoreType, scoring?.rankings || []) === "overall");
                const rows = placements.map((placement, index) => {
                  if (isManualPlacement(placement)) return { placement, index, participant: null, manual: getManualResult(placement) };
                  const rankingId = rankingIdForType(placement.scoreType, scoring?.rankings || []);
                  const ranking = (scoring.rankings || []).find((item) => item.id === rankingId);
                  const rankedParticipant = ranking?.participants?.find((item) => item.rank === Number(placement.rankOrder));
                  const participant = rankedParticipant ? attachResultParticipant(rankedParticipant) : null;
                  return { placement, index, participant, manual: null };
                });
                return { ...card, placements, categories: tableCategories, includesOverall, rows };
              });
              return <>
                <div className="announcement-result-scroll announcement-all-tables">
                  {announcementTables.map((table) => <section className="announcement-all-table-section" key={table.id}>
                    <div className="scoring-table-scroll">
                      <div className="scoring-result-table-head"><span>{table.categoryName}</span><span>{activeTier?.name || "Tingkatan"}</span></div>
                      <table className="scoring-master-table scoring-result-grid announcement-result-table">
                        <colgroup>
                          <col className="announcement-col-no" />
                          <col className="announcement-col-display-number" />
                          <col className="announcement-col-team" />
                          {table.categories.map((category) => <col className="announcement-col-score" key={category.id} />)}
                          {table.includesOverall && <><col className="announcement-col-time" /><col className="announcement-col-penalty" /></>}
                          <col className="announcement-col-total" />
                          <col className="announcement-col-award" />
                        </colgroup>
                        <thead>
                          <tr className="leaderboard-print-heading"><th colSpan={announcementTableColumnCount(table.includesOverall ? "overall" : table.tabId, table.categories.length)}>
                            <div className="leaderboard-print-brand"><img src="/branding/rekap-baris-symbol.png" alt="Logo Rekap Baris" decoding="async" /><div>
                              <strong>{scoring?.event.name || "Pengumuman Event"}</strong>
                              <span>Tingkatan: {activeTier?.name || "—"}</span>
                            </div></div>
                          </th></tr>
                          <tr>
                            <th className="announcement-no-heading">No.</th><th className="announcement-display-number-heading">No. Tampil</th><th>NAMA SEKOLAH/TIM</th>
                            {table.categories.map((category) => <th key={category.id}>{category.name}</th>)}
                            {table.includesOverall && <><th>Waktu tampil</th><th>Pinalti</th></>}
                            <th>Total</th><th className="championship-number-heading">NOMOR<br />KEJUARAAN</th>
                          </tr>
                        </thead>
                        <tbody>{table.rows.map(({ placement, index, participant, manual }) => {
                          const editable = isManualPlacement(placement);
                          return <tr key={placement.id} className={editable && manualAnnouncementEditing ? "announcement-editing-row" : ""}>
                            <td className="announcement-no-cell">{index + 1}</td>
                            <td className="announcement-display-number-cell">{editable && manualAnnouncementEditing
                              ? <input aria-label={`Nomor tampil untuk ${placement.placementName}`} value={manual.displayNumber || ""}
                                onChange={(event) => updateManualRankingField(placement.id, "displayNumber", event.target.value)} />
                              : manual?.displayNumber || participant?.number || "—"}</td>
                            <td>{editable && manualAnnouncementEditing
                              ? <input aria-label={`Nama sekolah/tim untuk ${placement.placementName}`} value={manual.schoolName || ""}
                                onChange={(event) => updateManualRankingField(placement.id, "schoolName", event.target.value)} />
                              : manual?.schoolName || formatSchoolTeamName(participant || {}) || "—"}</td>
                            {table.categories.map((category) => <td key={category.id}>{participant ? scoreText(categoryTotalFor(participant, category)) : "—"}</td>)}
                            {table.includesOverall && <><td>{participant?.performanceTime || "—"}</td><td>{participant ? scoreText(participant.penaltyTotal ?? 0) : "—"}</td></>}
                            <td>{editable && manualAnnouncementEditing
                              ? <input aria-label={`Total nilai untuk ${placement.placementName}`} inputMode="decimal" value={manual.totalScore || ""}
                                onChange={(event) => updateManualRankingField(placement.id, "totalScore", event.target.value)} />
                              : manual?.totalScore || scoreText(participant?.rankingTotal ?? participant?.total)}</td>
                            <td>{placement.placementName}</td>
                          </tr>;
                        })}</tbody>
                      </table>
                    </div>
                    {table.placements.some(isManualPlacement) && <button className="button button-outline button-small announcement-edit-button" type="button" onClick={() => setManualAnnouncementEditing((current) => !current)}>
                      <Pencil size={14} /> {manualAnnouncementEditing ? "Selesai mengedit" : "Edit tabel"}
                    </button>}
                  </section>)}
                  <div className="announcement-signatures">
                    {judges.map((judge) => <div key={judge.id || judge.label || judge.name}>
                      <strong>Dewan Juri</strong><span>{labelOf(judge)}</span><i aria-hidden="true" /><small>Tanda tangan</small>
                    </div>)}
                  </div>
                </div>
                {allManualPlacements.length > 0 && <div className="leaderboard-print-actions">
                  <button className="button button-primary" type="button" disabled={busy} onClick={() => saveManualAnnouncementResults(allManualPlacements)}>
                    <Download size={16} /> Simpan hasil manual
                  </button>
                </div>}
              </>;
            }
            const orderedManualPlacements = [...manualPlacementsForType].sort((a, b) => {
              const aResult = getManualResult(a);
              const bResult = getManualResult(b);
              const aRank = Number(a.rankOrder === "manual" ? aResult.displayNumber : a.rankOrder);
              const bRank = Number(b.rankOrder === "manual" ? bResult.displayNumber : b.rankOrder);
              return (Number.isFinite(aRank) ? aRank : Number.MAX_SAFE_INTEGER)
                - (Number.isFinite(bRank) ? bRank : Number.MAX_SAFE_INTEGER);
            });
            return <>
              <div className="scoring-table-scroll announcement-result-scroll">
                <div className="scoring-result-table-head"><span>PENGUMUMAN · {selectedLeaderboardType?.name || "Hasil"}</span><span>{group?.comparisonLabel ? `Pembanding: ${group.comparisonLabel}` : "Nilai terbesar ke terkecil"}</span></div>
                {orderedManualPlacements.length > 0 && <button className="button button-outline button-small announcement-edit-button" type="button" onClick={() => setManualAnnouncementEditing((current) => !current)}>
                  <Pencil size={14} /> {manualAnnouncementEditing ? "Selesai mengedit" : "Edit tabel"}
                </button>}
                <table className="scoring-master-table scoring-result-grid announcement-result-table">
                  <colgroup>
                    <col className="announcement-col-no" />
                    <col className="announcement-col-display-number" />
                    <col className="announcement-col-team" />
                    {resultCategories.map((category) => <col className="announcement-col-score" key={category.id} />)}
                    {showPerformanceDetails && <><col className="announcement-col-time" /><col className="announcement-col-penalty" /></>}
                    <col className="announcement-col-total" />
                    <col className="announcement-col-award" />
                  </colgroup>
                  <thead>
                    <tr className="leaderboard-print-heading">
                      <th colSpan={announcementTableColumnCount(tab, resultCategories.length)}>
                        <div className="leaderboard-print-brand">
                          <img src="/branding/rekap-baris-symbol.png" alt="Logo Rekap Baris" decoding="async" />
                          <div>
                            <strong>{scoring?.event.name || selectedEvent?.name || "Pengumuman Event"}</strong>
                            <span>Tingkatan: {activeTier?.name || "—"}</span>
                            <span>Jenis penilaian: {selectedLeaderboardType?.name || "—"}</span>
                          </div>
                        </div>
                      </th>
                    </tr>
                    <tr>
                      <th className="announcement-no-heading">No.</th><th className="announcement-display-number-heading">No. Tampil</th><th>NAMA SEKOLAH/TIM</th>
                      {resultCategories.map((category) => <th key={category.id}>{category.name}</th>)}
                      {showPerformanceDetails && <><th>Waktu tampil</th><th>Pinalti</th></>}
                      <th>Total</th><th className="championship-number-heading">NOMOR<br />KEJUARAAN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderedResultParticipants.map((participant, index) => <tr key={participant.registrationId}>
                      <td className="announcement-no-cell">{index + 1}</td>
                      <td className="announcement-display-number-cell">{participant.number || index + 1}</td>
                      <td>{formatSchoolTeamName(participant) || "—"}</td>
                      {resultCategories.map((category) => <td key={category.id}>{scoreText(categoryTotalFor(participant, category))}</td>)}
                      {showPerformanceDetails && <><td>{participant.performanceTime || "—"}</td><td>{scoreText(participant.penaltyTotal ?? 0)}</td></>}
                      <td>{scoreText(participant.rankingTotal)}</td>
                      <td>{placementNameForRank(rankingAwards, tab, participant.rank, scoring?.rankings || [])}</td>
                    </tr>)}
                    {orderedManualPlacements.map((placement, index) => {
                      const result = getManualResult(placement);
                      return <tr key={`manual-${placement.id}`}>
                        <td className="announcement-no-cell">{resultParticipants.length + index + 1}</td>
                        <td className="announcement-display-number-cell">{manualAnnouncementEditing
                          ? <input aria-label={`Nomor tampil untuk ${placement.name}`} value={result.displayNumber || ""}
                            onChange={(event) => updateManualRankingField(placement.id, "displayNumber", event.target.value)} />
                          : result.displayNumber || "—"}</td>
                        <td>{manualAnnouncementEditing
                          ? <input aria-label={`Nama sekolah/tim untuk ${placement.name}`} value={result.schoolName || ""}
                            onChange={(event) => updateManualRankingField(placement.id, "schoolName", event.target.value)} />
                          : result.schoolName || "—"}</td>
                        {resultCategories.map((category) => <td key={category.id}>—</td>)}
                        {showPerformanceDetails && <><td>—</td><td>—</td></>}
                        <td>{manualAnnouncementEditing
                          ? <input aria-label={`Total nilai untuk ${placement.name}`} inputMode="decimal" value={result.totalScore || ""}
                            onChange={(event) => updateManualRankingField(placement.id, "totalScore", event.target.value)} />
                          : result.totalScore || "—"}</td>
                        <td>{placement.name || "—"}</td>
                      </tr>;
                    })}
                    {!orderedResultParticipants.length && !orderedManualPlacements.length && <tr><td colSpan={announcementTableColumnCount(tab, resultCategories.length)}>Belum ada hasil untuk ditampilkan.</td></tr>}
                  </tbody>
                </table>
                <div className="announcement-signatures">
                  {judges.map((judge) => <div key={judge.id || judge.label || judge.name}>
                    <strong>Dewan Juri</strong>
                    <span>{labelOf(judge)}</span>
                    <i aria-hidden="true" />
                    <small>Tanda tangan</small>
                  </div>)}
                </div>
              </div>
              {orderedManualPlacements.length > 0 && <div className="leaderboard-print-actions">
                <button className="button button-primary" type="button" disabled={busy} onClick={saveManualAnnouncementResults}>
                  <Download size={16} /> Simpan hasil manual
                </button>
              </div>}
            </>;
          }
          if (isAdminLeaderboard) {
            return <div className="scoring-table-scroll rounded-none border border-slate-200/80 dark:border-white/10 [&_.scoring-master-table_th]:px-4 [&_.scoring-master-table_th]:py-3 [&_.scoring-master-table_td]:px-4 [&_.scoring-master-table_td]:py-3">
              <div className="scoring-result-table-head"><span>PERINGKAT {selectedLeaderboardType?.name || resultTabLabel}</span><span>{group?.comparisonLabel ? `Pembanding: ${group.comparisonLabel}` : "Nilai terbesar ke terkecil"}</span></div>
              <LeaderboardCards items={resultParticipants.map((participant) => ({
                id: participant.registrationId,
                rank: participant.rank,
                number: participant.number,
                logoUrl: participant.hasTeamLogo ? `/api/events/${encodeURIComponent(scoring?.event?.id || selectedEvent?.id || eventId)}/participants/${encodeURIComponent(participant.registrationId)}/logo` : "",
                tierName: activeTier?.name,
                schoolName: participant.schoolName || participant.institution,
                teamName: participant.teamName,
                institution: participant.institution,
                score: participant.rankingTotal
              }))} />
              <table className="scoring-master-table scoring-result-grid leaderboard-result-table leaderboard-export-table">
                <thead>
                  <tr className="leaderboard-print-heading">
                    <th colSpan={resultCategories.length + 7}>
                      <div className="leaderboard-print-brand">
                        <img src="/branding/rekap-baris-symbol.png" alt="Logo Rekap Baris" decoding="async" />
                        <div><strong>{scoring?.event.name || selectedEvent?.name || "Leaderboard Event"}</strong>
                          <span>Tingkatan: {activeTier?.name || "—"}</span>
                          <span>Jenis penilaian: {selectedLeaderboardType?.name || "—"}</span>
                        </div>
                      </div>
                    </th>
                  </tr>
                  <tr>
                    <th>No.</th><th>Rank</th><th>No. tampil</th><th>NAMA SEKOLAH/TIM</th>
                    {resultCategories.map((category) => <th key={category.id}>{category.name}</th>)}
                    <th>Waktu tampil</th><th>Pinalti</th><th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {resultParticipants.map((participant, index) => <tr key={participant.registrationId}>
                    <td className="font-mono tabular-nums">{index + 1}</td><td className="font-mono tabular-nums">{participant.rank ?? "—"}</td><td className="font-mono tabular-nums">{participant.number || index + 1}</td>
                    <td>{formatSchoolTeamName(participant) || "—"}</td>
                    {resultCategories.map((category) => <td className="font-mono tabular-nums" key={category.id}>{scoreText(categoryTotalFor(participant, category))}</td>)}
                    <td className="font-mono tabular-nums">{participant.performanceTime || "—"}</td><td className="font-mono tabular-nums">{scoreText(participant.penaltyTotal ?? 0)}</td>
                    <td className="font-mono tabular-nums">{scoreText(participant.rankingTotal)}</td>
                  </tr>)}
                  {!resultParticipants.length && <tr><td colSpan={resultCategories.length + 8}>Belum ada hasil untuk ditampilkan.</td></tr>}
                </tbody>
              </table>
            </div>;
          }
          return <div className="scoring-table-scroll">
            {tab !== "master" && <div className="scoring-result-table-head"><span>PERINGKAT {isAdminLeaderboard ? selectedLeaderboardType?.name || resultTabLabel : resultTabLabel}</span><span>{group?.comparisonLabel ? `Pembanding: ${group.comparisonLabel}` : "Nilai terbesar ke terkecil"}</span></div>}
            <table className={`scoring-master-table scoring-result-grid${isAdminScoreEditor ? " admin-master-table" : ""}`} id={isAdminScoreEditor ? "admin-master-table" : undefined}>
              <thead>
                {isAdminLeaderboard && <tr className="leaderboard-print-heading">
                  <th colSpan={(tab !== "master" ? 1 : 0) + 2
                    + shownCategories.reduce((count, category) => count + (category.sourceCategories ? category.judges : categoryJudges(category)).length + 1, 0)
                    + (tab !== "master" ? 1 : 0) + 2}>
                    <div className="leaderboard-print-brand">
                      <img src="/branding/rekap-baris-symbol.png" alt="Logo Rekap Baris" decoding="async" />
                      <div><strong>{scoring?.event.name || selectedEvent?.name || "Leaderboard Event"}</strong>
                        <span>Tingkatan: {activeTier?.name || scoring?.tiers?.find((tier) => tier.id === tierId)?.name || "—"}</span>
                        <span>Jenis penilaian: {selectedLeaderboardType?.name || resultTabLabel || "—"}</span>
                      </div>
                    </div>
                  </th>
                </tr>}
                <tr>
                  <th className="score-sticky-number" rowSpan="2">{columnNames.number || "No."}</th>
                  {tab !== "master" && <th className="sticky left-[58px] z-[5] bg-white dark:bg-zinc-900" rowSpan="2">{columnNames.rank || "Peringkat"}</th>}
                  <th className={`score-sticky-name ${tab !== "master" ? "!left-[116px]" : ""}`} rowSpan="2">NAMA SEKOLAH/TIM</th>
                  {shownCategories.map((category) => <th key={category.id} colSpan={(category.sourceCategories ? category.judges : categoryJudges(category)).length + 1}>{category.name}</th>)}
                  {tab !== "master" && <th rowSpan="2">{columnNames.comparison || group?.comparisonLabel || "Pembanding"}</th>}
                  <th rowSpan="2">{tab === "master" ? columnNames.total || "Nilai akhir" : columnNames.total || "Total"}</th>
                  <th rowSpan="2">{columnNames.performanceTime || "Waktu tampil"}</th>
                </tr>
                <tr>{shownCategories.flatMap((category) => [...(category.sourceCategories ? category.judges : categoryJudges(category)).map((judge) => <th key={`${category.id}-${judge.id}`}>{labelOf(judge)}</th>), <th key={`${category.id}-total`}>Total</th>])}</tr>
              </thead>
              <tbody>{resultParticipants.map((participant, index) => <tr key={participant.registrationId}>
                <td className="score-sticky-number font-mono tabular-nums">{index + 1}</td>
                {tab !== "master" && <td className="sticky left-[58px] z-[4] bg-white font-mono tabular-nums dark:bg-zinc-900">{participant.rank ?? "—"}</td>}
                <td className={`score-sticky-name ${tab !== "master" ? "!left-[116px]" : ""}`}>{formatSchoolTeamName(participant) || "—"}</td>
                {shownCategories.flatMap((category) => [...(category.sourceCategories ? category.judges : categoryJudges(category)).map((judge) => <td className="font-mono tabular-nums" key={`${category.id}-${judge.id}`}>{scoreText(categoryValueForJudge(participant, category, judge))}</td>), <td className="font-mono tabular-nums" key={`${category.id}-total`}>{scoreText(categoryTotalFor(participant, category))}</td>])}
                {tab !== "master" && <td className="font-mono tabular-nums">{comparisonText(participant.comparisonValue, group)}</td>}
                <td className="font-mono tabular-nums">{scoreText(tab === "master" ? participant.total : participant.rankingTotal)}</td>
                <td className="font-mono tabular-nums">{participant.performanceTime || "—"}</td>
              </tr>)}</tbody>
            </table>
          </div>;
        })()}
      {isRankedResultView && <div className="leaderboard-print-actions">
        <ActionButton variant="accent" size="md" type="button" onClick={printLeaderboard}><Download size={16} /> Ekspor sebagai PDF</ActionButton>
      </div>}
    </section>}
  </div>;
}
