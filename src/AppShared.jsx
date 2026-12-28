import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { io } from "socket.io-client";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, CalendarDays, Check, ClipboardList, Copy,
  ChevronDown, ChevronLeft, ChevronRight, Clock3, CreditCard, Download, Heart, House,
  Instagram, LayoutDashboard, LogIn, MapPin, Search,
  ExternalLink, LoaderCircle, LogOut, Medal, Megaphone, Mic, Pencil, Plus, ScanLine, ShieldCheck, Shirt, ShoppingBag, SlidersHorizontal, Sparkles, Ticket, TicketCheck, Trash2, Trophy, Upload, UserRound, Users, Vote,
  X
} from "lucide-react";
import HeroSection from "./components/HeroSection.jsx";
import HomeServicesSection from "./components/HomeServicesSection.jsx";
import HomeContactSection from "./components/HomeContactSection.jsx";
import PublicRegistrationFlow from "./components/PublicRegistrationFlow.jsx";
import LoadingScreen from "./components/LoadingScreen.jsx";
import WhatsAppFloat from "./components/WhatsAppFloat.jsx";
import SectionErrorBoundary from "./components/SectionErrorBoundary.jsx";
import JuriScoringForm from "./components/JuriScoringForm.jsx";
import HudRadialGauge from "./components/HudRadialGauge.jsx";
import ThemeSwitcher from "../components/ThemeSwitcher";
import ReadOnlyJudgeAssessment from "./components/ReadOnlyJudgeAssessment.jsx";
import ScoringPhaseSelector from "./components/ScoringPhaseSelector.jsx";
import ParticipantRosterEditor from "./components/ParticipantRosterEditor.jsx";
import { parseParticipantHistoryRoute, participantHistoryUrl } from "./utils/participant-history-route.js";
import { filterCriteriaForJudge } from "./utils/scoring-assignment.js";
import { dedupeParticipantRankings } from "./utils/participant-rankings.js";
import { formatSchoolTeamName } from "./utils/ranking-awards.js";
import { formatDateDdMmYyyy, formatEventCompetitionDates, isValidDateDdMmYyyy, mergeEventTierDetails } from "./utils/eventDates.js";
import { compressImageFile } from "./utils/compress-image.js";
import ProfileSettingsModal from "./components/ProfileSettingsModal.jsx";
import EventDirectoryCard from "./components/EventDirectoryCard.jsx";
import EventRowCard from "./components/EventRowCard.jsx";
import IconButton from "./components/IconButton.jsx";
import DateInput from "./components/DateInput.jsx";
import { formatTimeInput } from "./components/TimeInput.jsx";
import {
  getAdminDefaultSelection,
  getAdminMenus,
  getAdminMobileMenus,
  resolveAdminSection,
  ADMIN_MOBILE_PRIMARY_IDS,
  ADMIN_MOBILE_SECONDARY_IDS,
} from "./config/adminMenu.js";
import {
  getOrganizerDefaultSelection,
  getOrganizerMenuSelection,
  ORGANIZER_MENU_ITEMS,
  ORGANIZER_MOBILE_PRIMARY_IDS,
  ORGANIZER_MOBILE_SECONDARY_IDS,
} from "./config/organizerMenu.js";
import { startVisiblePolling } from "./utils/visible-polling.js";

const QRScanner = lazy(() => import("./components/QRScanner.jsx"));
const GoogleAuthModal = lazy(() => import("./components/AuthModal.jsx"));
const UserManagementDashboard = lazy(() => import("./components/UserManagementDashboard.jsx"));
const EventManagementSection = lazy(() => import("./components/EventManagementSection.jsx"));
const EventStaffManagement = lazy(() => import("./components/EventStaffManagement.jsx"));
const RegistrationManagement = lazy(() => import("./components/RegistrationManagement.jsx"));
const EventSummaryDashboard = lazy(() => import("./components/EventSummaryDashboard.jsx"));
const ScoringConfigSection = lazy(() => import("./components/ScoringConfigSection.jsx"));
const VotingConfigCard = lazy(() => import("./components/VotingConfigCard.jsx"));
const TicketingConfigCard = lazy(() => import("./components/TicketingConfigCard.jsx"));
const ManualPaymentVerificationCard = lazy(() => import("./components/ManualPaymentVerificationCard.jsx"));
const MerchandiseAdminSection = lazy(() => import("./components/MerchandiseAdminSection.jsx"));
const CatalogManagementSection = lazy(() => import("./components/CatalogManagementSection.jsx"));
const ScoringModule = lazy(() => import("./components/ScoringModule.jsx"));
const ResultsPage = lazy(() => import("./components/ResultsPage.jsx"));
const ParticipantConfigurationSection = lazy(() => import("./components/ParticipantConfigurationSection.jsx"));
const ParticipantAttendanceSection = lazy(() => import("./components/ParticipantAttendanceSection.jsx"));
const EVotingPage = lazy(() => import("./views/EVotingPage.jsx"));
const TicketingPage = lazy(() => import("./views/TicketingPage.jsx"));
const TermsPage = lazy(() => import("./views/TermsPage.jsx"));
const PrivacyPage = lazy(() => import("./views/PrivacyPage.jsx"));
const RefundPolicyPage = lazy(() => import("./views/RefundPolicyPage.jsx"));

const navigation = [
  { id: "home", tab: "home", label: "Beranda", mobileLabel: "Beranda", icon: House },
  { id: "event", tab: "events", label: "Event", mobileLabel: "Event", icon: CalendarDays },
  { id: "result", tab: "results", label: "Result", mobileLabel: "Result", icon: Trophy },
  { id: "e-voting", tab: "voting", label: "E-Voting", mobileLabel: "E-Voting", icon: Vote },
  { id: "e-ticketing", tab: "tickets", label: "E-Ticketing", mobileLabel: "E-Tiket", icon: TicketCheck }
];
const sectionFromHash = () => navigation.some(({ id }) => `#${id}` === window.location.hash)
  ? window.location.hash.slice(1)
  : "home";
const STAFF_ROLES = ["ADMIN", "TEAM", "TIM_REKAP"];
const isStaff = (user) => STAFF_ROLES.includes(user?.role);
const isOrganizer = (user) => ["ORGANIZER", "PENYELENGGARA"].includes(user?.role);
const isResultsPath = (pathname) => /^\/results(?:\/|$)/.test(pathname);
const tabFromLocation = () => {
  if (["/dashboard", "/admin"].includes(window.location.pathname)) return "dashboard";
  if (isResultsPath(window.location.pathname) || new URLSearchParams(window.location.search).get("view") === "results") return "results";
  if (window.location.pathname === "/terms") return "terms";
  if (window.location.pathname === "/privacy") return "privacy";
  if (window.location.pathname === "/refund-policy") return "refund";
  if (window.location.pathname === "/pendaftaran") return "payments";
  if (window.location.pathname === "/merch") return "merch";
  return "home";
};
const PATH_BY_TAB = { merch: "/merch", terms: "/terms", privacy: "/privacy", refund: "/refund-policy", payments: "/pendaftaran" };

async function api(path, options = {}) {
  let response;
  try {
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    response = await fetch(`/api${path}`, {
      credentials: "include",
      headers: { ...(isFormData ? {} : { "Content-Type": "application/json" }), ...options.headers },
      ...options
    });
  } catch (cause) {
    const error = new Error("API tidak dapat dijangkau. Pastikan server RekapBaris berjalan dan alamat proxy Next.js mengarah ke backend.");
    error.cause = cause;
    throw error;
  }
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = response.status === 204 || !isJson ? null : await response.json();
  if (!response.ok) {
    const error = new Error(data?.error || `Server mengembalikan respons HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  if (response.status !== 204 && !isJson) throw new Error("Server mengembalikan respons yang tidak valid.");
  return data;
}

function rupiah(value = 0) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
}

function eventState(event) {
  if (event.isCompleted || event.status === "COMPLETED") return "Selesai";
  const now = Date.now();
  if (event.endsAt && new Date(event.endsAt).getTime() < now) return "Selesai";
  if (event.startsAt && new Date(event.startsAt).getTime() <= now) return "Berlangsung";
  return "Tersedia";
}

function registrationStatusLabel(status) {
  return ({
    APPROVED: "Terdaftar",
    PENDING: "Menunggu persetujuan",
    REJECTED: "Ditolak",
    ACTIVE: "Aktif"
  })[status] || status || "Status belum tersedia";
}

function formatDate(value) {
  if (!value) return "Jadwal segera diumumkan";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
}

function App() {
  const [activeTab, setActiveTab] = useState(tabFromLocation);
  const [activeNavSection, setActiveNavSection] = useState(sectionFromHash);
  const [user, setUser] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [authMode, setAuthMode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [events, setEvents] = useState([]);
  const [products, setProducts] = useState([]);
  const [catalogEntries, setCatalogEntries] = useState([]);
  const [paymentReturnId, setPaymentReturnId] = useState("");
  const [paymentResult, setPaymentResult] = useState(null);
  const [paymentResultError, setPaymentResultError] = useState("");
  const [loading, setLoading] = useState(true);
  const [transitioning, setTransitioning] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua");
  const [sortBy, setSortBy] = useState("Default");
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [registrationEvent, setRegistrationEvent] = useState(null);
  const [pendingEventRegistration, setPendingEventRegistration] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("rb-pending-event-registration") || "null"); }
    catch { return null; }
  });
  const pendingRegistrationInFlight = useRef(false);
  const transitionTimer = useRef(null);
  const transitionFrame = useRef(null);
  const [busyId, setBusyId] = useState("");
  const [dashboard, setDashboard] = useState(null);
  const [staffData, setStaffData] = useState({ users: [], userMetrics: {}, events: [], payments: [], products: [], merchOrders: [], catalogEntries: [] });
  const [staffUserPagination, setStaffUserPagination] = useState({ page: 1, limit: 100, total: 0, totalPages: 0 });
  const [staffSection, setStaffSection] = useState("overview");
  const [memberDashboard, setMemberDashboard] = useState(null);
  const [productForm, setProductForm] = useState({ name: "", description: "", imageUrl: "", price: "", stock: "", variants: "" });
  const [productImageFile, setProductImageFile] = useState(null);
  const emptyEventForm = { name: "", category: "", institution: "", contactPersonName: "", contactPersonPhone: "", bankName: "", bankAccountNumber: "", description: "", posterFile: null, location: "", quota: "", rulesUrl: "", tiers: [{ id: "tier-1", name: "Tingkat 1", registrationFee: 0, competitionDate: "", system: "REGULAR", maxPerformanceTime: "" }] };
  const [eventForm, setEventForm] = useState(emptyEventForm);
  const transitionTo = useCallback((updateView) => {
    if (transitionTimer.current) window.clearTimeout(transitionTimer.current);
    if (transitionFrame.current) window.cancelAnimationFrame(transitionFrame.current);
    setTransitioning(true);
    transitionFrame.current = window.requestAnimationFrame(() => {
      transitionFrame.current = null;
      updateView();
    });
    transitionTimer.current = window.setTimeout(() => {
      setTransitioning(false);
      transitionTimer.current = null;
    }, 520);
  }, []);

  useEffect(() => () => {
    if (transitionTimer.current) window.clearTimeout(transitionTimer.current);
    if (transitionFrame.current) window.cancelAnimationFrame(transitionFrame.current);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      transitionTo(() => setActiveTab(tabFromLocation()));
      setActiveNavSection(sectionFromHash());
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [transitionTo]);

  useEffect(() => {
    if (activeTab !== "home") return undefined;
    const observer = new IntersectionObserver((entries) => {
      const visibleSections = entries.filter((entry) => {
        if (!entry.isIntersecting) return false;
        entry.target.classList.add("is-revealed");
        return true;
      })
        .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top);
      if (visibleSections[0]) setActiveNavSection(visibleSections[0].target.id);
    }, {
      rootMargin: "-90px 0px -60% 0px",
      threshold: 0
    });
    const observedSections = new Set();
    let restoredHash = false;
    const observeSections = () => {
      navigation.forEach(({ id }) => {
        const section = document.getElementById(id);
        if (!section || observedSections.has(section)) return;
        observedSections.add(section);
        observer.observe(section);
        if (!restoredHash && window.location.hash === `#${id}`) {
          restoredHash = true;
          window.requestAnimationFrame(() => section.scrollIntoView({ behavior: "smooth" }));
        }
      });
    };
    observeSections();
    const mutationObserver = new MutationObserver(observeSections);
    mutationObserver.observe(document.querySelector("main"), { childList: true, subtree: true });

    return () => {
      mutationObserver.disconnect();
      observer.disconnect();
    };
  }, [activeTab]);

  const sectionHref = (id) => id === "e-voting" ? "/e-voting" : `${activeTab === "home" ? "" : "/"}#${id}`;
  const onNavigationClick = (id) => {
    setActiveNavSection(id);
  };
  const isNavigationSectionActive = (id) => (
    activeTab === "home"
      ? activeNavSection === id
      : navigation.find((item) => item.id === id)?.tab === activeTab
  );

  useEffect(() => {
    const isDashboardPath = ["/dashboard", "/admin"].includes(window.location.pathname);
    const isCurrentResultsPath = isResultsPath(window.location.pathname);
    if (activeTab === "dashboard" && window.location.pathname === "/admin") {
      window.history.replaceState({}, "", "/dashboard");
    } else if (activeTab === "dashboard" && window.location.pathname !== "/dashboard") {
      window.history.pushState({}, "", "/dashboard");
    } else if (activeTab === "results" && !isCurrentResultsPath) {
      window.history.pushState({}, "", "/results");
    } else if (PATH_BY_TAB[activeTab]) {
      if (window.location.pathname !== PATH_BY_TAB[activeTab]) window.history.pushState({}, "", PATH_BY_TAB[activeTab]);
    } else if (activeTab !== "dashboard" && activeTab !== "results" && (isDashboardPath || isCurrentResultsPath || PATH_BY_TAB[tabFromLocation()])) {
      window.history.replaceState({}, "", "/");
    }
  }, [activeTab]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") !== "account") return;
    transitionTo(() => setActiveTab("dashboard"));
    params.delete("view");
    const query = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, [transitionTo]);

  useEffect(() => {
    if (pendingEventRegistration) sessionStorage.setItem("rb-pending-event-registration", JSON.stringify(pendingEventRegistration));
    else sessionStorage.removeItem("rb-pending-event-registration");
  }, [pendingEventRegistration]);

  // Read the transaction reference before auth/reset handlers clean up the return URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const returnedPaymentId = params.get("paymentId");
    if (!returnedPaymentId) return;
    setPaymentReturnId(returnedPaymentId);
    params.delete("paymentId");
    const query = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("auth");
    const token = params.get("resetToken");
    if (token) {
      setResetToken(token);
      setAuthMode("reset-password");
      window.history.replaceState({}, "", `${window.location.pathname}${window.location.hash}`);
      return;
    }
    const messages = {
      success: "Berhasil masuk dengan Google. Selamat datang!",
      pending: "Akun Anda masih menunggu persetujuan tim Rekap Baris.",
      blocked: "Akun ini tidak dapat digunakan. Hubungi administrator.",
      cancelled: "Login Google dibatalkan.",
      account_conflict: "Email ini sudah terhubung ke akun Google lain.",
      not_registered: "Akun belum terdaftar. Daftar terlebih dahulu dengan email dan password.",
      google_error: "Login Google gagal. Periksa konfigurasi OAuth atau masuk dengan email dan password."
    };
    if (!result) return;
    if (result === "google_error" || result === "account_conflict" || result === "not_registered") {
      setError(messages[result]);
      setAuthMode("login");
    } else {
      setNotice(messages[result] || "Status login Google diperbarui.");
      if (result === "success") transitionTo(() => setActiveTab("dashboard"));
    }
    window.history.replaceState({}, "", `${window.location.pathname}${window.location.hash}`);
  }, [transitionTo]);

  const refreshCatalog = useCallback(async () => {
    const catalogData = await api("/catalog");
    setCatalogEntries(catalogData.entries || []);
  }, []);

  const refreshPublicData = useCallback(async () => {
    setLoading(true);
    try {
      const [eventData, merchData] = await Promise.all([api("/events"), api("/merch")]);
      setEvents(eventData.events);
      setProducts(merchData.products);
      try {
        await refreshCatalog();
      } catch (catalogError) {
        setError(`Katalog belum dapat dimuat: ${catalogError.message}`);
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [refreshCatalog]);

  const staffUserQuery = useRef({ page: 1, limit: 100 });
  const staffUserRequestId = useRef(0);
  const loadStaffUsers = useCallback(async (filters = staffUserQuery.current) => {
    const query = { page: 1, limit: 100, ...filters };
    staffUserQuery.current = query;
    const requestId = ++staffUserRequestId.current;
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
    });
    const result = await api(`/admin/users?${params}`);
    const response = {
      users: Array.isArray(result?.users) ? result.users : [],
      pagination: result?.pagination || { page: query.page, limit: query.limit, total: result?.users?.length || 0, totalPages: 1 },
    };
    if (requestId === staffUserRequestId.current) {
      setStaffData((current) => ({ ...current, users: response.users }));
      setStaffUserPagination(response.pagination);
    }
    return response;
  }, []);

  const refreshDashboard = useCallback(async () => {
    const requests = [
      ["summary", () => api("/admin/summary")],
      ["users", () => loadStaffUsers()],
      ["userMetrics", () => api("/admin/users/metrics")],
      ["events", () => api("/admin/events")],
      ["payments", () => user?.role === "ADMIN" ? api("/admin/payments") : Promise.resolve({ payments: [] })],
      ["products", () => api("/admin/products")],
      ["merchOrders", () => api("/admin/merch/orders")],
      ["catalogEntries", () => api("/admin/catalog")]
    ];
    const results = await Promise.allSettled(requests.map(([, request]) => request()));
    const valueOf = (index) => results[index].status === "fulfilled" ? results[index].value : null;
    const summaryResult = valueOf(0);
    const metricsResult = valueOf(2);
    const eventsResult = valueOf(3);
    const paymentsResult = valueOf(4);
    const productsResult = valueOf(5);
    const merchOrdersResult = valueOf(6);
    const catalogEntriesResult = valueOf(7);

    if (summaryResult?.summary) setDashboard(summaryResult.summary);
    setStaffData((current) => ({
      userMetrics: metricsResult?.metrics || current.userMetrics,
      events: Array.isArray(eventsResult?.events) ? eventsResult.events : current.events,
      payments: Array.isArray(paymentsResult?.payments) ? paymentsResult.payments : current.payments,
      products: Array.isArray(productsResult?.products) ? productsResult.products : current.products,
      merchOrders: Array.isArray(merchOrdersResult?.orders) ? merchOrdersResult.orders : current.merchOrders,
      catalogEntries: Array.isArray(catalogEntriesResult?.entries) ? catalogEntriesResult.entries : current.catalogEntries
    }));

    const failed = results
      .map((result, index) => result.status === "rejected" ? { label: requests[index][0], error: result.reason } : null)
      .filter(Boolean);
    if (failed.length) {
      setError(`Sebagian data dashboard belum dapat dimuat: ${failed.map((item) => item.label).join(", ")}.`);
    }
  }, [loadStaffUsers, user?.role]);

  const refreshCatalogData = useCallback(async () => {
    await Promise.all([refreshCatalog(), refreshDashboard()]);
  }, [refreshCatalog, refreshDashboard]);

  useEffect(() => {
    refreshPublicData();
    api("/auth/me").then((data) => setUser(data.user)).catch((requestError) => {
      if (requestError.status !== 401) setError(requestError.message);
    });
  }, [refreshPublicData]);

  useEffect(() => {
    if (isStaff(user)) refreshDashboard();
  }, [user, refreshDashboard]);

  useEffect(() => {
    if (!user || isStaff(user)) return;
    const dashboardPath = user.role === "EVENT_STAFF" ? "/event-staff/dashboard" : "/dashboard";
    api(dashboardPath).then(setMemberDashboard).catch((requestError) => setError(requestError.message));
  }, [user]);

  useEffect(() => {
    if (!paymentReturnId || !user) return;
    let cancelled = false;
    const checkPayment = async () => {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        try {
          const result = await api(`/payments/${encodeURIComponent(paymentReturnId)}`);
          if (cancelled) return;
          setPaymentResult(result.payment);
          setPaymentResultError("");
          if (result.payment.status !== "PENDING") return;
        } catch (requestError) {
          if (!cancelled) setPaymentResultError(requestError.message);
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        if (cancelled) return;
      }
    };
    checkPayment();
    return () => { cancelled = true; };
  }, [paymentReturnId, user]);

  // Complete an event join after password signup, login, or a Google OAuth redirect.
  useEffect(() => {
    if (!user || !pendingEventRegistration || pendingRegistrationInFlight.current) return;
    pendingRegistrationInFlight.current = true;
    const { eventId } = pendingEventRegistration;
    setPendingEventRegistration(null);
    if (user.role !== "PARTICIPANT") {
      setError("Pendaftaran event hanya tersedia untuk akun peserta.");
      pendingRegistrationInFlight.current = false;
      return;
    }
    setBusyId("event-registration-details");
    api(`/events/${encodeURIComponent(eventId)}`).then(({ event }) => {
      setPendingEventRegistration(null);
      setSelectedEvent(null);
      setRegistrationEvent(event);
    }).catch((requestError) => {
      setError(requestError.message);
    }).finally(() => {
      pendingRegistrationInFlight.current = false;
      setBusyId((current) => current === "event-registration-details" ? "" : current);
    });
  }, [user, pendingEventRegistration]);

  const openTab = (tab) => {
    if (tab === activeTab) return;
    setError("");
    setSelectedEvent(null);
    setRegistrationEvent(null);
    transitionTo(() => {
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  const startAuth = (mode) => {
    setError("");
    setNotice("");
    setAuthMode(mode);
  };

  const authenticateWithPassword = async (mode, credentials) => {
    setError("");
    const endpoint = {
      login: "/auth/login",
      register: "/auth/register",
      "forgot-password": "/auth/forgot-password",
      "reset-password": "/auth/reset-password"
    }[mode];
    if (!endpoint) throw new Error("Jenis autentikasi tidak dikenal.");
    const result = await api(endpoint, {
      method: "POST",
      body: JSON.stringify(credentials)
    });
    setAuthMode("");
    setNotice(mode === "register"
      ? result.status === "active" ? "Akun peserta berhasil dibuat. Anda sudah masuk." : result.message
      : mode === "login" ? "Berhasil masuk. Selamat datang!" : result.message);
    if (mode === "reset-password") setResetToken("");
    if (result.user) {
      setUser(result.user);
      transitionTo(() => setActiveTab("dashboard"));
    }
  };

  const logout = async () => {
    try {
      await api("/auth/logout", { method: "POST" });
      setUser(null);
      setDashboard(null);
      setMemberDashboard(null);
      transitionTo(() => setActiveTab("home"));
      setNotice("Anda sudah keluar.");
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const openEvent = async (event, initialMode = "overview") => {
    setSelectedEvent({ ...event, participants: null, initialMode });
    setBusyId("event-detail");
    try {
      const data = await api(`/events/${event.id}`);
      setSelectedEvent({ ...data.event, initialMode });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId("");
    }
  };

  const pay = async (type, payload, busyKey) => {
    if (!user) {
      setSelectedEvent(null);
      startAuth("login");
      setError("Masuk untuk melanjutkan.");
      return;
    }
    setBusyId(busyKey);
    setError("");
    try {
      const result = await api(`/payments/${type}`, { method: "POST", body: JSON.stringify(payload) });
      window.location.assign(result.redirectUrl);
    } catch (requestError) {
      setError(requestError.message);
      setBusyId("");
    }
  };

  const beginEventRegistration = (event) => {
    if (event.isCompleted || event.status === "COMPLETED") {
      setError("Pendaftaran terkunci karena event telah terlaksana.");
      return;
    }
    if (!user) {
      setPendingEventRegistration({ eventId: event.id });
      setSelectedEvent(null);
      startAuth("register");
      return;
    }
    if (user.role !== "PARTICIPANT") {
      setError("Pendaftaran event hanya tersedia untuk akun peserta.");
      return;
    }
    setSelectedEvent(null);
    setRegistrationEvent(event);
  };

  const openParticipantRegistration = async (eventId) => {
    setBusyId("participant-registration-details");
    setError("");
    try {
      const { event } = await api(`/events/${encodeURIComponent(eventId)}`);
      beginEventRegistration(event);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId((current) => current === "participant-registration-details" ? "" : current);
    }
  };

  const registerPublicContingent = async ({ eventId, tierId, teamName, coachName, contactWhatsApp, teamLogo, supportingDocument, paymentProof }) => {
    const formData = new FormData();
    formData.set("teams", JSON.stringify([{ teamName, tierId, coachName, contactWhatsApp }]));
    if (teamLogo) formData.set("teamLogo-0", teamLogo);
    if (supportingDocument) formData.set("supportingDocument-0", supportingDocument);
    if (paymentProof) formData.set("paymentProof", paymentProof);
    setBusyId("participant-register");
    try {
      await api(`/events/${encodeURIComponent(eventId)}/register`, { method: "POST", body: formData });
      setNotice("Pendaftaran kontingen berhasil dikirim dan menunggu verifikasi penyelenggara/Admin.");
    } finally {
      setBusyId("");
    }
  };

  const registerParticipant = async ({ event, teams, paymentProof }) => {
    const formData = new FormData();
    formData.set("teams", JSON.stringify(teams));
    if (paymentProof) formData.set("paymentProof", paymentProof);
    setBusyId("participant-register");
    try {
      await api(`/events/${encodeURIComponent(event.id)}/register`, {
        method: "POST",
        body: formData
      });
      setRegistrationEvent(null);
      setMemberDashboard(await api("/dashboard"));
      transitionTo(() => setActiveTab("dashboard"));
      setNotice("Pendaftaran event berhasil dikirim dan menunggu verifikasi penyelenggara/Admin.");
    } catch (requestError) {
      throw requestError;
    } finally { setBusyId(""); }
  };

  const copyEventText = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${label} berhasil disalin.`);
    } catch (copyError) {
      setError(`Tidak dapat menyalin ${label.toLowerCase()}: ${copyError.message}`);
    }
  };

  const deleteAccount = async (account) => {
    if (!Boolean(user?.isSuperAdmin)) {
      throw new Error("Anda tidak memiliki hak akses untuk menghapus akun");
    }
    setBusyId(account.id);
    try {
      await api(`/admin/users/${encodeURIComponent(account.id)}`, { method: "DELETE" });
      await refreshDashboard();
      setNotice("Akun berhasil dihapus.");
      return true;
    } finally {
      setBusyId("");
    }
  };

  const changeStatus = async (path, status, refresh = refreshDashboard, reason = "") => {
    setBusyId(path);
    try {
      const result = await api(path, { method: "PATCH", body: JSON.stringify({ status, ...(reason ? { reason } : {}) }) });
      await refresh();
      setNotice(status === "REJECTED" && result.notification?.sent === false
        ? result.notification.message
        : "Perubahan berhasil disimpan.");
      return result;
    } catch (requestError) {
      setError(requestError.message);
      throw requestError;
    } finally {
      setBusyId("");
    }
  };

  const createProduct = async (event) => {
    event.preventDefault();
    setBusyId("product-create");
    try {
      let imageUrl = productForm.imageUrl;
      if (productImageFile) {
        if (! ["image/jpeg", "image/png", "image/webp"].includes(productImageFile.type)) throw new Error("Foto produk harus JPEG, PNG, atau WebP.");
        const uploaded = await api("/admin/products/image", { method: "POST", headers: { "Content-Type": productImageFile.type }, body: productImageFile });
        imageUrl = uploaded.imageUrl;
      }
      await api("/admin/products", {
        method: "POST",
        body: JSON.stringify({
          ...productForm,
          imageUrl,
          price: Number(productForm.price),
          stock: Number(productForm.stock),
          variants: productForm.variants.split(",").filter(Boolean).map((item) => { const [size, stock] = item.split(":"); return { size: size.trim(), stock: Number(stock) }; })
        })
      });
      setProductForm({ name: "", description: "", imageUrl: "", price: "", stock: "", variants: "" });
      setProductImageFile(null);
      await Promise.all([refreshPublicData(), refreshDashboard()]);
      setNotice("Produk katalog ditambahkan.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId("");
    }
  };

  const createEvent = async (event) => {
    event.preventDefault();
    if (eventForm.tiers.some((tier) => !isValidDateDdMmYyyy(tier.competitionDate))) {
      setError("Tanggal Perlombaan setiap tingkatan wajib menggunakan format dd-mm-yyyy.");
      return;
    }
    setBusyId("event-create");
    try {
      const { posterFile, ...eventFields } = eventForm;
      delete eventFields.posterUrl;
      eventFields.quota = eventForm.quota === "" ? null : Number(eventForm.quota);
      eventFields.tiers = eventForm.tiers.map((tier) => ({
        ...tier,
        registrationFee: tier.registrationFee === "" ? 0 : Number(tier.registrationFee)
      }));
      const result = await api("/events", {
        method: "POST",
        body: JSON.stringify(eventFields)
      });
      let posterError = "";
      if (posterFile) {
        try {
          if (!["image/jpeg", "image/png", "image/webp"].includes(posterFile.type)) throw new Error("Poster harus JPEG, PNG, atau WebP.");
          const compressedPoster = await compressImageFile(posterFile);
          if (compressedPoster.size > 5 * 1024 * 1024) throw new Error("Ukuran poster maksimal 5 MB.");
          await api(`/events/${result.event.id}/poster`, { method: "PUT", headers: { "Content-Type": compressedPoster.type }, body: compressedPoster });
        }
        catch (uploadError) { posterError = ` Event tersimpan, tetapi poster gagal diunggah: ${uploadError.message}`; }
      }
      setEventForm(emptyEventForm);
      await refreshPublicData();
      if (isStaff(user)) await refreshDashboard();
      else setMemberDashboard(await api("/dashboard"));
      setNotice(`Event berhasil diajukan. Event Admin langsung aktif; pengajuan lain menunggu verifikasi.${posterError}`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId("");
    }
  };

  const updateEvent = async (eventId) => {
    if (eventForm.tiers.some((tier) => !isValidDateDdMmYyyy(tier.competitionDate))) {
      const message = "Tanggal Perlombaan setiap tingkatan wajib menggunakan format dd-mm-yyyy.";
      setError(message);
      throw new Error(message);
    }
    setBusyId(`event-update-${eventId}`);
    try {
      const { posterFile, receiptStampFile, receiptSignatureFile, ...eventFields } = eventForm;
      delete eventFields.posterUrl;
      delete eventFields.receiptStampUrl;
      delete eventFields.receiptSignatureUrl;
      eventFields.quota = eventForm.quota === "" ? null : Number(eventForm.quota);
      eventFields.tiers = eventForm.tiers.map((tier) => ({
        ...tier,
        registrationFee: tier.registrationFee === "" ? 0 : Number(tier.registrationFee)
      }));
      const result = await api(`/events/${encodeURIComponent(eventId)}`, {
        method: "PATCH",
        body: JSON.stringify(eventFields)
      });
      if (posterFile) {
        try {
          if (!["image/jpeg", "image/png", "image/webp"].includes(posterFile.type)) throw new Error("Poster harus JPEG, PNG, atau WebP.");
          const compressedPoster = await compressImageFile(posterFile);
          if (compressedPoster.size > 5 * 1024 * 1024) throw new Error("Ukuran poster maksimal 5 MB.");
          await api(`/events/${encodeURIComponent(eventId)}/poster`, {
            method: "PUT",
            headers: { "Content-Type": compressedPoster.type },
            body: compressedPoster
          });
        } catch (uploadError) {
          setError(`Event diperbarui, tetapi poster gagal diunggah: ${uploadError.message}`);
        }
      }
      if (receiptStampFile || receiptSignatureFile) {
        const receiptAssets = new FormData();
        if (receiptStampFile) receiptAssets.append("stamp", receiptStampFile);
        if (receiptSignatureFile) receiptAssets.append("signature", receiptSignatureFile);
        await api(`/organizer/events/${encodeURIComponent(eventId)}/receipt-assets`, {
          method: "POST",
          body: receiptAssets
        });
      }
      if (isStaff(user)) await refreshDashboard();
      else setMemberDashboard(await api("/dashboard"));
      await refreshPublicData();
      setNotice("Perubahan event berhasil disimpan.");
      return result;
    } catch (requestError) {
      setError(requestError.message);
      throw requestError;
    } finally {
      setBusyId("");
    }
  };

  const updateProduct = async (id, changes) => {
    setBusyId(`product-${id}`);
    try {
      await api(`/admin/products/${id}`, { method: "PATCH", body: JSON.stringify(changes) });
      await Promise.all([refreshPublicData(), refreshDashboard()]);
      setNotice("Stok katalog berhasil diperbarui.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId("");
    }
  };

  const updateProductVariant = async (id, stock) => {
    setBusyId(`variant-${id}`);
    try {
      await api(`/admin/product-variants/${id}`, { method: "PATCH", body: JSON.stringify({ stock }) });
      await Promise.all([refreshPublicData(), refreshDashboard()]);
      setNotice("Stok varian katalog berhasil diperbarui.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId("");
    }
  };

  const refreshMerchOrders = useCallback(async () => {
    const [orderResult, productResult] = await Promise.all([
      api("/admin/merch/orders"),
      api("/admin/products")
    ]);
    setStaffData((current) => ({
      ...current,
      merchOrders: orderResult.orders,
      products: productResult.products
    }));
    return orderResult.orders;
  }, []);

  const updateMerchOrderStatus = async (id, status) => {
    setBusyId(id);
    try {
      await api(`/admin/merch/orders/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      await refreshDashboard();
      setNotice(status === "APPROVED" ? "PO disetujui. Pemesan sekarang dapat melanjutkan pembayaran." : "Permintaan PO ditolak.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId("");
    }
  };

  const requestMerchOrder = async (product, quantity, variantId) => {
    if (!user) {
      startAuth("login");
      setError("Masuk untuk mengajukan pre-order.");
      return false;
    }
    setBusyId(product.id);
    try {
      await api("/merch/orders", {
        method: "POST",
        body: JSON.stringify({ productId: product.id, quantity, ...(variantId ? { variantId } : {}) })
      });
      setNotice("Permintaan PO terkirim. Pembayaran dapat dilanjutkan setelah Admin menyetujuinya.");
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setBusyId("");
    }
  };

  const visibleEvents = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = events.filter((event) => {
      const searchable = `${event.name} ${event.institution} ${event.location}`.toLowerCase();
      const matchesQuery = !query || searchable.includes(query);
      const state = eventState(event);
      const matchesStatus = statusFilter === "Semua" || state === statusFilter;
      return matchesQuery && matchesStatus;
    });
    if (sortBy === "Terbaru" || sortBy === "Default") return filtered.sort((a, b) => new Date(b.startsAt || 0) - new Date(a.startsAt || 0));
    if (sortBy === "Populer") return filtered.sort((a, b) => (Number(b.votes) || 0) + (Number(b.participants) || 0) - ((Number(a.votes) || 0) + (Number(a.participants) || 0)));
    if (sortBy === "Terdekat") return filtered.sort((a, b) => new Date(a.startsAt || "2999-01-01") - new Date(b.startsAt || "2999-01-01"));
    return filtered;
  }, [events, search, sortBy, statusFilter]);
  const dashboardShellUser = activeTab === "dashboard" && user && (isStaff(user) || isOrganizer(user));
  const dashboardRoleLabel = user?.role === "ADMIN" ? "Admin" : isOrganizer(user) ? "Penyelenggara" : "Tim Rekap";

  return (
    <div className={`app-shell min-h-screen ${activeTab !== "dashboard" ? "public-site-shell" : ""}${dashboardShellUser ? " dashboard-app-shell-active" : ""}`}>
      <header className={`topbar border-b border-brand-border bg-brand-bg text-brand-text transition-colors duration-150${dashboardShellUser ? " dashboard-mobile-header" : ""}`}>
        {dashboardShellUser ? <div className="topbar-inner dashboard-mobile-topbar-inner">
          <a className="brand" href="/" aria-label="Rekap Baris, ke beranda">
            <img src="/branding/rekap-baris-symbol.png" alt="Rekap Baris" decoding="async" />
            <span className="brand-wordmark">rekap<span className="brand-light">baris</span><small>.com</small></span>
          </a>
          <span className="dashboard-mobile-role-badge">{dashboardRoleLabel}</span>
          <ThemeSwitcher compact className="hud-theme-switcher--nav" />
          <DashboardHeaderAvatar user={user} onClick={() => setProfileOpen(true)} />
        </div> : <div className="topbar-inner">
          <button className="brand" type="button" onClick={() => openTab("home")} aria-label="Rekap Baris, ke beranda">
            <img src="/branding/rekap-baris-symbol.png" alt="Rekap Baris" decoding="async" />
            <span className="brand-wordmark">rekap<span className="brand-light">baris</span><small>.com</small></span>
          </button>
          <nav className="desktop-nav" aria-label="Navigasi utama">
            {navigation.map(({ id, label, icon: Icon }) => (
              <a key={id} className={`nav-link capitalize ${isNavigationSectionActive(id) ? "is-active" : ""}`} href={sectionHref(id)} aria-current={isNavigationSectionActive(id) ? "location" : undefined} onClick={() => onNavigationClick(id)}>
                <Icon size={18} strokeWidth={1.8} /> {label}
              </a>
            ))}
          </nav>
          <div className="top-actions">
            <ThemeSwitcher compact className="hud-theme-switcher--nav" />
            {user ? (
              <div className="user-menu">
                <button className="user-avatar" type="button" aria-label="Edit profil" onClick={() => setProfileOpen(true)}>
                  {user.avatarUrl || user.image ? <img src={user.avatarUrl || user.image} alt="" decoding="async" loading="lazy" /> : <UserRound size={16} />}
                </button>
                <span className="user-name">{user.name.split(" ")[0]}</span>
                <button className="button button-quiet button-small" onClick={() => openTab("dashboard")} type="button">Dashboard</button>
                <button className="button button-outline button-small" onClick={logout} type="button">Keluar</button>
              </div>
            ) : (
              <>
                <button className="button button-quiet login-button" onClick={() => startAuth("login")} type="button">Masuk</button>
                <button className="button button-primary header-signup bg-brand-sky text-slate-950 shadow-sm transition-colors duration-150 hover:bg-brand-sky/90" onClick={() => startAuth("register")} type="button">Daftar <ArrowUpRight size={15} /></button>
              </>
            )}
            <button className="button button-outline mobile-account-button" onClick={() => user ? openTab("dashboard") : startAuth("login")} type="button">
              {user ? <UserRound size={16} aria-hidden="true" /> : <LogIn size={16} aria-hidden="true" />}
              {user ? "Akun" : "Login"}
            </button>
          </div>
        </div>}
      </header>

      {!dashboardShellUser && <nav className="public-bottom-nav" aria-label="Navigasi utama">
        {navigation.map(({ id, mobileLabel, icon: Icon }) => (
          <a key={id} className={`public-bottom-nav-link ${isNavigationSectionActive(id) ? "is-active" : ""}`} href={sectionHref(id)} aria-current={isNavigationSectionActive(id) ? "location" : undefined} onClick={() => onNavigationClick(id)}>
            <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
            <span>{mobileLabel}</span>
          </a>
        ))}
      </nav>}

      {(error || notice) && (
        <div className={`toast ${error ? "toast-error" : "toast-success"}`} role="status">
          {error ? <X size={17} /> : <Check size={17} />}
          <span>{error || notice}</span>
          <button type="button" onClick={() => { setError(""); setNotice(""); }} aria-label="Tutup"><X size={16} /></button>
        </div>
      )}

      <main className={`main-content ${activeTab !== "dashboard" ? "public-main-content" : ""} ${transitioning ? "page-exit" : "page-enter"}`}>
          <>
            {activeTab === "home" && <HomePage products={products} catalogEntries={catalogEntries} onRegister={() => startAuth("register")} onExplore={() => (document.getElementById("katalog") || document.getElementById("tentang"))?.scrollIntoView({ behavior: "smooth" })} onOpenCatalog={() => openTab("merch")} onTerms={() => openTab("terms")} onPrivacy={() => openTab("privacy")} onRefund={() => openTab("refund")} />}
            {activeTab === "voting" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat E-Voting...</span></div>}><EVotingPage /></Suspense>}
            {activeTab === "tickets" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat E-Tiketing...</span></div>}><TicketingPage /></Suspense>}
            {activeTab === "payments" && <PublicRegistrationFlow
              events={visibleEvents}
              loading={loading}
              user={user}
              onLoadEventDetail={(id) => api(`/events/${encodeURIComponent(id)}`)}
              onSubmit={registerPublicContingent}
              onRequireAuth={() => startAuth(user ? "login" : "register")}
              onBrowseEvents={() => openTab("events")}
            />}
            {activeTab === "events" && (
              <EventPage
                events={visibleEvents}
                loading={loading}
                search={search}
                setSearch={setSearch}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                sortBy={sortBy}
                setSortBy={setSortBy}
                onSelect={openEvent}
              />
            )}
            {activeTab === "results" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat hasil kejuaraan...</span></div>}><ResultsPage onHome={() => openTab("home")} /></Suspense>}
            {activeTab === "merch" && (
              <>
                <HomeServicesSection entries={catalogEntries} />
                <MerchPage
                  products={products}
                  loading={loading}
                  user={user}
                  busyId={busyId}
                  onCreateOrder={requestMerchOrder}
                  onPayOrder={(order) => pay("merch", {
                    productId: order.productId,
                    quantity: order.quantity,
                    merchOrderId: order.id,
                    ...(order.variantId ? { variantId: order.variantId } : {})
                  }, `po-${order.id}`)}
                  onLoadOrders={() => api("/merch/orders/mine")}
                />
              </>
            )}
            {activeTab === "about" && <AboutPage onJoin={() => startAuth("register")} />}
            {activeTab === "terms" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat...</span></div>}><TermsPage onBack={() => openTab("home")} /></Suspense>}
            {activeTab === "privacy" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat...</span></div>}><PrivacyPage onBack={() => openTab("home")} /></Suspense>}
            {activeTab === "refund" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat...</span></div>}><RefundPolicyPage onBack={() => openTab("home")} /></Suspense>}
            {activeTab === "dashboard" && isStaff(user) && <SectionErrorBoundary><DashboardPage
              user={user}
              summary={dashboard}
              data={staffData}
              userPagination={staffUserPagination}
              onLoadUsers={loadStaffUsers}
              section={staffSection}
              setSection={setStaffSection}
              busyId={busyId}
              productForm={productForm}
              setProductForm={setProductForm}
              setProductImageFile={setProductImageFile}
              eventForm={eventForm}
              setEventForm={setEventForm}
              products={staffData.products}
              onEventCreate={createEvent}
              onEventUpdate={updateEvent}
              onProductCreate={createProduct}
              onProductUpdate={updateProduct}
              onVariantUpdate={updateProductVariant}
              onUserStatus={(id, status, reason = "") => changeStatus(`/admin/users/${id}/status`, status, refreshDashboard, reason)}
              onUserDelete={deleteAccount}
              onEventStatus={(id, status) => changeStatus(`/admin/events/${id}/status`, status)}
              onRequest={api}
              onOrderStatus={updateMerchOrderStatus}
              onRefreshMerchOrders={refreshMerchOrders}
              onRefresh={refreshDashboard}
              onRefreshCatalog={refreshCatalogData}
              onLogout={logout}
              onEditProfile={() => setProfileOpen(true)}
            /></SectionErrorBoundary>}
            {activeTab === "dashboard" && user && !isStaff(user) && <MemberDashboard user={user} data={memberDashboard} events={events} eventForm={eventForm} setEventForm={setEventForm} onEventCreate={createEvent} onEventUpdate={updateEvent} onEventStatus={async (id, status) => { await api(`/admin/events/${encodeURIComponent(id)}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); setMemberDashboard(await api("/dashboard")); }} busyId={busyId} transitionView={transitionTo} onExploreEvents={() => openTab("events")} onSelectEvent={openEvent} onEditProfile={() => setProfileOpen(true)} onRefresh={async () => setMemberDashboard(await api(user.role === "EVENT_STAFF" ? "/event-staff/dashboard" : "/dashboard"))} onLogout={logout} />}
          </>
      </main>

      {activeTab !== "dashboard" && <Footer onNavigate={openTab} />}

      {activeTab !== "dashboard" && <WhatsAppFloat />}

      {paymentReturnId && <PaymentResultModal
        payment={paymentResult}
        error={paymentResultError}
        close={() => { setPaymentReturnId(""); setPaymentResult(null); setPaymentResultError(""); }}
        onSignIn={() => startAuth("login")}
        onRetry={() => {
          setPaymentResultError("");
          if (user) api(`/payments/${encodeURIComponent(paymentReturnId)}`).then((result) => setPaymentResult(result.payment)).catch((requestError) => setPaymentResultError(requestError.message));
        }}
      />}

      {user && profileOpen && createPortal(<ProfileSettingsModal
        user={user}
        onRequest={api}
        onClose={() => setProfileOpen(false)}
        onSaved={(updatedUser) => setUser((current) => ({ ...current, ...updatedUser }))}
      />, document.body)}

      <Suspense fallback={null}>
        {authMode && <GoogleAuthModal
          mode={authMode}
          setMode={startAuth}
          close={() => { setAuthMode(""); setError(""); }}
          error={error}
          resetToken={resetToken}
          eventRegistration={Boolean(pendingEventRegistration)}
          joinedEventName={events.find((event) => event.id === pendingEventRegistration?.eventId)?.name || ""}
          onCredentialAuth={authenticateWithPassword}
        />}
      </Suspense>

      {selectedEvent && <EventModal
        event={selectedEvent}
        loading={busyId === "event-detail"}
        close={() => setSelectedEvent(null)}
        onRegister={beginEventRegistration}
        onCopy={copyEventText}
      />}
      {registrationEvent && <EventRegistrationModal
        event={registrationEvent}
        busy={busyId === "participant-register"}
        onClose={() => setRegistrationEvent(null)}
        onSubmit={registerParticipant}
      />}
      <LoadingScreen visible={transitioning} />
    </div>
  );
}

export function HomePage({
  products, catalogEntries, events = [], contentErrors = {}, onRegister, onExplore, onOpenCatalog, onTerms, onPrivacy, onRefund
}) {
  return (
    <>
      <HeroSection events={events} onOrganizeEvent={onRegister} onRegister={onRegister} onExplore={onExplore} />
      <section className="trust-strip">
        <div className="section-wrap trust-inner"><span>DIRANCANG UNTUK KOMUNITAS</span><div><Users size={16} /> Penyelenggara</div><div><Trophy size={16} /> Peserta &amp; juri</div><div><CreditCard size={16} /> Penonton</div></div>
      </section>
      <HomeServicesSection
        entries={catalogEntries}
        products={products}
        catalogError={contentErrors.catalog}
        productsError={contentErrors.products}
        onBrowse={onOpenCatalog}
        homeReveal
      />
      <AboutPage id="tentang" onJoin={onRegister} />
      <HomeContactSection onTerms={onTerms} onPrivacy={onPrivacy} onRefund={onRefund} onContact={onRegister} />
    </>
  );
}

function EventPage({ id, events, error, loading, search, setSearch, statusFilter, setStatusFilter, sortBy, setSortBy, onSelect }) {
  const pendingEvents = events.filter((event) => !event.isCompleted && event.status !== "COMPLETED");
  const completedEvents = events.filter((event) => event.isCompleted || event.status === "COMPLETED");
  return (
    <section id={id} className={`section-wrap directory-page${id ? " home-anchor-section home-scroll-reveal" : ""}`}>
      <div className="page-kicker"><span className="eyebrow">REKAP BARIS / EVENT</span><span className="live-pill"><i /> DIREKTORI EVENT</span></div>
      <div className="directory-heading"><div><h1>Temukan baris berikutnya.</h1><p>Jelajahi event dan kompetisi yang bekerjasama.</p></div><div className="directory-total"><strong>{events.length.toString().padStart(2, "0")}</strong><span>event terkurasi</span></div></div>
      <div className="filter-bar">
        <label className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari event atau penyelenggara..." /></label>
        <label className="select-wrap"><span>Status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>Semua</option><option>Tersedia</option><option>Berlangsung</option><option>Selesai</option></select><ChevronDown size={14} /></label>
        <label className="select-wrap"><span>Urutkan</span><select value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option>Default</option><option>Terbaru</option><option>Populer</option><option>Terdekat</option></select><ChevronDown size={14} /></label>
      </div>
      {loading ? <CardSkeletons /> : events.length ? (
        <div className="event-directory-groups">
          {[["Event Belum Terlaksana", pendingEvents], ["Event Sudah Terlaksana", completedEvents]].map(([title, group]) => group.length > 0 && <section key={title} className="event-directory-group">
            <h2>{title}</h2>
            <div className="event-grid public-event-card-grid">{group.map((event, index) => <EventDirectoryCard key={event.id} event={event} index={index} onClick={() => onSelect(event)} action={event.isCompleted || event.status === "COMPLETED" ? "Lihat hasil" : "Lihat detail"} />)}</div>
          </section>)}
        </div>
      ) : <EmptyState
        icon={CalendarDays}
        title={error ? "Event sementara belum dapat dimuat" : "Belum ada event yang cocok"}
        text={error
          ? "Silakan coba kembali nanti. Bagian beranda lainnya tetap dapat digunakan."
          : "Coba kata pencarian atau filter yang berbeda. Event baru akan tampil setelah diverifikasi."}
      />}
      <div className="directory-note"><ShieldCheck size={16} /><span>Event ditampilkan setelah melewati verifikasi tim Rekap Baris.</span></div>
    </section>
  );
}

function CardSkeletons() {
  return <div className="event-grid">{[1, 2, 3].map((item) => <div className="skeleton-card" key={item}><div className="skeleton poster-skeleton" /><div className="skeleton skeleton-line short" /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line medium" /></div>)}</div>;
}

function MerchPage({ products, loading, user, busyId, onCreateOrder, onPayOrder, onLoadOrders }) {
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [variantId, setVariantId] = useState("");
  const [orders, setOrders] = useState([]);
  const [orderError, setOrderError] = useState("");
  const [orderBusy, setOrderBusy] = useState(false);

  const loadOrders = async () => {
    if (!user) {
      setOrders([]);
      return;
    }
    try {
      const result = await onLoadOrders();
      setOrders(result.orders || []);
      setOrderError("");
    } catch (error) {
      setOrderError(error.message);
    }
  };

  useEffect(() => { loadOrders(); }, [user?.id]);

  const submitOrder = async () => {
    if (!selectedProduct) return;
    setOrderBusy(true);
    const created = await onCreateOrder(selectedProduct, quantity, variantId);
    setOrderBusy(false);
    if (created) {
      setSelectedProduct(null);
      await loadOrders();
    }
  };

  return (
    <section className="section-wrap directory-page">
      <div className="page-kicker"><span className="eyebrow">REKAP BARIS / KATALOG</span><span className="live-pill"><i /> PRODUK RESMI</span></div>
      <div className="directory-heading"><div><h1>Produk katalog<br /><em>Rekap Baris.</em></h1><p>Produk fisik yang tersedia untuk dipesan melalui katalog.</p></div><div className="directory-total"><ShoppingBag size={29} /><span>Koleksi katalog</span></div></div>
      {loading ? <CardSkeletons /> : products.length ? (
        <div className="product-grid">{products.map((product) => { const available = product.variants?.length ? product.variants.some((variant) => variant.stock > 0) : product.stock > 0; return <article className="product-card" key={product.id}><div className="product-image">{product.imageUrl ? <img src={product.imageUrl} alt={product.name} loading="lazy" decoding="async" /> : <div className="product-placeholder"><img src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" /><small>OFFICIAL<br />MERCHANDISE</small></div>}<span className="stock-label">{available ? "Tersedia" : "Habis"}</span></div><div className="product-details"><span className="eyebrow">REKAP BARIS GOODS</span><h3>{product.name}</h3><p>{product.description || "Koleksi resmi Rekap Baris."}</p><div className="product-purchase"><strong>{rupiah(product.price)}</strong><button className="button button-primary" type="button" disabled={!available || busyId === product.id} onClick={() => { setSelectedProduct(product); setVariantId(product.variants?.find((variant) => variant.stock > 0)?.id || ""); setQuantity(1); }}>{user ? "Beli sekarang" : "Masuk untuk beli"}</button></div></div></article>; })}</div>
      ) : <EmptyState icon={ShoppingBag} title="Koleksi sedang disiapkan" text="Produk resmi Rekap Baris akan hadir di sini." />}
      {user && <section className="dashboard-panel merch-customer-orders"><div className="panel-heading"><div><span className="eyebrow">PRE-ORDER SAYA</span><h3>Permintaan katalog</h3></div><ShoppingBag size={18} /></div>
        {orderError && <div className="form-alert form-alert-error" role="alert">{orderError}</div>}
        {orders.length ? orders.map((order) => <div className="merch-customer-order" key={order.id}><div><strong>{order.product?.name || "Produk"}{order.variant?.size ? ` · ${order.variant.size}` : ""}</strong><small>{order.quantity} item · {rupiah((order.product?.price || 0) * order.quantity)}</small></div><span className={`state-badge state-${order.status.toLowerCase()}`}>{order.status.replaceAll("_", " ")}</span>{order.status === "APPROVED" && <button className="button button-primary button-small" type="button" disabled={busyId === `po-${order.id}`} onClick={() => onPayOrder(order)}>{busyId === `po-${order.id}` ? "Membuka pembayaran..." : "Lanjut Bayar QRIS"}</button>}{order.payment && <small>Status pembayaran: {order.payment.status}</small>}</div>) : <p className="empty-inline">Belum ada permintaan PO. Ajukan produk melalui katalog; pembayaran dibuka setelah disetujui Admin.</p>}
      </section>}
      {selectedProduct && <div className="vote-checkout-backdrop"><section className="vote-checkout" role="dialog" aria-modal="true" aria-labelledby="merch-checkout-title"><button className="modal-close" type="button" aria-label="Tutup" onClick={() => setSelectedProduct(null)}><X size={18} /></button>{selectedProduct.imageUrl && <img className="merch-checkout-image" src={selectedProduct.imageUrl} alt={selectedProduct.name} decoding="async" loading="lazy" />}<span className="eyebrow">PENGAJUAN PRE-ORDER</span><h3 id="merch-checkout-title">{selectedProduct.name}</h3><p>{selectedProduct.description}</p>{selectedProduct.variants?.length > 0 && <label>Ukuran<select value={variantId} onChange={(event) => { setVariantId(event.target.value); setQuantity(1); }}><option value="">Pilih ukuran</option>{selectedProduct.variants.map((variant) => <option key={variant.id} value={variant.id} disabled={!variant.stock}>{variant.size}{variant.stock ? ` · stok ${variant.stock}` : " · habis"}</option>)}</select></label>}<label>Jumlah<select value={quantity} onChange={(event) => setQuantity(Number(event.target.value))}>{Array.from({ length: Math.min(10, selectedProduct.variants?.length ? selectedProduct.variants.find((variant) => variant.id === variantId)?.stock || 0 : selectedProduct.stock) }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}</option>)}</select></label><div className="vote-total"><span>{rupiah(selectedProduct.price)} / item</span><strong>{rupiah(selectedProduct.price * quantity)}</strong></div><button className="button button-primary" type="button" disabled={orderBusy || Boolean(selectedProduct.variants?.length && !variantId)} onClick={submitOrder}>{orderBusy ? "Mengirim permintaan..." : user ? "Ajukan PO" : "Masuk untuk mengajukan PO"}</button><small>Admin akan meninjau permintaan. Pembayaran QRIS tersedia setelah PO disetujui.</small></section></div>}
    </section>
  );
}

function AboutPage({ onJoin, id }) {
  return <section id={id} className={`section-wrap about-page home-anchor-section${id ? " home-scroll-reveal" : ""}`}><div className="about-cover"><span className="eyebrow">RUANG UNTUK SEMUA BARIS</span><h1>Tentang Rekap Baris</h1><p>Rekap Baris adalah platform digital untuk membuat pengelolaan event, kompetisi, dukungan komunitas, dan ticketing lebih sederhana.</p><button className="button button-primary button-large" onClick={onJoin} type="button">Bertumbuh bersama <ArrowRight size={16} /></button><div className="about-orbit"><img src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" /></div></div><div className="about-values"><div><span>01 / KONEKSI</span><h3>Satu ruang untuk seluruh ekosistem event.</h3><p>Penyelenggara, peserta, juri, dan penonton dapat terhubung lewat pengalaman yang konsisten.</p></div><div><span>02 / TRANSPARANSI</span><h3>Proses yang jelas, data yang tertata.</h3><p>Moderasi event dan akun menjaga ruang publik tetap terpercaya dan nyaman digunakan.</p></div><div><span>03 / KEBERSAMAAN</span><h3>Semangat komunitas tetap menjadi pusatnya.</h3><p>Teknologi hadir untuk mendukung momen kebersamaan, bukan menggantikannya.</p></div></div></section>;
}

function EventStaffDashboard({ user, data, onEditProfile, onLogout, onRefresh, isNextApp = false }) {
  const [section, setSection] = useState("overview");
  const access = Array.isArray(data.staffAccess) ? data.staffAccess : [];
  const permissions = new Set(access.flatMap((entry) => entry.permissions || []));
  const items = [
    { id: "registrations", label: "Pendaftaran", permission: "registrations", icon: ClipboardList },
    { id: "score-edit", label: isNextApp ? "Rekap Nilai, Waktu & Penalti" : "Edit Nilai & Penalti", permission: "score-edit", icon: ShieldCheck },
    { id: "leaderboard", label: "Leaderboard", permission: "leaderboard", icon: Trophy },
    { id: "scanner", label: "QR Scanner", permission: ["registration-scanner", "ticket-scanner"], icon: ScanLine }
  ].filter((item) => Array.isArray(item.permission)
    ? item.permission.some((permission) => permissions.has(permission))
    : permissions.has(item.permission));
  const registrationAccess = access.filter((entry) => entry.permissions.includes("registrations"));
  const scoreAccess = access.filter((entry) => entry.permissions.includes("score-edit") || entry.permissions.includes("leaderboard"));
  const scannerTypes = [
    ...(permissions.has("registration-scanner") ? ["registration"] : []),
    ...(permissions.has("ticket-scanner") ? ["ticket"] : [])
  ];
  const loadParticipants = (eventId) => api(`/admin/events/${encodeURIComponent(eventId)}/participants`);
  const updateRegistrationStatus = async (id, status, reason) => {
    await api(`/admin/registrations/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, ...(reason ? { reason } : {}) })
    });
    await onRefresh?.();
  };
  const updateReregistrationStatus = async (id, status, reason) => {
    await api(`/admin/registrations/${encodeURIComponent(id)}/re-registration`, {
      method: "PATCH",
      body: JSON.stringify({ status, ...(reason ? { reason } : {}) })
    });
    await onRefresh?.();
  };
  const loadPreview = (id) => api(`/admin/registrations/${encodeURIComponent(id)}/preview`);

  return <section className="section-wrap dashboard-page organizer-dashboard event-staff-dashboard">
    <div className="organizer-dashboard-workspace">
      <aside className="organizer-sidebar" aria-label="Menu staf panitia">
        <a className="organizer-sidebar-brand" href="/" aria-label="Rekap Baris, ke beranda"><img src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" /><strong>Rekap Baris</strong><small>STAF PANITIA</small></a>
        <nav>
          <button type="button" className={section === "overview" ? "is-active" : ""} onClick={() => setSection("overview")}><LayoutDashboard size={17} />Ringkasan</button>
          {items.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={section === id ? "is-active" : ""} onClick={() => setSection(id)}><Icon size={17} />{label}</button>)}
        </nav>
        <div className="organizer-sidebar-footer">
          <button type="button" onClick={onEditProfile}><UserRound size={16} />Profil</button>
          <button type="button" onClick={onLogout}><LogOut size={16} />Keluar</button>
        </div>
      </aside>
      <main className="organizer-dashboard-content">
        <DashboardAccountHeader user={user} onProfile={onEditProfile} />
        {section === "overview" && <>
          <div className="organizer-dashboard-metrics">
            <article><span>Event yang ditugaskan</span><strong>{access.length}</strong><CalendarDays size={19} /></article>
            <article><span>Akses tersedia</span><strong>{items.length}</strong><ShieldCheck size={19} /></article>
          </div>
          <article className="dashboard-panel organizer-dashboard-panel">
            <div className="panel-heading"><div><span className="eyebrow">RUANG KERJA STAF</span><h3>Event yang ditugaskan</h3></div><Users size={18} /></div>
            {access.length ? access.map(({ event, division, permissions: eventPermissions }) => <div className="member-dashboard-row" key={event.id}>
              <strong>{event.name}</strong><span>{division.replaceAll("_", " ")}</span>
              <small>{event.institution} · {event._count?.registrations || 0} tim · {eventPermissions.join(", ")}</small>
            </div>) : isNextApp && <p className="empty-inline">Belum ada event yang ditugaskan ke akun ini. Hubungi penyelenggara jika Anda seharusnya memiliki akses.</p>}
          </article>
        </>}
        {section === "registrations" && permissions.has("registrations") && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat pendaftaran...</span></div>}>
          <EventManagementSection
            key="event-staff-registrations"
            registrationOnly
            events={registrationAccess.map((entry) => entry.event)}
            onLoadParticipants={loadParticipants}
            onRegistrationStatus={updateRegistrationStatus}
            onRegistrationReRegistrationStatus={updateReregistrationStatus}
            onLoadRegistrationPreview={loadPreview}
          />
        </Suspense>}
        {section === "score-edit" && permissions.has("score-edit") && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat penilaian...</span></div>}>
          <ScoringModule key="event-staff-scoring" events={scoreAccess.filter((entry) => entry.permissions.includes("score-edit")).map((entry) => entry.event)} mode="recap" initialTab="master" judgeScoresReadOnly={isNextApp} canManageTierLocks={!isNextApp} />
        </Suspense>}
        {section === "leaderboard" && permissions.has("leaderboard") && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat leaderboard...</span></div>}>
          <ScoringModule key="event-staff-leaderboard" events={scoreAccess.filter((entry) => entry.permissions.includes("leaderboard")).map((entry) => entry.event)} mode="recap" initialTab="overall" />
        </Suspense>}
        {section === "scanner" && scannerTypes.length > 0 && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat pemindai QR...</span></div>}>
          <QRScanner key={scannerTypes.join("-")} onRequest={api} allowedTypes={scannerTypes} />
        </Suspense>}
      </main>
    </div>
  </section>;
}

export function MemberDashboard({ user, data, events = [], eventForm, setEventForm, onEventCreate, onEventUpdate, onEventStatus, busyId, onExploreEvents, onSelectEvent, onEditProfile, onRefresh, onLogout, transitionView, isNextApp = false, organizerSelection: requestedOrganizerSelection, onOrganizerSelectionChange }) {
  const [participantTab, setParticipantTab] = useState("dashboard");
  const [localOrganizerSelection, setLocalOrganizerSelection] = useState(() => getOrganizerDefaultSelection());
  const [organizerProfileOpen, setOrganizerProfileOpen] = useState(false);
  const [organizerSidebarCollapsed, setOrganizerSidebarCollapsed] = useState(() => isOrganizer(user) ? readDashboardSidebarCollapsed(user.role) : false);
  const organizerSelection = requestedOrganizerSelection || localOrganizerSelection;
  const organizerSection = organizerProfileOpen ? "profile" : organizerSelection?.section || "summary";
  const organizerMenu = ORGANIZER_MENU_ITEMS.find((menu) => menu.id === organizerSelection?.menuId) || ORGANIZER_MENU_ITEMS[0];
  const selectOrganizerMenu = (menuId, tabId) => {
    const selection = getOrganizerMenuSelection(menuId, tabId);
    setOrganizerProfileOpen(false);
    setLocalOrganizerSelection(selection);
    onOrganizerSelectionChange?.(selection);
  };
  const openOrganizerProfile = () => setOrganizerProfileOpen(true);
  useEffect(() => {
    if (!isOrganizer(user)) return;
    try {
      window.localStorage.setItem(dashboardSidebarStorageKey(user.role), String(organizerSidebarCollapsed));
    } catch (error) {
      console.warn("Preferensi sidebar dashboard tidak dapat disimpan.", error);
    }
  }, [organizerSidebarCollapsed, user?.role]);
  if (!data) return <section className="section-wrap dashboard-page"><div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat dashboard...</span></div></section>;
  if (user.role === "EVENT_STAFF") return <EventStaffDashboard user={user} data={data} onEditProfile={onEditProfile} onLogout={onLogout} onRefresh={onRefresh} isNextApp={isNextApp} />;
  if (user.role === "PARTICIPANT") return <ParticipantDashboard
    user={user}
    data={data}
    events={events}
    onSelectEvent={onSelectEvent}
    onEditProfile={onEditProfile}
    onExploreEvents={onExploreEvents}
    onLogout={onLogout}
    transitionView={transitionView}
  />;
  if (user.role === "DEWAN_JURI") return <JuriDashboard user={user} data={data} transitionView={transitionView} onRefresh={onRefresh} onLogout={onLogout} onEditProfile={onEditProfile} />;
  if (isOrganizer(user)) {
    const organizerMenus = ORGANIZER_MENU_ITEMS.map((menu) => ({
      ...menu,
      ...(menu.id === "event" ? { count: data.events.length } : {}),
    }));
    const organizerPrimaryMenus = ORGANIZER_MOBILE_PRIMARY_IDS
      .map((id) => organizerMenus.find((menu) => menu.id === id))
      .filter(Boolean)
      .map((menu) => ({ ...menu, shortLabel: menu.mobileLabel }));
    const organizerSecondaryMenus = ORGANIZER_MOBILE_SECONDARY_IDS
      .map((id) => organizerMenus.find((menu) => menu.id === id))
      .filter(Boolean)
      .map((menu) => ({ ...menu, shortLabel: menu.mobileLabel }));
    const loadParticipants = async (eventId) => {
      const result = await api(`/admin/events/${encodeURIComponent(eventId)}/participants`);
      return result;
    };
    const updateRegistrationStatus = async (registrationId, status, reason) => {
      await api(`/admin/registrations/${encodeURIComponent(registrationId)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, ...(reason ? { reason } : {}) })
      });
      await onRefresh();
    };
    const updateRegistrationTier = async (eventId, registrationId, tierId) => {
      await api(`/admin/scoring/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(registrationId)}/tier`, {
        method: "PATCH",
        body: JSON.stringify({ tierId })
      });
      await onRefresh();
    };
    const updateRegistrationReRegistrationStatus = async (registrationId, status, reason) => {
      await api(`/admin/registrations/${encodeURIComponent(registrationId)}/re-registration`, {
        method: "PATCH",
        body: JSON.stringify({ status, ...(reason ? { reason } : {}) })
      });
      await onRefresh();
    };
    const loadRegistrationPreview = (registrationId) => api(`/admin/registrations/${encodeURIComponent(registrationId)}/preview`);
    return <section className={`dashboard-page dashboard-app-page organizer-dashboard organizer-dashboard-app-page${organizerSidebarCollapsed ? " is-sidebar-collapsed" : ""}`}>
    <DashboardAppSidebar
      user={user}
      roleLabel="Penyelenggara"
      activeId={organizerProfileOpen ? "profile" : organizerSelection.menuId}
      menus={organizerMenus}
      collapsed={organizerSidebarCollapsed}
      onToggleCollapsed={() => setOrganizerSidebarCollapsed((value) => !value)}
      onSelect={(id) => transitionView(() => selectOrganizerMenu(id))}
      onProfile={() => transitionView(openOrganizerProfile)}
      onLogout={onLogout}
    />
    <div className="dashboard-app-main">
      <DashboardAccountHeader user={user} onProfile={() => transitionView(openOrganizerProfile)} />
      <main className="organizer-dashboard-content">
        {!organizerProfileOpen && organizerMenu.tabs.length > 1 && <nav className="member-dashboard-tabs admin-menu-tabs" aria-label={`Tab ${organizerMenu.label}`}>
          {organizerMenu.tabs.map((tab) => <button key={tab.id} type="button" className={organizerSelection.tabId === tab.id ? "is-active" : ""} aria-current={organizerSelection.tabId === tab.id ? "page" : undefined} onClick={() => selectOrganizerMenu(organizerMenu.id, tab.id)}>{tab.label}</button>)}
        </nav>}
        {organizerSection === "summary" && <>
          <div className="organizer-dashboard-metrics">
            <article><span>Total event</span><strong>{data.events.length}</strong><CalendarDays size={19} /></article>
            <article><span>Event aktif</span><strong>{data.events.filter((event) => event.status === "APPROVED").length}</strong><BadgeCheck size={19} /></article>
            <article><span>Total pendaftar</span><strong>{data.events.reduce((sum, event) => sum + (event._count?.registrations || 0), 0)}</strong><Users size={19} /></article>
          </div>
          <article className="dashboard-panel organizer-dashboard-panel">
            <div className="panel-heading"><div><span className="eyebrow">RINGKASAN</span><h3>Event terbaru</h3></div><div className="flex items-center gap-3"><button className="text-link" type="button" onClick={() => selectOrganizerMenu("event", "create")}>Ajukan event</button><button className="text-link" type="button" onClick={() => selectOrganizerMenu("event", "events")}>Lihat semua</button></div></div>
            {data.events.slice(0, 3).map((event) => <OrganizerEventRow key={event.id} event={event} onSaved={onRefresh} />)}
            {!data.events.length && <div className="empty-inline">Belum ada event di akun ini. Ajukan event untuk mulai mengelolanya.</div>}
          </article>
        </>}
        {organizerSection === "registrations" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat pendaftaran...</span></div>}>
          <RegistrationManagement
            key="organizer-registrations"
            events={data.events}
            onLoadParticipants={loadParticipants}
            onRegistrationStatus={updateRegistrationStatus}
            onRegistrationReRegistrationStatus={updateRegistrationReRegistrationStatus}
            onRegistrationWithdrawal={async (id, withdrawn) => {
              await api(`/admin/registrations/${encodeURIComponent(id)}/withdrawal`, {
                method: "PATCH",
                body: JSON.stringify({ withdrawn })
              });
              await onRefresh?.();
            }}
            onRegistrationDelete={async (registrationId) => {
              const result = await api(`/admin/registrations/${encodeURIComponent(registrationId)}`, { method: "DELETE" });
              await onRefresh();
              return result;
            }}
            onLoadRegistrationPreview={loadRegistrationPreview}
          />
        </Suspense>}
        {organizerSection === "participant-config" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat konfigurasi peserta...</span></div>}>
          <ParticipantConfigurationSection events={data.events} />
        </Suspense>}
        {organizerSection === "attendance" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat absensi peserta...</span></div>}>
          <ParticipantAttendanceSection events={data.events} />
        </Suspense>}
        {organizerSection === "leaderboard" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat leaderboard...</span></div>}>
          <ScoringModule key="organizer-leaderboard" events={data.events} mode="recap" initialTab="overall" />
        </Suspense>}
        {organizerSection === "events" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat manajemen event...</span></div>}>
          <EventManagementSection
            key="organizer-events"
            organizerMode
            events={data.events}
            eventForm={eventForm}
            setEventForm={setEventForm}
            onEventCreate={onEventCreate}
            onEventUpdate={onEventUpdate}
            busyId={busyId}
            onEventStatus={onEventStatus}
            onLoadParticipants={loadParticipants}
            onRegistrationStatus={updateRegistrationStatus}
            onRegistrationReRegistrationStatus={updateRegistrationReRegistrationStatus}
            onLoadRegistrationPreview={loadRegistrationPreview}
            onRegistrationTierChange={updateRegistrationTier}
          />
        </Suspense>}
        {organizerSection === "staff" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat manajemen staf...</span></div>}>
          <EventStaffManagement events={data.events} onRefresh={onRefresh} />
        </Suspense>}
        {organizerSection === "ticketing-config" && <>
          <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat konfigurasi E-Tiketing...</span></div>}>
            <TicketingConfigCard events={data.events} onRequest={api} organizerMode />
          </Suspense>
        </>}
        {organizerSection === "manual-payment-verification" && <>
          <PanelTitle kicker="E-TIKETING" title="Verifikasi Tiket" text="Tinjau bukti pembayaran tiket, sesuaikan jumlah sesuai mutasi, lalu setujui atau anulir transaksi." />
          <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat verifikasi transaksi...</span></div>}>
            <ManualPaymentVerificationCard onRequest={api} organizerMode events={data.events} />
          </Suspense>
        </>}
        {organizerSection === "scanner" && <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat pemindai QR...</span></div>}><QRScanner onRequest={api} /></Suspense>}
        {organizerSection === "create" && <OrganizerEventForm eventForm={eventForm} setEventForm={setEventForm} onEventCreate={onEventCreate} busyId={busyId} />}
        {organizerSection === "profile" && <article className="dashboard-panel organizer-dashboard-panel organizer-profile-panel">
          <span className="eyebrow">PROFIL AKUN</span>
          <div className="organizer-profile-heading">
            <span>{user.avatarUrl || user.image ? <img src={user.avatarUrl || user.image} alt="" decoding="async" loading="lazy" /> : <UserRound size={24} />}</span>
            <div><h2>{user.name}</h2><p>Akun Penyelenggara</p></div>
          </div>
          <button className="button button-outline button-small" type="button" onClick={onEditProfile}>Edit Profil</button>
          <button className="button button-outline button-small mt-3" type="button" onClick={onLogout}>Logout</button>
          <dl><div><dt>Email</dt><dd>{user.email || "—"}</dd></div><div><dt>Nomor telepon</dt><dd>{user.phone || "—"}</dd></div><div><dt>Instansi</dt><dd>{user.institution || "—"}</dd></div></dl>
        </article>}
      </main>
    </div>
    <DashboardMobileNavigation
      user={user}
      roleLabel="Penyelenggara"
      activeId={organizerProfileOpen ? "profile" : organizerSelection.menuId}
      primaryMenus={organizerPrimaryMenus}
      secondaryMenus={organizerSecondaryMenus}
      onSelect={(id) => transitionView(() => selectOrganizerMenu(id))}
      onProfile={() => transitionView(openOrganizerProfile)}
      onLogout={onLogout}
    />
  </section>;
  }

  return <section className="section-wrap dashboard-page admin-recap-hud">
    <DashboardAccountHeader user={user} onProfile={onEditProfile} />
    {user.role === "PARTICIPANT" && <nav className="member-dashboard-tabs" aria-label="Menu dashboard peserta">
      <button className={participantTab === "events" ? "is-active" : ""} type="button" onClick={() => transitionView(() => setParticipantTab("events"))}>List Event</button>
      <button className={participantTab === "payments" ? "is-active" : ""} type="button" onClick={() => transitionView(() => setParticipantTab("payments"))}>Transaksi</button>
    </nav>}
    <div className="member-dashboard">
      <article className="dashboard-panel">
        <span className="eyebrow">PROFIL AKUN</span>
        <h2>{user.name}</h2>
        <p>{user.email}</p>
        {user.phone && <p>{user.phone}</p>}
        {user.institution && <p>Asal satuan: {user.institution}</p>}
      </article>
      {user.role === "PARTICIPANT" && <>
        {participantTab === "events" && <>
          <article className="dashboard-panel member-event-list">
          <div className="panel-heading"><div><span className="eyebrow">EVENT YANG DIIKUTI</span><h3>{data.registrations.length} pendaftaran</h3></div><button className="button button-outline button-small" type="button" onClick={onExploreEvents}>Cari event</button></div>
          {data.registrations.map((item) => <div className="member-event-row" key={item.id}>
            {item.event.posterUrl
              ? <img src={item.event.posterUrl} alt={`Poster ${item.event.name}`} loading="lazy" decoding="async" />
              : <div className="member-event-poster-fallback" aria-hidden="true"><CalendarDays size={20} /></div>}
            <div className="member-event-copy"><strong>{item.event.name}</strong><small>{item.event.institution || "Penyelenggara"} · {formatEventCompetitionDates(item.event)}</small><small>{item.teamName && item.teamName !== item.participantName ? `${item.participantName} · ${item.teamName}` : item.teamName || item.participantName}</small><small>{item.tierName} · {rupiah(item.registrationFee || 0)}</small>{item.event.announcement && <div className="participant-announcement"><strong>{item.event.announcement.title}</strong><p>{item.event.announcement.message}</p></div>}</div>
            <span className={`state-badge state-${item.status.toLowerCase()}`}>{item.status}</span>
          </div>)}
          {!data.registrations.length && <EmptyState icon={CalendarDays} title="Belum mengikuti event" text="Event yang Anda ikuti akan muncul di menu ini." />}
          </article>
        </>}
        {participantTab === "payments" && <article className="dashboard-panel">
          <span className="eyebrow">PEMBAYARAN</span>
          <h2>{data.payments.length} transaksi terbaru</h2>
          {data.payments.map((payment) => <div className="member-dashboard-row" key={payment.id}><strong>{payment.itemName || payment.event?.name || payment.product?.name || payment.type}</strong><span>{payment.status}</span><small>{rupiah(payment.amount)} · {new Date(payment.createdAt).toLocaleDateString("id-ID")}{payment.schedule ? ` · ${formatDate(payment.schedule.startsAt)}` : ""}</small>{payment.adminContactPhone && <small>Pesanan lunas · Hubungi admin: {payment.adminContactPhone}</small>}{payment.tickets?.map((ticket) => <small className="ticket-code" key={ticket.id}>Tiket {ticket.code} · {formatDate(ticket.schedule.startsAt)} · {ticket.status}</small>)}</div>)}
          {!data.payments.length && <p className="empty-inline">Belum ada transaksi.</p>}
        </article>}
      </>}
      {isOrganizer(user) && <article className="dashboard-panel">
        <span className="eyebrow">EVENT SAYA</span>
        <h2>{data.events.length} event</h2>
        {data.events.map((event) => <OrganizerEventRow key={event.id} event={event} onSaved={onRefresh} />)}
        {!data.events.length && <p className="empty-inline">Belum ada event di akun ini. Hubungi Tim Rekap untuk mengajukan event.</p>}
      </article>}
      {isOrganizer(user) && <OrganizerEventForm eventForm={eventForm} setEventForm={setEventForm} onEventCreate={onEventCreate} busyId={busyId} />}
    </div>
  </section>;
}

function JuriDashboard({ user, data, onRefresh, onLogout, onEditProfile }) {
  const [sidebarSection, setSidebarSection] = useState("dashboard");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [selectedTierId, setSelectedTierId] = useState("");
  const [selectedPhaseTierId, setSelectedPhaseTierId] = useState("");
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [localDrafts, setLocalDrafts] = useState({});
  const [sendingDraft, setSendingDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const events = Array.isArray(data.events) ? data.events : [];
  const selectedEvent = events.find((event) => event.id === selectedEventId);
  const eventTiers = selectedEvent?.tiers?.length
    ? selectedEvent.tiers
    : [...new Map((selectedEvent?.participants || []).map((participant) => [
      participant.tierId || "default",
      { id: participant.tierId || "default", name: participant.tierName || "Tingkat 1" }
    ])).values()];
  const selectedTier = eventTiers.find((tier) => tier.id === selectedTierId);
  const hasGrandFinal = eventTiers.some((tier) => tier.system === "GRAND_FINAL");
  const activeTier = hasGrandFinal
    ? eventTiers.find((tier) => tier.id === selectedPhaseTierId)
    : selectedTier;
  const tierParticipants = selectedEvent && activeTier
    ? selectedEvent.participants.filter((participant) => participant.phaseTierId === activeTier.id)
    : [];
  const draftEntries = Object.entries(localDrafts).flatMap(([key, draft]) => {
    const [eventId, participantId] = key.split(":");
    const event = events.find((item) => item.id === eventId);
    const participant = event?.participants.find((item) => item.id === participantId
      && item.phaseTierId === (draft.tierId || item.tierId));
    return event && participant ? [{ key, draft, event, participant }] : [];
  });
  const totalAssignedParticipants = events.reduce((total, event) => total + event.participants.length, 0);
  const completedAssessments = events.reduce((total, event) =>
    total + event.participants.filter((participant) => participant.scored).length, 0);

  const refreshLocalDrafts = () => {
    const saved = {};
    const obsoleteKeys = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith("juri-score-draft:")) continue;
      try {
        const draft = JSON.parse(localStorage.getItem(key));
        if (draft?.eventId && draft?.participantId) {
          const participant = events.find((event) => event.id === draft.eventId)
            ?.participants.find((item) => item.id === draft.participantId);
          const tierId = draft.tierId || participant?.phaseTierId || participant?.tierId || "default";
          const scopedDraft = { ...draft, tierId };
          const scopedKey = `juri-score-draft:${draft.eventId}:${draft.participantId}:${tierId}`;
          saved[`${draft.eventId}:${draft.participantId}:${tierId}`] = scopedDraft;
          if (key !== scopedKey) {
            localStorage.setItem(scopedKey, JSON.stringify(scopedDraft));
            obsoleteKeys.push(key);
          }
        }
      } catch (storageError) {
        console.error("Draft penilaian tidak dapat dibaca.", storageError);
      }
    }
    obsoleteKeys.forEach((key) => localStorage.removeItem(key));
    setLocalDrafts(saved);
  };

  useEffect(() => {
    refreshLocalDrafts();
    window.addEventListener("storage", refreshLocalDrafts);
    window.addEventListener("juri-score-drafts-updated", refreshLocalDrafts);
    return () => {
      window.removeEventListener("storage", refreshLocalDrafts);
      window.removeEventListener("juri-score-drafts-updated", refreshLocalDrafts);
    };
  }, [events]);

  const sendDraft = async (event, participant) => {
    const tierId = participant.phaseTierId || participant.tierId || "default";
    const key = `${event.id}:${participant.id}:${tierId}`;
    const draft = localDrafts[key];
    if (!draft) return;
    setSendingDraft(key);
    setDraftError("");
    try {
      const response = await fetch(`/api/juri/scoring/${encodeURIComponent(event.id)}/${encodeURIComponent(participant.id)}?tierId=${encodeURIComponent(tierId)}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scores: draft.scores })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Draft belum berhasil dikirim.");
      localStorage.removeItem(`juri-score-draft:${event.id}:${participant.id}:${tierId}`);
      refreshLocalDrafts();
      await onRefresh?.();
    } catch (requestError) {
      setDraftError(requestError.message || "Draft belum berhasil dikirim.");
    } finally {
      setSendingDraft("");
    }
  };

  if (selectedParticipant && selectedEvent) {
    return createPortal(<JuriScoringForm
      key={`${selectedEvent.id}:${selectedParticipant.id}:${selectedParticipant.phaseTierId || selectedParticipant.tierId}`}
      eventId={selectedEvent.id}
      participantId={selectedParticipant.id}
      tierId={selectedParticipant.phaseTierId || selectedParticipant.tierId}
      onBack={() => setSelectedParticipant(null)}
      onSaved={onRefresh}
    />, document.body);
  }

  return <section className="section-wrap dashboard-page juri-dashboard">
    <div className="dashboard-heading juri-dashboard-heading">
      <div className="juri-dashboard-heading-actions">
        {selectedParticipant && <button className="button button-outline" type="button" onClick={() => setSelectedParticipant(null)}><ArrowRight className="juri-back-arrow" size={15} />Kembali ke peserta</button>}
        {!selectedParticipant && selectedTier && <button className="button button-outline" type="button" onClick={() => setSelectedTierId("")}><ArrowRight className="juri-back-arrow" size={15} />Kembali ke tingkatan</button>}
        {!selectedParticipant && selectedEvent && !selectedTier && <button className="button button-outline" type="button" onClick={() => { setSelectedEventId(""); setSelectedTierId(""); }}><ArrowRight className="juri-back-arrow" size={15} />Kembali ke event</button>}
      </div>
    </div>
    <div className="juri-workspace">
      <aside className="juri-sidebar" aria-label="Menu akun juri">
        <a className="juri-sidebar-brand" href="/" aria-label="Rekap Baris, ke beranda"><img src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" /><strong>Rekap Baris</strong><small>RUANG JURI</small></a>
        <nav>
          <button type="button" className={sidebarSection === "dashboard" ? "is-active" : ""} onClick={() => {
            setSidebarSection("dashboard");
            setSelectedEventId("");
            setSelectedTierId("");
            setSelectedParticipant(null);
          }}><LayoutDashboard size={17} />Dashboard</button>
          <button type="button" className={sidebarSection === "assignments" ? "is-active" : ""} onClick={() => {
            setSidebarSection("assignments");
            setSelectedEventId("");
            setSelectedTierId("");
            setSelectedParticipant(null);
          }}><ClipboardList size={17} />Penugasan Event</button>
          <button type="button" className={sidebarSection === "drafts" ? "is-active" : ""} onClick={() => {
            setSidebarSection("drafts");
            setSelectedEventId("");
            setSelectedTierId("");
            setSelectedParticipant(null);
          }}><Clock3 size={17} />Draft Penilaian<span className="juri-sidebar-count">{draftEntries.length}</span></button>
        </nav>
        <p className="juri-sidebar-note">Draft tersimpan hanya di perangkat ini sampai berhasil dikirim ke server.</p>
        <div className="juri-sidebar-footer">
          <button type="button" onClick={onEditProfile}><UserRound size={16} />Profil / Edit Profil</button>
          <button type="button" onClick={onLogout}><LogOut size={16} />Keluar</button>
        </div>
      </aside>
      <div className="juri-workspace-main">
        <DashboardAccountHeader user={user} onProfile={onEditProfile} />
    {sidebarSection === "drafts" ? <section className="juri-event-list">
      <div className="juri-section-heading"><div><h2>Draft penilaian</h2></div><span className="juri-event-count">{draftEntries.length} draft</span></div>
      {draftError && <div className="form-alert form-alert-error" role="alert">{draftError}</div>}
      {draftEntries.length ? <div className="juri-draft-list">{draftEntries.map(({ key, draft, event, participant }) => (
        <article className="juri-draft-row" key={key}>
          <div><strong>{participant.teamName || participant.name || "Peserta"}</strong><span>{event.name} · Tingkat {participant.tierName || "1"} · Nomor {participant.number || "—"}</span><small>Nilai draft: {draft.totalScore ?? "Belum dihitung"}</small></div>
          <div>
            <button type="button" className="button button-outline button-small" onClick={() => {
              setSidebarSection("assignments");
              setSelectedEventId(event.id);
              setSelectedTierId(participant.parentTierId || participant.tierId || "default");
              setSelectedPhaseTierId(participant.phaseTierId || participant.tierId || "default");
              setSelectedParticipant(participant);
            }}>Buka penilaian</button>
            <button type="button" className="button button-primary button-small" disabled={sendingDraft === `${event.id}:${participant.id}:${participant.phaseTierId || participant.tierId || "default"}`} onClick={() => sendDraft(event, participant)}>
              {sendingDraft === key ? "Mengirim..." : <><Upload size={13} /> Kirim draft</>}
            </button>
          </div>
        </article>
      ))}</div> : <article className="dashboard-panel juri-empty-state"><Clock3 size={27} /><h3>Belum ada draft</h3><p>Draft yang belum dikirim akan muncul di sini.</p></article>}
    </section> : <>
    {sidebarSection === "dashboard" && <div className="juri-summary-grid">
      <article className="juri-summary-card hud-card"><span><ClipboardList size={16} /> Event ditugaskan</span><strong className="font-mono tabular-nums">{events.length}</strong></article>
      <article className="juri-summary-card hud-card"><span><Users size={16} /> Penilaian selesai</span><strong className="font-mono tabular-nums">{completedAssessments} / {totalAssignedParticipants}</strong></article>
      <article className="juri-summary-card hud-card"><span><Clock3 size={16} /> Draft di perangkat</span><strong className="font-mono tabular-nums">{draftEntries.length}</strong></article>
    </div>}
    {!selectedEvent && <section className="juri-event-list" aria-labelledby="juri-events-heading">
      <div className="juri-section-heading"><div><h2 id="juri-events-heading">Event untuk dinilai</h2></div><span className="juri-event-count">{events.length} event</span></div>
      {!events.length ? <article className="dashboard-panel juri-empty-state"><Trophy size={28} /><h3>Belum ada penugasan</h3><p>Event dan kategori yang ditugaskan Admin akan muncul di halaman ini.</p></article>
        : <div className="juri-event-card-grid">{events.map((event) => {
          const scoredCount = event.participants.filter((participant) =>
            participant.scored || Boolean(localDrafts[`${event.id}:${participant.id}:${participant.phaseTierId || participant.tierId || "default"}`])).length;
          return <article className={`juri-event-card event-card-consistent hud-card${selectedEventId === event.id ? " is-active" : ""}`} key={event.id}>
            <div className="juri-event-poster">{event.posterUrl ? <img src={event.posterUrl} alt="" decoding="async" loading="lazy" /> : <span>{event.name}</span>}</div>
            <div className="juri-event-card-details"><span className="eyebrow">{event.institution || "PENYELENGGARA"}</span><h3>{event.name}</h3><p><CalendarDays size={14} /> {formatEventCompetitionDates(event)}</p><span className="juri-event-participant-count">{scoredCount} dari {event.participants.length} peserta sudah dinilai</span></div>
            <div className="juri-assigned-categories">
              <strong>Tugas:</strong>
              {event.assignedCategories.map((category) => <span className="juri-category-badge" key={category}><Trophy size={12} />{category}</span>)}
              {!event.assignedCategories.length && <span className="juri-category-empty">Kategori belum tersedia</span>}
            </div>
            {!event.scoringReady && <p className="juri-readiness-notice">Peserta sudah diverifikasi. Jika tombol penilaian belum tersedia, periksa kategori dan item aktif pada konfigurasi nilai event.</p>}
            <button type="button" className="button button-primary juri-event-select-button" onClick={() => { setSidebarSection("assignments"); setSelectedEventId(event.id); setSelectedTierId(""); setSelectedPhaseTierId(""); }}>Pilih Event <ArrowRight size={14} /></button>
          </article>;
        })}</div>}
    </section>
    }
    {selectedEvent && !selectedTier && <section className="juri-tier-selection-panel">
      <div className="juri-selected-event-heading"><div><h2>{selectedEvent.name}</h2><p>Pilih tingkatan untuk melihat peserta.</p></div><span className="juri-event-count">{eventTiers.length} tingkatan</span></div>
      {eventTiers.length ? <div className="juri-tier-card-grid">{eventTiers.filter((tier) => tier.system !== "GRAND_FINAL").map((tier) => (
        <button className={`juri-tier-card${selectedTierId === tier.id ? " is-active" : ""}`} key={tier.id} type="button" onClick={() => { setSelectedTierId(tier.id); setSelectedPhaseTierId(""); }}>
          <span className="juri-tier-icon"><Trophy size={21} /></span><span><strong>{tier.name}</strong><small>{tier.participantCount ?? selectedEvent.participants.filter((participant) => participant.phaseTierId === tier.id).length} peserta</small></span><ArrowRight size={17} />
        </button>
      ))}</div> : <p className="juri-no-participants">Event ini belum memiliki tingkatan penilaian.</p>}
    </section>}
    {selectedEvent && selectedTier && hasGrandFinal && <ScoringPhaseSelector
      tiers={eventTiers}
      selectedTier={selectedTier}
      selectedTierId={selectedPhaseTierId}
      onSelect={setSelectedPhaseTierId}
    />}
    {selectedEvent && selectedTier && activeTier && <section className="juri-selected-event-panel">
      <div className="juri-selected-event-heading"><div><h2>{selectedEvent.name}</h2><p>{selectedEvent.institution} · Tingkat {activeTier.name}{hasGrandFinal ? ` · ${activeTier.system === "GRAND_FINAL" ? "GRAND FINAL" : "PENYISIHAN"}` : ""}</p></div><span className="juri-event-count">{tierParticipants.length} peserta</span></div>
      {draftError && <div className="form-alert form-alert-error" role="alert">{draftError}</div>}
      {tierParticipants.length ? <div className="juri-roster-list">{tierParticipants.map((participant) => {
        const key = `${selectedEvent.id}:${participant.id}:${participant.phaseTierId || participant.tierId || "default"}`;
        const hasDraft = Boolean(localDrafts[key]);
        const assessed = participant.scored || hasDraft;
        return         <article className="juri-roster-row hud-card" key={key}>
          <strong className="juri-roster-number font-mono tabular-nums">{participant.number}</strong>
          {participant.logoUrl
            ? <img className="juri-roster-logo" src={participant.logoUrl} alt="" decoding="async" loading="lazy" />
            : <span className="juri-roster-logo juri-roster-logo-fallback">{(participant.teamName || "P").slice(0, 1)}</span>}
          <div className="juri-roster-name"><strong>{formatSchoolTeamName({ teamName: participant.teamName, institution: participant.schoolOrigin }) || "Nama sekolah/tim belum tersedia"}</strong></div>
          <span className={`juri-scoring-badge ${assessed ? "is-done" : "is-pending"}`}>{assessed ? "Sudah dinilai" : "Belum dinilai"}</span>
          <strong className="juri-roster-total">Nilai: <span className="font-mono tabular-nums">{localDrafts[key]?.totalScore ?? participant.totalScore ?? 0}</span></strong>
          <div className="juri-roster-action">
            <button className="button button-primary button-small" onClick={() => setSelectedParticipant(participant)} type="button">{assessed ? "Lihat / Edit Nilai" : "Berikan Penilaian"} <ArrowRight size={13} /></button>
            {!participant.scoringReady && <span className="juri-readiness-notice" title={participant.scoringReadinessIssue}>{participant.scoringReadinessIssue || "Konfigurasi penilaian perlu diperiksa."}</span>}
            {hasDraft
              ? <button className="button button-outline button-small" type="button" disabled={sendingDraft === key} onClick={() => sendDraft(selectedEvent, participant)}>{sendingDraft === key ? "Mengirim..." : <><Upload size={13} /> Kirim ulang ke server</>}</button>
              : <span className={`juri-sync-status ${participant.serverSaved ? "is-synced" : "is-unsynced"}`}>{participant.serverSaved ? <><Check size={13} /> Terkirim ke server</> : <><Clock3 size={13} /> Belum dikirim</>}</span>}
          </div>
        </article>;
      })}</div> : <p className="juri-no-participants">Belum ada peserta terverifikasi pada tingkatan ini.</p>}
    </section>}
    </>}
      </div>
    </div>
  </section>;
}

function groupParticipantRegistrations(registrations) {
  const groups = new Map();
  for (const registration of registrations) {
    const eventId = registration.eventId || registration.event?.id;
    if (!eventId) continue;
    if (!groups.has(eventId)) groups.set(eventId, { id: eventId, event: registration.event || {}, registrations: [] });
    groups.get(eventId).registrations.push(registration);
  }
  return [...groups.values()];
}

function ParticipantDashboard({ user, data, events = [], onSelectEvent, onEditProfile, onExploreEvents, onLogout, onRefresh, transitionView }) {
  const [historyRoute, setHistoryRoute] = useState(() => parseParticipantHistoryRoute(window.location.search, window.location.pathname));
  const [activeSection, setActiveSection] = useState(() => parseParticipantHistoryRoute(window.location.search, window.location.pathname) ? "history" : "dashboard");
  const [registrationDetailId, setRegistrationDetailId] = useState("");
  const registrations = Array.isArray(data.registrations) ? data.registrations : [];
  const eventGroups = useMemo(() => groupParticipantRegistrations(registrations), [registrations]);
  const historyEventId = historyRoute?.eventId || "";
  const historyTierId = historyRoute?.tierId || "";
  const selectedRegistrationId = historyRoute?.registrationId || "";
  const selectedEventGroup = eventGroups.find((group) => group.id === historyEventId);
  const tiers = selectedEventGroup ? [...new Map(selectedEventGroup.registrations.map((registration) => {
    const id = registration.scoringTierId || registration.assessment?.tier?.id || registration.tierName || "default";
    return [id, {
      id,
      name: registration.assessment?.tier?.name || registration.tierName || "Tingkat 1",
      system: registration.assessment?.tier?.system || registration.tierSystem || "REGULAR"
    }];
  })).values()] : [];
  const selectedTier = tiers.find((tier) => tier.id === historyTierId) || null;
  const tierRegistrations = selectedEventGroup?.registrations.filter((registration) => (
    (registration.scoringTierId || registration.assessment?.tier?.id || registration.tierName || "default") === selectedTier?.id
  )) || [];
  const activeRegistration = tierRegistrations.find((registration) => registration.id === selectedRegistrationId) || null;
  const historyJudgeSelection = useMemo(() => {
    if (!historyRoute?.categoryId || !historyRoute?.judgeId || !activeRegistration?.assessment) return null;
    const assessment = activeRegistration.assessment;
    const configuration = assessment.configuration || {};
    const scoreEntries = assessment.participant?.scores || [];
    const category = (configuration.categories || []).find((item) => item.id === historyRoute.categoryId)
      || scoreEntries.find((item) => item.categoryId === historyRoute.categoryId) && {
        id: historyRoute.categoryId,
        name: scoreEntries.find((item) => item.categoryId === historyRoute.categoryId)?.categoryName || "Kategori"
      };
    const judge = (configuration.judges || []).find((item) => (
      [item.id, item.label, item.name].some((value) => String(value || "") === historyRoute.judgeId)
    )) || scoreEntries.flatMap((item) => item.judgeScores || [])
      .find((item) => (
        (item.judgeId && item.judgeId === historyRoute.judgeId)
        || (!item.judgeId && item.label === historyRoute.judgeId && item.label)
      ));
    if (!category || !judge) return null;
    return {
      category,
      judge: judge.judgeId && !judge.id ? { ...judge, id: judge.judgeId } : judge
    };
  }, [activeRegistration, historyRoute]);
  const historyStage = !historyTierId ? "tiers" : !selectedRegistrationId ? "teams" : "detail";
  const registrationDetail = registrations.find((registration) => registration.id === registrationDetailId) || null;
  const navigateHistoryPage = (route, { replace = false } = {}) => {
    const url = participantHistoryUrl(route);
    window.history[replace ? "replaceState" : "pushState"]({}, "", url);
    transitionView(() => {
      setActiveSection(route ? "history" : "dashboard");
      setHistoryRoute(route);
    });
  };
  const openHistory = (eventGroup) => {
    navigateHistoryPage({ eventId: eventGroup.id });
  };
  const syncHistoryRoute = () => {
    const route = parseParticipantHistoryRoute(window.location.search, window.location.pathname);
    setHistoryRoute(route);
    setActiveSection(route ? "history" : "dashboard");
  };
  useEffect(() => {
    window.addEventListener("popstate", syncHistoryRoute);
    return () => window.removeEventListener("popstate", syncHistoryRoute);
  }, []);
  const selectSection = (section) => {
    if (historyRoute) {
      window.history.pushState({}, "", "/dashboard");
      setHistoryRoute(null);
    }
    transitionView(() => {
      setActiveSection(section);
      setRegistrationDetailId("");
    });
  };
  const tabItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "events", label: "Event", icon: CalendarDays },
    { id: "registration", label: "Pendaftaran", icon: ClipboardList }
  ];
  return <section className="section-wrap dashboard-page participant-portal">
    <aside className="participant-sidebar" aria-label="Menu akun peserta">
      <a className="participant-brand" href="/" aria-label="Rekap Baris, ke beranda"><img src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" /><strong>Rekap Baris</strong></a>
      <nav>{tabItems.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={activeSection === id ? "is-active" : ""} onClick={() => selectSection(id)}><Icon size={17} />{label}</button>)}</nav>
      <div className="participant-sidebar-footer">
        <button type="button" className={activeSection === "profile" ? "is-active" : ""} onClick={() => selectSection("profile")}><UserRound size={16} />Profil</button>
        <button type="button" onClick={onLogout}><LogOut size={16} />Keluar</button>
      </div>
    </aside>
    <div className="participant-portal-main">
      <DashboardAccountHeader user={user} onProfile={() => selectSection("profile")} />
      {activeSection === "dashboard" && <>
        <section className="participant-dashboard-content">
          <div className="participant-dashboard-section-heading"><div><h2>Event yang Diikuti</h2><p>Event dan pasukan yang terdaftar pada akun Anda.</p></div></div>
          {eventGroups.length
            ? <div className="participant-joined-grid">{eventGroups.map((group) => <ParticipantJoinedEventCard key={group.id} group={group} onHistory={openHistory} />)}</div>
            : <div className="participant-dashboard-empty"><Trophy size={25} /><h2>Belum ada event yang diikuti</h2><p>Jelajahi daftar event dan daftarkan pasukan Anda untuk mulai mengikuti perlombaan.</p><button className="button button-primary" type="button" onClick={() => selectSection("events")}>Cari Event <ArrowRight size={14} /></button></div>}
        </section>
      </>}
      {activeSection === "events" && <section className="participant-content-card participant-event-catalog">
        <div className="participant-section-heading"><div><h2>Event yang tersedia</h2><p>Pilih event untuk mendaftarkan pasukan.</p></div><button className="button button-outline button-small" type="button" onClick={() => selectSection("registration")}><ClipboardList size={15} />Pendaftaran Saya</button></div>
        {events.length
          ? <div className="event-grid participant-event-catalog-grid">{events.map((event, index) => {
            const completed = event.isCompleted || event.status === "COMPLETED";
            return <EventDirectoryCard key={event.id} event={event} index={index} action={completed ? "Lihat hasil" : "Lihat detail / daftar"} onClick={() => onSelectEvent?.(event)} />;
          })}</div>
          : <EmptyState icon={CalendarDays} title="Belum ada event tersedia" text="Event yang lolos verifikasi akan ditampilkan di sini." />}
      </section>}
      {activeSection === "history" && <>
        <section className="participant-content-card participant-history-workspace">
        {historyJudgeSelection && activeRegistration?.assessment ? <ReadOnlyJudgeAssessment
          assessment={activeRegistration.assessment}
          registration={activeRegistration}
          event={selectedEventGroup?.event}
          category={historyJudgeSelection.category}
          judge={historyJudgeSelection.judge}
          forceDesktopTable
          onBack={() => navigateHistoryPage({ eventId: historyEventId, tierId: historyTierId, registrationId: selectedRegistrationId })}
        /> : <>
        <button className="text-link participant-back-link" type="button" onClick={() => navigateHistoryPage(null)}><ArrowLeft size={14} /> Kembali ke Dashboard</button>
        {!selectedEventGroup ? <EmptyState icon={Trophy} title="Event tidak ditemukan" text="Kembali ke dashboard dan pilih event yang ingin dilihat nilainya." /> : <>
          <header className="participant-history-title">
            <h2>{selectedEventGroup.event.name || "Event"}{selectedTier ? ` · ${selectedTier.name}${selectedTier.system === "GRAND_FINAL" ? " · Grand Final" : ""}` : ""}</h2>
            <p>{selectedEventGroup.event.institution || "Penyelenggara"} · {formatEventCompetitionDates(selectedEventGroup.event)}{selectedEventGroup.event.location ? ` · ${selectedEventGroup.event.location}` : ""}</p>
          </header>
          {historyStage === "tiers" && <>
            <div className="participant-history-step-heading"><span>01</span><div><h3>Pilih Tingkatan</h3><p>Pilih tingkatan yang ingin dilihat penilaiannya.</p></div></div>
            <div className="participant-history-team-selector participant-history-tier-selector" aria-label="Pilih tingkatan">
              {tiers.map((tier) => <button key={tier.id} type="button" className="participant-history-tier-option" onClick={() => navigateHistoryPage({ eventId: historyEventId, tierId: tier.id })}>
                <span className="participant-history-team-icon"><Trophy size={18} /></span><strong>{tier.name}{tier.system === "GRAND_FINAL" ? " · Grand Final" : ""}</strong><small>{selectedEventGroup.registrations.filter((registration) => (registration.scoringTierId || registration.assessment?.tier?.id || registration.tierName || "default") === tier.id).length} pasukan</small>
              </button>)}
            </div>
          </>}
          {historyStage === "teams" && <>
            <button className="text-link participant-back-link" type="button" onClick={() => navigateHistoryPage({ eventId: historyEventId })}><ArrowLeft size={14} /> Kembali ke tingkatan</button>
            {!selectedTier ? <EmptyState icon={Trophy} title="Tingkatan tidak ditemukan" text="Kembali dan pilih tingkatan yang tersedia." /> : <>
              <div className="participant-history-step-heading"><span>02</span><div><h3>Pilih Pasukan / Sekolah</h3><p>{selectedTier.name} · Pilih pasukan untuk membuka rincian penilaian.</p></div></div>
            <div className="participant-history-team-selector" aria-label="Pilih pasukan">
              {tierRegistrations.map((registration) => <button key={registration.id} type="button" className="participant-history-team-option" onClick={() => {
                navigateHistoryPage({ eventId: historyEventId, tierId: historyTierId, registrationId: registration.id });
              }}>
                <span className="participant-history-team-icon"><Users size={18} /></span><strong>{registration.teamName || registration.participantName}</strong><small>{registrationStatusLabel(registration.status)}</small>
                {registration.scoringNumber && <span className="participant-history-team-number">Nomor {registration.scoringNumber}</span>}
              </button>)}
            </div>
            </>}
          </>}
          {historyStage === "detail" && <>
            <button className="text-link participant-back-link" type="button" onClick={() => navigateHistoryPage({ eventId: historyEventId, tierId: historyTierId })}><ArrowLeft size={14} /> Kembali ke daftar pasukan</button>
          {activeRegistration?.status === "APPROVED"
            ? <ParticipantAssessment registration={activeRegistration} onOpenJudge={(category, judge) => navigateHistoryPage({
              eventId: historyEventId,
              tierId: historyTierId,
              registrationId: selectedRegistrationId,
              categoryId: category.id,
              judgeId: String(judge.id || judge.label || judge.name || "")
            })} />
            : activeRegistration
              ? <div className="participant-history-pending"><Clock3 size={18} /><div><strong>Penilaian belum tersedia</strong><p>Rekap nilai akan muncul setelah pendaftaran disetujui penyelenggara.</p></div></div>
              : <EmptyState icon={Users} title="Pasukan tidak ditemukan" text="Kembali ke daftar pasukan dan pilih pasukan yang tersedia." />}
          </>}
        </>}
        </>}
        </section>
      </>}
      {activeSection === "registration" && <section className="participant-content-card participant-registration-page">
        {registrationDetail ? <>
          <div className="participant-registration-detail-heading">
            <button type="button" className="text-link" onClick={() => setRegistrationDetailId("")}><ArrowLeft size={15} /> Kembali ke Pendaftaran</button>
            <span className={`state-badge state-${String(registrationDetail.status).toLowerCase()}`}>{registrationStatusLabel(registrationDetail.status)}</span>
          </div>
          <div className="participant-registration-detail-event">
            <div className="participant-registration-detail-art">
              {registrationDetail.event?.posterUrl ? <img src={registrationDetail.event.posterUrl} alt="" decoding="async" loading="lazy" /> : <Trophy size={25} />}
            </div>
            <div><span className="eyebrow">DATA DAN DAFTAR ULANG</span><h2>{registrationDetail.event?.name || "Event"}</h2><p>{registrationDetail.teamName || registrationDetail.participantName}</p>
              <span><CalendarDays size={14} />{formatEventCompetitionDates(registrationDetail.event)}</span>
              <span><MapPin size={14} />{registrationDetail.event?.location || registrationDetail.event?.institution || "Lokasi segera diumumkan"}</span>
            </div>
          </div>
          <div className="participant-registration-detail-facts">
            <div><span>Nama penanggung jawab</span><strong>{registrationDetail.participantName || user.name}</strong></div>
            <div><span>Nama pasukan</span><strong>{registrationDetail.teamName || "—"}</strong></div>
            <div><span>Tingkatan</span><strong>{registrationDetail.assessment?.tier?.name || registrationDetail.tierName || "Tingkat 1"}</strong></div>
            <div><span>Organisasi / sekolah</span><strong>{user.institution || "Belum diisi di profil"}</strong></div>
            <div><span>Jumlah personil</span><strong>{registrationDetail.rosterMembers?.length || 0}</strong></div>
          </div>
          {registrationDetail.status === "APPROVED"
            ? <ParticipantRosterEditor
              key={`${registrationDetail.id}:${registrationDetail.teamLogoKey || ""}:${registrationDetail.supportingDocumentKey || ""}:${registrationDetail.rosterMembers?.map((member) => `${member.id}:${member.updatedAt}`).join("|") || ""}`}
              registrationId={registrationDetail.id}
              teamLogoKey={registrationDetail.teamLogoKey || ""}
              supportingDocumentKey={registrationDetail.supportingDocumentKey || ""}
              members={registrationDetail.rosterMembers || []}
              onSaved={onRefresh}
            />
            : <div className="participant-registration-pending-note"><Clock3 size={18} /><div><strong>Menunggu persetujuan</strong><p>Form daftar ulang personil dapat diisi setelah pendaftaran disetujui.</p></div></div>}
        </> : <>
          <div className="participant-section-heading"><div><h2>Pendaftaran</h2><p>Kelola pasukan yang terdaftar.</p></div></div>
          {eventGroups.length
            ? <div className="participant-registration-event-list">{eventGroups.map((group) => <article className="participant-registration-event-card event-card-consistent" key={group.id}>
              <div className="participant-registration-event-overview">
                <div className="participant-registration-event-art">{group.event.posterUrl ? <img src={group.event.posterUrl} alt="" decoding="async" loading="lazy" /> : <Trophy size={23} />}</div>
                <div className="participant-registration-event-copy">
                  <span className="eyebrow">EVENT TERDAFTAR</span>
                  <h3>{group.event.name || "Event"}</h3>
                  <span><CalendarDays size={14} />{formatEventCompetitionDates(group.event)}</span>
                  <span><MapPin size={14} />{group.event.location || group.event.institution || "Lokasi segera diumumkan"}</span>
                </div>
              </div>
              <div className="participant-registration-team-list">
                {group.registrations.map((registration) => <div className="participant-registration-team-row" key={registration.id}>
                  <div><strong>{registration.teamName || registration.participantName}</strong><small>{registration.assessment?.tier?.name || registration.tierName || "Tingkat 1"}</small></div>
                  <span className={`state-badge state-${String(registration.status).toLowerCase()}`}>{registrationStatusLabel(registration.status)}</span>
                  <button type="button" className="button button-outline button-small" onClick={() => setRegistrationDetailId(registration.id)}>Data dan Daftar Ulang <ArrowRight size={14} /></button>
                  {registration.status === "APPROVED" && registration.receiptNumber && <a className="button button-outline button-small" href={`/api/participant/registrations/${encodeURIComponent(registration.id)}/receipt`}><Download size={14} />Unduh Kwitansi Resmi (PDF)</a>}
                </div>)}
              </div>
            </article>)}</div>
            : <EmptyState icon={ClipboardList} title="Belum ada pendaftaran" text="Pendaftaran pasukan Anda akan muncul di halaman ini." />}
        </>}
      </section>}
      {activeSection === "profile" && <section className="participant-content-card participant-profile-page">
        <div className="participant-section-heading"><div><h2>Profil peserta</h2></div></div>
        <div className="participant-profile-details"><div className="participant-profile-avatar">{user.avatarUrl || user.image ? <img src={user.avatarUrl || user.image} alt="" decoding="async" loading="lazy" /> : <UserRound size={30} />}</div><div><h3>{user.name}</h3><span className={`state-badge state-${String(user.status).toLowerCase()}`}>{registrationStatusLabel(user.status)}</span></div></div>
        <button className="button button-outline button-small" type="button" onClick={onEditProfile}>Edit Profil</button>
        <dl><div><dt>Email</dt><dd>{user.email || "—"}</dd></div><div><dt>Nomor telepon</dt><dd>{user.phone || "—"}</dd></div><div><dt>Asal satuan</dt><dd>{user.institution || "Belum diisi"}</dd></div></dl>
      </section>}
    </div>
  </section>;
}

function ParticipantJoinedEventCard({ group, onHistory }) {
  const approved = group.registrations.find((registration) => registration.status === "APPROVED");
  const status = approved ? "APPROVED" : group.registrations[0]?.status || "PENDING";
  return <article className="participant-joined-card event-card-consistent">
    <div className="participant-joined-art">
      {group.event.posterUrl ? <img src={group.event.posterUrl} alt={`Poster ${group.event.name || "event"}`} loading="lazy" decoding="async" /> : <div className="participant-event-placeholder"><Trophy size={30} /><span>REKAP BARIS</span></div>}
      <span className={`state-badge participant-joined-status state-${String(status).toLowerCase()}`}>{registrationStatusLabel(status)}</span>
      <span className="participant-joined-count">{group.registrations.length} tim terdaftar</span>
    </div>
    <div className="participant-joined-copy">
      <h2>{group.event.name || "Event"}</h2>
      <span><CalendarDays size={14} />{formatEventCompetitionDates(group.event)}</span>
      <span><MapPin size={14} />{group.event.location || group.event.institution || "Lokasi segera diumumkan"}</span>
      <div className="participant-joined-teams">{group.registrations.map((registration) => <span key={registration.id}>
        <button className="participant-joined-team-link" type="button" onClick={() => onHistory(group, registration)}>{registration.teamName || registration.participantName}</button>
        <small>{registration.assessment?.tier?.name || registration.tierName || "Tingkat 1"}{registration.tierSystem === "GRAND_FINAL" ? " · Grand Final" : ""}</small>
        <em className={`participant-team-status is-${String(registration.status).toLowerCase()}`}>{registrationStatusLabel(registration.status)}</em>
      </span>)}      </div>
      <div className="participant-joined-actions">
        {approved
          ? <button className="participant-joined-score" type="button" onClick={() => onHistory(group, approved)}>Lihat Penilaian · Tingkatan yang Diikuti<ArrowRight size={15} /></button>
          : <span className="participant-joined-score is-disabled">Penilaian tersedia setelah pendaftaran disetujui</span>}
      </div>
    </div>
  </article>;
}

function ParticipantAssessment({ registration, onOpenJudge }) {
  const [voiceNotes, setVoiceNotes] = useState([]);
  const [voiceNotesError, setVoiceNotesError] = useState("");
  const [expiredVoiceNotes, setExpiredVoiceNotes] = useState({});
  useEffect(() => {
    let active = true;
    let inFlight = false;
    const loadVoiceNotes = async () => {
      if (inFlight || registration.status !== "APPROVED") return;
      inFlight = true;
      try {
        const result = await api(`/participant/registrations/${encodeURIComponent(registration.id)}/voice-notes`);
        if (active) {
          setVoiceNotes(Array.isArray(result.voiceNotes) ? result.voiceNotes : []);
          setVoiceNotesError("");
        }
      } catch (requestError) {
        if (active) setVoiceNotesError(requestError.message || "Voice note koreksian tidak dapat dimuat.");
      } finally {
        inFlight = false;
      }
    };
    loadVoiceNotes();
    const stopPolling = startVisiblePolling({
      documentRef: document,
      windowRef: window,
      intervalMs: 15000,
      task: loadVoiceNotes,
    });
    return () => {
      active = false;
      stopPolling();
    };
  }, [registration.id, registration.status]);

  const assessment = registration.assessment;
  if (assessment?.error) return <div className="form-alert form-alert-error" role="alert">{assessment.error}</div>;
  if (!assessment) return <EmptyState icon={Trophy} title="Riwayat nilai belum tersedia" text={registration.status === "APPROVED" ? "Penilaian event ini belum dikonfigurasi atau belum tersedia." : "Riwayat nilai akan tersedia setelah pendaftaran disetujui."} />;
  const configuration = assessment.configuration || {};
  const participant = assessment.participant || {};
  const scoreEntries = Array.isArray(participant.scores) ? participant.scores : [];
  const configuredCategories = Array.isArray(configuration.categories)
    ? configuration.categories.filter((category) => category && typeof category === "object" && typeof category.id === "string")
    : [];
  const categories = configuredCategories.length ? configuredCategories : [...new Map(scoreEntries.map((score) => [
    score.categoryId,
    { id: score.categoryId, name: score.categoryName || "Kategori" }
  ])).values()];
  const judges = Array.isArray(configuration.judges)
    ? configuration.judges.filter((judge) => judge && typeof judge === "object")
    : [];
  const penalties = Array.isArray(participant.penalties) ? participant.penalties : [];
  const overall = assessment.overall;
  const scoreFormulas = Array.isArray(configuration.settings?.scoreFormula?.formulas)
    ? configuration.settings.scoreFormula.formulas
    : [];
  const rankings = Array.isArray(assessment.rankings) ? assessment.rankings : [];
  const categoryScore = (categoryId) => (Array.isArray(participant.categoryTotals) ? participant.categoryTotals.find((item) => item.id === categoryId) : null);
  const categoryRows = categories.map((category) => {
    const criteria = scoreEntries.filter((criterion) => criterion.categoryId === category.id);
    const categoryJudges = new Map();
    for (const judge of judges) {
      if (filterCriteriaForJudge(criteria, judge, categories).length) {
        const label = judge.label || judge.name || "";
        categoryJudges.set(judge.id || label, judge);
      }
    }
    for (const criterion of criteria) {
      for (const score of criterion.judgeScores || []) {
        const key = score.judgeId || score.label;
        if (!key || categoryJudges.has(key)) continue;
        const judge = {
          id: score.judgeId || "",
          judgeId: score.judgeId || null,
          label: score.label || score.judgeId || "Juri",
          categoryIds: []
        };
        if (filterCriteriaForJudge(criteria, judge, categories).length) categoryJudges.set(key, judge);
      }
    }
    return { ...category, criteria, judges: [...categoryJudges.values()] };
  });
  const judgeAssignments = categoryRows.flatMap((category) => category.judges.map((judge) => ({
    category,
    judge,
    key: `${category.id}:${judge.id || judge.label || judge.name}`
  })));
  const voiceNotesByJudge = [...voiceNotes.reduce((groups, voiceNote) => {
    const key = voiceNote.judgeId || voiceNote.judgeLabel;
    const group = groups.get(key) || { name: voiceNote.judgeName, notes: [] };
    group.notes.push(voiceNote);
    groups.set(key, group);
    return groups;
  }, new Map()).values()];
  const formatScore = (value) => value === null || value === undefined
    ? "—"
    : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(Number(value) || 0);
  const participantRankingPublished = assessment.participantRankingPublished === true;
  const publishedRankings = participantRankingPublished ? dedupeParticipantRankings(rankings) : [];
  const overallRanking = publishedRankings.find((ranking) => ranking.kind === "overall");
  const categoryRankings = publishedRankings.filter((ranking) => ranking.kind === "category");
  const awardRankings = publishedRankings.filter((ranking) => ranking.kind === "award");
  const maxScore = scoreEntries.reduce((sum, criterion) => (
    sum + criterion.maxScore * criterion.expected * criterion.weight
  ), 0);
  const submittedScore = scoreEntries.reduce((sum, criterion) => (
    sum + criterion.total * criterion.weight
  ), 0);
  const totalScore = overall?.total ?? submittedScore - (configuration.settings?.scoreFormula?.subtractPenalties === false ? 0 : participant.penaltyTotal || 0);
  const performancePercent = maxScore > 0 ? Math.max(0, Math.min(100, totalScore / maxScore * 100)) : null;
  const formulaScore = (formula) => {
    if (formula.type === "Nilai Akhir") return totalScore;
    const rankedTotal = rankings.find((ranking) => ranking.name === formula.type)?.participant?.rankingTotal;
    if (rankedTotal !== null && rankedTotal !== undefined) return rankedTotal;
    if (!Array.isArray(formula.terms) || !formula.terms.length) return null;
    return formula.terms.reduce((sum, term) => {
      const value = term.kind === "penalty" && term.value === "total"
        ? participant.penaltyTotal || 0
        : term.kind === "category"
          ? categoryScore(term.value)?.total || 0
          : 0;
      return sum + (term.kind === "penalty" ? -value : value);
    }, 0);
  };
  const formulaIcon = (type) => {
    const label = String(type || "").toLocaleLowerCase("id-ID");
    if (label.includes("pbb")) return Medal;
    if (label.includes("varfor")) return Sparkles;
    if (label.includes("danton")) return Megaphone;
    if (label.includes("kostum")) return Shirt;
    return Trophy;
  };
  return <div className="participant-assessment">
    <div className="participant-assessment-heading"><span className="participant-assessment-trophy"><Trophy size={19} /></span><div><h3>Ringkasan Nilai Event</h3><p>{registration.teamName || registration.participantName} · {assessment.tier?.name || registration.tierName || "Tingkat 1"}</p></div><span className={`participant-score-state${participant.complete ? " is-complete" : ""}`}>{participant.complete ? "Nilai lengkap" : "Penilaian berlangsung"}</span></div>
    <section className="participant-performance-summary hud-card">
      <div className="participant-performance-meta">
        <article className="hud-card"><span><Clock3 size={15} /> Waktu tampil</span><strong>{participant.performanceTime || "Belum dicatat"}</strong></article>
        <article className="participant-performance-display-number hud-card"><span><ClipboardList size={15} /> Nomor tampil</span><strong>{registration.scoringNumber ?? "—"}</strong></article>
      </div>
      <div className="participant-performance-progress hud-card">
        <strong className="participant-performance-gauge-title">Nilai Akhir</strong>
        <HudRadialGauge
          score={formatScore(totalScore)}
          progress={performancePercent || 0}
          percent={performancePercent === null ? "PERSENTASE BELUM ADA" : `${performancePercent.toFixed(1)}%`}
        />
        <span className="participant-performance-percent">dari nilai maksimal {formatScore(maxScore)}</span>
      </div>
      <div className="participant-performance-penalties hud-card hud-card-danger">
        <article><span><ShieldCheck size={16} /> Total pinalti</span><strong>−{formatScore(participant.penaltyTotal || 0)}</strong></article>
        {penalties.length ? <ul>{penalties.map((penalty) => <li key={penalty.id}><span>{penalty.name}{penalty.quantity > 1 ? ` × ${penalty.quantity}` : ""}</span><strong>−{formatScore(penalty.total)}</strong></li>)}</ul> : <small>Tidak ada pinalti tercatat.</small>}
      </div>
    </section>
    <section className="participant-score-type-grid" aria-label="Ringkasan jenis nilai">
      {scoreFormulas.length ? scoreFormulas.map((formula) => {
        const FormulaIcon = formulaIcon(formula.type);
        return <article className="participant-score-type-card hud-card" key={formula.id || formula.type}>
        <span className="participant-score-type-icon"><FormulaIcon size={17} /></span>
        <div><small>{formula.type}</small><strong>{formatScore(formulaScore(formula))}</strong></div>
      </article>;
      }) : <article className="participant-score-type-card hud-card">
        <span className="participant-score-type-icon"><Trophy size={17} /></span>
        <div><small>Nilai Akhir</small><strong>{formatScore(totalScore)}</strong></div>
      </article>}
    </section>
    <section className="participant-ranking-card hud-card" aria-label="Peringkat sementara">
      <header className="participant-ranking-card-header">
        <span className="participant-ranking-card-icon"><Trophy size={19} /></span>
        <div><h3>Peringkat Sementara</h3><p>{participantRankingPublished ? "Peringkat tingkatan ini telah dibuka oleh panitia." : "Posisi peringkat belum ditampilkan."}</p></div>
        <span className={`participant-ranking-status${participantRankingPublished ? " is-open" : ""}`}>{participantRankingPublished ? "Terbuka" : "Tertutup"}</span>
      </header>
      {participantRankingPublished
        ? <>
          <div className={`participant-ranking-hero${overallRanking?.participant?.rank === 1 ? " is-first" : ""}`}>
            <div><small>NILAI AKHIR KESELURUHAN</small><strong>{formatScore(totalScore)}</strong></div>
            <span className={`participant-ranking-badge${overallRanking?.participant?.rank === 1 ? " is-first" : ""}`}>
              {overallRanking?.participant?.rank != null ? `#${overallRanking.participant.rank}` : "Belum berperingkat"}
            </span>
          </div>
          {categoryRankings.length > 0 && <section className="participant-ranking-section">
            <h4>Peringkat Kategori</h4>
            <div className="participant-ranking-grid">
              {categoryRankings.map((ranking) => <article className="participant-ranking-item" key={ranking.id}>
                <span>{ranking.name}</span><strong className={`participant-ranking-badge${ranking.participant.rank === 1 ? " is-first" : ""}`}>#{ranking.participant.rank}</strong>
              </article>)}
            </div>
          </section>}
          {awardRankings.length > 0 && <section className="participant-ranking-section">
            <h4>Kategori Terbaik / Penghargaan</h4>
            <div className="participant-ranking-grid">
              {awardRankings.map((ranking) => <article className="participant-ranking-item" key={ranking.id}>
                <span>{ranking.name}</span><strong className={`participant-ranking-badge${ranking.participant.rank === 1 ? " is-first" : ""}`}>#{ranking.participant.rank}</strong>
              </article>)}
            </div>
          </section>}
        </>
        : <p className="participant-ranking-closed">Peringkat sementara sedang ditutup oleh panitia. Rincian nilai juri tetap dapat Anda lihat di atas.</p>}
    </section>
    {!categoryRows.length ? <EmptyState icon={Trophy} title="Format penilaian belum tersedia" text="Penyelenggara belum menerapkan format penilaian pada tingkatan ini." /> : <section className="participant-score-details hud-card">
      <div className="participant-score-details-heading"><div><span className="eyebrow">RINCIAN PENILAIAN</span><h3>Detail Penilaian</h3></div></div>
      <div className="participant-judge-card-grid">
      {judgeAssignments.length
        ? judgeAssignments.map(({ category, judge, key }) => {
          const label = judge.label || judge.name;
          return <button className="participant-judge-card hud-card" key={key} type="button" onClick={() => onOpenJudge?.(category, judge)}>
          <span className="participant-judge-avatar"><UserRound size={19} /></span>
          <span className="participant-judge-name"><strong>{label || "Juri"}</strong><small>Juri yang ditugaskan</small></span>
          <span className="participant-judge-open-label">Lihat penilaian <ArrowRight size={15} /></span>
          </button>;
        })
        : <p className="empty-inline">Belum ada juri yang ditugaskan untuk penilaian ini.</p>}
      </div>
    </section>}
    <section className="participant-voice-notes hud-card" aria-labelledby={`voice-notes-${registration.id}`}>
      <header><span><Mic size={17} /></span><div><h3 id={`voice-notes-${registration.id}`}>Koreksian Voice Note Dewan Juri</h3><p>Rekaman dikelompokkan berdasarkan juri dan tersedia selama 7 hari.</p></div></header>
      {voiceNotesError && <p className="participant-voice-notes-error" role="status">{voiceNotesError}</p>}
      {voiceNotesByJudge.length
        ? voiceNotesByJudge.map((group, index) => <section className="participant-voice-note-judge" key={group.notes[0]?.judgeId || group.name || index}>
          <h4>{group.name || "Dewan Juri"}</h4>
          {group.notes.map((voiceNote) => {
            const expiresAt = new Date(voiceNote.expiresAt);
            const daysLeft = Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / 86400000));
            const audioUrl = `/api/participant/voice-notes/${encodeURIComponent(voiceNote.id)}/audio`;
            const expired = expiredVoiceNotes[voiceNote.id] || expiresAt.getTime() <= Date.now();
            return <article className="participant-voice-note-item" key={voiceNote.id}>
              <div><strong>{voiceNote.categoryLabel || voiceNote.judgeLabel || "Koreksian penilaian"}</strong>
                <span>Direkam {new Date(voiceNote.createdAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</span>
                <small>{daysLeft > 0 ? `Dihapus otomatis dalam ${daysLeft} hari` : "Akan dihapus otomatis dalam waktu dekat"}</small>
              </div>
              {expired
                ? <p className="participant-voice-note-expired">Audio tidak tersedia. Voice note dihapus otomatis setelah 7 hari.</p>
                : <audio controls preload="none" src={audioUrl} onError={() => setExpiredVoiceNotes((current) => ({ ...current, [voiceNote.id]: true }))}>Browser tidak mendukung pemutar audio.</audio>}
              {!expired && <a className="participant-voice-note-download" href={`${audioUrl}?download=1`}><Download size={15} />Download</a>}
            </article>;
          })}
        </section>)
        : <p className="participant-voice-notes-empty">Belum ada voice note koreksian. Rekaman yang kedaluwarsa akan terhapus otomatis setelah 7 hari dan tidak lagi ditampilkan.</p>}
      <small className="participant-voice-notes-retention">Rekaman yang melewati masa aktif dihapus dari server; unduh jika ingin menyimpannya.</small>
    </section>
  </div>;
}

function localDateValue(value) {
  return dateInputValue(value);
}

function OrganizerEventRow({ event, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [registrations, setRegistrations] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [registrationError, setRegistrationError] = useState("");
  const [form, setForm] = useState({
    name: event.name,
    description: event.description,
    location: event.location,
    posterUrl: event.posterUrl,
    tiers: (mergeEventTierDetails(
      event.scoringConfiguration?.tiers,
      event.scoringConfiguration?.eventDetails?.registrationTiers
    ).length
      ? mergeEventTierDetails(
        event.scoringConfiguration?.tiers,
        event.scoringConfiguration?.eventDetails?.registrationTiers
      )
      : [{
      id: "default",
      name: "Tingkat 1",
      system: "REGULAR",
      registrationFee: 0,
      competitionDate: formatDateDdMmYyyy(event.startsAt)
    }]).map((tier) => ({
      ...tier,
      competitionDate: formatDateDdMmYyyy(tier.competitionDate || event.startsAt),
      registrationFee: tier.registrationFee ?? 0
    }))
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loadRegistrations = async () => {
    setReviewBusy(true);
    setRegistrationError("");
    try {
      const result = await api(`/admin/events/${encodeURIComponent(event.id)}/participants`);
      setRegistrations(result.registrations);
    } catch (requestError) {
      setRegistrationError(requestError.message);
    } finally {
      setReviewBusy(false);
    }
  };
  const reviewRegistration = async (registrationId, status) => {
    setReviewBusy(true);
    setRegistrationError("");
    try {
      await api(`/admin/registrations/${encodeURIComponent(registrationId)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      await loadRegistrations();
      await onSaved();
    } catch (requestError) {
      setRegistrationError(requestError.message);
    } finally {
      setReviewBusy(false);
    }
  };
  const save = async (e) => {
    e.preventDefault(); setError("");
    const tierNameSystems = form.tiers.map((tier) =>
      `${tier.name.trim().toLocaleLowerCase("id-ID")}|${tier.system || tier.systemType || "REGULAR"}`
    );
    if (new Set(tierNameSystems).size !== tierNameSystems.length) {
      setError("Nama tingkatan dalam sistem yang sama tidak boleh duplikat.");
      return;
    }
    if (form.tiers.some((tier) => !isValidDateDdMmYyyy(tier.competitionDate))) {
      setError("Tanggal Perlombaan setiap tingkatan wajib menggunakan format dd-mm-yyyy.");
      return;
    }
    setBusy(true);
    try {
      const { posterFile, ...fields } = form;
      await api(`/events/${event.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...fields,
          tiers: form.tiers.map((tier) => ({ ...tier, registrationFee: Number(tier.registrationFee || 0) }))
        })
      });
      if (posterFile) {
        try {
          if (!["image/jpeg", "image/png", "image/webp"].includes(posterFile.type)) throw new Error("Poster harus JPEG, PNG, atau WebP.");
          const compressedPoster = await compressImageFile(posterFile);
          if (compressedPoster.size > 5 * 1024 * 1024) throw new Error("Ukuran poster maksimal 5 MB.");
          await api(`/events/${event.id}/poster`, { method: "PUT", headers: { "Content-Type": compressedPoster.type }, body: compressedPoster });
        } catch (uploadError) {
          setEditing(false); setError(`Detail event tersimpan, tetapi poster gagal diunggah: ${uploadError.message}`); await onSaved(); return;
        }
      }
      setEditing(false); setForm({ ...form, posterFile: null }); await onSaved();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  };
  return <div className="organizer-event-row">
    <EventRowCard
      status={event.isCompleted || event.status === "COMPLETED" ? "Selesai" : event.status === "APPROVED" ? "Terverifikasi" : event.status === "REJECTED" ? "Ditolak" : "Menunggu verifikasi"}
      statusTone={event.isCompleted || event.status === "COMPLETED" ? "completed" : event.status === "APPROVED" ? "active" : "upcoming"}
      category={event.category || event.institution || "Event"}
      title={event.name}
      metadata={[
        <><CalendarDays size={14} />{formatEventCompetitionDates(event)}</>,
        <><MapPin size={14} />{event.location || event.institution || "Lokasi belum ditentukan"}</>,
      ]}
      metrics={[
        { label: "pendaftar", value: event._count?.registrations ?? 0 },
        { label: "tanggal", value: event.schedules?.length ?? 0 },
      ]}
      actions={<div className="event-row-action-stack">
        <IconButton
          icon={editing ? X : Pencil}
          variant={editing ? "neutral" : "edit"}
          label={editing ? `Tutup editor event ${event.name}` : `Edit detail event ${event.name}`}
          className="event-row-cta"
          onClick={() => setEditing((value) => !value)}
        />
        <IconButton
          icon={reviewBusy ? LoaderCircle : registrations === null ? Users : X}
          variant={registrations === null ? "view" : "neutral"}
          label={reviewBusy ? `Memuat pendaftar event ${event.name}` : registrations === null ? `Verifikasi pendaftar event ${event.name}` : `Tutup daftar pendaftar event ${event.name}`}
          className="event-row-cta"
          disabled={reviewBusy}
          onClick={() => registrations === null ? loadRegistrations() : setRegistrations(null)}
        />
      </div>}
    />
    {registrationError && <div className="form-alert form-alert-error" role="alert">{registrationError}</div>}
    {registrations && <div className="organizer-registration-list">
      {!registrations.length && <p className="empty-inline">Belum ada pendaftaran untuk event ini.</p>}
      {registrations.map((registration) => <div className="organizer-registration-row" key={registration.id}>
        <div><strong>{registration.teamName || registration.participantName}</strong><small>{registration.tierName} · {rupiah(registration.registrationFee || 0)} · {registration.user?.name || registration.participantName}</small>
          {registration.user?.email && <small>{registration.user.email}</small>}
          {registration.user?.phone && <small>{registration.user.phone}</small>}
          {registration.hasPaymentProof && <a className="event-proof-link" href={`/api/registrations/${encodeURIComponent(registration.id)}/payment-proof`} target="_blank" rel="noreferrer">Lihat bukti pembayaran</a>}
        </div>
        <span className={`state-badge state-${registration.status.toLowerCase()}`}>{registration.status}</span>
        {registration.status === "PENDING" && <div className="row-actions">
          <IconButton icon={Check} variant="approve" label={`Setujui pendaftaran ${registration.teamName || registration.participantName}`} disabled={reviewBusy} onClick={() => reviewRegistration(registration.id, "APPROVED")} />
          <IconButton icon={X} variant="danger" label={`Tolak pendaftaran ${registration.teamName || registration.participantName}`} disabled={reviewBusy} onClick={() => reviewRegistration(registration.id, "REJECTED")} />
        </div>}
      </div>)}
    </div>}
    {editing && <form className="organizer-edit-form" onSubmit={save}>{error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
      <label>Nama event<input required minLength="3" maxLength="150" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label>Lokasi<input maxLength="200" value={form.location || ""} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label>
      {form.posterUrl && <img className="event-poster-preview" src={form.posterUrl} alt={`Poster ${form.name}`} decoding="async" loading="lazy" />}
      <label className="form-wide">Poster event<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setForm({ ...form, posterFile: e.target.files?.[0] || null })} /><small>Unggah JPEG, PNG, atau WebP; maksimal 5 MB.</small></label>
      <label>Deskripsi<textarea maxLength="3000" rows="3" value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <div className="event-date-list">
        <strong>Tingkatan Perlombaan</strong>
        {form.tiers.map((tier, index) => <div className="event-tier-draft-row" key={tier.id}>
          <label>Nama Tingkatan<input required maxLength="80" value={tier.name} onChange={(e) => setForm({ ...form, tiers: form.tiers.map((item) => item.id === tier.id ? { ...item, name: e.target.value } : item) })} /></label>
          <label>Sistem Tingkatan<select value={tier.system || "REGULAR"} onChange={(e) => setForm({ ...form, tiers: form.tiers.map((item) => item.id === tier.id ? { ...item, system: e.target.value } : item) })}><option value="REGULAR">Reguler</option><option value="GRAND_FINAL">Grand Final</option></select><small>Grand Final Menjadi Babak Penilaian Terpisah. Gunakan Nama Tingkatan Reguler Yang Sama Agar Kedua Babak Berpasangan.</small></label>
          <label>Biaya Pendaftaran<input type="number" min="0" max="100000000" value={tier.registrationFee} onChange={(e) => setForm({ ...form, tiers: form.tiers.map((item) => item.id === tier.id ? { ...item, registrationFee: e.target.value } : item) })} /></label>
          <label>Tanggal Perlombaan Tingkatan {index + 1}<DateInput required value={tier.competitionDate} onChange={(competitionDate) => setForm({ ...form, tiers: form.tiers.map((item) => item.id === tier.id ? { ...item, competitionDate } : item) })} /></label>
        </div>)}
      </div>
      <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan perubahan"}</button>
    </form>}
  </div>;
}

function OrganizerEventForm({ eventForm, setEventForm, onEventCreate, busyId }) {
  const updateTier = (tierId, field, value) => setEventForm({
    ...eventForm,
    tiers: eventForm.tiers.map((tier) => tier.id === tierId ? { ...tier, [field]: value } : tier)
  });
  return <article className="dashboard-panel organizer-event-panel"><PanelTitle kicker="PENGELOLAAN PENYELENGGARA" title="Ajukan event" text="Tim Rekap meninjau event sebelum publikasi. Hanya event akun ini yang dapat diubah." />
    <form className="event-admin-form" onSubmit={onEventCreate}>
      <label>Nama event<input required minLength="3" maxLength="150" value={eventForm.name} onChange={(event) => setEventForm({ ...eventForm, name: event.target.value })} /></label>
      <label>Asal satuan<input required minLength="2" maxLength="120" value={eventForm.institution} onChange={(event) => setEventForm({ ...eventForm, institution: event.target.value })} /></label>
      <label>Lokasi<input maxLength="200" value={eventForm.location} onChange={(event) => setEventForm({ ...eventForm, location: event.target.value })} /></label>
      <label className="form-wide">Poster event<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setEventForm({ ...eventForm, posterFile: event.target.files?.[0] || null })} /><small>Unggah JPEG, PNG, atau WebP; maksimal 5 MB.</small></label>
      <div className="event-date-list">
        <strong>Tingkatan Perlombaan</strong>
        {eventForm.tiers.map((tier, index) => <div className="event-tier-draft-row" key={tier.id}>
          <label>Nama Tingkatan<input required maxLength="80" value={tier.name} onChange={(event) => updateTier(tier.id, "name", event.target.value)} /></label>
          <label>Sistem Tingkatan<select value={tier.system || "REGULAR"} onChange={(event) => updateTier(tier.id, "system", event.target.value)}><option value="REGULAR">Reguler</option><option value="GRAND_FINAL">Grand Final</option></select><small>Grand Final Menjadi Babak Penilaian Terpisah. Gunakan Nama Tingkatan Reguler Yang Sama Agar Kedua Babak Berpasangan.</small></label>
          <label>Biaya Pendaftaran<input type="number" min="0" max="100000000" value={tier.registrationFee} onChange={(event) => updateTier(tier.id, "registrationFee", event.target.value)} /></label>
          <label>Tanggal Perlombaan Tingkatan {index + 1}<DateInput required value={tier.competitionDate} onChange={(competitionDate) => updateTier(tier.id, "competitionDate", competitionDate)} /></label>
        </div>)}
        <button className="text-link" type="button" disabled={eventForm.tiers.length >= 10} onClick={() => setEventForm({
          ...eventForm,
          tiers: [...eventForm.tiers, { id: `tier-${globalThis.crypto.randomUUID()}`, name: "", system: "REGULAR", registrationFee: 0, competitionDate: "" }]
        })}><Plus size={14} /> Tambah tingkatan</button>
      </div>
      <label className="event-description-field">Deskripsi<textarea maxLength="3000" rows="3" value={eventForm.description} onChange={(event) => setEventForm({ ...eventForm, description: event.target.value })} /></label>
      <button className="button button-primary" type="submit" disabled={busyId === "event-create"}>{busyId === "event-create" ? "Menyimpan..." : "Ajukan event"}<ArrowRight size={15} /></button>
    </form>
  </article>;
}

function dashboardSidebarStorageKey(role) {
  return `rb-dashboard-sidebar-collapsed:${role}`;
}

function readDashboardSidebarCollapsed(role) {
  try {
    return window.localStorage.getItem(dashboardSidebarStorageKey(role)) === "true";
  } catch (error) {
    console.warn("Preferensi sidebar dashboard tidak dapat dibaca.", error);
    return false;
  }
}

function DashboardHeaderAvatar({ user, onClick }) {
  const name = user?.name?.trim();
  const initials = name
    ? name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("id-ID")
    : null;
  const image = user?.avatarUrl || user?.image;

  return <button type="button" className="dashboard-header-avatar" title="Pengaturan profil" aria-label="Pengaturan profil" onClick={onClick}>
    {image ? <img src={image} alt="" decoding="async" loading="lazy" /> : initials || <UserRound size={18} aria-hidden="true" />}
  </button>;
}

function DashboardAccountHeader({ user, onProfile }) {
  return <header className="dashboard-account-header">
    <ThemeSwitcher compact className="hud-theme-switcher--nav" />
    <DashboardHeaderAvatar user={user} onClick={onProfile} />
  </header>;
}

function DashboardAppSidebar({ user, roleLabel, activeId, menus, collapsed, onToggleCollapsed, onSelect, onProfile, onLogout }) {
  const selectMenu = (id) => onSelect(id);
  return <aside className={`dashboard-app-sidebar${collapsed ? " is-collapsed" : ""}`} aria-label={`Menu ${roleLabel}`}>
    <div className="dashboard-app-sidebar-header">
      <a className="dashboard-app-brand" href="/" title="RekapBaris" aria-label="Rekap Baris, ke beranda">
        <img className="dashboard-app-brand-mark" src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" />
        <span className="dashboard-app-brand-copy"><strong>REKAPBARIS</strong><small>{roleLabel.toLocaleUpperCase("id-ID")}</small></span>
      </a>
      <button type="button" className="dashboard-app-collapse" aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"} aria-expanded={!collapsed} title={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"} onClick={onToggleCollapsed}>
        {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
      </button>
    </div>
    <nav className="dashboard-app-sidebar-nav">
      {menus.map(({ id, label, icon: Icon, count }) => <button key={id} type="button" title={label} aria-label={label} aria-current={activeId === id ? "page" : undefined} className={activeId === id ? "is-active" : ""} onClick={() => selectMenu(id)}>
        <Icon size={19} aria-hidden="true" /><span>{label}</span>{count !== undefined && <small>{count}</small>}
      </button>)}
    </nav>
    <div className="dashboard-app-sidebar-footer">
      <button type="button" title="Profil" aria-label="Profil" onClick={onProfile}><UserRound size={18} aria-hidden="true" /><span>Profil</span></button>
      <button type="button" title="Logout" aria-label="Logout" onClick={onLogout}><LogOut size={18} aria-hidden="true" /><span>Logout</span></button>
    </div>
  </aside>;
}

function DashboardMobileNavigation({ user, roleLabel, activeId, primaryMenus, secondaryMenus, onSelect, onProfile, onLogout }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const selectMenu = (id) => {
    onSelect(id);
    setDrawerOpen(false);
  };
  return createPortal(<>
    <nav className="dashboard-mobile-bottom-nav" aria-label={`Navigasi ${roleLabel}`}>
      {primaryMenus.map(({ id, shortLabel, label, icon: Icon }) => <button key={id} type="button" className={activeId === id ? "is-active" : ""} aria-current={activeId === id ? "page" : undefined} onClick={() => selectMenu(id)}>
        <Icon size={19} aria-hidden="true" /><span>{shortLabel || label}</span>
      </button>)}
      {secondaryMenus.length > 0 && <button type="button" className={secondaryMenus.some(({ id }) => id === activeId) ? "is-active" : ""} aria-expanded={drawerOpen} aria-controls="dashboard-mobile-drawer" onClick={() => setDrawerOpen(true)}>
        <SlidersHorizontal size={19} aria-hidden="true" /><span>Lainnya</span>
      </button>}
    </nav>
    {drawerOpen && secondaryMenus.length > 0 && <div className="dashboard-mobile-drawer-layer">
      <button type="button" className="dashboard-mobile-drawer-backdrop" aria-label="Tutup menu" onClick={() => setDrawerOpen(false)} />
      <aside id="dashboard-mobile-drawer" className="dashboard-mobile-drawer" role="dialog" aria-modal="true" aria-label={`Menu lainnya ${roleLabel}`}>
        <div className="dashboard-mobile-drawer-header">
          <div className="dashboard-mobile-account">
            <span className="dashboard-mobile-account-avatar">{user?.avatarUrl || user?.image ? <img src={user.avatarUrl || user.image} alt="" /> : <UserRound size={20} />}</span>
            <span><strong>{user?.name || roleLabel}</strong><small>{roleLabel}{user?.email ? ` · ${user.email}` : ""}</small></span>
          </div>
          <button type="button" className="dashboard-mobile-drawer-close" aria-label="Tutup menu" onClick={() => setDrawerOpen(false)}><X size={20} /></button>
        </div>
        <nav className="dashboard-mobile-drawer-links" aria-label="Menu sekunder">
          {secondaryMenus.map(({ id, label, icon: Icon, count }) => <button key={id} type="button" className={activeId === id ? "is-active" : ""} aria-current={activeId === id ? "page" : undefined} onClick={() => selectMenu(id)}>
            <Icon size={18} aria-hidden="true" /><span>{label}</span>{count !== undefined && <small>{count}</small>}
          </button>)}
        </nav>
        <div className="dashboard-mobile-drawer-account-actions">
          <button type="button" onClick={() => { onProfile(); setDrawerOpen(false); }}><UserRound size={18} aria-hidden="true" />Profil</button>
          <button type="button" onClick={onLogout}><LogOut size={18} aria-hidden="true" />Logout</button>
        </div>
      </aside>
    </div>}
  </>, document.body);
}

export function DashboardPage({ user, summary, data, section, setSection, busyId, productForm, setProductForm, setProductImageFile, eventForm, setEventForm, products = [], onEventCreate, onEventUpdate, onProductCreate, onProductUpdate, onVariantUpdate, onUserStatus, onUserDelete, onEventStatus, onRequest, onOrderStatus, onRefreshMerchOrders, onRefresh, onRefreshCatalog, onLogout, onEditProfile, syncAdminQuery = false, userPagination = {}, onLoadUsers }) {
  const canDeleteUsers = Boolean(user?.isSuperAdmin);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => readDashboardSidebarCollapsed(user?.role || "ADMIN"));
  const [manualPendingCount, setManualPendingCount] = useState(0);
  useEffect(() => {
    try {
      window.localStorage.setItem(dashboardSidebarStorageKey(user?.role || "ADMIN"), String(sidebarCollapsed));
    } catch (error) {
      console.warn("Preferensi sidebar dashboard tidak dapat disimpan.", error);
    }
  }, [sidebarCollapsed, user?.role]);
  useEffect(() => {
    if (!["ADMIN", "TEAM", "TIM_REKAP"].includes(user?.role)) return undefined;
    let active = true;
    let refreshTimer;
    const refreshCount = () => onRequest("/admin/voting/manual-payments?type=ALL&status=PENDING&page=1&pageSize=1")
      .then((result) => {
        if (active) setManualPendingCount(result.overallStatusSummary?.pending ?? result.statusSummary?.pending ?? 0);
      })
      .catch((error) => console.warn("Jumlah transaksi QRIS Manual menunggu gagal dimuat:", error.message));
    void refreshCount();
    const socket = io();
    socket.on("connect", () => socket.emit("manual-payments:subscribe"));
    socket.on("manual-payment:created", () => {
      if (refreshTimer) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        void refreshCount();
      }, 400);
    });
    return () => {
      active = false;
      socket.disconnect();
      if (refreshTimer) window.clearTimeout(refreshTimer);
    };
  }, [onRequest, user?.role]);
  const loadEventSummary = useCallback((id) => api(`/admin/events/${encodeURIComponent(id)}/summary`), []);
  const loadEventParticipants = useCallback(async (id) => {
    const result = await api(`/admin/events/${encodeURIComponent(id)}/participants`);
    return result;
  }, []);
  const sections = getAdminMenus(user?.role);
  const selection = resolveAdminSection(section, user?.role);
  const primaryMenus = getAdminMobileMenus(user?.role, ADMIN_MOBILE_PRIMARY_IDS);
  const secondaryMenus = getAdminMobileMenus(user?.role, ADMIN_MOBILE_SECONDARY_IDS);
  const selectMenu = (menuId) => {
    const next = getAdminDefaultSelection(menuId, user?.role);
    if (next) setSection(next.section);
  };
  const activeMenu = sections.find((item) => item.id === selection.menuId);
  const approvedEvents = data.events.filter((event) => event.status === "APPROVED");
  const activeVotingEvents = approvedEvents.filter((event) =>
    Array.isArray(event.votingConfiguration?.registrationIds) && event.votingConfiguration.registrationIds.length > 0
  ).length;
  const activeTicketingEvents = approvedEvents.filter((event) =>
    (Array.isArray(event.ticketConfiguration) && event.ticketConfiguration.length > 0) || Number(event.ticketPrice) > 0
  ).length;

  return <section className={`dashboard-page dashboard-app-page admin-dashboard-page${sidebarCollapsed ? " is-sidebar-collapsed" : ""}`}>
    <DashboardAppSidebar
      user={user}
      roleLabel={user?.role === "ADMIN" ? "Admin" : "Tim Rekap"}
      activeId={selection.menuId}
      menus={sections}
      collapsed={sidebarCollapsed}
      onToggleCollapsed={() => setSidebarCollapsed((value) => !value)}
      onSelect={selectMenu}
      onProfile={onEditProfile}
      onLogout={onLogout}
    />
    <div className="dashboard-app-main">
      <DashboardAccountHeader user={user} onProfile={onEditProfile} />
      <div className="dashboard-content">
        <Suspense fallback={<div className="dashboard-wait" role="status"><span className="loader-orbit" /><span>Memuat fitur dashboard...</span></div>}>
        {activeMenu?.tabs.length > 1 && <nav className="member-dashboard-tabs admin-menu-tabs" aria-label={`Tab ${activeMenu.label}`}>
          {activeMenu.tabs.map((tab) => <button key={tab.id} type="button" className={selection.tabId === tab.id ? "is-active" : ""} aria-current={selection.tabId === tab.id ? "page" : undefined} onClick={() => setSection(tab.section)}>
            {tab.icon && <tab.icon size={15} aria-hidden="true" />}{tab.label}
            {tab.section === "manual-payment-verification" && manualPendingCount > 0 && <span className="manual-pending-tab-badge">{manualPendingCount}</span>}
          </button>)}
        </nav>}
        {section === "overview" && !summary ? <div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat data dashboard...</span></div> : section === "overview" ? <>
          <div className="dashboard-welcome"><div><span className="eyebrow">RINGKASAN PLATFORM</span><h2>Aktivitas Rekap Baris</h2></div><span className="live-pill"><i /> DATA TERBARU</span></div>
          <div className="dashboard-metric-grid">
            <Metric label="Jumlah akun" value={summary.users} icon={Users} />
            <Metric label="Akun menunggu verifikasi" value={summary.pendingUsers} icon={Clock3} tone="yellow" />
            <Metric label="Jumlah event" value={summary.events} icon={CalendarDays} />
            <Metric label="Event menunggu verifikasi" value={summary.pendingEvents || 0} icon={Clock3} tone="yellow" />
            <Metric label="Event E-Voting aktif" value={activeVotingEvents} icon={Vote} />
            <Metric label="Suara E-Voting masuk" value={summary.votingVotes} icon={Trophy} />
            <Metric label="Event E-Ticketing aktif" value={activeTicketingEvents} icon={Ticket} />
            <Metric label="Tiket terjual" value={summary.ticketSales} icon={Ticket} />
            <Metric label="Produk katalog" value={summary.merchProducts} icon={ShoppingBag} />
            <Metric label="Pendapatan produk" value={rupiah(summary.merchRevenue)} icon={CreditCard} />
          </div>
          <div className="dashboard-panels">
            <div className="dashboard-panel"><div className="panel-heading"><div><span className="eyebrow">PERLU TINDAKAN</span><h3>Verifikasi akun</h3></div><button className="text-link" type="button" onClick={() => setSection("users")}>Buka Manajemen Akun <ArrowRight size={14} /></button></div>
              <p className="empty-inline">{summary.pendingUsers ? `${summary.pendingUsers} akun menunggu verifikasi. Buka Manajemen Akun untuk meninjau seluruh pengajuan.` : "Tidak ada akun yang menunggu verifikasi."}</p>
            </div>
            <div className="dashboard-panel revenue-panel"><span className="eyebrow">PEMBAYARAN TERVERIFIKASI</span><strong>{rupiah(summary.revenue)}</strong><p>{summary.settledPayments} transaksi berhasil tercatat.</p><div className="revenue-decoration"><CreditCard size={27} /></div></div>
          </div>
        </> : section === "registrations" ? <RegistrationManagement
          key="admin-registrations"
          events={data.events}
          onLoadParticipants={loadEventParticipants}
          onRegistrationStatus={async (id, status, reason) => {
            await api(`/admin/registrations/${encodeURIComponent(id)}/status`, {
              method: "PATCH",
              body: JSON.stringify({ status, ...(reason ? { reason } : {}) })
            });
            await onRefresh?.();
          }}
          onRegistrationReRegistrationStatus={async (id, status, reason) => {
            await api(`/admin/registrations/${encodeURIComponent(id)}/re-registration`, {
              method: "PATCH",
              body: JSON.stringify({ status, ...(reason ? { reason } : {}) })
            });
            await onRefresh?.();
          }}
          onRegistrationWithdrawal={async (id, withdrawn) => {
            await api(`/admin/registrations/${encodeURIComponent(id)}/withdrawal`, {
              method: "PATCH",
              body: JSON.stringify({ withdrawn })
            });
            await onRefresh?.();
          }}
          onRegistrationDelete={async (id) => {
            const result = await api(`/admin/registrations/${encodeURIComponent(id)}`, { method: "DELETE" });
            await onRefresh?.();
            return result;
          }}
          onLoadRegistrationPreview={(id) => api(`/admin/registrations/${encodeURIComponent(id)}/preview`)}
        /> : section === "scoring-config" ? <ScoringConfigSection events={data.events} onReturnDashboard={() => setSection("overview")} /> : section === "participant-config" ? <ParticipantConfigurationSection events={data.events} /> : section === "attendance" ? <ParticipantAttendanceSection events={data.events} /> : section === "leaderboard" ? <ScoringModule key="scoring-leaderboard" events={data.events} mode="recap" initialTab="overall" syncQuery={syncAdminQuery} /> : section === "event-summary" ? <EventSummaryDashboard events={data.events} onLoadSummary={loadEventSummary} /> : section === "ranking-config" ? <ScoringConfigSection key="ranking-config" events={data.events} variant="ranking" onReturnDashboard={() => setSection("overview")} /> : section === "announcement" ? <ScoringModule key="announcement-config" events={data.events} mode="recap" initialTab="announcement" syncQuery={syncAdminQuery} /> : section === "voting-config" ? <>
          <PanelTitle kicker="PENGATURAN PLATFORM" title="Konfigurasi E-Voting" text="Pilih event dan tingkatan, lalu kelola nominasi peserta. Pengaturan harga hanya tersedia untuk Admin." />
          <VotingConfigCard events={data.events} onRequest={onRequest} canSetPrice={user?.role === "ADMIN"} />
        </> : section === "ticketing-config" ? <>
          <PanelTitle kicker="PENGATURAN PLATFORM" title="Konfigurasi E-Tiketing" text="Pilih event dan tingkatan untuk melihat daftar peserta dan penjualan. Pengaturan harga serta kuota hanya tersedia untuk Admin." />
          <TicketingConfigCard events={data.events} onRequest={onRequest} canSetPrice={user?.role === "ADMIN"} />
        </> : section === "manual-payment-verification" ? <>
          <PanelTitle kicker="VOTING & TIKET" title="Verifikasi QRIS Manual" text="Tinjau bukti pembayaran, sesuaikan jumlah sesuai mutasi, lalu setujui atau anulir transaksi." />
          <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat verifikasi transaksi...</span></div>}>
            <ManualPaymentVerificationCard onRequest={onRequest} onPendingCount={setManualPendingCount} />
          </Suspense>
        </> : section === "scanner" ? <Suspense fallback={<div className="dashboard-wait"><span className="loader-orbit" /><span>Memuat pemindai QR...</span></div>}><QRScanner onRequest={onRequest} /></Suspense> : section === "score-edit" ? <ScoringModule key="scoring-edit" events={data.events} mode="recap" initialTab="master" isAdmin={user?.role === "ADMIN"} canUnlockSubmissions={user?.role === "ADMIN"} syncQuery={syncAdminQuery} /> : section === "users" ? <UserManagementDashboard
          users={data.users}
          metrics={data.userMetrics}
          pagination={userPagination}
          onLoadUsers={onLoadUsers}
          busyId={busyId}
          canDeleteUsers={canDeleteUsers}
          currentUserId={user?.id}
          onApprove={(id) => onUserStatus(id, "ACTIVE")}
          onReject={(id, reason) => onUserStatus(id, "REJECTED", reason)}
          onDelete={onUserDelete}
          onCreate={(account) => onRequest("/admin/users", { method: "POST", body: JSON.stringify(account) })}
          onRefresh={onRefresh}
        /> : section === "events" ? <EventManagementSection
          events={data.events}
          eventForm={eventForm}
          setEventForm={setEventForm}
          onEventCreate={onEventCreate}
          onEventUpdate={onEventUpdate}
          busyId={busyId}
          onEventStatus={onEventStatus}
          onLoadParticipants={loadEventParticipants}
          onLoadRegistrationPreview={(id) => api(`/admin/registrations/${encodeURIComponent(id)}/preview`)}
          onRegistrationStatus={async (id, status, reason) => {
            await api(`/admin/registrations/${encodeURIComponent(id)}/status`, {
              method: "PATCH",
              body: JSON.stringify({ status, ...(reason ? { reason } : {}) })
            });
          }}
          onRegistrationReRegistrationStatus={async (id, status, reason) => {
            await api(`/admin/registrations/${encodeURIComponent(id)}/re-registration`, {
              method: "PATCH",
              body: JSON.stringify({ status, ...(reason ? { reason } : {}) })
            });
          }}
          onRegistrationTierChange={async (eventId, registrationId, tierId) => {
            await api(`/admin/scoring/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(registrationId)}/tier`, { method: "PATCH", body: JSON.stringify({ tierId }) });
            await onRefresh?.();
          }}
          hideRegistrationReview
        /> : section === "payments" && user?.role === "ADMIN" ? <>
          <PanelTitle kicker="REKAP TRANSAKSI" title="Voting & ticketing" text="Transaksi pembayaran yang diterima melalui Midtrans." />
          {data.payments.map((payment) => <div className="moderation-card payment-row" key={payment.id}><div className="moderation-icon"><CreditCard size={18} /></div><div className="moderation-copy"><span className={`state-badge state-${payment.status.toLowerCase()}`}>{payment.status}</span><h3>{payment.type} · {payment.event?.name || payment.product?.name || "Rekap Baris"}</h3><p>{payment.user?.name || payment.buyerName || payment.buyerEmail || "Pembeli"} · {payment.orderId} · {new Date(payment.createdAt).toLocaleDateString("id-ID")}</p></div><strong>{rupiah(payment.amount)}</strong></div>)}
        </> : section === "catalog" ? <CatalogManagementSection entries={data.catalogEntries || []} onRequest={onRequest} onRefresh={onRefreshCatalog} /> : section === "merch" ? <>
          <MerchandiseAdminSection
            products={products}
            orders={data.merchOrders || []}
            productForm={productForm}
            setProductForm={setProductForm}
            setProductImageFile={setProductImageFile}
            onProductCreate={onProductCreate}
            onProductUpdate={onProductUpdate}
            onVariantUpdate={onVariantUpdate}
            busyId={busyId}
            onOrderStatus={onOrderStatus}
            onRefreshOrders={onRefreshMerchOrders}
          />
        </> : null}
        </Suspense>
      </div>
    </div>
    <DashboardMobileNavigation
      user={user}
      roleLabel={user?.role === "ADMIN" ? "Admin" : "Tim Rekap"}
      activeId={selection.menuId}
      primaryMenus={primaryMenus}
      secondaryMenus={secondaryMenus}
      onSelect={selectMenu}
      onProfile={onEditProfile}
      onLogout={onLogout}
    />
  </section>;
}

function Metric({ label, value, icon: Icon, tone = "" }) {
  const formattedValue = typeof value === "number" ? value.toLocaleString("id-ID") : value;
  return <div className={`metric-card ${tone ? `metric-${tone}` : ""}`}><div className="metric-top"><span>{label}</span><Icon size={17} /></div><strong>{formattedValue}</strong><span className="metric-caption">Data seluruh periode</span></div>;
}

function PanelTitle({ kicker, title, text }) {
  return <div className="panel-title"><span className="eyebrow">{kicker}</span><h2>{title}</h2><p>{text}</p></div>;
}

function EventModal({ event, loading, close, onRegister, onCopy }) {
  const tiers = Array.isArray(event.tiers) && event.tiers.length ? event.tiers : [{ id: "default", name: "Tingkat 1" }];
  useEffect(() => {
    const closeOnEscape = (keyEvent) => { if (keyEvent.key === "Escape") close(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [close]);
  return <div className="modal-backdrop" onMouseDown={(mouseEvent) => { if (mouseEvent.target === mouseEvent.currentTarget) close(); }}>
    <section className="event-modal" role="dialog" aria-modal="true" aria-labelledby="event-modal-title">
      <button className="modal-close" onClick={close} type="button" aria-label="Tutup"><X size={19} /></button>
      {loading ? <div className="modal-loading"><span className="loader-orbit" /><p>Memuat detail event...</p></div> : <>
        <div className="modal-cover">{event.posterUrl && <img src={event.posterUrl} alt={`Poster ${event.name}`} decoding="async" loading="lazy" />}<span className="eyebrow">EVENT TERVERIFIKASI</span><img className="modal-cover-mark" src="/branding/rekap-baris-symbol.png" alt="" aria-hidden="true" decoding="async" /></div>
        <div className="modal-body">
          <span className="live-pill"><i /> {eventState(event)}</span>
          <h2 id="event-modal-title">{event.name}</h2>
          <p className="modal-institution">{event.institution}{event.location ? ` · ${event.location}` : ""}</p>
          <div className="modal-meta"><span><CalendarDays size={15} />{formatEventCompetitionDates(event)}</span><span><Users size={15} />{Number(event.registrationDetails?.approvedRegistrationCount ?? event.participants?.length ?? event.participants ?? 0).toLocaleString("id-ID")} regu terverifikasi</span></div>
          <p className="modal-description">{event.description || "Informasi event ini disediakan oleh penyelenggara Rekap Baris."}</p>
          <section className="event-registration-details" aria-label="Informasi pendaftaran event">
            <header className="event-registration-details-heading">
              <div><span className="eyebrow">PENDAFTARAN EVENT</span><h3>Informasi pendaftaran</h3><p>Detail biaya, tingkat perlombaan, dan informasi panitia.</p></div>
              <div className={`event-quota-card${event.registrationDetails?.availableQuota === 0 ? " is-full" : ""}`}>
                <span className="event-info-icon"><Users size={18} /></span>
                <span className="event-quota-copy"><small>KUOTA TERSEDIA</small><strong>{event.registrationDetails?.availableQuota === null || event.registrationDetails?.availableQuota === undefined ? "Tidak terbatas" : `${Number(event.registrationDetails.availableQuota).toLocaleString("id-ID")} regu`}</strong>
                  {event.registrationDetails?.quota !== null && event.registrationDetails?.quota !== undefined && <small>Dari {Number(event.registrationDetails.quota).toLocaleString("id-ID")} regu · {Number(event.registrationDetails.approvedRegistrationCount || 0).toLocaleString("id-ID")} terverifikasi</small>}
                </span>
              </div>
            </header>
            <div className="event-registration-card-grid">
              <article className="event-info-card event-info-card-wide hud-card">
                <span className="event-info-icon"><Trophy size={17} /></span>
                <div className="event-info-card-content"><span className="event-info-label">TINGKATAN & BIAYA PENDAFTARAN</span>
                  <div className="event-tier-card-list">{tiers.map((tier) => <div className="event-tier-info-card" key={tier.id}>
                    <strong>{tier.name}{tier.system === "GRAND_FINAL" && <span className="grand-final-badge">GRAND FINAL</span>}</strong><span>{rupiah(tier.registrationFee || 0)}</span>
                    {tier.maxPerformanceTime && <small>Waktu tampil maksimal {tier.maxPerformanceTime}</small>}
                  </div>)}</div>
                </div>
              </article>
              {event.registrationDetails?.rulesUrl && <article className="event-info-card hud-card">
                <span className="event-info-icon"><ExternalLink size={17} /></span>
                <div className="event-info-card-content"><span className="event-info-label">PETUNJUK TEKNIS</span><strong>Juknis perlombaan</strong><a className="event-info-link" href={event.registrationDetails.rulesUrl} target="_blank" rel="noreferrer">Buka dokumen <ExternalLink size={13} /></a></div>
              </article>}
              {(event.registrationDetails?.contactPersonName || event.registrationDetails?.contactPersonPhone) && <article className="event-info-card hud-card">
                <span className="event-info-icon"><Users size={17} /></span>
                <div className="event-info-card-content"><span className="event-info-label">KONTAK PANITIA</span><strong>{event.registrationDetails.contactPersonName || "Panitia"}</strong>
                  {event.registrationDetails.contactPersonPhone && <div className="event-info-action-row"><span>{event.registrationDetails.contactPersonPhone}</span><button type="button" className="event-copy-button" onClick={() => onCopy(event.registrationDetails.contactPersonPhone, "Nomor kontak person")}><Copy size={13} /> Salin</button></div>}
                </div>
              </article>}
              {(event.registrationDetails?.bankName || event.registrationDetails?.bankAccountNumber) && <article className="event-info-card hud-card">
                <span className="event-info-icon"><CreditCard size={17} /></span>
                <div className="event-info-card-content"><span className="event-info-label">REKENING PEMBAYARAN</span><strong>{event.registrationDetails.bankName || "Bank"}</strong>
                  {event.registrationDetails.bankAccountNumber && <div className="event-info-action-row"><span>{event.registrationDetails.bankAccountNumber}</span><button type="button" className="event-copy-button" onClick={() => onCopy(event.registrationDetails.bankAccountNumber, "Nomor rekening")}><Copy size={13} /> Salin</button></div>}
                </div>
              </article>}
            </div>
            <button type="button" className="button button-primary event-join-button" disabled={event.isCompleted || event.status === "COMPLETED" || event.registrationDetails?.availableQuota === 0} onClick={() => onRegister(event)}>{event.isCompleted || event.status === "COMPLETED" ? "Event terlaksana · pendaftaran ditutup" : event.registrationDetails?.availableQuota === 0 ? "Kuota pendaftaran terpenuhi" : "Ikuti event ini"}{!event.isCompleted && event.status !== "COMPLETED" && event.registrationDetails?.availableQuota !== 0 && <ArrowRight size={15} />}</button>
          </section>
        </div>
      </>}
    </section>
  </div>;
}

function EventRegistrationModal({ event, busy, onClose, onSubmit }) {
  const tiers = Array.isArray(event.tiers) && event.tiers.length
    ? event.tiers
    : [{ id: "default", name: "Tingkat 1", registrationFee: 0 }];
  const createTeamId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
  const [teams, setTeams] = useState(() => [{ id: createTeamId(), teamName: "", tierId: tiers[0].id }]);
  const [paymentProof, setPaymentProof] = useState(null);
  const [error, setError] = useState("");
  const totalFee = teams.reduce((total, team) => total + Number(tiers.find((tier) => tier.id === team.tierId)?.registrationFee || 0), 0);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const handleKeyDown = (keyEvent) => {
      if (keyEvent.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [busy, onClose]);

  const submit = async (submitEvent) => {
    submitEvent.preventDefault();
    setError("");
    const teamNames = teams.map((team) => team.teamName.trim().toLocaleLowerCase("id-ID"));
    if (new Set(teamNames).size !== teamNames.length) {
      setError("Nama regu tidak boleh duplikat.");
      return;
    }
    if (totalFee > 0 && !paymentProof) {
      setError("Unggah bukti transfer biaya pendaftaran.");
      return;
    }
    try {
      await onSubmit({ event, teams: teams.map(({ teamName, tierId }) => ({ teamName: teamName.trim(), tierId })), paymentProof });
    } catch (submitError) {
      setError(submitError.message);
    }
  };

  return <div className="event-registration-backdrop" onMouseDown={(mouseEvent) => {
    if (mouseEvent.target === mouseEvent.currentTarget && !busy) onClose();
  }}>
    <section className="event-registration-modal hud-card" role="dialog" aria-modal="true" aria-labelledby="event-registration-title">
      <button className="modal-close" type="button" aria-label="Tutup form pendaftaran" disabled={busy} onClick={onClose}><X size={19} /></button>
      <header className="event-registration-heading">
        <span className="eyebrow">PENDAFTARAN PESERTA</span>
        <h2 id="event-registration-title">Daftar sebagai peserta di <strong>{event.name}</strong></h2>
        <p>Data akun digunakan sebagai penanggung jawab pendaftaran.</p>
      </header>
      <form className="event-registration-form" onSubmit={submit}>
        {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
        <div className="event-registration-team-list">
          {teams.map((team, index) => (
            <div className="event-registration-team" key={team.id}>
              <label>Nama pasukan / sekolah {teams.length > 1 ? `(${index + 1})` : ""}
                <input className="hud-input" required minLength="2" maxLength="120" value={team.teamName} placeholder="Masukkan nama pasukan atau sekolah" onChange={(inputEvent) => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, teamName: inputEvent.target.value } : item))} />
              </label>
              <label>Tingkatan yang didaftarkan
                <select className="hud-input" required value={team.tierId} onChange={(inputEvent) => setTeams((current) => current.map((item) => item.id === team.id ? { ...item, tierId: inputEvent.target.value } : item))}>
                  {tiers.map((tier) => <option key={tier.id} value={tier.id}>{tier.name}{tier.system === "GRAND_FINAL" ? " · Grand Final" : ""} · {rupiah(tier.registrationFee || 0)}</option>)}
                </select>
              </label>
              {teams.length > 1 && <button className="event-registration-remove" type="button" aria-label={`Hapus pasukan ${index + 1}`} onClick={() => setTeams((current) => current.filter((item) => item.id !== team.id))}><Trash2 size={16} /></button>}
            </div>
          ))}
          {teams.length < 10 && <button className="event-registration-add" type="button" onClick={() => setTeams((current) => [...current, { id: createTeamId(), teamName: "", tierId: tiers[0].id }])}><Plus size={15} /> Tambahkan pasukan lain</button>}
          <p className="event-registration-help">Tambahkan pasukan jika mendaftarkan lebih dari satu tim.</p>
        </div>

        <div className="event-registration-total"><span>Total biaya pendaftaran</span><strong>{rupiah(totalFee)}</strong></div>
        {totalFee > 0 && (event.registrationDetails?.bankName || event.registrationDetails?.bankAccountNumber) && <div className="event-registration-transfer">
          <strong>Transfer ke rekening panitia</strong>
          <span>{event.registrationDetails.bankName || "Bank"} · {event.registrationDetails.bankAccountNumber || "Nomor rekening belum tersedia"}</span>
          {event.registrationDetails.contactPersonName && <small>a.n. {event.registrationDetails.contactPersonName}</small>}
        </div>}
        <label className="event-registration-proof">Upload bukti pembayaran
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required={totalFee > 0} onChange={(inputEvent) => {
            const file = inputEvent.target.files?.[0] || null;
            if (file && file.size > 5 * 1024 * 1024) {
              setPaymentProof(null);
              inputEvent.target.value = "";
              setError("Ukuran bukti pembayaran maksimal 5 MB.");
              return;
            }
            if (file && !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type)) {
              setPaymentProof(null);
              inputEvent.target.value = "";
              setError("Bukti pembayaran harus berupa JPEG, PNG, WebP, atau PDF.");
              return;
            }
            setError("");
            setPaymentProof(file);
          }} />
          <small>{paymentProof ? paymentProof.name : totalFee > 0 ? "Wajib untuk pendaftaran berbayar · JPEG, PNG, WebP, atau PDF (maks. 5 MB)" : "Opsional untuk pendaftaran gratis"}</small>
        </label>
        <button className="button button-primary event-registration-submit" type="submit" disabled={busy}>
          {busy ? "Mengirim pendaftaran..." : "Ikuti event ini"} <ArrowRight size={16} />
        </button>
      </form>
    </section>
  </div>;
}

function PaymentResultModal({ payment, error, close, onRetry, onSignIn }) {
  const statusLabels = {
    PENDING: "Menunggu konfirmasi pembayaran",
    SETTLED: "Pembayaran berhasil",
    FAILED: "Pembayaran gagal",
    EXPIRED: "Pembayaran kedaluwarsa",
    CANCELLED: "Pembayaran dibatalkan",
    REFUNDED: "Pembayaran dikembalikan"
  };
  const status = payment?.status || "PENDING";
  const isSettled = status === "SETTLED";
  return <div className="modal-backdrop payment-result-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section className="vote-checkout payment-result-modal" role="dialog" aria-modal="true" aria-labelledby="payment-result-title">
      <button className="modal-close" type="button" aria-label="Tutup" onClick={close}><X size={18} /></button>
      <span className="eyebrow">STATUS TRANSAKSI QRIS</span>
      <h3 id="payment-result-title">{error ? "Status belum dapat dimuat" : statusLabels[status] || "Status pembayaran"}</h3>
      {error
        ? <div className="form-alert form-alert-error" role="alert">{error}</div>
        : !payment
          ? <p>Memeriksa transaksi Anda...</p>
          : <>
            <p>{payment.itemName || payment.type}</p>
            <div className="vote-total"><span>{payment.quantity} {payment.type === "VOTE" ? "vote" : payment.type === "TICKET" ? "tiket" : "barang"} · {payment.orderId}</span><strong>{rupiah(payment.amount)}</strong></div>
            {status === "PENDING" && <small>Pembayaran sudah diterima gateway dan menunggu notifikasi. Jendela ini akan memperbarui status secara otomatis.</small>}
            {isSettled && payment.type === "VOTE" && <div className="form-alert" role="status">{payment.quantity} vote telah dibayar dan akan tercatat pada peserta pilihan Anda.</div>}
            {isSettled && payment.type === "TICKET" && <>
              <div className="form-alert" role="status">{payment.tickets?.length || payment.quantity} tiket berhasil diterbitkan.</div>
              {payment.tickets?.map((ticket) => <div className="member-dashboard-row member-ticket-receipt" key={ticket.code}>
                {ticket.qrCodeUrl && <img src={ticket.qrCodeUrl} alt={`QR e-tiket ${ticket.ticketCode || ticket.code}`} decoding="async" loading="lazy" />}
                <div><strong>{ticket.ticketCode || ticket.code}</strong><span>{ticket.status}</span><small>Berlaku 1 hari · {formatDateDdMmYyyy(ticket.validDate || ticket.schedule?.startsAt)}</small></div>
              </div>)}
            </>}
            {isSettled && payment.type === "MERCH" && <div className="form-alert" role="status">Pesanan berhasil dibayar. {payment.adminContactPhone ? <>Hubungi admin untuk konfirmasi pengiriman: <strong>{payment.adminContactPhone}</strong></> : "Hubungi admin melalui WhatsApp untuk konfirmasi pengiriman."}</div>}
            {!isSettled && status !== "PENDING" && <p>Transaksi tidak berhasil. Anda dapat memulai pembayaran baru dari katalog atau halaman event.</p>}
          </>}
      {!payment || error || status === "PENDING" ? <button className="button button-outline" type="button" onClick={onRetry}>Periksa status lagi</button> : null}
      {!payment && <button className="text-link" type="button" onClick={onSignIn}>Masuk untuk melihat transaksi</button>}
      <button className="button button-primary" type="button" onClick={close}>{isSettled ? "Selesai" : "Tutup"}</button>
    </section>
  </div>;
}

function EmptyState({ icon: Icon, title, text }) {
  return <div className="empty-state"><div><Icon size={22} /></div><h3>{title}</h3><p>{text}</p></div>;
}

export function Footer({ onNavigate }) {
  return <footer className="site-footer"><div className="section-wrap footer-main"><div className="footer-brand"><button className="brand" type="button" onClick={() => onNavigate("home")}><img src="/branding/rekap-baris-symbol.png" alt="Rekap Baris" decoding="async" /><span className="footer-brand-name">Rekap Baris</span></button><p>Solusi digital untuk energi event yang menyatukan.</p><a href="https://instagram.com" target="_blank" rel="noreferrer" aria-label="Instagram"><Instagram size={17} /></a></div><div className="footer-column"><span>JELAJAHI</span>{navigation.slice(1, 5).map(({ id, label }) => <button key={id} onClick={() => onNavigate(id)} type="button">{label}</button>)}</div><div className="footer-column"><span>PLATFORM</span><span className="footer-static-item">Manajemen event terintegrasi</span><span className="footer-static-item">Penilaian dan hasil transparan</span><span className="footer-static-item">Pembayaran digital</span></div><div className="footer-note"><span className="eyebrow">MOMEN BESAR DIMULAI DI SINI</span><p>Rancang pengalaman event yang bermakna.</p><button className="text-link" onClick={() => onNavigate("events")} type="button">Mulai menjelajah <ArrowRight size={14} /></button></div></div><div className="section-wrap footer-bottom"><span>© {new Date().getFullYear()} Rekap Baris. Dibuat untuk kebersamaan.</span><nav className="footer-legal"><button type="button" onClick={() => onNavigate("terms")}>Syarat &amp; Ketentuan</button><span aria-hidden="true">·</span><button type="button" onClick={() => onNavigate("privacy")}>Kebijakan Privasi</button><span aria-hidden="true">·</span><button type="button" onClick={() => onNavigate("refund")}>Kebijakan Pengembalian Dana</button></nav></div></footer>;
}

export default App;
