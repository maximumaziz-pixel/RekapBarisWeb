require("dotenv").config();

const crypto = require("node:crypto");
const path = require("node:path");
const { createReadStream } = require("node:fs");
const fs = require("node:fs/promises");
const http = require("node:http");
const express = require("express");
const { Server: SocketIOServer } = require("socket.io");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const midtransClient = require("midtrans-client");
const { OAuth2Client } = require("google-auth-library");
const { Prisma, PrismaClient } = require("@prisma/client");
const { PDFDocument, rgb, StandardFonts } = require("pdf-lib");
const { createPrismaAdapter } = require("./prisma-adapter.cjs");
const { createReadRetryExtension } = require("./prisma-retry.cjs");
const {
  isInlineDataUri,
  parseInlineImageDataUri,
  parseInlineMediaDataUri,
  sanitizeApiPayload,
  stripLargeDataUris
} = require("./api-payload-sanitizer.cjs");
const {
  isRegistrationWithdrawn,
  setRegistrationWithdrawn
} = require("./registration-withdrawal.cjs");
const { participantRegistrationReadiness } = require("./participant-qr-readiness.cjs");
const { registrationReceiptDeletionError } = require("./registration-deletion.cjs");
const {
  registrationReRegistrationCheckpoint,
  registrationCheckpointMembers,
  registrationReRegistrationRevisionError,
  registrationReRegistrationSubmission,
  reRegistrationTransitionError,
  registrationRejection,
  registrationRosterWithRejection,
  registrationSnapshotMembers,
  registrationRevisionWhatsAppUrl
} = require("./registration-review.cjs");
const {
  isRegistrationDraftPhotoKey,
  registrationDraftPhotoKey
} = require("./registration-draft-files.cjs");
const {
  registrationDraftUploadLimits,
  validateRegistrationDraftFile
} = require("./registration-draft-upload.cjs");
const { isReceiptNumberUniqueViolation, nextReceiptNumber } = require("./receipt-number.cjs");
const {
  buildManualVoteDecisionMessage,
  buildManualVoteWhatsAppUrl,
  publicVoteWhere,
  validateManualVoteApproval,
  validateManualVoteQuantity,
  validateManualVoteRejectionReason
} = require("./manual-vote-decisions.cjs");
const {
  buildAttendanceListPage,
  getAttendanceState,
  setAttendanceState
} = require("./participant-attendance.cjs");
const { z } = require("zod");
const QRCode = require("qrcode");
const { loginAttemptKey } = require("./auth-rate-limit.cjs");
const { isSuperAdminUser } = require("./super-admin.cjs");
const { compareTeamMembers, parseTeamMemberInput, teamMemberPositions } = require("./team-members.cjs");
const { classifyNotification, verifyNotificationSignature } = require("./midtrans-notification.cjs");
const { findUserForPassword, hashPassword, isStrongPassword, verifyPassword } = require("./auth-password.cjs");
const { normalizePhone, normalizeIndonesianCheckoutPhone, phoneLookupCandidates, whatsappRecipient } = require("./phone.cjs");
const {
  getFonnteConfig,
  sendAccountRejectionWhatsApp,
  sendManualPaymentNotificationWhatsApp,
  sendManualVoteDecisionWhatsApp,
  sendOrderStatusWhatsApp,
  sendPasswordResetWhatsApp,
  sendRegistrationStatusWhatsApp,
  sendTicketConfirmationWhatsApp,
  sendVoteConfirmationWhatsApp
} = require("./whatsapp.cjs");
const {
  isValidPerformanceTime,
  scoringHistoryForParticipant,
  scoringSummary
} = require("./scoring.cjs");
const { canAdminEditJudgeScores } = require("./scoring-admin-edit.cjs");
const {
  canManageParticipantRanking,
  updateTierRankingPublication
} = require("./scoring-ranking-publication.cjs");
const {
  getAssignedCategoryLabels,
  getJudgeScoringReadiness,
  hasTimeAssignment,
  isCriterionAssignedToCategories
} = require("./scoring-assignment.cjs");
const {
  voiceMimeExtensions,
  normalizeVoiceMimeType,
  isValidVoiceNoteAudio,
  voiceNoteFilePath,
  cleanupExpiredVoiceNotes
} = require("./judge-voice-notes.cjs");
const { isOrganizerRole, isStaffRole } = require("./roles.cjs");
const { merchOrdersForRole } = require("./merch-order-response.cjs");
const { accountDeletionBlockers, canDeleteAccountRole, registrationAccountStatus } = require("./account-policy.cjs");
const { eventSchema, eventPatchSchema } = require("./event-schema.cjs");
const {
  competitionDateRange,
  eventDateBounds,
  eventCompetitionTiers,
  formatDateDdMmYyyy,
  parseDateDdMmYyyy,
  parseWibDateTime,
  scheduledDatesFromTiers
} = require("./event-dates.cjs");
const { scoringSettingsSchema } = require("./scoring-settings-schema.cjs");
const { isAccountActiveForSession } = require("./account-auth-policy.cjs");
const { buildScoringResultsPayload } = require("./scoring-results.cjs");
const { createTicketReceiptToken, isValidTicketReceiptToken } = require("./public-ticket-receipt.cjs");
const { cleanupExpiredManualPaymentProofs } = require("./manual-payment-proof-cleanup.cjs");
const {
  assertApprovedJudge,
  assertNoUnattributedScoreConflict,
  submitJudgeScore,
  unlockJudgeScoreSubmission
} = require("./judge-score-submissions.cjs");
const {
  buildScoreEditSelectionPayload,
  buildScorePenaltyEditPayload,
  buildScoreRosterPayload,
  buildScoringConfigurationPayload,
  getRegistrationTiers,
  grandFinalTierFor,
  normalizeScoringTiers
} = require("./scoring-phases.cjs");

const STAFF_ROLES = ["ADMIN", "TEAM", "TIM_REKAP"];
const app = express();
const expressJson = app.response.json;
app.response.json = function jsonWithoutInlineMedia(payload) {
  const sanitizedPayload = stripLargeDataUris(payload, {
    requestPath: this.req?.path || "",
    requestRole: this.req?.user?.role || ""
  });
  const serialized = JSON.stringify(sanitizedPayload);
  if (this.req?.path?.startsWith("/api/") && typeof serialized === "string") {
    const responseBytes = Buffer.byteLength(serialized);
    if (responseBytes > 500 * 1024) {
      console.warn(`[large API JSON] ${this.req.method} ${this.req.path} returned ${responseBytes} bytes`);
    }
  }
  return expressJson.call(this, sanitizedPayload);
};
const prisma = new PrismaClient({ adapter: createPrismaAdapter() }).$extends(createReadRetryExtension());
const projectRoot = path.resolve(__dirname, "..");
const port = Number(process.env.PORT || 3000);
const uploadPath = path.resolve(process.env.UPLOAD_DIR || path.join(projectRoot, "uploads"));
const privateUploadPath = path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(projectRoot, "private-uploads"));
const production = process.env.NODE_ENV === "production";
const cookieName = "rb_session";
const oauthCookieName = "rb_google_oauth";
const jwtSecret = process.env.JWT_SECRET || "";
const googleClientId = process.env.GOOGLE_CLIENT_ID || "";
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
const appUrl = process.env.APP_URL || `http://localhost:${port}`;
const googleCallbackUrl = process.env.GOOGLE_CALLBACK_URL || new URL("/api/auth/google/callback", appUrl).toString();
const googleAuth = new OAuth2Client(googleClientId, googleClientSecret, googleCallbackUrl);
const configuredAdminPhone = process.env.ADMIN_PHONE || process.env.TEAM_PHONE || process.env.VITE_ADMIN_WHATSAPP || "";
const adminContactPhone = configuredAdminPhone ? normalizeIndonesianCheckoutPhone(configuredAdminPhone) || "" : "";

if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must contain at least 32 characters.");
}
if (configuredAdminPhone && !adminContactPhone) {
  console.warn("Admin WhatsApp contact is not a valid Indonesian number; merchandise contact details will be omitted.");
}

app.disable("x-powered-by");
// Requests reach Express through Cloudflare and then the local Nginx proxy, so
// the client IP sits two hops back in X-Forwarded-For. Trusting exactly two
// hops lets express-rate-limit and loginAttemptKey read the real client IP
// instead of the Cloudflare edge address. Override with TRUST_PROXY_HOPS only
// if the proxy topology changes; an inflated value lets clients spoof their IP.
const trustProxyHops = Number.parseInt(process.env.TRUST_PROXY_HOPS || "", 10);
app.set("trust proxy", Number.isInteger(trustProxyHops) && trustProxyHops >= 0 && trustProxyHops <= 5 ? trustProxyHops : 2);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://app.sandbox.midtrans.com", "https://app.midtrans.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      connectSrc: ["'self'", "https://api.sandbox.midtrans.com", "https://api.midtrans.com"],
      frameSrc: ["'self'", "https://app.sandbox.midtrans.com", "https://app.midtrans.com"]
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ limit: "25mb", extended: true }));
app.use(cookieParser());

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: new URL(appUrl).origin,
    methods: ["GET", "POST"],
    credentials: true
  }
});
const liveScoreRoom = "/live-score";
const manualPaymentAdminRoom = "manual-payment-admins";

async function manualPaymentSocketUser(socket) {
  if (socket.data.manualPaymentUser !== undefined) return socket.data.manualPaymentUser;
  const cookies = String(socket.handshake.headers.cookie || "").split(";");
  const sessionCookie = cookies.map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(`${cookieName}=`));
  if (!sessionCookie) {
    socket.data.manualPaymentUser = null;
    return null;
  }
  let payload;
  try {
    const token = decodeURIComponent(sessionCookie.slice(cookieName.length + 1));
    payload = jwt.verify(token, jwtSecret, { issuer: "rekapbaris.com" });
  } catch {
    socket.data.manualPaymentUser = null;
    return null;
  }
  try {
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    socket.data.manualPaymentUser = user && isAccountActiveForSession(user) && payload.ver === user.authVersion ? user : null;
  } catch (error) {
    socket.data.manualPaymentUser = null;
    console.error("Could not authenticate manual payment socket:", error.message);
  }
  return socket.data.manualPaymentUser;
}

io.on("connection", (socket) => {
  socket.join(liveScoreRoom);
  socket.on("manual-payments:subscribe", async () => {
    const user = await manualPaymentSocketUser(socket);
    if (user && isStaffRole(user.role)) socket.join(manualPaymentAdminRoom);
  });
  socket.on("manual-payments:subscribe-organizer-events", async (payload = {}) => {
    const user = await manualPaymentSocketUser(socket);
    if (!user || !isOrganizerRole(user.role) || !Array.isArray(payload.eventIds)) return;
    const eventIds = [...new Set(payload.eventIds.filter((eventId) => typeof eventId === "string").slice(0, 100))];
    if (!eventIds.length) return;
    try {
      const events = await prisma.event.findMany({
        where: { id: { in: eventIds }, organizerId: user.id },
        select: { id: true }
      });
      events.forEach((event) => socket.join(`manual-payment-organizer:${event.id}`));
    } catch (error) {
      console.error("Could not subscribe organizer to manual payment updates:", error.message);
    }
  });
  socket.on("voting:subscribe", async (payload = {}) => {
    if (typeof payload.eventId !== "string" || !payload.eventId.trim()) return;
    try {
      const event = await prisma.event.findFirst({
        where: { id: payload.eventId, status: "APPROVED" },
        select: { id: true }
      });
      if (event) socket.join(`public-voting:${event.id}`);
    } catch (error) {
      console.error("Could not subscribe socket to public event updates:", error.message);
    }
  });
});

function emitScoringConfigurationUpdate(eventId, tierId) {
  io.to(liveScoreRoom).emit("scoring:configuration-updated", {
    eventId,
    ...(tierId ? { tierId } : {}),
    updatedAt: new Date().toISOString()
  });
}

const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Terlalu banyak permintaan pendaftaran. Silakan coba lagi beberapa saat." }
});
const passwordResetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Permintaan reset terlalu sering. Silakan coba lagi beberapa saat." }
});
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Terlalu banyak percobaan reset password. Silakan coba lagi beberapa saat." }
});
const googleAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Terlalu banyak permintaan Google OAuth. Silakan coba lagi beberapa saat." }
});
const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false
});
const publicCheckoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Terlalu banyak percobaan checkout. Silakan coba lagi dalam 15 menit." }
});
const manualPaymentSubmissionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Terlalu banyak unggahan bukti QRIS Manual. Silakan coba lagi beberapa saat." }
});
const publicVotingLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Permintaan e-voting terlalu sering. Tunggu sebentar sebelum mencoba kembali." }
});
const publicResultsLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 90,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Terlalu banyak permintaan hasil. Coba kembali beberapa saat lagi." }
});

function createPublicJsonCache(ttlMs, maxEntries = 100) {
  const entries = new Map();
  const pendingResponses = new Map();
  const middleware = (req, res, next) => {
    const key = req.originalUrl;
    const cached = entries.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      res.set("Cache-Control", "public, max-age=0, s-maxage=3");
      return res.type("application/json").send(cached.body);
    }
    if (cached) entries.delete(key);
    const pending = pendingResponses.get(key);
    if (pending) {
      pending.push(res);
      res.once("close", () => {
        const index = pending.indexOf(res);
        if (index >= 0) pending.splice(index, 1);
      });
      return;
    }
    pendingResponses.set(key, []);
    const releasePending = (status, body) => {
      const waiting = pendingResponses.get(key);
      if (!waiting) return;
      pendingResponses.delete(key);
      for (const waitingResponse of waiting) {
        if (waitingResponse.destroyed || waitingResponse.headersSent) continue;
        waitingResponse.status(status).type("application/json").send(body);
      }
    };
    const sendJson = res.json.bind(res);
    res.json = (value) => {
      const safeValue = sanitizeApiPayload(value, {
        requestPath: req.path,
        requestRole: req.user?.role || ""
      });
      const body = JSON.stringify(safeValue);
      const status = res.statusCode;
      if (res.statusCode < 400 && Buffer.byteLength(body) <= 512 * 1024) {
        entries.set(key, { body, expiresAt: Date.now() + ttlMs });
        while (entries.size > maxEntries) entries.delete(entries.keys().next().value);
        res.set("Cache-Control", "public, max-age=0, s-maxage=3");
      }
      releasePending(status, body);
      return sendJson(safeValue);
    };
    res.once("finish", () => {
      if (pendingResponses.has(key)) {
        releasePending(503, JSON.stringify({ error: "Permintaan publik tidak dapat diselesaikan. Silakan coba kembali." }));
      }
    });
    res.once("close", () => {
      if (pendingResponses.has(key)) {
        releasePending(503, JSON.stringify({ error: "Permintaan publik terputus. Silakan coba kembali." }));
      }
    });
    next();
  };
  middleware.invalidate = () => entries.clear();
  return middleware;
}
const publicEventCache = createPublicJsonCache(3000, 100);
const publicResultCache = createPublicJsonCache(5000, 100);

const midtrans = new midtransClient.Snap({
  isProduction: process.env.MIDTRANS_IS_PRODUCTION === "true",
  serverKey: process.env.MIDTRANS_SERVER_KEY || "",
  clientKey: process.env.MIDTRANS_CLIENT_KEY || ""
});

function apiError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const message = result.error.issues.map((issue) => issue.message).join(", ");
    throw apiError(400, message || "Data yang dikirim tidak valid.");
  }
  return result.data;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    username: user.username || null,
    email: user.email,
    phone: user.phone || null,
    avatarUrl: accountProfilePhotoUrl(user) || null,
    institution: user.institution || null,
    eventName: user.eventName || null,
    role: user.role,
    status: user.status,
    isSuperAdmin: isSuperAdminUser(user),
    canDeleteUsers: isSuperAdminUser(user)
  };
}

function privateProfilePhotoKey(value) {
  if (typeof value !== "string") return "";
  let url;
  try {
    url = new URL(value, "http://localhost");
  } catch {
    return "";
  }
  if (!["/api/participant/profile/photo", "/api/account/profile/photo"].includes(url.pathname)) return "";
  const key = url.searchParams.get("key") || "";
  return /^[a-z0-9-]{20,100}\.(jpg|png|webp)$/i.test(key) ? key : "";
}

function profilePhotoSource(user) {
  return user?.avatarUrl || user?.image || "";
}

function accountProfilePhotoUrl(user, participant = false) {
  const source = profilePhotoSource(user);
  if (!source) return "";
  if (/^data:image\//i.test(source)) {
    return participant
      ? "/api/participant/profile/photo?legacy=1"
      : "/api/account/profile/photo?legacy=1";
  }
  return source;
}

function publicParticipantProfilePhotoUrl(eventId, registrationId, userOrUrl) {
  const source = typeof userOrUrl === "string" ? userOrUrl : profilePhotoSource(userOrUrl);
  if (!source) return "";
  if (/^https?:\/\//i.test(source) || source.startsWith("/uploads/")) return source;
  if (/^data:image\//i.test(source)) {
    return `/api/events/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(registrationId)}/profile-photo`;
  }
  if (!privateProfilePhotoKey(source)) return "";
  return `/api/events/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(registrationId)}/profile-photo`;
}

function publicEventPosterUrl(eventId, posterUrl) {
  if (typeof posterUrl !== "string" || !posterUrl) return "";
  if (/^data:image\//i.test(posterUrl)) {
    return `/api/events/${encodeURIComponent(eventId)}/poster`;
  }
  return posterUrl;
}

function adminParticipantProfilePhotoUrl(registrationId, user) {
  const source = profilePhotoSource(user);
  if (!source) return "";
  if (/^https?:\/\//i.test(source) || source.startsWith("/uploads/")) return source;
  if (/^data:image\//i.test(source)) {
    return `/api/admin/registrations/${encodeURIComponent(registrationId)}/profile-photo`;
  }
  return privateProfilePhotoKey(source)
    ? `/api/admin/registrations/${encodeURIComponent(registrationId)}/profile-photo`
    : "";
}

function sendInlineImage(res, source, cacheControl = "private, max-age=300") {
  const image = parseInlineImageDataUri(source);
  if (!image) throw apiError(404, "Gambar tidak ditemukan.");
  res.set({
    "Cache-Control": cacheControl,
    "Content-Type": image.contentType,
    "X-Content-Type-Options": "nosniff"
  });
  res.send(image.bytes);
}

function sendInlineMedia(res, source, cacheControl = "private, max-age=300") {
  const media = parseInlineMediaDataUri(source);
  if (!media) throw apiError(404, "Berkas tidak ditemukan.");
  res.set({
    "Cache-Control": cacheControl,
    "Content-Type": media.contentType,
    "X-Content-Type-Options": "nosniff"
  });
  res.send(media.bytes);
}

async function readPrivateProfilePhoto(source) {
  const key = privateProfilePhotoKey(source);
  if (!key) throw apiError(404, "Foto profil tidak ditemukan.");
  const filePath = path.resolve(privateUploadPath, "profile-photos", key);
  const photoDirectory = path.resolve(privateUploadPath, "profile-photos");
  if (!filePath.startsWith(`${photoDirectory}${path.sep}`)) throw apiError(404, "Foto profil tidak ditemukan.");
  let bytes;
  try {
    bytes = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "Foto profil tidak ditemukan.");
    throw error;
  }
  const extension = path.extname(key).slice(1).toLowerCase();
  const contentType = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[extension];
  return { bytes, contentType };
}

function signIn(res, user) {
  const token = jwt.sign({ sub: user.id, ver: user.authVersion }, jwtSecret, { expiresIn: "7d", issuer: "rekapbaris.com" });
  res.cookie(cookieName, token, {
    httpOnly: true,
    secure: production || process.env.COOKIE_SECURE === "true",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies[cookieName];
    if (!token) throw apiError(401, "Silakan masuk terlebih dahulu.");
    const payload = jwt.verify(token, jwtSecret, { issuer: "rekapbaris.com" });
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!isAccountActiveForSession(user) || payload.ver !== user.authVersion) {
      res.clearCookie(cookieName, { path: "/" });
      throw apiError(401, "Akun belum aktif atau sudah tidak tersedia.");
    }
    req.user = user;
    next();
  } catch (error) {
    next(error.status ? error : apiError(401, "Sesi tidak valid. Silakan masuk kembali."));
  }
}

function requireStaff(req, res, next) {
  if (!req.user || !isStaffRole(req.user.role)) {
    return next(apiError(403, "Akses khusus Admin atau Tim Rekap."));
  }
  next();
}

function requireStaffOrOwnedEvent(req, res, next) {
  if (isStaffRole(req.user?.role)) return next();
  if (req.user?.role === "EVENT_STAFF") {
    const eventId = req.params.eventId || req.params.id;
    if (!eventId) return next(apiError(400, "ID event tidak tersedia."));
    if (/\/(?:voting-config|ticket-config)(?:\/|$)/.test(req.path)
      || /\/publication$/.test(req.path)
      || /\/tiers\/[^/]+\/lock$/.test(req.path)) {
      return next(apiError(403, "Staf event tidak dapat mengubah konfigurasi atau publikasi event."));
    }
    const permission = req.path.endsWith("/ranking")
      ? ["leaderboard"]
      : ["score-edit"];
    return prisma.eventStaffAccess.findFirst({
      where: { userId: req.user.id, eventId, permissions: { hasSome: permission } },
      select: { id: true }
    }).then((access) => access ? next() : next(apiError(403, "Akun staf tidak memiliki akses ke fitur event ini.")))
      .catch(next);
  }
  if (!isOrganizerRole(req.user?.role)) return next(apiError(403, "Akses khusus Admin, Tim Rekap, atau penyelenggara event."));
  if (/\/voting-config(?:\/|$)/.test(req.path)) {
    return next(apiError(403, "Fitur E-Voting hanya dapat dikelola Admin atau Tim Rekap."));
  }
  const eventId = req.params.eventId || req.params.id;
  if (!eventId) return next(apiError(400, "ID event tidak tersedia."));
  prisma.event.findUnique({ where: { id: eventId }, select: { id: true, organizerId: true } })
    .then((event) => {
      if (!event || event.organizerId !== req.user.id) {
        return next(apiError(404, "Event tidak ditemukan atau bukan milik akun Anda."));
      }
      next();
    })
    .catch(next);
}

function requireAdminOrOwnedEvent(req, res, next) {
  if (req.user?.role === "ADMIN") return next();
  if (!isOrganizerRole(req.user?.role)) return next(apiError(403, "Hanya Admin atau pemilik event yang dapat mengubah kategori tiket."));
  const eventId = req.params.eventId || req.params.id;
  if (!eventId) return next(apiError(400, "ID event tidak tersedia."));
  prisma.event.findUnique({ where: { id: eventId }, select: { id: true, organizerId: true } })
    .then((event) => {
      if (!event || event.organizerId !== req.user.id) {
        return next(apiError(404, "Event tidak ditemukan atau bukan milik akun Anda."));
      }
      next();
    })
    .catch(next);
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== "ADMIN") return next(apiError(403, "Akses khusus Admin."));
  next();
}

function requireAdminScoresOrStaffEvent(req, res, next) {
  if (Array.isArray(req.body?.scores) && req.body.scores.length > 0) {
    if (!canAdminEditJudgeScores(req.user?.role)) {
      return next(apiError(403, "Hanya Admin yang dapat mengoreksi nilai Juri."));
    }
    return next();
  }
  return requireStaffOrOwnedEvent(req, res, next);
}

const eventStaffPermissions = new Set([
  "registrations",
  "registration-scanner",
  "score-edit",
  "leaderboard",
  "ticket-scanner"
]);
const eventStaffDivisions = {
  "REGISTRATION_DESK": ["registrations", "registration-scanner"],
  "SCORING": ["score-edit", "leaderboard"],
  "TICKET_GATE": ["ticket-scanner"],
  "CUSTOM": []
};

async function hasEventStaffPermission(userId, eventId, permissions) {
  const access = await prisma.eventStaffAccess.findFirst({
    where: { userId, eventId, permissions: { hasSome: permissions } },
    select: { id: true }
  });
  return Boolean(access);
}

function requireEventOwnerOrAdmin(req, res, next) {
  const isAdmin = req.user?.role === "ADMIN";
  if (!isAdmin && !isOrganizerRole(req.user?.role)) return next(apiError(403, "Hanya Admin atau pemilik event yang dapat mengelola staf."));
  prisma.event.findFirst({
    where: { id: req.params.eventId, ...(!isAdmin ? { organizerId: req.user.id } : {}) },
    select: { id: true }
  }).then((event) => event ? next() : next(apiError(404, "Event tidak ditemukan atau bukan milik akun Anda.")))
    .catch(next);
}

const passwordSchema = z.string().refine(isStrongPassword, {
  message: "Password minimal 8 karakter dan harus mengandung huruf, angka, serta simbol."
});

async function requireMidtrans() {
  if (!isMidtransConfigured()) {
    throw apiError(503, "Pembayaran belum dikonfigurasi. Silakan hubungi penyelenggara.");
  }
}

function isMidtransConfigured() {
  return Boolean(process.env.MIDTRANS_SERVER_KEY && process.env.MIDTRANS_CLIENT_KEY);
}

function normalizeAdminNotificationPhone(value) {
  if (value === undefined) return undefined;
  if (value === "") return "";
  const phone = normalizeIndonesianCheckoutPhone(value);
  if (!phone) throw apiError(400, "Nomor WA Admin Notifikasi harus berupa nomor Indonesia yang valid.");
  return phone;
}

const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: "Terlalu banyak percobaan login dari jaringan ini. Silakan coba lagi beberapa saat." }
});
const loginAttemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: loginAttemptKey,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: "Terlalu banyak percobaan gagal untuk akun ini. Silakan coba lagi beberapa saat." }
});

app.get("/api/health", asyncRoute(async (req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ ok: true, service: "rekapbaris-api" });
}));

app.post("/api/internal/scoring/updated", asyncRoute(async (req, res) => {
  const configuredToken = process.env.SCORING_INTERNAL_TOKEN || jwtSecret;
  const authorization = req.get("authorization") || "";
  const presentedToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const expectedBuffer = Buffer.from(configuredToken);
  const presentedBuffer = Buffer.from(presentedToken);
  if (!presentedToken || expectedBuffer.length !== presentedBuffer.length
    || !crypto.timingSafeEqual(expectedBuffer, presentedBuffer)) {
    throw apiError(401, "Sinyal pembaruan penilaian tidak diizinkan.");
  }
  const input = parse(z.object({ eventId: z.string().trim().min(1).max(128) }), req.body);
  const event = await prisma.event.findUnique({ where: { id: input.eventId }, select: { id: true } });
  if (!event) throw apiError(404, "Event penilaian tidak ditemukan.");
  io.to(liveScoreRoom).emit("scoring:master-updated", {
    eventId: event.id,
    updatedAt: new Date().toISOString()
  });
  res.json({ emitted: true, eventId: event.id });
}));

function authRedirect(result) {
  const target = new URL("/", appUrl);
  target.searchParams.set("auth", result);
  return target.toString();
}

const passwordAccountSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: passwordSchema,
  role: z.enum(["PARTICIPANT", "ORGANIZER", "DEWAN_JURI"]).default("PARTICIPANT"),
  phone: z.string().trim().min(8).max(30).refine((value) => Boolean(normalizePhone(value)), "Masukkan nomor HP yang valid."),
  institution: z.string().trim().max(120).optional(),
  eventName: z.string().trim().max(150).optional()
}).refine((input) => Boolean(input.institution), {
  message: "Peserta, penyelenggara, dan Dewan Juri harus mengisi instansi atau asal satuan."
}).refine((input) => input.role !== "ORGANIZER" || input.eventName, {
  message: "Penyelenggara harus mengisi nama event."
});

const identityAccountSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: passwordSchema,
  phone: z.string().trim().min(8).max(30),
  role: z.enum(["PARTICIPANT", "ORGANIZER", "DEWAN_JURI"]),
  institution: z.string().trim().max(120).optional().default(""),
  eventName: z.string().trim().max(150).optional().default("")
}).superRefine((input, context) => {
  if (input.role === "ORGANIZER" && (!input.institution || !input.eventName)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["institution"], message: "Penyelenggara wajib mengisi instansi dan nama event." });
  }
  if (input.role === "DEWAN_JURI" && !input.institution) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["institution"], message: "Dewan Juri wajib mengisi asosiasi atau instansi juri." });
  }
});

const identityDocumentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 8, parts: 9 },
  fileFilter: (req, file, callback) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.mimetype);
    callback(allowed ? null : apiError(415, "Berkas harus berupa JPG, PNG, WebP, atau PDF maksimal 5 MB."), allowed);
  }
});

function parseIdentityDocumentUpload(req, res, next) {
  if (!req.is("multipart/form-data")) return next();
  if (Number(req.headers["content-length"] || 0) > 6 * 1024 * 1024) {
    return next(apiError(413, "Ukuran permintaan pendaftaran maksimal 6 MB."));
  }
  identityDocumentUpload.single("identityDocument")(req, res, (error) => {
    if (!error) return next();
    if (error.status) return next(error);
    if (error.code === "LIMIT_FILE_SIZE") return next(apiError(413, "Berkas identitas maksimal 5 MB."));
    return next(apiError(400, "Formulir pendaftaran tidak valid."));
  });
}

app.post("/api/participant/register", registrationLimiter, parseIdentityDocumentUpload, asyncRoute(async (req, res) => {
  const input = parse(identityAccountSchema, req.body);
  const phone = normalizeIndonesianCheckoutPhone(input.phone);
  if (!phone) throw apiError(400, "Nomor WhatsApp Indonesia tidak valid.");
  const identityDocument = req.file;
  if (identityDocument && !validRegistrationFile(identityDocument.buffer, identityDocument.mimetype)) {
    throw apiError(415, "Berkas identitas tidak valid atau formatnya tidak sesuai.");
  }

  const duplicate = await prisma.user.findFirst({
    where: { OR: [{ email: input.email }, { phone }] },
    select: { email: true, phone: true }
  });
  if (duplicate) {
    throw apiError(409, duplicate.email === input.email
      ? "Email sudah terdaftar. Silakan masuk atau gunakan email lain."
      : "Nomor WhatsApp sudah digunakan oleh akun lain.");
  }

  let identityDocumentKey = null;
  let identityDocumentPath = null;
  if (identityDocument) {
    const extension = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "application/pdf": "pdf"
    }[identityDocument.mimetype];
    const directory = path.join(privateUploadPath, "identity-documents");
    identityDocumentKey = `${crypto.randomUUID()}.${extension}`;
    identityDocumentPath = path.join(directory, identityDocumentKey);
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(identityDocumentPath, identityDocument.buffer, { flag: "wx", mode: 0o600 });
  }

  try {
    const passwordHash = await hashPassword(input.password);
    const status = registrationAccountStatus(input.role);
    const accountActive = status === "ACTIVE";
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          phone,
          passwordHash,
          role: input.role,
          institution: input.institution || null,
          eventName: input.role === "ORGANIZER" ? input.eventName : null,
          identityDocumentKey,
          status,
          isVerified: accountActive,
          isApproved: accountActive,
          approvalStatus: accountActive ? "APPROVED" : "PENDING"
        },
        select: { id: true, name: true, email: true, role: true, status: true }
      });
      if (created.role === "ORGANIZER") {
        await tx.event.create({
          data: {
            organizerId: created.id,
            name: input.eventName,
            institution: input.institution
          }
        });
      }
      return created;
    });
    const isActive = user.status === "ACTIVE";
    res.status(201).json({
      status: isActive ? "active" : "pending",
      user,
      message: isActive
        ? input.role === "ORGANIZER"
          ? "Akun penyelenggara berhasil dibuat dan langsung aktif. Event Anda tetap menunggu verifikasi Admin."
          : "Akun peserta berhasil dibuat dan langsung aktif. Silakan masuk untuk melanjutkan."
        : "Pendaftaran Dewan Juri berhasil dikirim dan menunggu persetujuan Admin."
    });
  } catch (error) {
    if (identityDocumentPath) {
      try {
        await fs.unlink(identityDocumentPath);
      } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") console.error("Could not remove unreferenced identity document:", cleanupError);
      }
    }
    if (error.code === "P2002") throw apiError(409, "Email atau nomor WhatsApp sudah terdaftar.");
    throw error;
  }
}));

app.post("/api/auth/register", registrationLimiter, asyncRoute(async (req, res) => {
  const input = parse(passwordAccountSchema, req.body);
  const existing = await prisma.user.findFirst({ where: { email: input.email, role: input.role } });
  if (existing) throw apiError(409, "Email sudah terdaftar untuk jenis akun ini. Silakan masuk atau gunakan Google.");

  try {
    const passwordHash = await hashPassword(input.password);
    const created = await prisma.$transaction(async (tx) => {
      const status = registrationAccountStatus(input.role);
      const accountActive = status === "ACTIVE";
      const created = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          phone: normalizePhone(input.phone),
          passwordHash,
          role: input.role,
          status,
          isVerified: accountActive,
          isApproved: accountActive,
          approvalStatus: accountActive ? "APPROVED" : "PENDING",
          institution: input.institution,
          eventName: input.role === "ORGANIZER" ? input.eventName : undefined
        }
      });
      if (created.role === "ORGANIZER") {
        await tx.event.create({
          data: {
            organizerId: created.id,
            name: input.eventName,
            institution: input.institution
          }
        });
      }
      return created;
    });
    if (created.status === "ACTIVE") {
      signIn(res, created);
      return res.status(201).json({
        status: "active",
        user: publicUser(created),
        message: input.role === "ORGANIZER"
          ? "Akun penyelenggara berhasil dibuat dan langsung aktif. Event Anda tetap menunggu verifikasi."
          : "Akun peserta berhasil dibuat dan langsung aktif. Anda sudah masuk."
      });
    }
    res.status(201).json({
      status: "pending",
      message: input.role === "DEWAN_JURI"
        ? "Pendaftaran Dewan Juri berhasil dikirim dan menunggu verifikasi Admin/Tim Rekap."
        : "Akun penyelenggara menunggu persetujuan Admin/Tim Rekap."
    });
  } catch (error) {
    if (error.code === "P2002") {
      const target = error.meta?.target;
      throw apiError(409, Array.isArray(target) && target.includes("phone")
        ? "Nomor telepon sudah digunakan oleh akun lain."
        : "Email sudah terdaftar untuk jenis akun ini. Silakan masuk atau gunakan Google.");
    }
    throw error;
  }
}));

app.post("/api/auth/login", loginIpLimiter, loginAttemptLimiter, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    identifier: z.string().trim().min(1).max(254),
    password: z.string().min(1).max(128),
    role: z.enum(["PARTICIPANT", "ORGANIZER", "DEWAN_JURI"]).optional()
  }), req.body);

  const identifier = input.identifier.toLowerCase();
  const candidates = [];
  const usernameUser = await prisma.user.findUnique({ where: { username: identifier } });
  if (usernameUser) candidates.push(usernameUser);

  if (identifier.includes("@")) {
    const emailUser = await prisma.user.findUnique({ where: { email: identifier } });
    if (emailUser && (!input.role || emailUser.role === input.role)) candidates.push(emailUser);
  } else {
    const phone = normalizePhone(input.identifier);
    if (phone) {
      const phoneUser = await prisma.user.findFirst({ where: { phone: { in: phoneLookupCandidates(input.identifier) } } });
      if (phoneUser && !candidates.some((candidate) => candidate.id === phoneUser.id)) candidates.push(phoneUser);
    } else if (!usernameUser) {
      const publicUser = await prisma.user.findFirst({
        where: { name: { equals: identifier, mode: "insensitive" }, role: { in: ["PARTICIPANT", "ORGANIZER"] } },
        orderBy: { createdAt: "asc" }
      });
      if (publicUser) candidates.push(publicUser);
    }
  }
  const user = await findUserForPassword(input.password, candidates);
  if (!user) throw apiError(401, "Username, email, nomor HP, atau password salah.");
  if (user.status === "REJECTED" || user.approvalStatus === "REJECTED") {
    throw apiError(403, "Akun Anda ditolak. Silakan hubungi Admin Rekap Baris.");
  }
  if (!isAccountActiveForSession(user)) {
    if (user.role === "DEWAN_JURI" && !user.isVerified) {
      throw apiError(403, "Akun Anda sedang dalam proses verifikasi oleh Admin");
    }
    throw apiError(403, user.status === "REJECTED"
      ? "Akun ini tidak dapat digunakan. Hubungi administrator."
      : "Akun Anda masih menunggu persetujuan tim Rekap Baris.");
  }
  signIn(res, user);
  res.json({ user: publicUser(user) });
}));

const genericResetMessage = "Jika nomor tersebut terdaftar, tautan reset password akan dikirim melalui WhatsApp.";

app.post("/api/auth/forgot-password", passwordResetRequestLimiter, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    phone: z.string().trim().min(8).max(30)
      .refine((phone) => Boolean(normalizePhone(phone)), "Masukkan nomor HP yang valid.")
      .transform(normalizePhone)
  }), req.body);
  if (!getFonnteConfig()) throw apiError(503, "Layanan WhatsApp reset password belum dikonfigurasi. Hubungi administrator.");
  const user = await prisma.user.findFirst({ where: { phone: { in: phoneLookupCandidates(input.phone) } } });
  if (user) {
    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: expiresAt }
    });
    try {
      const recipient = whatsappRecipient(user.phone);
      if (!recipient) throw new Error("Account phone number is not a valid WhatsApp recipient.");
      const resetUrl = new URL("/", appUrl);
      resetUrl.searchParams.set("resetToken", token);
      await sendPasswordResetWhatsApp({ phone: recipient, name: user.name, resetUrl: resetUrl.toString() });
    } catch (error) {
      try {
        await prisma.user.updateMany({
          where: { id: user.id, passwordResetTokenHash: tokenHash },
          data: { passwordResetTokenHash: null, passwordResetExpiresAt: null }
        });
      } catch (cleanupError) {
        console.error("Failed to clear undelivered password reset token:", cleanupError.message);
      }
      console.error("Password reset WhatsApp delivery failed:", error.message);
    }
  }
  res.json({ message: genericResetMessage });
}));

app.post("/api/auth/reset-password", passwordResetLimiter, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    token: z.string().min(32).max(128),
    password: passwordSchema
  }), req.body);
  const tokenHash = crypto.createHash("sha256").update(input.token).digest("hex");
  const user = await prisma.user.findFirst({
    where: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { gt: new Date() } }
  });
  if (!user) throw apiError(400, "Tautan reset tidak valid atau sudah kedaluwarsa.");
  const passwordHash = await hashPassword(input.password);
  const updated = await prisma.user.updateMany({
    where: {
      id: user.id,
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { gt: new Date() }
    },
    data: {
      password: passwordHash,
      passwordHash,
      authVersion: { increment: 1 },
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null
    }
  });
  if (updated.count !== 1) throw apiError(400, "Tautan reset tidak valid atau sudah kedaluwarsa.");
  res.json({ message: "Password berhasil diperbarui. Silakan masuk." });
}));

app.get("/api/auth/google", googleAuthLimiter, asyncRoute(async (req, res) => {
  if (!googleClientId || !googleClientSecret) throw apiError(503, "Login Google belum dikonfigurasi.");
  const input = parse(z.object({
    role: z.enum(["PARTICIPANT", "ORGANIZER"]).default("PARTICIPANT"),
    institution: z.string().trim().max(120).optional(),
    eventName: z.string().trim().max(150).optional()
  }), req.query);
  if (input.role === "ORGANIZER" && (!input.institution || !input.eventName)) {
    throw apiError(400, "Penyelenggara harus mengisi asal satuan dan nama event.");
  }

  const state = crypto.randomBytes(32).toString("hex");
  const codeVerifier = crypto.randomBytes(48).toString("base64url");
  const signedState = jwt.sign({
    state,
    codeVerifier,
    role: input.role,
    institution: input.institution,
    eventName: input.eventName
  }, jwtSecret, { expiresIn: "10m", issuer: "rekapbaris.com" });
  res.cookie(oauthCookieName, signedState, {
    httpOnly: true,
    secure: production || process.env.COOKIE_SECURE === "true",
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 10 * 60 * 1000
  });
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
  const authorizationUrl = googleAuth.generateAuthUrl({
    access_type: "online",
    prompt: "select_account",
    scope: ["openid", "email", "profile"],
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256"
  });
  res.redirect(authorizationUrl);
}));

app.get("/api/auth/google/callback", googleAuthLimiter, asyncRoute(async (req, res) => {
  const clearOauthCookie = () => res.clearCookie(oauthCookieName, {
    httpOnly: true,
    secure: production || process.env.COOKIE_SECURE === "true",
    sameSite: "lax",
    path: "/api/auth/google"
  });
  if (req.query.error) {
    clearOauthCookie();
    return res.redirect(authRedirect("cancelled"));
  }
  const code = z.string().min(1).safeParse(req.query.code);
  const state = z.string().min(1).safeParse(req.query.state);
  let oauthState;
  try {
    oauthState = jwt.verify(req.cookies[oauthCookieName] || "", jwtSecret, {
      issuer: "rekapbaris.com",
      algorithms: ["HS256"]
    });
  } catch {
    clearOauthCookie();
    return res.redirect(authRedirect("google_error"));
  }
  clearOauthCookie();
  if (!code.success || !state.success || typeof oauthState !== "object" ||
      typeof oauthState.state !== "string" ||
      Buffer.byteLength(state.data) !== Buffer.byteLength(oauthState.state) ||
      !crypto.timingSafeEqual(Buffer.from(state.data), Buffer.from(oauthState.state))) {
    return res.redirect(authRedirect("google_error"));
  }

  try {
    const { tokens } = await googleAuth.getToken({
      code: code.data,
      codeVerifier: oauthState.codeVerifier,
      redirect_uri: googleCallbackUrl
    });
    if (!tokens.id_token) throw new Error("Google did not return an ID token.");
    const ticket = await googleAuth.verifyIdToken({ idToken: tokens.id_token, audience: googleClientId });
    const profile = ticket.getPayload();
    if (!profile?.sub || !profile.email || profile.email_verified !== true) {
      throw apiError(401, "Google account email must be verified.");
    }

    const user = await prisma.$transaction(async (tx) => {
      let existing = await tx.user.findUnique({ where: { googleId: profile.sub } });
      if (!existing) existing = await tx.user.findFirst({ where: { email: profile.email.toLowerCase(), role: "PARTICIPANT" } });
      if (!existing) {
        return tx.user.create({
          data: {
            name: profile.name?.trim() || profile.email.split("@")[0],
            email: profile.email.toLowerCase(),
            googleId: profile.sub,
            role: "PARTICIPANT",
            status: "ACTIVE"
          }
        });
      }
      if (existing?.googleId && existing.googleId !== profile.sub) {
        throw apiError(409, "Email ini sudah terhubung ke akun Google lain.");
      }
      return tx.user.update({
        where: { id: existing.id },
        data: { googleId: profile.sub, name: profile.name || existing.name }
      });
    });

    if (!isAccountActiveForSession(user)) {
      return res.redirect(authRedirect(
        user.status === "REJECTED" || user.approvalStatus === "REJECTED" ? "blocked" : "pending"
      ));
    }
    signIn(res, user);
    return res.redirect(authRedirect("success"));
  } catch (error) {
    console.error("Google OAuth failed:", error.message);
    const result = error.status === 409 ? "account_conflict" : "google_error";
    return res.redirect(authRedirect(result));
  }
}));

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie(cookieName, { httpOnly: true, secure: production || process.env.COOKIE_SECURE === "true", sameSite: "lax", path: "/" });
  res.status(204).end();
});

app.get("/api/auth/me", requireAuth, (req, res, next) => {
  try {
    const requiredRole = req.query.requiredRole;
    if (requiredRole === "PARTICIPANT") {
      requireParticipantProfile(req);
    } else if (requiredRole === "DEWAN_JURI") {
      if (req.user.role !== "DEWAN_JURI") {
        throw apiError(403, "Akun Dewan Juri belum diverifikasi oleh Admin.");
      }
    } else if (requiredRole !== undefined) {
      throw apiError(400, "Jenis akses sesi tidak valid.");
    }
    res.json({ user: publicUser(req.user) });
  } catch (error) {
    next(error);
  }
});
app.get("/api/organizer/events/:eventId/staff", requireAuth, requireEventOwnerOrAdmin, asyncRoute(async (req, res) => {
  const accesses = await prisma.eventStaffAccess.findMany({
    where: { eventId: req.params.eventId },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { id: true, name: true, email: true, phone: true, status: true } } }
  });
  res.json({ staff: accesses.filter((access) => access.user).map((access) => ({
    id: access.id,
    division: access.division,
    permissions: access.permissions,
    user: access.user
  })) });
}));

app.post("/api/organizer/events/:eventId/staff", requireAuth, requireEventOwnerOrAdmin, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    phone: z.string().trim().max(30).optional().default(""),
    password: passwordSchema,
    division: z.enum(["REGISTRATION_DESK", "SCORING", "TICKET_GATE", "CUSTOM"]),
    permissions: z.array(z.string()).max(5).optional().default([])
  }), req.body);
  const permissions = input.division === "CUSTOM" ? [...new Set(input.permissions)] : eventStaffDivisions[input.division];
  if (permissions.some((permission) => !eventStaffPermissions.has(permission))) {
    throw apiError(400, "Izin staf yang dipilih tidak valid.");
  }
  if (!permissions.length) throw apiError(400, "Pilih minimal satu hak akses untuk staf kustom.");
  if (await prisma.user.findFirst({ where: { email: input.email }, select: { id: true } })) {
    throw apiError(409, "Email sudah digunakan akun lain.");
  }
  const passwordHash = await hashPassword(input.password);
  const staff = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone || null,
        password: passwordHash,
        passwordHash,
        role: "EVENT_STAFF",
        status: "ACTIVE",
        isVerified: true,
        isApproved: true,
        approvalStatus: "APPROVED"
      },
      select: { id: true, name: true, email: true, phone: true, status: true }
    });
    const access = await tx.eventStaffAccess.create({
      data: { eventId: req.params.eventId, userId: user.id, division: input.division, permissions }
    });
    return { ...access, user };
  });
  res.status(201).json({
    staff: { id: staff.id, division: staff.division, permissions: staff.permissions, user: staff.user }
  });
}));

app.patch("/api/organizer/events/:eventId/staff/:accessId", requireAuth, requireEventOwnerOrAdmin, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    division: z.enum(["REGISTRATION_DESK", "SCORING", "TICKET_GATE", "CUSTOM"]),
    permissions: z.array(z.string()).max(5).optional().default([])
  }), req.body);
  const permissions = input.division === "CUSTOM" ? [...new Set(input.permissions)] : eventStaffDivisions[input.division];
  if (!permissions.length || permissions.some((permission) => !eventStaffPermissions.has(permission))) {
    throw apiError(400, "Pilih minimal satu hak akses valid untuk staf.");
  }
  const access = await prisma.eventStaffAccess.updateMany({
    where: { id: req.params.accessId, eventId: req.params.eventId },
    data: { division: input.division, permissions }
  });
  if (access.count !== 1) throw apiError(404, "Akun staf event tidak ditemukan.");
  res.json({ message: "Hak akses staf berhasil diperbarui." });
}));

app.delete("/api/organizer/events/:eventId/staff/:accessId", requireAuth, requireEventOwnerOrAdmin, asyncRoute(async (req, res) => {
  const access = await prisma.eventStaffAccess.deleteMany({
    where: { id: req.params.accessId, eventId: req.params.eventId }
  });
  if (access.count !== 1) throw apiError(404, "Akun staf event tidak ditemukan.");
  res.json({ message: "Akses staf ke event berhasil dicabut." });
}));

app.get("/api/event-staff/dashboard", requireAuth, asyncRoute(async (req, res) => {
  if (req.user.role !== "EVENT_STAFF") throw apiError(403, "Endpoint ini hanya tersedia untuk staf event.");
  const accessRows = await prisma.eventStaffAccess.findMany({
    where: { userId: req.user.id, eventId: { not: null } },
    include: {
      event: {
        select: {
          id: true, name: true, category: true, institution: true, description: true, posterUrl: true,
          startsAt: true, endsAt: true, location: true, status: true, isCompleted: true, ticketPrice: true,
          scoringConfiguration: true, scoringFormat: { select: { configuration: true } },
          _count: { select: { registrations: true } }
        }
      }
    }
  });
  res.json({
    staffAccess: accessRows.filter((access) => access.event).map(({ event, division, permissions }) => ({
      eventId: event.id, division, permissions, event
    }))
  });
}));

app.get("/api/profile", requireAuth, asyncRoute(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, name: true, username: true, email: true, role: true, phone: true, institution: true, avatarUrl: true, image: true, isSuperAdmin: true }
  });
  if (!user) throw apiError(404, "Profil tidak ditemukan.");
  const profilePhotoUrl = accountProfilePhotoUrl(user);
  res.json({ user: { ...user, image: profilePhotoUrl, avatarUrl: profilePhotoUrl || null } });
}));

function requireParticipantProfile(req) {
  if (!["PARTICIPANT", "PESERTA"].includes(req.user.role)) {
    throw apiError(403, "Halaman ini hanya untuk akun peserta.");
  }
  if (!req.user.isVerified) {
    throw apiError(403, "Akun Anda sedang dalam proses verifikasi oleh Admin.");
  }
}

function requireRegistrationParticipant(req, res, next) {
  try {
    requireParticipantProfile(req);
    if (req.user.role !== "PARTICIPANT") {
      throw apiError(403, "Hanya akun peserta yang dapat mendaftar pada event.");
    }
    next();
  } catch (error) {
    next(error);
  }
}

app.get("/api/participant/profile", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const profile = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: {
      name: true, email: true, phone: true, institution: true, image: true, avatarUrl: true,
      password: true, passwordHash: true
    }
  });
  if (!profile) throw apiError(404, "Profil tidak ditemukan.");
  const { password, passwordHash, ...publicProfile } = profile;
  const profilePhotoUrl = accountProfilePhotoUrl(publicProfile, true);
  res.json({
    profile: {
      ...publicProfile,
      image: profilePhotoUrl,
      avatarUrl: profilePhotoUrl || null,
      hasPassword: Boolean(password || passwordHash)
    }
  });
}));

app.get("/api/participant/assessment-history/:registrationId", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, userId: req.user.id },
    include: {
      event: { select: { id: true, name: true, posterUrl: true } },
      user: { select: { institution: true, image: true, avatarUrl: true } }
    }
  });
  if (!registration) throw apiError(404, "Pendaftaran tidak ditemukan.");
  if (registration.status !== "APPROVED") {
    throw apiError(409, "Riwayat nilai tersedia setelah pendaftaran disetujui.");
  }

  const event = await getScoringEvent(registration.eventId, registration.scoringTierId || undefined);
  const tier = event.activeTier;
  const scoringEvent = event;
  const summary = scoringSummary(scoringEvent);
  const assessment = scoringHistoryForParticipant(summary, registration.id, event.scoringConfiguration, tier);
  const participantScoreDetailsEnabled = event.activeTier.participantScoreDetailsEnabled !== false;
  const maxScore = assessment.participant.scores.reduce((sum, item) => (
    sum + item.maxScore * item.expected * item.weight
  ), 0);
  assessment.participantScoreDetailsEnabled = participantScoreDetailsEnabled;
  assessment.maxScore = maxScore;
  if (!participantScoreDetailsEnabled) {
    assessment.participant = {
      ...assessment.participant,
      scores: [],
      categoryTotals: []
    };
    assessment.categories = [];
    assessment.fields = [];
    assessment.judges = [];
    assessment.sections = [];
    const hideConfigurationDetails = (source) => ({
      ...source,
      categories: [],
      settings: {
        ...source.settings,
        scoreFormula: {
          ...source.settings?.scoreFormula,
          formulas: []
        }
      }
    });
    assessment.configuration = {
      ...hideConfigurationDetails(assessment.configuration),
      tiers: assessment.configuration?.tiers?.map((configuredTier) => ({
        ...configuredTier,
        configuration: hideConfigurationDetails(configuredTier.configuration || {})
      }))
    };
  }
  res.json({
    event: { id: registration.event.id, name: registration.event.name, posterUrl: registration.event.posterUrl },
    registration: {
      id: registration.id,
      participantName: registration.participantName,
      teamName: registration.teamName,
      scoringNumber: registration.scoringNumber,
      institution: registration.user?.institution || "",
      profilePhotoUrl: publicParticipantProfilePhotoUrl(registration.event.id, registration.id, registration.user),
      teamLogoUrl: registration.teamLogoKey
        ? `/api/events/${encodeURIComponent(registration.event.id)}/participants/${encodeURIComponent(registration.id)}/logo`
        : ""
    },
    assessment
  });
}));

app.get("/api/participant/registrations/:registrationId/qr", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, userId: req.user.id },
    select: {
      status: true,
      teamLogoKey: true,
      reRegistrationQrToken: true,
      reregisteredAt: true,
      rosterMembers: { select: { name: true, gender: true, position: true, photoKey: true } }
    }
  });
  const readiness = registration && participantRegistrationReadiness({
    registrationStatus: registration.status,
    reRegistrationStatus: registration.reregisteredAt ? "APPROVED" : null,
    teamLogoKey: registration.teamLogoKey,
    rosterMembers: registration.rosterMembers
  });
  if (!readiness?.checkInQrReady || !registration.reRegistrationQrToken) {
    throw apiError(404, "QR daftar ulang belum tersedia atau belum terverifikasi.");
  }
  const image = await QRCode.toBuffer(registration.reRegistrationQrToken, {
    type: "png",
    errorCorrectionLevel: "H",
    margin: 1,
    width: 360
  });
  res.set({
    "Content-Type": "image/png",
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(image);
}));

function amountInWords(value) {
  const units = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
  const spell = (amount) => {
    if (amount < 12) return units[amount];
    if (amount < 20) return `${spell(amount - 10)} belas`;
    if (amount < 100) return `${spell(Math.floor(amount / 10))} puluh ${spell(amount % 10)}`.trim();
    if (amount < 200) return `seratus ${spell(amount - 100)}`.trim();
    if (amount < 1000) return `${spell(Math.floor(amount / 100))} ratus ${spell(amount % 100)}`.trim();
    if (amount < 2000) return `seribu ${spell(amount - 1000)}`.trim();
    if (amount < 1000000) return `${spell(Math.floor(amount / 1000))} ribu ${spell(amount % 1000)}`.trim();
    if (amount < 1000000000) return `${spell(Math.floor(amount / 1000000))} juta ${spell(amount % 1000000)}`.trim();
    return `${spell(Math.floor(amount / 1000000000))} miliar ${spell(amount % 1000000000)}`.trim();
  };
  return `${spell(Math.floor(Math.max(0, value))) || "nol"} rupiah`;
}

app.get("/api/participant/registrations/:registrationId/receipt", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const registration = await prisma.eventRegistration.findFirst({
    where: {
      id: req.params.registrationId,
      userId: req.user.id,
      status: "APPROVED",
      receiptNumber: { not: null },
      receiptVerificationCode: { not: null }
    },
    select: {
      participantName: true,
      teamName: true,
      scoringTierId: true,
      registrationFee: true,
      receiptNumber: true,
      receiptVerificationCode: true,
      receiptIssuedAt: true,
      event: {
        select: {
          name: true,
          institution: true,
          category: true,
          receiptStampKey: true,
          receiptSignatureKey: true,
          receiptSignatoryName: true,
          scoringConfiguration: true
        }
      }
    }
  });
  if (!registration?.receiptNumber || !registration.receiptVerificationCode) {
    throw apiError(404, "Kwitansi resmi belum tersedia untuk pendaftaran ini.");
  }

  const document = await PDFDocument.create();
  const page = document.addPage([595.28, 841.89]);
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const blue = rgb(0.09, 0.22, 0.48);
  const gold = rgb(0.78, 0.61, 0.25);
  const green = rgb(0.12, 0.48, 0.31);
  const drawText = (value, x, y, size = 11, font = regular, color = rgb(0.12, 0.16, 0.23)) => {
    page.drawText(String(value || "-").replace(/[^\x20-\x7E]/g, " "), { x, y, size, font, color });
  };
  page.drawRectangle({ x: 0, y: 742, width: 595.28, height: 100, color: blue });
  page.drawRectangle({ x: 0, y: 737, width: 595.28, height: 5, color: gold });
  drawText("REKAP BARIS", 42, 798, 12, bold, rgb(1, 1, 1));
  drawText("KWITANSI RESMI", 42, 770, 24, bold, rgb(1, 1, 1));
  drawText("TERVERIFIKASI", 414, 780, 11, bold, rgb(0.72, 0.94, 0.79));
  drawText(`Nomor: ${registration.receiptNumber}`, 42, 704, 10);
  drawText(`Tanggal verifikasi: ${registration.receiptIssuedAt?.toLocaleDateString("id-ID", { dateStyle: "long" }) || "-"}`, 42, 682, 10);
  page.drawRectangle({ x: 42, y: 628, width: 511, height: 30, color: rgb(0.93, 0.96, 0.99) });
  drawText("IDENTITAS EVENT", 54, 639, 10, bold, blue);

  const configuration = registration.event.scoringConfiguration
    && typeof registration.event.scoringConfiguration === "object"
    && !Array.isArray(registration.event.scoringConfiguration)
    ? registration.event.scoringConfiguration : null;
  const details = configuration?.eventDetails
    && typeof configuration.eventDetails === "object"
    && !Array.isArray(configuration.eventDetails)
    ? configuration.eventDetails : null;
  const configuredTiers = details?.registrationTiers;
  const tiers = Array.isArray(configuredTiers)
    ? configuredTiers
    : Array.isArray(configuration?.tiers) ? configuration.tiers : [];
  const tier = tiers.find((item) => item && typeof item === "object" && !Array.isArray(item) && item.id === registration.scoringTierId);
  const tierName = tier && typeof tier.name === "string" ? tier.name : "Belum ditentukan";
  const rows = [
    ["Event", registration.event.name],
    ["Penyelenggara", registration.event.institution],
    ["Tim / satuan", registration.teamName || registration.participantName],
    ["Nama peserta", registration.participantName],
    ["Tingkatan", tierName],
    ["Kategori", registration.event.category || "Umum"]
  ];
  rows.forEach(([label, value], index) => {
    const y = 604 - index * 36;
    drawText(label, 54, y, 10, bold);
    drawText(String(value).slice(0, 78), 190, y, 10);
  });

  const currency = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
  page.drawRectangle({ x: 42, y: 342, width: 511, height: 90, color: rgb(0.96, 0.98, 0.96), borderColor: rgb(0.78, 0.87, 0.81), borderWidth: 1 });
  drawText("STATUS PEMBAYARAN: LUNAS / TERVERIFIKASI", 58, 405, 11, bold, green);
  drawText(`Biaya pendaftaran: Rp ${currency.format(registration.registrationFee)}`, 58, 378, 12, bold);
  drawText(`Terbilang: ${amountInWords(registration.registrationFee)}`, 58, 356, 10);
  drawText("Diterbitkan secara digital oleh panitia penyelenggara.", 42, 296, 10);
  drawText(`Panitia ${registration.event.receiptSignatoryName || registration.event.institution || "Panitia"}`, 350, 260, 10, bold);
  drawText("Tanda tangan / stempel digital", 350, 241, 9);

  const embedEventImage = async (key, x, y, width, height) => {
    if (!key || !/^[a-f0-9-]+\.(jpg|png)$/i.test(key)) return false;
    const directory = path.join(privateUploadPath, "event-receipts");
    const imageBytes = await fs.readFile(path.join(directory, key)).catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    if (!imageBytes) return false;
    const image = path.extname(key).toLowerCase() === ".png"
      ? await document.embedPng(imageBytes)
      : await document.embedJpg(imageBytes);
    const scale = Math.min(width / image.width, height / image.height);
    page.drawImage(image, { x, y, width: image.width * scale, height: image.height * scale });
    return true;
  };
  if (!await embedEventImage(registration.event.receiptSignatureKey, 380, 267, 100, 46)) {
    page.drawLine({ start: { x: 352, y: 280 }, end: { x: 530, y: 280 }, thickness: 1, color: gold });
  }
  if (!await embedEventImage(registration.event.receiptStampKey, 440, 193, 72, 52)) {
    page.drawCircle({ x: 476, y: 218, size: 29, borderColor: gold, borderWidth: 2 });
    drawText("REKAP", 458, 220, 8, bold, gold);
    drawText("BARIS", 458, 209, 8, bold, gold);
  }

  const appUrl = process.env.APP_URL || `${req.protocol}://${req.get("host")}`;
  const verificationUrl = new URL(`/verifikasi-kwitansi/${registration.receiptVerificationCode}`, appUrl).toString();
  const qrBytes = await QRCode.toBuffer(verificationUrl, { errorCorrectionLevel: "M", margin: 1, width: 280, type: "png" });
  const qr = await document.embedPng(qrBytes);
  page.drawImage(qr, { x: 58, y: 130, width: 96, height: 96 });
  drawText("Pindai untuk memeriksa keaslian kuitansi", 42, 112, 9);

  const pdf = await document.save();
  const filename = registration.receiptNumber.replace(/[^A-Z0-9-]/gi, "-");
  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${filename}.pdf"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(Buffer.from(pdf));
}));

app.get("/api/participant/registrations", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const registrations = await prisma.eventRegistration.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      participantName: true,
      teamName: true,
      status: true,
      scoringTierId: true,
      scoringNumber: true,
      registrationFee: true,
      paymentProofKey: true,
      receiptNumber: true,
      receiptIssuedAt: true,
      teamLogoKey: true,
      supportingDocumentKey: true,
      reregisteredAt: true,
      reRegistrationQrToken: true,
      createdAt: true,
      user: { select: { institution: true, image: true, avatarUrl: true } },
      event: {
        select: {
          id: true, name: true, category: true, institution: true, posterUrl: true,
          startsAt: true, location: true, scoringConfiguration: true,
          scoringFormat: { select: { configuration: true } }
        }
      },
      payments: {
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true, amount: true, settledAt: true, createdAt: true, orderId: true }
      },
      rosterMembers: {
        select: {
          id: true, name: true, nisn: true, gender: true, position: true, photoKey: true, createdAt: true, updatedAt: true
        },
        orderBy: { createdAt: "asc" }
      },
      reRegistrationRequest: {
        select: { status: true, updatedAt: true, roster: true }
      }
    }
  });
  const result = registrations.map(({ event, paymentProofKey, reRegistrationRequest, ...registration }) => {
    const configuration = event.scoringConfiguration || event.scoringFormat?.configuration;
    const eventDetails = configuration?.eventDetails && typeof configuration.eventDetails === "object"
      ? configuration.eventDetails
      : null;
    const configuredTiers = Array.isArray(eventDetails?.registrationTiers)
      ? eventDetails.registrationTiers
      : Array.isArray(configuration?.tiers) ? configuration.tiers : [];
    const tier = configuredTiers.find((item) => item?.id === registration.scoringTierId);
    const tiers = configuredTiers.map((item) => ({
      ...item,
      competitionDate: formatDateDdMmYyyy(item.competitionDate)
    }));
    const checkpoint = registrationReRegistrationCheckpoint(
      registration.status,
      registration.reregisteredAt,
      reRegistrationRequest
    );
    const reRegistrationStatus = checkpoint.status;
    const rejection = registrationRejection(reRegistrationRequest?.roster);
    const readiness = participantRegistrationReadiness({
      registrationStatus: registration.status,
      reRegistrationStatus,
      teamLogoKey: registration.teamLogoKey,
      rosterMembers: registration.rosterMembers
    });
    const usesRequestRoster = checkpoint.usesRequestRoster;
    const savedDraftMembers = usesRequestRoster
      ? registrationCheckpointMembers(
        reRegistrationRequest.roster,
        registration.rosterMembers
      )
      : null;
    const rosterMembers = (savedDraftMembers || registration.rosterMembers).map((member, index) => {
      const { photoKey, ...details } = member;
      return usesRequestRoster
        ? {
            ...details,
            draftId: member.draftId || (member.id ? `member-${member.id}` : `server-row-${index}`),
            ...(isRegistrationDraftPhotoKey(registration.id, photoKey) ? { draftPhotoKey: photoKey } : {})
          }
        : { ...details, draftId: `member-${member.id}` };
    });
    return {
      ...registration,
      hasPaymentProof: Boolean(paymentProofKey),
      profilePhotoUrl: publicParticipantProfilePhotoUrl(event.id, registration.id, registration.user),
      teamLogoUrl: registration.teamLogoKey
        ? `/api/events/${encodeURIComponent(event.id)}/participants/${encodeURIComponent(registration.id)}/logo`
        : "",
      rosterMembers,
      rosterDraftUpdatedAt: usesRequestRoster ? reRegistrationRequest.updatedAt : null,
      hasServerRosterDraft: usesRequestRoster,
      reRegistrationQrToken: readiness.checkInQrReady ? registration.reRegistrationQrToken : null,
      ...readiness,
      reRegistrationStatus,
      registrationRejectionReason: rejection?.type === "REGISTRATION" ? rejection.reason : null,
      reRegistrationRejectionReason: rejection?.type === "REREGISTRATION" ? rejection.reason : null,
      event: {
        id: event.id,
        name: event.name,
        category: event.category,
        institution: event.institution,
        posterUrl: event.posterUrl,
        startsAt: event.startsAt,
        location: event.location,
        competitionDateRange: competitionDateRange(tiers, event.startsAt),
        tiers
      },
      scoringTierName: tier?.name || "Tingkat belum ditentukan"
    };
  });
  res.json({ registrations: result });
}));

app.get("/api/participant/orders", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const [registrations, payments, unpaidOrders] = await Promise.all([
    prisma.eventRegistration.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        eventId: true,
        participantName: true,
        teamName: true,
        status: true,
        registrationFee: true,
        createdAt: true,
        reregisteredAt: true,
        reRegistrationScannedAt: true,
        payments: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { orderId: true, status: true, amount: true, createdAt: true }
        },
        event: { select: { name: true } }
      }
    }),
    prisma.payment.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        orderId: true,
        type: true,
        status: true,
        amount: true,
        quantity: true,
        itemName: true,
        ticketCategory: true,
        createdAt: true,
        settledAt: true,
        event: { select: { name: true } },
        product: { select: { name: true } },
        tickets: {
          orderBy: { createdAt: "asc" },
          select: { ticketCode: true, status: true, validDate: true, isUsed: true, usedAt: true }
        },
        merchOrder: { select: { status: true } }
      }
    }),
    prisma.merchOrder.findMany({
      where: { userId: req.user.id, payment: null },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        quantity: true,
        status: true,
        createdAt: true,
        product: { select: { name: true } },
        variant: { select: { size: true } }
      }
    })
  ]);
  res.json({
    registrations: registrations.map((registration) => ({
      id: registration.id,
      type: "REGISTRATION",
      title: registration.event.name,
      detail: registration.teamName || registration.participantName,
      status: registration.status,
      registrationStatus: registration.status,
      paymentStatus: registration.payments[0]?.status ?? null,
      reRegistrationStatus: registration.reRegistrationScannedAt
        ? "USED"
        : registration.reregisteredAt ? "APPROVED" : null,
      amount: registration.payments[0]?.amount ?? registration.registrationFee,
      orderId: registration.payments[0]?.orderId ?? null,
      createdAt: registration.createdAt,
      receiptUrl: `/peserta/registrations?registrationId=${encodeURIComponent(registration.id)}`
    })),
    payments: payments.map((payment) => ({
      id: payment.id,
      orderId: payment.orderId,
      type: payment.type,
      status: payment.status,
      amount: payment.amount,
      quantity: payment.quantity,
      title: payment.itemName || payment.product?.name || payment.event?.name || "Transaksi",
      eventName: payment.event?.name || null,
      createdAt: payment.createdAt,
      settledAt: payment.settledAt,
      merchStatus: payment.merchOrder?.status || null,
      tickets: payment.tickets.map((ticket) => ({
        ticketCode: ticket.ticketCode,
        status: ticket.status,
        validDate: ticket.validDate,
        isUsed: ticket.isUsed,
        usedAt: ticket.usedAt,
        qrUrl: `/api/tickets/${encodeURIComponent(ticket.ticketCode)}/qr`
      }))
    })),
    unpaidOrders: unpaidOrders.map((order) => ({
      id: order.id,
      type: "MERCH_ORDER",
      title: order.product.name,
      detail: [order.variant?.size, `${order.quantity} item`].filter(Boolean).join(" · "),
      status: order.status,
      amount: null,
      createdAt: order.createdAt,
      orderId: order.id
    }))
  });
}));

app.patch("/api/participant/profile", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const input = parse(z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(8).max(30),
    institution: z.string().trim().max(120).optional().default(""),
    currentPassword: z.string().max(128).optional().default(""),
    newPassword: z.string().max(128).optional().default("")
  }).superRefine((value, context) => {
    if (value.newPassword && !isStrongPassword(value.newPassword)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newPassword"],
        message: "Password baru harus mengandung huruf, angka, dan simbol (minimal 8 karakter)."
      });
    }
  }), req.body);
  const phone = normalizeIndonesianCheckoutPhone(input.phone);
  if (!phone) throw apiError(400, "Nomor WhatsApp Indonesia tidak valid.");

  const current = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { password: true, passwordHash: true }
  });
  if (!current) throw apiError(404, "Profil tidak ditemukan.");
  const storedPassword = current.password || current.passwordHash;
  if (input.newPassword && storedPassword) {
    const matches = storedPassword.startsWith("$2")
      ? await bcrypt.compare(input.currentPassword, storedPassword)
      : await verifyPassword(input.currentPassword, storedPassword);
    if (!input.currentPassword || !matches) throw apiError(403, "Password saat ini tidak sesuai.");
  }

  const duplicatePhone = await prisma.user.findFirst({
    where: { id: { not: req.user.id }, phone: { in: phoneLookupCandidates(phone) } },
    select: { id: true }
  });
  if (duplicatePhone) throw apiError(409, "Nomor WhatsApp sudah digunakan akun lain.");

  const nextPassword = input.newPassword ? await hashPassword(input.newPassword) : null;
  const profile = await prisma.user.update({
    where: { id: req.user.id },
    data: {
      name: input.name,
      phone,
      institution: input.institution || null,
      ...(nextPassword ? {
        password: nextPassword,
        passwordHash: nextPassword,
        authVersion: { increment: 1 }
      } : {})
    },
    select: { name: true, email: true, phone: true, institution: true, image: true, avatarUrl: true }
  });
  res.json({
    profile: { ...profile, hasPassword: Boolean(nextPassword || storedPassword) },
    message: "Profil berhasil diperbarui."
  });
}));

app.get("/api/dashboard", requireAuth, asyncRoute(async (req, res) => {
  const { id, role, institution, eventName } = req.user;
  if (["PARTICIPANT", "PESERTA"].includes(role)) {
    const [profile, registrations, payments] = await Promise.all([
      prisma.user.findUnique({
        where: { id },
        select: { name: true, email: true, phone: true, image: true, avatarUrl: true, institution: true }
      }),
      prisma.eventRegistration.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          eventId: true,
          createdAt: true,
          participantName: true,
          teamName: true,
          status: true,
          scoringTierId: true,
          scoringNumber: true,
          receiptNumber: true,
          reregisteredAt: true,
          registrationFee: true,
          paymentProofKey: true,
          teamLogoKey: true,
          supportingDocumentKey: true,
          reRegistrationQrToken: true,
          createdAt: true,
          rosterMembers: {
            select: { id: true, name: true, gender: true, position: true, photoKey: true, createdAt: true, updatedAt: true },
            orderBy: { createdAt: "asc" }
          },
          reRegistrationRequest: { select: { status: true, roster: true } },
          user: { select: { institution: true, image: true, avatarUrl: true } },
          event: { select: {
            id: true,
            name: true,
            institution: true,
            posterUrl: true,
            startsAt: true,
            endsAt: true,
            votingClosedAt: true,
            location: true,
            scoringConfiguration: true,
            scoringFormat: { select: { configuration: true } }
          } }
        }
      }),
      prisma.payment.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: {
          event: { select: { name: true } },
          product: { select: { name: true } },
          schedule: { select: { startsAt: true, endsAt: true } },
          tickets: { select: { id: true, code: true, status: true, schedule: { select: { startsAt: true } } } }
        }
      })
    ]);
    const assessmentByRegistration = new Map();
    const scoringRegistrations = registrations.filter((registration) => registration.status === "APPROVED");
    const scoringScopes = [...new Map(scoringRegistrations.map((registration) => [
      `${registration.eventId}:${registration.scoringTierId || ""}`,
      registration
    ])).values()];
    await Promise.all(scoringScopes.map(async (registration) => {
      try {
        const scoringEvent = await getScoringEvent(registration.eventId, registration.scoringTierId || undefined);
        const summary = scoringSummary(scoringEvent);
        for (const scopedRegistration of scoringRegistrations.filter((item) =>
          item.eventId === registration.eventId
          && (item.scoringTierId || scoringEvent.scoringTiers[0].id) === scoringEvent.activeTier.id)) {
          assessmentByRegistration.set(scopedRegistration.id, scoringHistoryForParticipant(
            summary,
            scopedRegistration.id,
            scoringEvent.scoringConfiguration,
            scoringEvent.activeTier
          ));
        }
      } catch (error) {
        console.error("Participant assessment history could not be loaded:", {
          eventId: registration.eventId,
          registrationId: registration.id,
          message: error.message
        });
        for (const scopedRegistration of scoringRegistrations.filter((item) =>
          item.eventId === registration.eventId && item.scoringTierId === registration.scoringTierId)) {
          assessmentByRegistration.set(scopedRegistration.id, {
            error: "Riwayat nilai belum dapat dimuat. Silakan coba lagi atau hubungi penyelenggara."
          });
        }
      }
    }));
    const participantRegistrations = registrations.map((registration) => {
      const { scoringConfiguration, scoringFormat, ...event } = registration.event;
      const { paymentProofKey, reRegistrationRequest, ...registrationData } = registration;
      const reRegistrationStatus = registration.reregisteredAt
        ? "APPROVED"
        : registration.status === "APPROVED" ? reRegistrationRequest?.status || "" : "";
      const rejection = registrationRejection(reRegistrationRequest?.roster);
      const readiness = participantRegistrationReadiness({
        registrationStatus: registration.status,
        reRegistrationStatus,
        teamLogoKey: registration.teamLogoKey,
        rosterMembers: registration.rosterMembers
      });
      const { reRegistrationQrToken: registrationQrToken, ...participantRegistrationData } = registrationData;
      const rosterMembers = registration.rosterMembers.map(({ photoKey, ...member }) => member);
      const configuredTiers = getRegistrationTiers(scoringConfiguration || scoringFormat?.configuration || {});
      const tier = configuredTiers.find((item) => item.id === registration.scoringTierId);
      const settings = (scoringConfiguration || scoringFormat?.configuration)?.settings;
      const announcement = settings?.announcement;
      return {
        ...participantRegistrationData,
        institution: registration.user?.institution || "",
        profilePhotoUrl: publicParticipantProfilePhotoUrl(event.id, registration.id, registration.user),
        teamLogoUrl: registration.teamLogoKey
          ? `/api/events/${encodeURIComponent(event.id)}/participants/${encodeURIComponent(registration.id)}/logo`
          : "",
        rosterMembers,
        reRegistrationQrToken: readiness.checkInQrReady ? registrationQrToken : null,
        ...readiness,
        tierName: tier?.name || "Tingkat 1",
        tierSystem: tier?.system || "REGULAR",
        reRegistrationStatus,
        registrationRejectionReason: rejection?.type === "REGISTRATION" ? rejection.reason : null,
        reRegistrationRejectionReason: rejection?.type === "REREGISTRATION" ? rejection.reason : null,
        hasPaymentProof: Boolean(paymentProofKey),
        assessment: assessmentByRegistration.get(registration.id) || null,
        event: {
          ...event,
          competitionDateRange: competitionDateRange(
            eventCompetitionTiers(scoringConfiguration || scoringFormat?.configuration || {}),
            event.startsAt
          ),
          tiers: configuredTiers.map((item) => ({
            ...item,
            competitionDate: formatDateDdMmYyyy(item.competitionDate)
          })),
          announcement: announcement?.enabled && (announcement.title || announcement.message)
            ? { title: announcement.title || "Pengumuman lomba", message: announcement.message || "" }
            : null
        }
      };
    });
    const profilePhotoUrl = accountProfilePhotoUrl(profile, true);
    return res.json({ role, institution, profile: {
      ...profile,
      image: profilePhotoUrl,
      avatarUrl: profilePhotoUrl || null
    }, registrations: participantRegistrations, payments: payments.map((payment) => ({
      ...payment,
      ...(payment.type === "MERCH" && payment.status === "SETTLED" && adminContactPhone ? { adminContactPhone } : {})
    })) });
  }
  if (isOrganizerRole(role)) {
    const events = await prisma.event.findMany({
      where: { organizerId: id },
      orderBy: [{ startsAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        category: true,
        institution: true,
        description: true,
        posterUrl: true,
        startsAt: true,
        endsAt: true,
        votingClosedAt: true,
        location: true,
        status: true,
        isCompleted: true,
        createdAt: true,
        schedules: { where: { active: true }, orderBy: { startsAt: "asc" } },
        _count: { select: { registrations: true } },
        scoringConfiguration: true,
        votingConfiguration: true
      }
    });
    return res.json({
      role: "ORGANIZER",
      institution,
      events: events.map((event) => ({
        ...event,
        competitionDateRange: competitionDateRange(
          eventCompetitionTiers(event.scoringConfiguration || {}),
          event.startsAt
        ),
        votingClosed: isVotingClosed(event)
      }))
    });
  }
  if (role === "DEWAN_JURI") {
    const assignments = await prisma.judgeAssignment.findMany({
      where: { judgeId: id, event: { status: "APPROVED" } },
      orderBy: { createdAt: "desc" },
      include: {
        event: {
          select: {
            id: true,
            name: true,
            institution: true,
            posterUrl: true,
            date: true,
            startsAt: true,
            scoringConfiguration: true,
            scoringFormat: { select: { configuration: true } },
            criteria: {
              where: { active: true },
              select: { id: true, tierId: true, categoryId: true, categoryName: true, name: true, active: true, weight: true }
            },
            registrations: {
              where: { status: "APPROVED" },
              orderBy: [
                { scoringTierId: "asc" },
                { scoringNumber: { sort: "asc", nulls: "last" } },
                { createdAt: "asc" },
                { participantName: "asc" }
              ],
              select: {
                id: true,
                status: true,
                participantName: true,
                teamName: true,
                scoringTierId: true,
                grandFinalTierId: true,
                scoringNumber: true,
                scoringTime: true,
                scoringPhaseRecaps: true,
                createdAt: true,
                user: { select: { institution: true, image: true, avatarUrl: true } },
                scores: {
                  where: { judgeId: id },
                  select: { criterionId: true }
                }
              }
            }
          }
        }
      }
    });
    const events = assignments.map(({ assignedCategories, event }) => {
      const activeRegistrations = event.registrations.filter((registration) => !isRegistrationWithdrawn(registration));
      const categories = scoringCategoriesForEvent(event);
      const normalizedAssignedCategories = normalizeAssignedCategories(categories, assignedCategories) || [];
      const assignedCategoryIds = new Set(normalizedAssignedCategories.map(normalizeScoringTierKey));
      const categoryLabels = getAssignedCategoryLabels(categories, assignedCategoryIds);

      const savedConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || {};
      const tiers = normalizeScoringTiers(savedConfiguration.tiers, savedConfiguration);
      const regularTiers = tiers.filter((tier) => tier.system !== "GRAND_FINAL");
      const timeAssigned = hasTimeAssignment(normalizedAssignedCategories);
      const participants = tiers.flatMap((tier) => activeRegistrations
        .filter((registration) => registrationMatchesScoringTier(
          registration,
          tier,
          regularTiers[0]?.id || "default"
        ))
        .map((registration) => {
          const tierId = tier.id || "default";
          const tierName = tier.name || "Tingkat 1";
          const criteria = event.criteria.filter((criterion) =>
            criterion.active && criterionMatchesScoringTier(
              criterion,
              tier,
              regularTiers[0]?.id || "default"
            ));
          const readiness = getJudgeScoringReadiness(criteria, assignedCategoryIds, categories, tierName);
          const allowedCriteria = readiness.allowedCriteria;
          const allowedIds = new Set(allowedCriteria.map((criterion) => criterion.id));
          const criterionWeights = new Map(allowedCriteria.map((criterion) => [criterion.id, criterion.weight]));
          const scoredIds = new Set(registration.scores.map((score) => score.criterionId).filter((criterionId) => allowedIds.has(criterionId)));
          const scoringReady = readiness.scoringReady;
          const phaseRecap = recapForTier(registration, tier);
          const indexInTier = activeRegistrations
            .filter((item) => registrationMatchesScoringTier(
              item,
              tier,
              regularTiers[0]?.id || "default"
            ))
            .findIndex((item) => item.id === registration.id);
          return {
            id: registration.id,
            teamName: registration.teamName || registration.participantName,
            schoolOrigin: registration.user?.institution || "",
            profilePhotoUrl: adminParticipantProfilePhotoUrl(registration.id, registration.user),
            savedScoreCount: scoredIds.size,
            tierId,
            tierName,
            phaseTierId: tierId,
            parentTierId: tier.parentTierId || tierId,
            number: registration.scoringNumber || indexInTier + 1,
            totalScore: registration.scores
              .filter((score) => allowedIds.has(score.criterionId))
              .reduce((total, score) => total + score.value * (criterionWeights.get(score.criterionId) || 0), 0),
            serverSaved: scoredIds.size > 0,
            scored: scoringReady && scoredIds.size >= allowedIds.size
              && (!timeAssigned || Boolean(phaseRecap.scoringTime)),
            scoringReady: readiness.scoringReady,
            scoringReadinessIssue: readiness.scoringReadinessIssue
          };
        }));
      return {
        id: event.id,
        name: event.name,
        institution: event.institution,
        posterUrl: publicEventPosterUrl(event.id, event.posterUrl),
        date: event.date,
        startsAt: event.startsAt,
        competitionDateRange: competitionDateRange(eventCompetitionTiers(savedConfiguration), event.startsAt),
        assignedCategories: [...categoryLabels],
        tiers: tiers.map((tier) => ({
          id: tier.id || "default",
          name: tier.name || "Tingkat 1",
          system: tier.system || "REGULAR",
          participantCount: participants.filter((participant) => participant.phaseTierId === (tier.id || "default")).length
        })),
        scoringReady: participants.some((participant) => participant.scoringReady),
        participants
      };
    });
    return res.json({ role, institution, events });
  }
  throw apiError(403, "Role tidak memiliki dashboard pengguna.");
}));

const zeroScoreReasons = [
  "Gerakan tidak dilakukan",
  "Gerakan salah",
  "Danton salah aba-aba"
];

async function getJuriScoringContext(req, eventId, participantId) {
  assertApprovedJudge(req.user);
  if (req.user.role !== "DEWAN_JURI") throw apiError(403, "Akses khusus Dewan Juri.");
  const scoreReadOptions = { judgeId: req.user.id, registrationId: participantId };
  let event = await getScoringEvent(eventId, undefined, scoreReadOptions);
  if (event.status !== "APPROVED") throw apiError(404, "Event tidak aktif untuk penilaian.");
  const participant = event.allRegistrations.find((registration) =>
    registration.id === participantId && registration.status === "APPROVED");
  if (!participant) throw apiError(404, "Peserta tidak terdaftar atau belum diverifikasi.");
  const regularTier = event.scoringTiers.find((tier) => tier.system !== "GRAND_FINAL"
    && normalizeScoringTierKey(tier.id) === normalizeScoringTierKey(participant.scoringTierId))
    || event.scoringTiers.find((tier) => tier.system !== "GRAND_FINAL"
      && normalizeScoringTierKey(tier.name) === normalizeScoringTierKey(participant.scoringTierId))
    || event.scoringTiers.find((tier) => tier.system !== "GRAND_FINAL");
  const regularTierId = regularTier?.id || "default";
  const requestedTierId = typeof req.query.tierId === "string" ? req.query.tierId : regularTierId;
  const requestedGrandFinal = event.scoringTiers.find((tier) => tier.system === "GRAND_FINAL"
    && [tier.id, tier.name].some((value) => (
      normalizeScoringTierKey(value) === normalizeScoringTierKey(requestedTierId)
    )));
  const participantGrandFinalKey = normalizeScoringTierKey(participant.grandFinalTierId);
  const assignedTierId = requestedGrandFinal
    && [requestedGrandFinal.id, requestedGrandFinal.name].some((value) => (
      normalizeScoringTierKey(value) === participantGrandFinalKey
    ))
    ? requestedGrandFinal.id
    : regularTier && [regularTier.id, regularTier.name].some((value) => (
      normalizeScoringTierKey(value) === normalizeScoringTierKey(requestedTierId)
    ))
      ? regularTierId
      : null;
  if (!assignedTierId) {
    throw apiError(403, "Peserta ini tidak ditetapkan Admin untuk babak penilaian yang dipilih.");
  }
  if (assignedTierId !== event.activeTier?.id) {
    event = await getScoringEvent(eventId, assignedTierId, scoreReadOptions);
  }
  const assignment = event.judgeAssignments.find((item) => item.judgeId === req.user.id);
  if (!assignment) throw apiError(403, "Anda belum ditugaskan pada event ini.");

  const assignedCategoryIds = new Set((normalizeAssignedCategories(
    scoringCategoriesForEvent(event),
    assignment.assignedCategories
  ) || []).map(normalizeScoringTierKey));
  const tierId = assignedTierId;
  const criteria = event.criteria.filter((criterion) =>
    criterion.active
    && criterionMatchesScoringTier(criterion, event.activeTier, regularTierId)
    && isCriterionAssignedToCategories(criterion, assignedCategoryIds, scoringCategoriesForEvent(event)));
  if (!criteria.length) {
    if (event.criteria.length) {
      throw apiError(409, "Peserta sudah diverifikasi, tetapi kategori penugasan juri tidak memiliki item aktif pada tingkat peserta ini. Minta Admin mencocokkan kategori tugas dengan konfigurasi nilai.");
    }
    throw apiError(409, "Belum ada item penilaian aktif pada tingkat peserta ini. Minta Admin mengaktifkan atau menambahkan item di Konfigurasi Nilai.");
  }

  const config = event.formatConfiguration || {};
  const categories = Array.isArray(config.categories) ? config.categories : [];
  const scoreLevels = Array.isArray(config.settings?.columnNames?.scoreLevels)
    ? config.settings.columnNames.scoreLevels
    : [];
  const categoryForCriterion = (criterion) => categories.find((item) => (
    normalizeScoringTierKey(item.id) === normalizeScoringTierKey(criterion.categoryId)
  ));
  const expandedLevels = [];
  for (const level of scoreLevels) {
    const count = Math.max(0, Math.min(101 - expandedLevels.length, Number(level.columnCount) || 1));
    for (let index = 0; index < count; index += 1) expandedLevels.push(level);
    if (expandedLevels.length >= 101) break;
  }
  const maxColumnCount = Math.max(1, ...criteria.map((criterion) => {
    const category = categoryForCriterion(criterion);
    const scale = category?.scoreScales?.[criterion.name];
    return Number.isInteger(scale?.columnCount) && scale.columnCount > 0
      ? Math.min(scale.columnCount, 101)
      : 8;
  }));
  const fields = criteria.map((criterion) => {
    const category = categoryForCriterion(criterion);
    let sectionMetadata = {};
    for (const [sectionOrder, group] of (category?.itemGroups || []).entries()) {
      if (group.items?.includes(criterion.name)) {
        sectionMetadata = {
          sectionId: group.id, sectionName: group.name, sectionOrder,
          subSectionId: "", subSectionName: "", subSectionOrder: -1
        };
        break;
      }
      const matchIndex = (group.subSections || []).findIndex((subSection) => subSection.items?.includes(criterion.name));
      if (matchIndex >= 0) {
        const subSection = group.subSections[matchIndex];
        sectionMetadata = {
          sectionId: group.id, sectionName: group.name, sectionOrder,
          subSectionId: subSection.id, subSectionName: subSection.name, subSectionOrder: matchIndex
        };
        break;
      }
    }
    const scale = category?.scoreScales?.[criterion.name];
    const minScore = Number.isInteger(scale?.minScore) ? scale.minScore : 12;
    const increment = Number.isInteger(scale?.increment) && scale.increment > 0 ? scale.increment : 3;
    const columnCount = Number.isInteger(scale?.columnCount) && scale.columnCount > 0
      ? Math.min(scale.columnCount, 101)
      : 8;
    const scoreColumns = Array.from({ length: maxColumnCount }, (_, index) => {
      if (index >= columnCount) return null;
      const value = minScore + index * increment;
      const level = expandedLevels[index] || null;
      if (value < criterion.minScore || value > criterion.maxScore || value === 0) return null;
      return {
        value,
        levelName: typeof level?.name === "string" && level.name ? level.name : "Nilai",
        color: typeof level?.color === "string" ? level.color : ""
      };
    });
    return {
      id: criterion.id,
      name: criterion.name,
      categoryId: criterion.categoryId,
      categoryName: criterion.categoryName || category?.name || "Penilaian",
      ...sectionMetadata,
      minScore: criterion.minScore,
      maxScore: criterion.maxScore,
      weight: criterion.weight,
      scoreColumns,
      scoreOptions: scoreColumns.filter(Boolean)
    };
  });
  const categoryOrder = new Map(categories.map((category, index) => [category.id, index]));
  const itemOrder = new Map();
  categories.forEach((category) => {
    const configuredItems = Array.isArray(category.items) && category.items.length
      ? category.items
      : Array.isArray(category.itemGroups) ? category.itemGroups.flatMap((group) => [
        ...(group.items || []),
        ...(group.subSections || []).flatMap((subSection) => subSection.items || [])
      ]) : [];
    configuredItems.forEach((name, index) => itemOrder.set(`${category.id}\u0000${name}`, index));
  });
  fields.sort((left, right) => (
    (categoryOrder.get(left.categoryId) ?? Number.MAX_SAFE_INTEGER)
      - (categoryOrder.get(right.categoryId) ?? Number.MAX_SAFE_INTEGER)
    || (itemOrder.get(`${left.categoryId}\u0000${left.name}`) ?? Number.MAX_SAFE_INTEGER)
      - (itemOrder.get(`${right.categoryId}\u0000${right.name}`) ?? Number.MAX_SAFE_INTEGER)
  ));
  const participantScores = event.scores.filter((score) =>
    score.registrationId === participantId
    && score.judgeId === req.user.id
    && criteria.some((criterion) => criterion.id === score.criterionId));
  const submission = await prisma.judgeScoreSubmission.findUnique({
    where: {
      eventId_registrationId_judgeId_tierId: {
        eventId: event.id,
        registrationId: participant.id,
        judgeId: req.user.id,
        tierId
      }
    },
    select: { id: true, locked: true, submittedAt: true }
  });
  const voiceNote = await prisma.judgeVoiceNote.findFirst({
    where: {
      eventId: event.id,
      registrationId: participant.id,
      judgeId: req.user.id,
      expiresAt: { gt: new Date() }
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, originalName: true, mimeType: true, createdAt: true }
  });
  const participantIndexInTier = event.allRegistrations.filter((item) =>
    registrationMatchesScoringTier(item, event.activeTier, regularTierId))
    .findIndex((item) => item.id === participantId);
  const registrationNumber = participant.scoringNumber || participantIndexInTier + 1;
  const label = req.user.name && req.user.username
    ? `${req.user.name} (${req.user.username})`
    : req.user.username || req.user.name || req.user.id;

  return {
    event,
    participant,
    criteria,
    fields,
    scores: participantScores,
    submission,
    response: {
    event: {
      id: event.id,
      name: event.name,
      tierName: event.activeTier?.name || "Tingkat 1",
      tierId,
      scoringHeaderTitle: typeof config.settings?.columnNames?.headerTitle === "string"
        ? config.settings.columnNames.headerTitle
        : "FORM PENILAIAN JURI",
      scoresLocked: submission ? submission.locked : event.activeTier?.scoresLocked === true,
      voiceNoteEnabled: event.activeTier.voiceNoteEnabled !== false,
      submissionLocked: submission?.locked ?? null,
      submittedAt: submission?.submittedAt?.toISOString() || null
    },
      participant: {
        id: participant.id,
        name: participant.participantName,
        teamName: participant.teamName,
        institution: participant.user?.institution || "",
        profilePhotoUrl: publicParticipantProfilePhotoUrl(event.id, participant.id, participant.user),
        logoUrl: participant.teamLogoKey
          ? `/api/events/${encodeURIComponent(event.id)}/participants/${encodeURIComponent(participant.id)}/logo`
          : "",
        number: registrationNumber
      },
      judge: { id: req.user.id, label },
      sections: [...new Set(fields.map((field) => field.categoryId))].map((id) => ({
        id,
        name: fields.find((field) => field.categoryId === id)?.categoryName || "Penilaian"
      })),
      scoreColumnCount: maxColumnCount,
      scoreColumnLabels: Array.from({ length: maxColumnCount }, (_, index) => {
        const level = expandedLevels[index] || null;
        return {
          name: typeof level?.name === "string" && level.name ? level.name : `Nilai ${index + 1}`,
          color: typeof level?.color === "string" ? level.color : ""
        };
      }),
      categories: [...new Set(fields.map((field) => field.categoryName))].map((name) => ({
        name,
        fields: fields.filter((field) => field.categoryName === name)
      })),
      fields,
      savedScores: participantScores.map(({ criterionId, value, zeroReason }) => ({ criterionId, value, zeroReason })),
      voiceNote: voiceNote ? {
        ...voiceNote,
        audioUrl: `/api/juri/voice-notes/${encodeURIComponent(voiceNote.id)}/audio`
      } : null,
      zeroScoreReasons
    }
  };
}

app.get("/api/juri/scoring/:eventId/:participantId", requireAuth, asyncRoute(async (req, res) => {
  const context = await getJuriScoringContext(req, req.params.eventId, req.params.participantId);
  res.json(context.response);
}));

app.post("/api/admin/scoring/:eventId/submissions/:registrationId/:judgeId/unlock", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    tierId: z.string().trim().min(1).max(128),
    reason: z.string().trim().min(1).max(500)
  }).strict(), req.body);
  const [event, registration, criterion] = await Promise.all([
    prisma.event.findUnique({ where: { id: req.params.eventId }, select: { id: true } }),
    prisma.eventRegistration.findFirst({
      where: { id: req.params.registrationId, eventId: req.params.eventId },
      select: { id: true }
    }),
    prisma.scoringCriterion.findFirst({
      where: { eventId: req.params.eventId, tierId: input.tierId },
      select: { id: true }
    })
  ]);
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  if (!registration) throw apiError(404, "Peserta tidak terdaftar pada event ini.");
  if (!criterion) throw apiError(404, "Tingkatan penilaian tidak ditemukan pada event ini.");

  const submission = await unlockJudgeScoreSubmission(prisma, {
    identity: {
      eventId: event.id,
      registrationId: registration.id,
      judgeId: req.params.judgeId,
      tierId: input.tierId
    },
    actor: req.user,
    reason: input.reason
  });
  io.to(liveScoreRoom).emit("scoring:master-updated", {
    eventId: event.id,
    registrationId: registration.id,
    tierId: input.tierId,
    updatedAt: new Date().toISOString()
  });
  res.json({
    message: "Submission Juri dibuka untuk koreksi.",
    submission: { id: submission.id, judgeId: submission.judgeId, locked: submission.locked }
  });
}));

async function sendVoiceNoteAudio(req, res, note) {
  const filePath = voiceNoteFilePath(judgeVoiceNoteDirectory, note.fileKey);
  if (!filePath) throw apiError(404, "File voice note tidak tersedia.");
  let fileSize;
  try {
    fileSize = (await fs.stat(filePath)).size;
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "File voice note telah dihapus atau tidak tersedia.");
    throw error;
  }
  const extension = voiceMimeExtensions.get(note.mimeType);
  if (!extension) throw apiError(415, "Format voice note tidak didukung.");
  res.set({
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "Content-Disposition": `${req.query.download === "1" ? "attachment" : "inline"}; filename="koreksian-${note.id}.${extension}"`,
    "Content-Type": note.mimeType,
    "X-Content-Type-Options": "nosniff"
  });
  const range = req.headers.range;
  let start = 0;
  let end = fileSize - 1;
  if (!range) {
    res.setHeader("Content-Length", fileSize);
  } else {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) {
      res.setHeader("Content-Range", `bytes */${fileSize}`);
      return res.status(416).end();
    }
    const suffixLength = match[1] ? null : Number(match[2]);
    start = suffixLength === null ? Number(match[1]) : Math.max(fileSize - suffixLength, 0);
    end = match[2] && match[1] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)
      || (suffixLength !== null && (!Number.isSafeInteger(suffixLength) || suffixLength <= 0))
      || start > end || start >= fileSize) {
      res.setHeader("Content-Range", `bytes */${fileSize}`);
      return res.status(416).end();
    }
    res.status(206).set({
      "Content-Length": end - start + 1,
      "Content-Range": `bytes ${start}-${end}/${fileSize}`
    });
  }
  const stream = createReadStream(filePath, { start, end });
  stream.on("error", (error) => {
    if (res.headersSent) {
      console.error("Could not stream judge voice note:", error);
      res.destroy(error);
      return;
    }
    res.status(error.code === "ENOENT" ? 404 : 500).json({
      error: error.code === "ENOENT" ? "File voice note tidak tersedia." : "Voice note tidak dapat diputar."
    });
  });
  return stream.pipe(res);
}

app.get("/api/juri/voice-notes/:noteId/audio", requireAuth, asyncRoute(async (req, res) => {
  if (req.user.role !== "DEWAN_JURI") throw apiError(403, "Akses khusus Dewan Juri.");
  const note = await prisma.judgeVoiceNote.findFirst({
    where: {
      id: req.params.noteId,
      judgeId: req.user.id,
      event: {
        status: "APPROVED",
        judgeAssignments: { some: { judgeId: req.user.id } }
      },
      registration: { status: "APPROVED" }
    },
    select: { id: true, registrationId: true, fileKey: true, mimeType: true, expiresAt: true }
  });
  if (!note) throw apiError(404, "Voice note tidak ditemukan atau Anda tidak memiliki akses.");
  await cleanupExpiredVoiceNotes({
    prisma,
    directory: judgeVoiceNoteDirectory,
    registrationId: note.registrationId
  });
  const activeNote = await prisma.judgeVoiceNote.findFirst({
    where: { id: note.id, judgeId: req.user.id, expiresAt: { gt: new Date() } },
    select: { id: true, fileKey: true, mimeType: true }
  });
  if (!activeNote) throw apiError(410, "Voice note telah kedaluwarsa dan dihapus otomatis setelah 7 hari.");
  await sendVoiceNoteAudio(req, res, activeNote);
}));

const judgeVoiceNoteDirectory = path.join(privateUploadPath, "judge-voice-notes");
const judgeVoiceNoteUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, parts: 2 },
  fileFilter: (req, file, callback) => {
    const allowed = voiceMimeExtensions.has(normalizeVoiceMimeType(file.mimetype));
    callback(allowed ? null : apiError(415, "Voice note harus berupa audio WebM, MP4, Ogg, atau WAV."), allowed);
  }
}).single("voiceNote");

function parseJudgeVoiceNoteUpload(req, res, next) {
  if (!req.is("multipart/form-data")) return next();
  judgeVoiceNoteUpload(req, res, (error) => {
    if (!error) return next();
    if (error.status) return next(error);
    if (error.code === "LIMIT_FILE_SIZE") return next(apiError(413, "Ukuran voice note maksimal 5 MB."));
    return next(apiError(400, "Data voice note atau penilaian tidak valid."));
  });
}

async function submitJuriScoring(req, res, eventId, participantId) {
  let submittedScores = req.body?.scores;
  if (typeof submittedScores === "string") {
    try {
      submittedScores = JSON.parse(submittedScores);
    } catch {
      throw apiError(400, "Data nilai penilaian tidak valid.");
    }
  }
  const input = parse(z.object({
    scores: z.array(z.object({
      criterionId: z.string().trim().min(1).max(128),
      value: z.number().int().safe(),
      zeroReason: z.string().trim().max(100).optional()
    }).strict()).min(1).max(500)
  }).strict(), { scores: submittedScores });
  const context = await getJuriScoringContext(req, eventId, participantId);
  if (context.event.activeTier?.scoresLocked === true && context.submission?.locked !== false) {
    throw apiError(423, `Nilai tingkat ${context.event.activeTier.name} sedang terkunci final.`);
  }
  if (req.file && context.event.activeTier.voiceNoteEnabled === false) {
    throw apiError(403, `Voice Note Juri dinonaktifkan untuk tingkat ${context.event.activeTier.name}.`);
  }
  const expectedFields = new Map(context.fields.map((field) => [field.id, field]));
  const submittedIds = new Set();
  for (const score of input.scores) {
    if (submittedIds.has(score.criterionId)) throw apiError(400, "Item penilaian terkirim lebih dari satu kali.");
    const field = expectedFields.get(score.criterionId);
    if (!field) throw apiError(403, "Item penilaian tidak termasuk penugasan juri ini.");
    if (score.value === 0) {
      if (!zeroScoreReasons.includes(score.zeroReason || "")) {
        throw apiError(400, `Pilih alasan nilai 0 untuk "${field.name}".`);
      }
    } else {
      if (score.zeroReason !== undefined) throw apiError(400, "Alasan hanya dapat diberikan untuk nilai 0.");
      if (score.value < field.minScore || score.value > field.maxScore) {
        throw apiError(400, `Nilai "${field.name}" di luar rentang yang diizinkan.`);
      }
      if (field.scoreOptions.length && !field.scoreOptions.some((option) => option.value === score.value)) {
        throw apiError(400, `Nilai "${field.name}" tidak tersedia pada skala penilaian.`);
      }
    }
    submittedIds.add(score.criterionId);
  }
  if (submittedIds.size !== expectedFields.size) {
    throw apiError(400, "Semua item penilaian wajib diisi sebelum dikirim.");
  }

  const uploadedVoiceNote = req.file;
  const uploadedVoiceMimeType = uploadedVoiceNote ? normalizeVoiceMimeType(uploadedVoiceNote.mimetype) : null;
  if (uploadedVoiceNote && !isValidVoiceNoteAudio(uploadedVoiceNote.buffer, uploadedVoiceMimeType)) {
    throw apiError(415, "Isi file voice note tidak sesuai dengan format audionya.");
  }

  let voiceNotePath = null;
  let voiceNoteFileKey = null;
  let savedVoiceNote = null;
  try {
    if (uploadedVoiceNote) {
      const extension = voiceMimeExtensions.get(uploadedVoiceMimeType);
      voiceNoteFileKey = `${crypto.randomUUID()}.${extension}`;
      voiceNotePath = voiceNoteFilePath(judgeVoiceNoteDirectory, voiceNoteFileKey);
      if (!voiceNotePath) throw apiError(500, "Lokasi penyimpanan voice note tidak valid.");
      await fs.mkdir(judgeVoiceNoteDirectory, { recursive: true });
      await fs.writeFile(voiceNotePath, uploadedVoiceNote.buffer, { flag: "wx", mode: 0o600 });
    }

    const identity = {
      eventId: context.event.id,
      registrationId: context.participant.id,
      judgeId: req.user.id,
      tierId: context.event.activeTier.id
    };
    await submitJudgeScore(prisma, {
      identity,
      actor: req.user,
      saveScores: async (tx) => {
        const unattributedScores = await tx.competitionScore.findMany({
          where: {
            eventId: context.event.id,
            registrationId: context.participant.id,
            judgeId: null,
            judgeLabel: context.response.judge.label,
            criterionId: { in: input.scores.map((score) => score.criterionId) }
          },
          select: { criterionId: true }
        });
        assertNoUnattributedScoreConflict(input.scores, unattributedScores);
        const existingScores = await tx.competitionScore.findMany({
          where: {
            eventId: context.event.id,
            registrationId: context.participant.id,
            judgeId: req.user.id,
            criterionId: { in: input.scores.map((score) => score.criterionId) }
          },
          select: { criterionId: true, value: true, zeroReason: true }
        });
        const existingByCriterion = new Map(existingScores.map((score) => [score.criterionId, score]));
        const savedAt = new Date();
        const auditLogs = [];
        const scoreRows = input.scores.map((score) => {
          const nextReason = score.value === 0 ? score.zeroReason : null;
          const existing = existingByCriterion.get(score.criterionId);
          if (existing?.value !== score.value || (existing?.zeroReason || null) !== (nextReason || null)) {
            auditLogs.push({
              eventId: context.event.id,
              tierId: context.event.activeTier.id,
              registrationId: context.participant.id,
              criterionId: score.criterionId,
              actorId: req.user.id,
              actorName: req.user.name || req.user.username || req.user.id,
              actorRole: req.user.role,
              field: `score:${score.criterionId}`,
              oldValue: { value: existing?.value ?? null, zeroReason: existing?.zeroReason ?? null },
              newValue: { value: score.value, zeroReason: nextReason }
            });
          }
          return { ...score, nextReason };
        });
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO "CompetitionScore"
            ("id", "eventId", "registrationId", "criterionId", "judgeId", "judgeLabel", "value", "zeroReason", "createdAt", "updatedAt")
          VALUES ${Prisma.join(scoreRows.map((score) => Prisma.sql`
            (${crypto.randomUUID()}, ${context.event.id}, ${context.participant.id}, ${score.criterionId},
              ${req.user.id}, ${context.response.judge.label}, ${score.value}, ${score.nextReason}, ${savedAt}, ${savedAt})
          `))}
          ON CONFLICT ("registrationId", "criterionId", "judgeId")
          DO UPDATE SET
            "judgeLabel" = EXCLUDED."judgeLabel",
            "value" = EXCLUDED."value",
            "zeroReason" = EXCLUDED."zeroReason",
            "updatedAt" = EXCLUDED."updatedAt"
        `);
        if (auditLogs.length) await tx.scoringAuditLog.createMany({ data: auditLogs });
        if (voiceNoteFileKey) {
          const createdAt = new Date();
          savedVoiceNote = await tx.judgeVoiceNote.create({
            data: {
              eventId: context.event.id,
              registrationId: context.participant.id,
              judgeId: req.user.id,
              judgeName: req.user.name || req.user.username || "Dewan Juri",
              judgeLabel: context.response.judge.label,
              categoryLabel: [...new Set(context.response.fields.map((field) => field.categoryName))].join(", "),
              fileKey: voiceNoteFileKey,
              mimeType: uploadedVoiceMimeType,
              originalName: path.basename(uploadedVoiceNote.originalname).slice(0, 120),
              createdAt,
              expiresAt: new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000)
            },
            select: { id: true, originalName: true, mimeType: true, createdAt: true }
          });
        }
      }
    });
    io.to(liveScoreRoom).emit("scoring:master-updated", {
      eventId: context.event.id,
      registrationId: context.participant.id,
      updatedAt: new Date().toISOString()
    });
    res.json({
      message: uploadedVoiceNote
        ? "Penilaian dan voice note koreksian berhasil disimpan."
        : "Penilaian berhasil dikirim ke server.",
      ...(savedVoiceNote ? {
        voiceNote: {
          ...savedVoiceNote,
          audioUrl: `/api/juri/voice-notes/${encodeURIComponent(savedVoiceNote.id)}/audio`
        }
      } : {})
    });
  } catch (error) {
    if (voiceNotePath) await fs.unlink(voiceNotePath).catch((cleanupError) => {
      if (cleanupError.code !== "ENOENT") console.error("Could not remove unreferenced judge voice note:", cleanupError);
    });
    throw error;
  }
}

app.post("/api/juri/scoring/:eventId/:participantId", requireAuth, parseJudgeVoiceNoteUpload, asyncRoute(async (req, res) => {
  await submitJuriScoring(req, res, req.params.eventId, req.params.participantId);
}));

app.get("/api/participant/registrations/:registrationId/voice-notes", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, userId: req.user.id, status: "APPROVED" },
    select: { id: true }
  });
  if (!registration) throw apiError(404, "Pendaftaran peserta tidak ditemukan.");
  await cleanupExpiredVoiceNotes({
    prisma,
    directory: judgeVoiceNoteDirectory,
    registrationId: registration.id
  });
  const voiceNotes = await prisma.judgeVoiceNote.findMany({
    where: { registrationId: registration.id, expiresAt: { gt: new Date() } },
    orderBy: [{ judgeName: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      judgeId: true,
      judgeName: true,
      judgeLabel: true,
      categoryLabel: true,
      mimeType: true,
      createdAt: true,
      expiresAt: true
    }
  });
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ voiceNotes, retentionDays: 7 });
}));

app.get("/api/participant/voice-notes/:noteId/audio", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const note = await prisma.judgeVoiceNote.findFirst({
    where: {
      id: req.params.noteId,
      registration: { userId: req.user.id, status: "APPROVED" }
    },
    select: { id: true, registrationId: true, fileKey: true, mimeType: true, expiresAt: true }
  });
  if (!note) throw apiError(404, "Voice note koreksian tidak ditemukan atau sudah kedaluwarsa.");
  await cleanupExpiredVoiceNotes({
    prisma,
    directory: judgeVoiceNoteDirectory,
    registrationId: note.registrationId
  });
  const activeNote = await prisma.judgeVoiceNote.findFirst({
    where: { id: note.id, expiresAt: { gt: new Date() } },
    select: { id: true, fileKey: true, mimeType: true }
  });
  if (!activeNote) throw apiError(410, "Voice note koreksian telah kedaluwarsa dan dihapus otomatis setelah 7 hari.");
  await sendVoiceNoteAudio(req, res, activeNote);
}));

function publicVotingEnabled(event, registrationCount, tiers) {
  if (event.votingConfiguration?.enabled === false
    || isVotingClosed(event) || event.status !== "APPROVED" || Number(event.votePrice) < 1 || registrationCount < 1) return false;
  const nominationsByTier = event.votingConfiguration?.registrationIdsByTier;
  const legacyNominations = event.votingConfiguration?.registrationIds;
  return tiers.some((tier) => {
    const nominations = Array.isArray(nominationsByTier?.[tier.id])
      ? nominationsByTier[tier.id]
      : legacyNominations;
    return Array.isArray(nominations) ? nominations.length > 0 : true;
  });
}

function parseManualVoteMetadata(supportMessage) {
  if (typeof supportMessage !== "string" || !supportMessage.startsWith("QRIS_MANUAL:")) return null;
  try {
    return JSON.parse(supportMessage.slice("QRIS_MANUAL:".length));
  } catch (error) {
    console.error("Could not parse manual voting payment metadata:", error.message);
    return null;
  }
}

function sanitizePublicSupportMessage(message) {
  return (typeof message === "string" ? message : "")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "")
    .replace(/(?:\+?62|0)[\s().-]*\d(?:[\s().-]*\d){7,}/g, "")
    .trim()
    .slice(0, 280);
}

function manualPaymentSupportMessage(metadata) {
  return String(metadata?.supportMessage || "")
    .replace(/data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/gi, "[gambar disembunyikan]")
    .replace(/[A-Za-z0-9+/]{1024,}={0,2}/g, "[gambar disembunyikan]")
    .slice(0, 500);
}

function manualPaymentInlineProof(metadata) {
  const entry = Object.entries(metadata || {}).find(([key, value]) => (
    /proof|image/i.test(key)
    && typeof value === "string"
    && (value.startsWith("data:image/") || (value.length >= 1024 && /^[A-Za-z0-9+/]+={0,2}$/.test(value)))
  ));
  if (!entry) return "";
  const [, value] = entry;
  if (value.startsWith("data:image/")) return value;
  if (value.length < 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return "";
  const mimeType = ["image/jpeg", "image/png", "image/webp"].includes(metadata.proofMimeType)
    ? metadata.proofMimeType
    : "image/jpeg";
  return `data:${mimeType};base64,${value}`;
}

function getPublicVoteSupportMessage(supportMessage) {
  if (typeof supportMessage !== "string") return "";
  if (supportMessage.startsWith("QRIS_MANUAL:")) {
    const metadata = parseManualVoteMetadata(supportMessage);
    return metadata
      ? sanitizePublicSupportMessage(metadata.supportMessage || metadata.message || metadata.note)
      : "";
  }
  const trimmed = supportMessage.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") {
        return sanitizePublicSupportMessage(parsed.supportMessage || parsed.message || parsed.note);
      }
    } catch {
      return sanitizePublicSupportMessage(trimmed);
    }
  }
  return sanitizePublicSupportMessage(trimmed);
}

function isVotingClosed(event, now = new Date()) {
  return isEventCompleted(event)
    || Boolean(event.votingClosedAt && now.getTime() >= new Date(event.votingClosedAt).getTime());
}

// Poin 2 & 4: event terkunci hanya lewat flag isCompleted/ status COMPLETED.
function isEventCompleted(event) {
  return Boolean(event?.isCompleted) || event?.status === "COMPLETED";
}

// Penutupan E-Voting PER TINGKATAN. Jadwal per tingkatan disimpan di
// votingConfiguration.tierVotingClosedAt[tierId] (JSON, aditif). Bila tingkatan
// tidak punya jadwal sendiri, jatuh ke votingClosedAt level event.
function resolveTierVotingClosedAt(event, tier) {
  const storedTier = event?.votingTiers?.find((item) => item.tierId === tier?.id);
  if (storedTier?.votingClosedAt) return new Date(storedTier.votingClosedAt);
  const map = event?.votingConfiguration?.tierVotingClosedAt;
  const raw = map && typeof map === "object" && !Array.isArray(map) ? map[tier?.id] : null;
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return event?.votingClosedAt ? new Date(event.votingClosedAt) : null;
}

function isTierVotingClosed(event, tier, now = new Date()) {
  if (isEventCompleted(event)) return true;
  const closedAt = resolveTierVotingClosedAt(event, tier);
  return Boolean(closedAt && now.getTime() >= closedAt.getTime());
}

function tierVotingClosedError(event, tier) {
  const closedAt = resolveTierVotingClosedAt(event, tier);
  const message = isEventCompleted(event)
    ? "Sesi E-Voting telah ditutup karena event sudah ditandai terlaksana."
    : closedAt
      ? `Sesi E-Voting tingkatan ${tier?.name || ""} telah ditutup otomatis pada ${formatWibDateTime(closedAt)}.`.replace(/\s+/g, " ").trim()
      : "Sesi E-Voting telah ditutup.";
  const error = apiError(409, message);
  error.code = "VOTING_CLOSED";
  return error;
}

function votingClosedError(event) {
  const message = isEventCompleted(event)
    ? "Sesi E-Voting telah ditutup karena event sudah ditandai terlaksana."
    : event.votingClosedAt
      ? `Sesi E-Voting telah ditutup otomatis sesuai jadwal ${formatWibDateTime(event.votingClosedAt)}.`
      : "Sesi E-Voting telah ditutup.";
  const error = apiError(409, message);
  error.code = "VOTING_CLOSED";
  return error;
}

function formatWibDateTime(value) {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.day}-${values.month}-${values.year} ${values.hour}:${values.minute} WIB`;
}

function formatWibDateKey(value) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getEventTicketCategories(event) {
  const configuredCategories = Array.isArray(event?.ticketConfiguration) && event.ticketConfiguration.length
    ? event.ticketConfiguration
    : null;
  if (configuredCategories && Array.isArray(event?.ticketCategories) && event.ticketCategories.length) {
    const configuredIds = new Set(configuredCategories.map((category) => category.id));
    return event.ticketCategories
      .filter((category) => configuredIds.has(category.categoryKey))
      .map((category) => ({
      id: category.categoryKey,
      name: category.name,
      price: category.price,
      quota: category.quota,
      active: category.active
      }));
  }
  return configuredCategories
    ? configuredCategories.map((category) => Object.fromEntries(Object.entries(category)
      .filter(([key]) => !["paymentMode", "qrisImageUrl", "qrisMerchantName", "qrisInstructions", "adminNotificationPhone"].includes(key))))
    : [{ id: "regular", name: "Reguler", price: event?.ticketPrice || 0, quota: 0 }];
}

function getTicketingSettings(event) {
  const configuration = event?.ticketConfiguration;
  if (Array.isArray(configuration)) return configuration[0] || {};
  return configuration && typeof configuration === "object" ? configuration : {};
}

function getVotingPaymentMode(event) {
  const modes = [event?.votingConfiguration?.paymentMode, event?.votingConfiguration?.votingPaymentMode];
  return modes.some((mode) => typeof mode === "string" && mode.toUpperCase() === "QRIS_MANUAL")
    || !modes.some((mode) => typeof mode === "string" && mode.toUpperCase() === "MIDTRANS")
    || !isMidtransConfigured()
    ? "QRIS_MANUAL"
    : "MIDTRANS";
}

function getTicketingPaymentMode(event) {
  const settings = getTicketingSettings(event);
  const modes = [settings.paymentMode, settings.ticketingPaymentMode];
  return modes.some((mode) => typeof mode === "string" && mode.toUpperCase() === "QRIS_MANUAL")
    || !modes.some((mode) => typeof mode === "string" && mode.toUpperCase() === "MIDTRANS")
    || !isMidtransConfigured()
    ? "QRIS_MANUAL"
    : "MIDTRANS";
}

function publicTicketingEnabled(event, registrationCount, tiers) {
  if (event.ticketConfiguration?.[0]?.ticketingEnabled === false
    || isEventCompleted(event) || event.status !== "APPROVED") return false;
  const categories = getEventTicketCategories(event);
  return registrationCount > 0
    && event.schedules.length > 0
    && tiers.length > 0
    && categories.some((category) => category.active !== false && Number(category.price) > 0);
}

app.get("/api/events/:eventId/poster", publicLimiter, asyncRoute(async (req, res) => {
  const event = await prisma.event.findFirst({
    where: { id: req.params.eventId, status: { in: ["APPROVED", "COMPLETED"] } },
    select: { posterUrl: true }
  });
  if (!event || !/^data:image\//i.test(event.posterUrl || "")) {
    throw apiError(404, "Poster event tidak ditemukan.");
  }
  sendInlineImage(res, event.posterUrl, "public, max-age=300");
}));

app.get("/api/participant/events", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const [events, registrations] = await Promise.all([
    prisma.event.findMany({
      where: { status: { in: ["APPROVED", "COMPLETED"] } },
      orderBy: [{ startsAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      select: {
        id: true, name: true, category: true, institution: true, description: true,
        posterUrl: true, startsAt: true, endsAt: true, location: true, status: true,
        isCompleted: true, ticketPrice: true, scoringConfiguration: true,
        _count: { select: { registrations: { where: { status: { in: ["PENDING", "APPROVED"] } } } } }
      }
    }),
    prisma.eventRegistration.findMany({
      where: { userId: req.user.id },
      select: { eventId: true, status: true }
    })
  ]);
  const registrationMap = new Map(registrations.map((registration) => [registration.eventId, registration]));
  res.json({
    events: events.map(({ _count, scoringConfiguration, ticketPrice, ...event }) => {
      const configuration = scoringConfiguration && typeof scoringConfiguration === "object" && !Array.isArray(scoringConfiguration)
        ? scoringConfiguration
        : {};
      const eventDetails = configuration.eventDetails && typeof configuration.eventDetails === "object"
        ? configuration.eventDetails
        : {};
      const eventTiers = Array.isArray(eventDetails.registrationTiers) && eventDetails.registrationTiers.length
        ? eventDetails.registrationTiers
        : Array.isArray(configuration.tiers) && configuration.tiers.length
          ? configuration.tiers
          : [{ id: "default", name: "Tingkat 1", registrationFee: ticketPrice || 0 }];
      const tiers = eventTiers.map((item) => {
        const tier = item && typeof item === "object" && !Array.isArray(item) ? item : {};
        return { ...tier, competitionDate: formatDateDdMmYyyy(tier.competitionDate || event.startsAt) };
      });
      const quota = typeof eventDetails.quota === "number" ? eventDetails.quota : null;
      const participantCount = _count.registrations;
      return {
        ...event,
        tiers,
        competitionDateRange: competitionDateRange(tiers, event.startsAt),
        registrationDetails: {
          quota,
          availableQuota: quota === null ? null : Math.max(0, quota - participantCount),
          rulesUrl: typeof eventDetails.rulesUrl === "string" ? eventDetails.rulesUrl : "",
          contactPersonName: typeof eventDetails.contactPersonName === "string" ? eventDetails.contactPersonName : "",
          contactPersonPhone: typeof eventDetails.contactPersonPhone === "string" ? eventDetails.contactPersonPhone : "",
          bankName: typeof eventDetails.bankName === "string" ? eventDetails.bankName : "",
          bankAccountNumber: typeof eventDetails.bankAccountNumber === "string" ? eventDetails.bankAccountNumber : ""
        },
        participantCount,
        registration: registrationMap.get(event.id) || null
      };
    })
  });
}));

app.get("/api/events", publicLimiter, publicEventCache, asyncRoute(async (req, res) => {
  // Poin 2 & 4: urutkan dari tanggal pelaksanaan terbaru -> terlama (DESC).
  const events = await prisma.event.findMany({
    where: { status: { in: ["APPROVED", "COMPLETED"] } },
    orderBy: [{ startsAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    include: {
      schedules: { where: { active: true }, orderBy: { startsAt: "asc" } },
      scoringFormat: { select: { configuration: true } },
      votingTiers: { select: { tierId: true, votingClosedAt: true } },
      ticketCategories: { orderBy: [{ price: "asc" }, { name: "asc" }] },
      _count: { select: { registrations: { where: { status: "APPROVED" } } } }
    }
  });
  const eventIds = events.map((event) => event.id);
  const voteCounts = eventIds.length ? await prisma.payment.groupBy({
    by: ["eventId"],
    where: publicVoteWhere({ eventId: { in: eventIds } }),
    _sum: { quantity: true }
  }) : [];
  const voteMap = new Map(voteCounts.map((row) => [row.eventId, row._sum.quantity || 0]));
  res.json({ events: events.map((event) => {
    const tiers = getRegistrationTiers(event.scoringConfiguration || event.scoringFormat?.configuration || {});
    const ticketCategories = getEventTicketCategories(event);
    return {
      id: event.id,
      status: event.status,
      name: event.name,
      institution: event.institution,
      category: event.category,
      description: event.description,
      posterUrl: event.posterUrl,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      competitionDateRange: competitionDateRange(
        eventCompetitionTiers(event.scoringConfiguration || event.scoringFormat?.configuration || {}),
        event.startsAt
      ),
      schedules: event.schedules,
      createdAt: event.createdAt,
      location: event.location,
      isCompleted: Boolean(event.isCompleted) || event.status === "COMPLETED",
      ticketPrice: event.ticketPrice,
      votePrice: event.votePrice,
      votingPaymentMode: getVotingPaymentMode(event),
      qrisImageUrl: typeof event.votingConfiguration?.qrisImageUrl === "string" && /^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/.test(event.votingConfiguration.qrisImageUrl)
        ? event.votingConfiguration.qrisImageUrl
        : "/qris/qris-voting.png",
      qrisMerchantName: typeof event.votingConfiguration?.qrisMerchantName === "string" ? event.votingConfiguration.qrisMerchantName : "",
      qrisInstructions: typeof event.votingConfiguration?.qrisInstructions === "string" ? event.votingConfiguration.qrisInstructions : "",
      tiers: tiers.map((tier) => ({
        ...tier,
        competitionDate: formatDateDdMmYyyy(tier.competitionDate)
      })),
      ticketCategories: ticketCategories.filter((category) => category.active !== false),
      participants: event._count.registrations,
      votes: voteMap.get(event.id) || 0,
      votingEnabled: publicVotingEnabled(event, event._count.registrations, tiers)
        && tiers.some((tier) => !isTierVotingClosed(event, tier)),
      votingFeatureEnabled: event.votingConfiguration?.enabled !== false,
      votingClosed: isVotingClosed(event)
        || (tiers.length > 0 && tiers.every((tier) => isTierVotingClosed(event, tier))),
      votingClosedAt: event.votingClosedAt,
      votingTierClosedAt: Object.fromEntries(tiers.map((tier) => {
        const closedAt = resolveTierVotingClosedAt(event, tier);
        return [tier.id, closedAt ? closedAt.toISOString() : null];
      })),
      ticketingEnabled: publicTicketingEnabled(event, event._count.registrations, tiers),
      ticketingFeatureEnabled: event.ticketConfiguration?.[0]?.ticketingEnabled !== false,
      ticketingPaymentMode: getTicketingPaymentMode(event),
      ticketingQrisImageUrl: typeof getTicketingSettings(event).qrisImageUrl === "string"
        && /^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/.test(getTicketingSettings(event).qrisImageUrl)
        ? getTicketingSettings(event).qrisImageUrl
        : "/qris/qris-voting.png",
      ticketingQrisMerchantName: typeof getTicketingSettings(event).qrisMerchantName === "string" ? getTicketingSettings(event).qrisMerchantName : "",
      ticketingQrisInstructions: typeof getTicketingSettings(event).qrisInstructions === "string" ? getTicketingSettings(event).qrisInstructions : ""
    };
  }) });
}));

app.get("/api/events/:id", publicLimiter, publicEventCache, asyncRoute(async (req, res) => {
  const event = await prisma.event.findFirst({
    where: { id: req.params.id, status: { in: ["APPROVED", "COMPLETED"] } },
    include: {
      schedules: { where: { active: true }, orderBy: { startsAt: "asc" } },
      scoringFormat: { select: { configuration: true } },
      votingTiers: { select: { tierId: true, votingClosedAt: true } },
      ticketCategories: { orderBy: [{ price: "asc" }, { name: "asc" }] },
      registrations: {
        where: { status: "APPROVED" },
        orderBy: [
          { scoringTierId: "asc" },
          { scoringNumber: { sort: "asc", nulls: "last" } },
          { participantName: "asc" }
        ],
        include: { user: { select: { image: true, avatarUrl: true } } }
      }
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  event.registrations = event.registrations.filter((registration) => !isRegistrationWithdrawn(registration));
  const nominations = event.votingConfiguration?.registrationIds;
  const nominatedIds = Array.isArray(nominations) ? new Set(nominations) : null;
  const nominationsByTier = event.votingConfiguration?.registrationIdsByTier;
  const [counts, ticketCounts, categoryPayments, supportPayments, supporterTotals, recentVotes] = await Promise.all([
    prisma.payment.groupBy({
      by: ["registrationId"],
      where: publicVoteWhere({ eventId: event.id, registrationId: { not: null } }),
      _sum: { quantity: true }
    }),
    prisma.payment.groupBy({
      by: ["registrationId"],
      where: { eventId: event.id, type: "TICKET", status: "SETTLED", registrationId: { not: null } },
      _sum: { quantity: true }
    }),
    prisma.payment.groupBy({
      by: ["ticketCategory", "status"],
      where: { eventId: event.id, type: "TICKET", status: { in: ["PENDING", "PAID", "SETTLED"] } },
      _sum: { quantity: true }
    }),
    prisma.payment.findMany({
      where: {
        eventId: event.id,
        type: { in: ["VOTE", "TICKET"] },
        status: "SETTLED",
        supportMessage: { not: null }
      },
      orderBy: { settledAt: "desc" },
      take: 30,
      select: {
        id: true,
        type: true,
        buyerName: true,
        supportMessage: true,
        registrationId: true,
        createdAt: true,
        registration: { select: { teamName: true, participantName: true } }
      }
    }),
    prisma.payment.groupBy({
      by: ["buyerName"],
      where: publicVoteWhere({
        eventId: event.id,
        buyerName: { not: null }
      }),
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 10
    }),
    prisma.payment.findMany({
      where: publicVoteWhere({ eventId: event.id }),
      orderBy: { settledAt: "desc" },
      take: 10,
      select: {
        id: true,
        buyerName: true,
        quantity: true,
        supportMessage: true,
        settledAt: true,
        createdAt: true,
        registration: { select: { teamName: true, participantName: true } }
      }
    })
  ]);
  const votes = new Map(counts.map((row) => [row.registrationId, row._sum.quantity || 0]));
  const tickets = new Map(ticketCounts.map((row) => [row.registrationId, row._sum.quantity || 0]));
  const categorySales = new Map();
  for (const payment of categoryPayments) {
    const categoryId = payment.ticketCategory || "regular";
    const sale = categorySales.get(categoryId) || { sold: 0, reserved: 0 };
    const quantity = payment._sum.quantity || 0;
    sale.reserved += quantity;
    if (payment.status === "SETTLED") sale.sold += quantity;
    categorySales.set(categoryId, sale);
  }
  const scoringConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || {};
  const registrationQuota = scoringConfiguration?.eventDetails?.quota ?? null;
  const approvedRegistrationCount = event.registrations.length;
  const tiers = getRegistrationTiers(scoringConfiguration);
  const firstRegularTier = tiers.find((tier) => tier.system !== "GRAND_FINAL") || tiers[0] || { id: "default", name: "Tingkat 1", system: "REGULAR" };
  const participants = event.registrations.flatMap((registration) => {
    const assignedTiers = [
      tiers.find((tier) => tier.system !== "GRAND_FINAL" && tier.id === (registration.scoringTierId || firstRegularTier.id)) || firstRegularTier,
      ...(registration.grandFinalTierId ? tiers.filter((tier) => tier.id === registration.grandFinalTierId && tier.system === "GRAND_FINAL") : [])
    ];
    return [...new Map(assignedTiers.filter(Boolean).map((tier) => [tier.id, tier])).values()].map((tier) => ({
      id: registration.id,
      name: registration.participantName,
      teamName: registration.teamName,
      number: registration.scoringNumber,
      profilePhotoUrl: publicParticipantProfilePhotoUrl(event.id, registration.id, registration.user),
      logoUrl: registration.teamLogoKey ? `/api/events/${encodeURIComponent(event.id)}/participants/${encodeURIComponent(registration.id)}/logo` : "",
      tierId: tier.id,
      tierName: tier.name,
      tierSystem: tier.system || "REGULAR",
      votes: votes.get(registration.id) || 0,
      ticketsSold: tickets.get(registration.id) || 0
    }));
  });
  res.json({ event: {
    id: event.id,
    status: event.status,
    name: event.name,
    institution: event.institution,
    category: event.category,
    description: event.description,
    posterUrl: publicEventPosterUrl(event.id, event.posterUrl),
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    competitionDateRange: competitionDateRange(
      eventCompetitionTiers(scoringConfiguration),
      event.startsAt
    ),
    schedules: event.schedules,
    location: event.location,
    isCompleted: Boolean(event.isCompleted) || event.status === "COMPLETED",
    ticketPrice: event.ticketPrice,
    votePrice: event.votePrice,
    votingPaymentMode: getVotingPaymentMode(event),
    qrisImageUrl: typeof event.votingConfiguration?.qrisImageUrl === "string" && /^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/.test(event.votingConfiguration.qrisImageUrl)
      ? event.votingConfiguration.qrisImageUrl
      : "/qris/qris-voting.png",
    qrisMerchantName: typeof event.votingConfiguration?.qrisMerchantName === "string" ? event.votingConfiguration.qrisMerchantName : "",
    qrisInstructions: typeof event.votingConfiguration?.qrisInstructions === "string" ? event.votingConfiguration.qrisInstructions : "",
    votingEnabled: publicVotingEnabled(event, approvedRegistrationCount, tiers)
      && tiers.some((tier) => !isTierVotingClosed(event, tier)),
    votingFeatureEnabled: event.votingConfiguration?.enabled !== false,
    ticketingEnabled: publicTicketingEnabled(event, approvedRegistrationCount, tiers),
    ticketingFeatureEnabled: event.ticketConfiguration?.[0]?.ticketingEnabled !== false,
    ticketingPaymentMode: getTicketingPaymentMode(event),
    ticketingQrisImageUrl: typeof getTicketingSettings(event).qrisImageUrl === "string"
      && /^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/.test(getTicketingSettings(event).qrisImageUrl)
      ? getTicketingSettings(event).qrisImageUrl
      : "/qris/qris-voting.png",
    ticketingQrisMerchantName: typeof getTicketingSettings(event).qrisMerchantName === "string" ? getTicketingSettings(event).qrisMerchantName : "",
    ticketingQrisInstructions: typeof getTicketingSettings(event).qrisInstructions === "string" ? getTicketingSettings(event).qrisInstructions : "",
    votingClosedAt: event.votingClosedAt,
    votingClosed: isVotingClosed(event)
      || (tiers.length > 0 && tiers.every((tier) => isTierVotingClosed(event, tier))),
    tiers: tiers.map((tier) => {
      const closedAt = resolveTierVotingClosedAt(event, tier);
      return {
        ...tier,
        competitionDate: formatDateDdMmYyyy(tier.competitionDate),
        registrationFee: tier.registrationFee ?? event.ticketPrice ?? 0,
        votingClosedAt: closedAt ? closedAt.toISOString() : null,
        votingClosed: isTierVotingClosed(event, tier)
      };
    }),
    registrationDetails: {
      quota: registrationQuota,
      approvedRegistrationCount,
      availableQuota: registrationQuota === null
        ? null
        : Math.max(0, Number(registrationQuota) - approvedRegistrationCount),
      rulesUrl: scoringConfiguration?.eventDetails?.rulesUrl || "",
      contactPersonName: scoringConfiguration?.eventDetails?.contactPersonName || "",
      contactPersonPhone: scoringConfiguration?.eventDetails?.contactPersonPhone || "",
      bankName: scoringConfiguration?.eventDetails?.bankName || "",
      bankAccountNumber: scoringConfiguration?.eventDetails?.bankAccountNumber || ""
    },
    participants,
    votingParticipants: participants.filter((participant) => {
      const tierNominations = nominationsByTier?.[participant.tierId];
      return Array.isArray(tierNominations)
        ? tierNominations.includes(participant.id)
        : !nominatedIds || nominatedIds.has(participant.id);
    }),
    supportMessages: supportPayments
      .map((payment) => {
        const message = getPublicVoteSupportMessage(payment.supportMessage);
        return message?.trim() ? {
          id: payment.id,
          buyerName: payment.buyerName || "Pendukung",
          message,
          participantName: payment.registration?.teamName || payment.registration?.participantName || "Pasukan pilihan",
          registrationId: payment.registrationId,
          type: payment.type,
          createdAt: payment.createdAt
        } : null;
      })
      .filter(Boolean),
    topSupporters: supporterTotals.map((supporter) => ({
      name: supporter.buyerName || "Pendukung",
      votes: supporter._sum.quantity || 0
    })),
    recentVotes: recentVotes.map((payment) => {
      return {
        id: payment.id,
        supporterName: payment.buyerName || "Pendukung",
        teamName: payment.registration?.teamName || payment.registration?.participantName || "Pasukan pilihan",
        quantity: payment.quantity || 0,
        message: getPublicVoteSupportMessage(payment.supportMessage),
        createdAt: payment.settledAt || payment.createdAt
      };
    }),
    ticketCategories: getEventTicketCategories(event)
      .filter((category) => category.active !== false)
      .map((category) => {
        const sale = categorySales.get(category.id) || { sold: 0, reserved: 0 };
        const quota = Number(category.quota) || 0;
        return {
          ...category,
          sold: sale.sold,
          remaining: quota > 0 ? Math.max(0, quota - sale.reserved) : null
        };
      })
  } });
}));

app.post("/api/events", requireAuth, asyncRoute(async (req, res) => {
  if (!isOrganizerRole(req.user.role) && !isStaffRole(req.user.role)) throw apiError(403, "Hanya penyelenggara atau staf yang dapat mengajukan event.");
  if (isOrganizerRole(req.user.role)
    && ["ticketPrice", "votePrice"].some((key) => Object.prototype.hasOwnProperty.call(req.body || {}, key))) {
    throw apiError(403, "Penyelenggara tidak memiliki izin untuk mengatur harga tiket atau vote.");
  }
  const input = parse(eventSchema, req.body);
  const {
    tiers = [],
    quota,
    rulesUrl,
    registrationFee,
    contactPersonName,
    contactPersonPhone,
    bankName,
    bankAccountNumber,
    ...fields
  } = input;
  const tierDates = scheduledDatesFromTiers(tiers);
  const orderedDates = tierDates;
  const dateBounds = eventDateBounds(orderedDates);
  const eventDetails = {
    quota: quota ?? null,
    rulesUrl: rulesUrl || "",
    registrationTiers: tiers.map((tier) => ({
      id: tier.id,
      name: tier.name,
      registrationFee: tier.registrationFee,
      competitionDate: tier.competitionDate,
      maxPerformanceTime: tier.maxPerformanceTime || "",
      system: tier.system,
      systemType: tier.systemType
    })),
    ...(registrationFee !== undefined ? { registrationFee } : {}),
    contactPersonName: contactPersonName || "",
    contactPersonPhone: contactPersonPhone || "",
    bankName: bankName || "",
    bankAccountNumber: bankAccountNumber || ""
  };
  const event = await prisma.$transaction(async (tx) => {
    const created = await tx.event.create({ data: {
      ...fields,
      startsAt: dateBounds.startsAt,
      endsAt: dateBounds.endsAt,
      organizerId: req.user.id,
      status: req.user.role === "ADMIN" ? "APPROVED" : "PENDING",
      scoringConfiguration: {
        ...(tiers.length ? { tiers: tiers.map((tier) => ({ ...tier, configuration: {} })) } : {}),
        eventDetails
      }
    } });
    if (orderedDates.length) await tx.eventSchedule.createMany({ data: orderedDates.map((date) => ({ eventId: created.id, startsAt: date.startsAt, endsAt: date.endsAt })) });
    return created;
  });
  res.status(201).json({
    event: { ...event, competitionDateRange: competitionDateRange(tiers, dateBounds.startsAt) }
  });
}));

app.patch("/api/events/:id", requireAuth, asyncRoute(async (req, res) => {
  if (!isOrganizerRole(req.user.role) && !isStaffRole(req.user.role)) throw apiError(403, "Hanya penyelenggara atau staf yang dapat mengubah event.");
  if (isOrganizerRole(req.user.role)
    && ["ticketPrice", "votePrice"].some((key) => Object.prototype.hasOwnProperty.call(req.body || {}, key))) {
    throw apiError(403, "Penyelenggara tidak memiliki izin untuk mengatur harga tiket atau vote.");
  }
  const input = parse(eventPatchSchema, req.body);
  const existing = await prisma.event.findUnique({
    where: { id: req.params.id },
    include: {
      registrations: {
        select: {
          grandFinalTierId: true,
          scores: { select: { criterion: { select: { tierId: true } } } }
        }
      },
      criteria: { select: { id: true, tierId: true } }
    }
  });
  if (!existing || (isOrganizerRole(req.user.role) && existing.organizerId !== req.user.id)) throw apiError(404, "Event tidak ditemukan atau bukan milik akun Anda.");
  const {
    tiers,
    quota,
    rulesUrl,
    registrationFee,
    contactPersonName,
    contactPersonPhone,
    bankName,
    bankAccountNumber,
    ...fields
  } = input;
  const updateData = { ...fields };
  const tierDates = tiers ? scheduledDatesFromTiers(tiers) : null;
  const requestedDates = tierDates;
  const dateBounds = requestedDates ? eventDateBounds(requestedDates) : null;
  if (tiers) {
    const existingConfiguration = existing.scoringConfiguration && typeof existing.scoringConfiguration === "object" ? existing.scoringConfiguration : {};
    const existingTiers = normalizeScoringTiers(existingConfiguration.tiers, existingConfiguration);
    const submittedTiers = normalizeScoringTiers(tiers, existingConfiguration);
    const nextTiers = submittedTiers.map((tier) => {
      const previousTier = existingTiers.find((item) => item.id === tier.id);
      const previousFinal = tier.system === "GRAND_FINAL"
        ? grandFinalTierFor(existingTiers, tier.parentTierId)
        : null;
      return {
        ...previousTier,
        ...(previousFinal && !previousTier ? previousFinal : {}),
        ...tier,
        configuration: tier.configuration || previousTier?.configuration || previousFinal?.configuration || {}
      };
    });
    const retainedGrandFinalIds = new Set(nextTiers
      .filter((tier) => tier.system === "GRAND_FINAL")
      .map((tier) => tier.id));
    for (const previousFinal of existingTiers.filter((tier) => tier.system === "GRAND_FINAL"
      && !retainedGrandFinalIds.has(tier.id))) {
      const hasGrandFinalData = existing.registrations.some((registration) =>
        registration.grandFinalTierId === previousFinal.id
        || registration.scores.some((score) => score.criterion.tierId === previousFinal.id))
        || existing.criteria.some((criterion) => criterion.tierId === previousFinal.id);
      if (hasGrandFinalData) {
        throw apiError(409, `Grand Final ${previousFinal.name} tidak dapat dinonaktifkan setelah format atau data penilaiannya digunakan.`);
      }
    }
    updateData.scoringConfiguration = {
      ...existingConfiguration,
      tiers: nextTiers,
      eventDetails: {
        ...(existingConfiguration.eventDetails || {}),
        registrationTiers: tiers.map((tier) => ({
          id: tier.id,
          name: tier.name,
          registrationFee: tier.registrationFee,
          competitionDate: tier.competitionDate,
          maxPerformanceTime: tier.maxPerformanceTime || "",
          system: tier.system,
          systemType: tier.systemType
        }))
      }
    };
  }
  if (quota !== undefined || rulesUrl !== undefined || registrationFee !== undefined
    || contactPersonName !== undefined || contactPersonPhone !== undefined
    || bankName !== undefined || bankAccountNumber !== undefined) {
    const existingConfiguration = existing.scoringConfiguration && typeof existing.scoringConfiguration === "object" ? existing.scoringConfiguration : {};
    const nextConfiguration = updateData.scoringConfiguration || existingConfiguration;
    const existingDetails = nextConfiguration.eventDetails && typeof nextConfiguration.eventDetails === "object"
      ? nextConfiguration.eventDetails
      : {};
    updateData.scoringConfiguration = {
      ...nextConfiguration,
      eventDetails: {
        ...existingDetails,
        ...(quota !== undefined ? { quota } : {}),
        ...(rulesUrl !== undefined ? { rulesUrl } : {}),
        ...(registrationFee !== undefined ? { registrationFee } : {}),
        ...(contactPersonName !== undefined ? { contactPersonName } : {}),
        ...(contactPersonPhone !== undefined ? { contactPersonPhone } : {}),
        ...(bankName !== undefined ? { bankName } : {}),
        ...(bankAccountNumber !== undefined ? { bankAccountNumber } : {})
      }
    };
  }
  const event = await prisma.$transaction(async (tx) => {
    if (requestedDates) {
      const currentSchedules = await tx.eventSchedule.findMany({
        where: { eventId: existing.id },
        include: { _count: { select: { payments: true, tickets: true } } }
      });
      const requestedByStart = new Map(requestedDates.map((date) => [date.startsAt.getTime(), date]));
      const existingByStart = new Map(currentSchedules.map((schedule) => [schedule.startsAt.getTime(), schedule]));
      for (const date of requestedDates) {
        const current = existingByStart.get(date.startsAt.getTime());
        if (current) {
          await tx.eventSchedule.update({
            where: { id: current.id },
            data: { endsAt: date.endsAt, active: true }
          });
        } else {
          await tx.eventSchedule.create({ data: { eventId: existing.id, ...date, active: true } });
        }
      }
      for (const schedule of currentSchedules) {
        if (requestedByStart.has(schedule.startsAt.getTime())) continue;
        if (schedule._count.payments || schedule._count.tickets) {
          await tx.eventSchedule.update({ where: { id: schedule.id }, data: { active: false } });
        } else {
          await tx.eventSchedule.delete({ where: { id: schedule.id } });
        }
      }
      updateData.startsAt = dateBounds.startsAt;
      updateData.endsAt = dateBounds.endsAt;
    }
    return tx.event.update({
      where: { id: existing.id },
      data: updateData,
      include: { schedules: { where: { active: true }, orderBy: { startsAt: "asc" } } }
    });
  });
  res.json({
    event: {
      ...event,
      competitionDateRange: competitionDateRange(
        eventCompetitionTiers(event.scoringConfiguration || {}),
        dateBounds?.startsAt || event.startsAt
      )
    }
  });
}));

const posterMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const validatePosterMime = (req, res, next) => {
  const mime = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
  if (!posterMimeTypes.has(mime)) return next(apiError(415, "File harus berupa JPEG, PNG, atau WebP."));
  next();
};
const posterUpload = express.raw({ type: () => true, limit: "5mb" });
app.put("/api/events/:id/poster", requireAuth, validatePosterMime, posterUpload, asyncRoute(async (req, res) => {
  if (!isOrganizerRole(req.user.role) && !isStaffRole(req.user.role)) throw apiError(403, "Hanya penyelenggara atau staf yang dapat mengubah poster event.");
  const event = await prisma.event.findUnique({ where: { id: req.params.id }, select: { id: true, organizerId: true } });
  if (!event || (isOrganizerRole(req.user.role) && event.organizerId !== req.user.id)) throw apiError(404, "Event tidak ditemukan atau bukan milik akun Anda.");
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw apiError(400, "Pilih file poster sebelum mengunggah.");
  const mime = req.headers["content-type"]?.split(";")[0].toLowerCase();
  const signatures = {
    "image/png": req.body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/jpeg": req.body[0] === 0xff && req.body[1] === 0xd8 && req.body[2] === 0xff,
    "image/webp": req.body.toString("ascii", 0, 4) === "RIFF" && req.body.toString("ascii", 8, 12) === "WEBP"
  };
  if (!signatures[mime]) throw apiError(415, "File harus berupa gambar JPEG, PNG, atau WebP yang valid.");
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[mime];
  const filename = `${crypto.randomUUID()}.${extension}`;
  await fs.mkdir(uploadPath, { recursive: true });
  await fs.writeFile(path.join(uploadPath, filename), req.body, { flag: "wx", mode: 0o640 });
  const posterUrl = `/uploads/${filename}`;
  let updated;
  try {
    updated = await prisma.event.update({ where: { id: event.id }, data: { posterUrl } });
  } catch (error) {
    await fs.unlink(path.join(uploadPath, filename)).catch(() => {});
    throw error;
  }
  res.json({ posterUrl: updated.posterUrl });
}));

app.post("/api/admin/products/image", requireAuth, requireStaff, validatePosterMime, posterUpload, asyncRoute(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw apiError(400, "Pilih foto produk sebelum mengunggah.");
  const mime = req.headers["content-type"]?.split(";")[0].toLowerCase();
  const valid = mime === "image/png" ? req.body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : mime === "image/jpeg" ? req.body[0] === 0xff && req.body[1] === 0xd8 && req.body[2] === 0xff
    : req.body.toString("ascii", 0, 4) === "RIFF" && req.body.toString("ascii", 8, 12) === "WEBP";
  if (!valid) throw apiError(415, "File harus berupa gambar JPEG, PNG, atau WebP yang valid.");
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[mime];
  const filename = `${crypto.randomUUID()}.${extension}`;
  await fs.mkdir(uploadPath, { recursive: true });
  await fs.writeFile(path.join(uploadPath, filename), req.body, { flag: "wx", mode: 0o640 });
  res.status(201).json({ imageUrl: `/uploads/${filename}` });
}));

app.patch("/api/profile", requireAuth, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(30).optional().default(""),
    institution: z.string().trim().max(120).optional().default("")
  }), req.body);
  let phone = null;
  if (input.phone) {
    phone = normalizeIndonesianCheckoutPhone(input.phone);
    if (!phone) throw apiError(400, "Nomor telepon tidak valid.");
    const duplicatePhone = await prisma.user.findFirst({
      where: { id: { not: req.user.id }, phone: { in: phoneLookupCandidates(phone) } },
      select: { id: true }
    });
    if (duplicatePhone) throw apiError(409, "Nomor telepon sudah digunakan akun lain.");
  }
  const updated = await prisma.user.update({
    where: { id: req.user.id },
    data: {
      name: input.name,
      phone,
      institution: input.institution || null
    }
  });
  res.json({ user: publicUser(updated) });
}));

app.post("/api/profile/photo", requireAuth, validatePosterMime, posterUpload, asyncRoute(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw apiError(400, "Pilih foto profil sebelum mengunggah.");
  const mime = req.headers["content-type"]?.split(";")[0].toLowerCase();
  const valid = mime === "image/png" ? req.body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : mime === "image/jpeg" ? req.body[0] === 0xff && req.body[1] === 0xd8 && req.body[2] === 0xff
    : req.body.toString("ascii", 0, 4) === "RIFF" && req.body.toString("ascii", 8, 12) === "WEBP";
  if (!valid) throw apiError(415, "Konten file tidak cocok dengan format gambar.");
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[mime];
  const filename = `${crypto.randomUUID()}.${extension}`;
  await fs.mkdir(uploadPath, { recursive: true });
  await fs.writeFile(path.join(uploadPath, filename), req.body, { flag: "wx", mode: 0o640 });
  const avatarUrl = `/uploads/${filename}`;
  try {
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { avatarUrl, image: avatarUrl },
      select: { avatarUrl: true, image: true }
    });
    res.status(201).json({ avatarUrl: updated.avatarUrl || updated.image });
  } catch (error) {
    await fs.unlink(path.join(uploadPath, filename)).catch(() => {});
    throw error;
  }
}));

app.get("/api/account/profile/photo", requireAuth, asyncRoute(async (req, res) => {
  const requestedKey = typeof req.query.key === "string" ? req.query.key : "";
  const prefix = "/api/account/profile/photo?key=";
  const current = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { image: true, avatarUrl: true }
  });
  const currentImage = current?.avatarUrl || current?.image;
  if (req.query.legacy === "1" && /^data:image\//i.test(currentImage || "")) {
    return sendInlineImage(res, currentImage);
  }
  if (!currentImage?.startsWith(prefix)
    || currentImage !== `${prefix}${encodeURIComponent(requestedKey)}`
    || path.basename(requestedKey) !== requestedKey
    || !/^[a-z0-9-]{20,100}\.(jpg|png|webp)$/i.test(requestedKey)) {
    throw apiError(404, "Foto profil tidak ditemukan.");
  }
  let bytes;
  try {
    bytes = await fs.readFile(path.join(privateUploadPath, "profile-photos", requestedKey));
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "Foto profil tidak ditemukan.");
    throw error;
  }
  const extension = path.extname(requestedKey).slice(1).toLowerCase();
  const contentType = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[extension];
  res.set({
    "Content-Type": contentType,
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(bytes);
}));

app.get("/api/participant/profile/photo", requireAuth, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  const requestedKey = typeof req.query.key === "string" ? req.query.key : "";
  const prefix = "/api/participant/profile/photo?key=";
  const current = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { image: true, avatarUrl: true }
  });
  const currentImage = current?.avatarUrl || current?.image;
  if (req.query.legacy === "1" && /^data:image\//i.test(currentImage || "")) {
    return sendInlineImage(res, currentImage);
  }
  if (!currentImage?.startsWith(prefix)
    || currentImage !== `${prefix}${encodeURIComponent(requestedKey)}`
    || path.basename(requestedKey) !== requestedKey
    || !/^[a-z0-9-]{20,100}\.(jpg|png|webp)$/i.test(requestedKey)) {
    throw apiError(404, "Foto profil tidak ditemukan.");
  }
  const filePath = path.join(privateUploadPath, "profile-photos", requestedKey);
  let bytes;
  try {
    bytes = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "Foto profil tidak ditemukan.");
    throw error;
  }
  const extension = path.extname(requestedKey).slice(1).toLowerCase();
  const contentType = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[extension];
  res.set({
    "Content-Type": contentType,
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(bytes);
}));

app.post("/api/participant/profile/photo", requireAuth, validatePosterMime, posterUpload, asyncRoute(async (req, res) => {
  requireParticipantProfile(req);
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw apiError(400, "Pilih foto profil sebelum mengunggah.");
  const mime = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
  const valid = mime === "image/png" ? req.body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : mime === "image/jpeg" ? req.body[0] === 0xff && req.body[1] === 0xd8 && req.body[2] === 0xff
    : req.body.toString("ascii", 0, 4) === "RIFF" && req.body.toString("ascii", 8, 12) === "WEBP";
  if (!valid) throw apiError(415, "Konten file tidak cocok dengan format gambar.");
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[mime];
  const directory = path.join(privateUploadPath, "profile-photos");
  const filename = `${req.user.id}-${crypto.randomUUID()}.${extension}`;
  const filePath = path.join(directory, filename);
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(filePath, req.body, { flag: "wx", mode: 0o600 });
  const image = `/api/participant/profile/photo?key=${encodeURIComponent(filename)}`;
  try {
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { image, avatarUrl: image },
      select: { image: true, avatarUrl: true }
    });
    res.status(201).json({ image: updated.image, avatarUrl: updated.avatarUrl });
  } catch (error) {
    try {
      await fs.unlink(filePath);
    } catch (cleanupError) {
      if (cleanupError.code !== "ENOENT") console.error("Could not remove unreferenced participant profile photo:", cleanupError);
    }
    throw error;
  }
}));

const registrationSubmissionUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 322, fields: 1, parts: 323 },
  fileFilter: (req, file, callback) => {
    const allowed = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
    callback(allowed.has(file.mimetype) ? null : apiError(415, "File pendaftaran harus berupa JPEG, PNG, WebP, atau PDF."), allowed.has(file.mimetype));
  }
});

function parseRegistrationSubmissionUpload(req, res, next) {
  if (Number(req.headers["content-length"] || 0) > 32 * 1024 * 1024) {
    return next(apiError(413, "Ukuran seluruh berkas pendaftaran maksimal 32 MB."));
  }
  registrationSubmissionUpload.any()(req, res, (error) => {
    if (!error) return next();
    if (error.status) return next(error);
    if (error.code === "LIMIT_FILE_SIZE") return next(apiError(413, "Ukuran salah satu file pendaftaran melebihi batas."));
    if (error.code === "LIMIT_FILE_COUNT" || error.code === "LIMIT_PART_COUNT") {
      return next(apiError(400, "Jumlah berkas pendaftaran melebihi batas."));
    }
    return next(apiError(400, "Data berkas pendaftaran tidak valid."));
  });
}

app.post("/api/events/:id/register", requireAuth, requireRegistrationParticipant, registrationLimiter, parseRegistrationSubmissionUpload, asyncRoute(async (req, res) => {
  let submittedTeams;
  try {
    submittedTeams = JSON.parse(req.body.teams || "[]");
  } catch {
    throw apiError(400, "Data regu tidak valid.");
  }
  const input = parse(z.object({
    teams: z.array(z.object({
      teamName: z.string().trim().min(2).max(120),
      tierId: z.string().trim().min(1).max(80),
      coachName: z.string().trim().max(120).optional().default(""),
      contactWhatsApp: z.string().trim().max(30).regex(/^[+\d\s()-]*$/).optional().default(""),
      members: z.array(z.object({
        name: z.string().trim().min(2).max(120),
        nisn: z.string().max(20).regex(/^\d*$/).optional().default(""),
        gender: z.enum(["LAKI_LAKI", "PEREMPUAN"]),
        position: z.enum(["KOMANDAN", "DANTON", "PASUKAN", "PELATIH", "MANAJER", "OFFICIAL"])
      })).max(30).nullish().transform((members) => members ?? [])
    })).min(1).max(10)
  }), { teams: submittedTeams });
  const teamNames = input.teams.map((team) => team.teamName.toLocaleLowerCase("id-ID"));
  if (new Set(teamNames).size !== teamNames.length) throw apiError(400, "Nama regu tidak boleh duplikat dalam satu pendaftaran.");
  const event = await prisma.event.findFirst({
    where: { id: req.params.id, status: "APPROVED" },
    select: { id: true, isCompleted: true, ticketPrice: true, scoringConfiguration: true }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan atau belum tersedia.");
  // Poin 2 & 4: blokir pendaftaran peserta baru bila event sudah ditandai terlaksana.
  if (isEventCompleted(event)) throw apiError(409, "Event sudah ditandai terlaksana sehingga pendaftaran peserta ditutup.");
  const tiers = Array.isArray(event.scoringConfiguration?.tiers) && event.scoringConfiguration.tiers.length
    ? event.scoringConfiguration.tiers
    : [{ id: "default", name: "Tingkat 1", registrationFee: event.ticketPrice || 0 }];
  const registrationQuota = event.scoringConfiguration?.eventDetails?.quota;
  if (registrationQuota !== null && registrationQuota !== undefined) {
    const approvedCount = await prisma.eventRegistration.count({
      where: { eventId: event.id, status: { in: ["PENDING", "APPROVED"] } }
    });
    if (approvedCount + input.teams.length > Number(registrationQuota)) throw apiError(409, "Jumlah pasukan yang didaftarkan melebihi sisa kuota event.");
  }
  const tierById = new Map(tiers.map((tier) => [tier.id, tier]));
  const unavailableTier = input.teams.find((team) => !tierById.has(team.tierId));
  if (unavailableTier) throw apiError(400, "Tingkatan yang dipilih tidak tersedia pada event ini.");
  const totalFee = input.teams.reduce((total, team) => total + Number(tierById.get(team.tierId).registrationFee || 0), 0);
  const uploadedFiles = Array.isArray(req.files) ? req.files : [];
  if (uploadedFiles.reduce((total, file) => total + file.size, 0) > 32 * 1024 * 1024) {
    throw apiError(413, "Ukuran seluruh berkas pendaftaran maksimal 32 MB.");
  }
  const filesByField = new Map();
  for (const file of uploadedFiles) {
    if (filesByField.has(file.fieldname)) throw apiError(400, "File pendaftaran dikirim lebih dari satu kali.");
    filesByField.set(file.fieldname, file);
  }
  const paymentProof = filesByField.get("paymentProof");
  if (totalFee > 0 && !paymentProof) throw apiError(400, "Unggah bukti transfer biaya pendaftaran sebelum mengirim pendaftaran.");
  for (const file of uploadedFiles) {
    if (file.fieldname === "paymentProof" || input.teams.some((_, index) => (
      file.fieldname === `teamLogo-${index}` || file.fieldname === `supportingDocument-${index}`
    ))) continue;
    const photoMatch = /^photo-(\d+)-(\d+)$/.exec(file.fieldname);
    if (!photoMatch) throw apiError(400, "Nama field berkas pendaftaran tidak valid.");
    const teamIndex = Number(photoMatch[1]);
    const memberIndex = Number(photoMatch[2]);
    if (!input.teams[teamIndex]?.members || memberIndex >= input.teams[teamIndex].members.length) {
      throw apiError(400, "Foto personil tidak sesuai dengan data tim.");
    }
  }
  const teamFiles = input.teams.map((team, teamIndex) => {
    const teamLogo = filesByField.get(`teamLogo-${teamIndex}`);
    const supportingDocument = filesByField.get(`supportingDocument-${teamIndex}`);
    const photos = new Map();
    for (const file of uploadedFiles) {
      const match = /^photo-(\d+)-(\d+)$/.exec(file.fieldname);
      if (!match || Number(match[1]) !== teamIndex) continue;
      photos.set(Number(match[2]), file);
    }
    if (team.members) {
      if (team.members.some((_, memberIndex) => !photos.has(memberIndex))) {
        throw apiError(400, `Foto setiap personil ${team.teamName} wajib diunggah.`);
      }
    } else if (photos.size) {
      throw apiError(400, "Data personil harus disertakan bersama foto personil.");
    }
    if (teamLogo && (teamLogo.size < 1 || teamLogo.size > 3 * 1024 * 1024
      || !["image/jpeg", "image/png", "image/webp"].includes(teamLogo.mimetype)
      || !validRegistrationFile(teamLogo.buffer, teamLogo.mimetype))) {
      throw apiError(415, "Logo pasukan harus JPEG, PNG, atau WebP yang valid dengan ukuran maksimal 3 MB.");
    }
    if (supportingDocument && (supportingDocument.size < 1 || supportingDocument.size > 5 * 1024 * 1024
      || !validRegistrationFile(supportingDocument.buffer, supportingDocument.mimetype))) {
      throw apiError(415, "Dokumen pendukung harus JPEG, PNG, WebP, atau PDF yang valid dengan ukuran maksimal 5 MB.");
    }
    for (const [memberIndex, photo] of photos) {
      if (memberIndex >= (team.members?.length || 0) || photo.size < 1 || photo.size > 2 * 1024 * 1024
        || !["image/jpeg", "image/png", "image/webp"].includes(photo.mimetype)
        || !validRegistrationFile(photo.buffer, photo.mimetype)) {
        throw apiError(415, "Foto personil harus JPEG, PNG, atau WebP yang valid dengan ukuran maksimal 2 MB.");
      }
    }
    return { teamLogo, supportingDocument, photos };
  });
  if (paymentProof && !validRegistrationFile(paymentProof.buffer, paymentProof.mimetype)) {
    throw apiError(415, "Format file bukti pembayaran tidak valid.");
  }
  const existingRegistrations = await prisma.eventRegistration.findMany({
    where: { eventId: event.id },
    select: { teamName: true }
  });
  const existingTeamNames = new Set(existingRegistrations.map((registration) => registration.teamName.trim().toLocaleLowerCase("id-ID")));
  const duplicateTeam = input.teams.find((team) => existingTeamNames.has(team.teamName.toLocaleLowerCase("id-ID")));
  if (duplicateTeam) throw apiError(409, `Regu "${duplicateTeam.teamName}" sudah terdaftar pada event ini.`);

  let paymentProofKey = null;
  let proofPath = null;
  const storedRosterFiles = [];
  try {
    if (paymentProof) {
      const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[paymentProof.mimetype];
      paymentProofKey = `${crypto.randomUUID()}.${extension}`;
      proofPath = path.join(privateUploadPath, "registration-proofs", paymentProofKey);
      await fs.mkdir(path.dirname(proofPath), { recursive: true });
      await fs.writeFile(proofPath, paymentProof.buffer, { flag: "wx", mode: 0o600 });
    }
    const saveRosterFile = async (file) => {
      const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[file.mimetype];
      const key = `${crypto.randomUUID()}.${extension}`;
      const filePath = registrationRosterFilePath(key);
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, file.buffer, { flag: "wx", mode: 0o600 });
      storedRosterFiles.push(filePath);
      return key;
    };
    const storedTeamFiles = [];
    for (let teamIndex = 0; teamIndex < input.teams.length; teamIndex += 1) {
      const team = input.teams[teamIndex];
      const files = teamFiles[teamIndex];
      if (!files) {
        storedTeamFiles.push({});
        continue;
      }
      const teamLogoKey = files.teamLogo ? await saveRosterFile(files.teamLogo) : null;
      const supportingDocumentKey = files.supportingDocument ? await saveRosterFile(files.supportingDocument) : null;
      const members = [];
      if (Array.isArray(team.members)) {
        for (let memberIndex = 0; memberIndex < team.members.length; memberIndex += 1) {
          const member = team.members[memberIndex];
          const photo = files.photos.get(memberIndex);
          members.push({
            name: member.name.trim(),
            nisn: member.nisn?.trim() || null,
            gender: member.gender,
            position: member.position,
            photoKey: photo ? await saveRosterFile(photo) : null
          });
        }
      }
      storedTeamFiles.push({ teamLogoKey, supportingDocumentKey, members });
    }
    const registrations = await prisma.$transaction(async (tx) => {
      const currentEvent = await tx.event.findFirst({
        where: { id: event.id, status: "APPROVED" },
        select: { id: true }
      });
      if (!currentEvent) throw apiError(409, "Event sudah selesai atau tidak lagi menerima pendaftaran.");
      return Promise.all(input.teams.map((team, teamIndex) => {
        const teamFilesData = storedTeamFiles[teamIndex];
        return tx.eventRegistration.create({
          data: {
            eventId: currentEvent.id,
            userId: req.user.id,
            participantName: req.user.name || team.teamName,
            teamName: team.teamName,
            scoringTierId: team.tierId,
            coachName: team.coachName?.trim() || "",
            contactWhatsApp: team.contactWhatsApp?.trim() || "",
            registrationFee: Number(tierById.get(team.tierId).registrationFee || 0),
            paymentProofKey,
            ...((teamFilesData.teamLogoKey || teamFilesData.supportingDocumentKey || teamFilesData.members.length) ? {
              ...(teamFilesData.teamLogoKey ? { teamLogoKey: teamFilesData.teamLogoKey } : {}),
              ...(teamFilesData.supportingDocumentKey ? { supportingDocumentKey: teamFilesData.supportingDocumentKey } : {}),
              ...(teamFilesData.members.length ? { rosterMembers: { create: teamFilesData.members } } : {})
            } : {})
          }
        });
      }));
    }, { isolationLevel: "Serializable" });
    res.status(201).json({
      registrations,
      message: "Pendaftaran peserta menunggu verifikasi penyelenggara/Admin.",
      totalFee
    });
  } catch (error) {
    if (proofPath) await fs.unlink(proofPath).catch((cleanupError) => {
      console.error("Could not remove unreferenced registration proof:", cleanupError.message);
    });
    await Promise.all(storedRosterFiles.map((filePath) => fs.unlink(filePath).catch((cleanupError) => {
      if (cleanupError.code !== "ENOENT") console.error("Could not remove unreferenced registration file:", cleanupError.message);
    })));
    if (error.code === "P2002") {
      throw apiError(409, "Regu tersebut baru saja didaftarkan pada event ini.");
    }
    throw error;
  }
}));

const rosterPhotoDirectory = path.join(privateUploadPath, "registration-rosters");
const rosterPhotoMimeTypes = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf"
};
const registrationRosterUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 32, fields: 1, parts: 33 },
  fileFilter: (req, file, callback) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.mimetype);
    callback(allowed ? null : apiError(415, "File harus berupa JPEG, PNG, WebP, atau PDF."), allowed);
  }
});

function parseRegistrationRosterUpload(req, res, next) {
  if (Number(req.headers["content-length"] || 0) > 32 * 1024 * 1024) {
    return next(apiError(413, "Ukuran seluruh data personil maksimal 32 MB."));
  }
  registrationRosterUpload.any()(req, res, (error) => {
    if (!error) return next();
    if (error.status) return next(error);
    if (error.code === "LIMIT_FILE_SIZE") return next(apiError(413, "Ukuran satu file melebihi batas."));
    if (error.code === "LIMIT_FILE_COUNT" || error.code === "LIMIT_PART_COUNT") {
      return next(apiError(400, "Jumlah data personil melebihi batas."));
    }
    return next(apiError(400, "Data personil tidak valid."));
  });
}

function registrationRosterFilePath(key) {
  if (!/^(?:[a-f0-9-]+|draft-[a-f0-9-]+-[a-f0-9-]+)\.(jpg|png|webp|pdf)$/.test(key)) return null;
  const resolved = path.resolve(rosterPhotoDirectory, key);
  return resolved.startsWith(`${path.resolve(rosterPhotoDirectory)}${path.sep}`) ? resolved : null;
}

function registrationSnapshotFileKeys(snapshot) {
  const roster = registrationSnapshotMembers(snapshot.roster);
  return [
    snapshot.teamLogoKey,
    snapshot.supportingDocumentKey,
    ...roster.map((member) => member?.photoKey)
  ].filter((key) => typeof key === "string" && key);
}

async function removeRegistrationFiles(keys) {
  await Promise.all(keys.map(async (key) => {
    const filePath = registrationRosterFilePath(key);
    if (!filePath) return;
    try {
      await fs.unlink(filePath);
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.error("Could not remove replaced registration file:", error.message);
      }
    }
  }));
}

app.get("/api/events/:eventId/participants/:registrationId/logo", publicLimiter, asyncRoute(async (req, res) => {
  const registration = await prisma.eventRegistration.findFirst({
    where: {
      id: req.params.registrationId,
      eventId: req.params.eventId,
      status: "APPROVED",
      event: { status: { in: ["APPROVED", "COMPLETED"] } }
    },
    select: { teamLogoKey: true }
  });
  if (isInlineDataUri(registration?.teamLogoKey)) {
    return sendInlineImage(res, registration.teamLogoKey, "public, max-age=3600");
  }
  const filePath = registration?.teamLogoKey && registrationRosterFilePath(registration.teamLogoKey);
  if (!filePath || path.extname(filePath) === ".pdf") throw apiError(404, "Logo pasukan tidak ditemukan.");
  let contents;
  try {
    contents = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "Logo pasukan tidak ditemukan.");
    throw error;
  }
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.type(path.extname(filePath)).send(contents);
}));

app.get("/api/events/:eventId/participants/:registrationId/profile-photo", publicLimiter, asyncRoute(async (req, res) => {
  const registration = await prisma.eventRegistration.findFirst({
    where: {
      id: req.params.registrationId,
      eventId: req.params.eventId,
      status: "APPROVED",
      event: { status: { in: ["APPROVED", "COMPLETED"] } }
    },
    select: { user: { select: { avatarUrl: true, image: true } } }
  });
  const source = profilePhotoSource(registration?.user);
  if (/^data:image\//i.test(source)) {
    return sendInlineImage(res, source, "public, max-age=300");
  }
  if (!privateProfilePhotoKey(source)) throw apiError(404, "Foto profil tidak ditemukan.");
  const { bytes, contentType } = await readPrivateProfilePhoto(source);
  res.set({
    "Cache-Control": "public, max-age=300",
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff"
  });
  res.send(bytes);
}));

function validRegistrationFile(buffer, mime) {
  if (mime === "image/jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === "image/webp") return buffer.toString("ascii", 0, 4) === "RIFF"
    && buffer.toString("ascii", 8, 12) === "WEBP";
  return mime === "application/pdf" && buffer.toString("ascii", 0, 5) === "%PDF-";
}

const registrationDraftUpload = multer({
  storage: multer.memoryStorage(),
  limits: registrationDraftUploadLimits,
  fileFilter: (req, file, callback) => {
    const allowed = !file.mimetype || ["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf", "application/octet-stream"].includes(file.mimetype);
    callback(allowed ? null : apiError(415, "Format file tidak didukung. Gunakan JPEG, PNG, WebP, atau PDF."), allowed);
  }
});

app.post("/api/participant/registrations/:registrationId/draft-file", requireAuth, (req, res, next) => {
  registrationDraftUpload.single("file")(req, res, (error) => {
    if (!error) return next();
    if (error.status) return next(error);
    if (error.code === "LIMIT_FILE_SIZE") {
      return next(apiError(413, req.body?.kind === "member-photo"
        ? "Foto personil melebihi batas ukuran 2 MB."
        : "Ukuran file melebihi batas."));
    }
    return next(apiError(400, "Data unggahan pendaftaran tidak valid."));
  });
}, asyncRoute(async (req, res) => {
  if (req.user.role !== "PARTICIPANT") throw apiError(403, "Akses khusus akun peserta.");
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, userId: req.user.id },
    select: {
      id: true,
      status: true,
      reregisteredAt: true,
      reRegistrationRequest: { select: { status: true, roster: true } }
    }
  });
  if (!registration) throw apiError(404, "Pendaftaran tidak ditemukan.");
  if (!["APPROVED", "REJECTED"].includes(registration.status)) {
    throw apiError(409, "Berkas hanya dapat diunggah setelah pendaftaran disetujui atau ditolak.");
  }
  const revisionError = registrationReRegistrationRevisionError(
    registration.status,
    registration.reRegistrationRequest,
    registration.reregisteredAt
  );
  if (revisionError) throw apiError(revisionError.status, revisionError.message);
  const { kind } = req.body;
  const file = req.file;
  if (!file || !["logo", "document", "member-photo"].includes(kind)) {
    throw apiError(400, "Jenis berkas atau file yang diunggah tidak valid.");
  }
  const detectedFile = validateRegistrationDraftFile(file.buffer, file.mimetype, file.originalname);
  if (!detectedFile) {
    throw apiError(415, kind === "member-photo"
      ? "Format foto personil tidak didukung. Gunakan JPEG, PNG, atau WebP."
      : "Format file tidak didukung atau isi file tidak sesuai dengan formatnya.");
  }
  const isImage = detectedFile.contentType.startsWith("image/");
  if ((kind === "logo" && (!isImage || file.size > 3 * 1024 * 1024))
    || (kind === "document" && file.size > 5 * 1024 * 1024)
    || (kind === "member-photo" && (!isImage || file.size > 2 * 1024 * 1024))) {
    throw apiError(413, kind === "logo"
      ? "Logo pasukan harus berupa gambar maksimal 3 MB."
      : kind === "member-photo" ? "Foto personil harus berupa gambar maksimal 2 MB." : "Dokumen pendukung maksimal 5 MB.");
  }
  const { extension } = detectedFile;
  const rowId = req.body.rowId;
  if (kind === "member-photo" && (typeof rowId !== "string" || !rowId.trim() || rowId.length > 200)) {
    throw apiError(400, "Identitas baris personil tidak valid.");
  }
  const key = kind === "member-photo"
    ? registrationDraftPhotoKey(registration.id, rowId, extension)
    : `${crypto.randomUUID()}.${extension}`;
  const filePath = registrationRosterFilePath(key);
  await fs.mkdir(rosterPhotoDirectory, { recursive: true });
  if (kind === "member-photo") {
    const temporaryPath = path.join(rosterPhotoDirectory, `${crypto.randomUUID()}.upload`);
    try {
      await fs.writeFile(temporaryPath, file.buffer, { flag: "wx", mode: 0o600 });
      await fs.rename(temporaryPath, filePath);
    } catch (error) {
      await fs.unlink(temporaryPath).catch((cleanupError) => {
        if (cleanupError.code !== "ENOENT") console.error("Could not remove incomplete registration draft photo:", cleanupError.message);
      });
      throw error;
    }
  } else {
    await fs.writeFile(filePath, file.buffer, { flag: "wx", mode: 0o600 });
  }
  try {
    if (kind !== "member-photo") {
      await prisma.eventRegistration.update({
        where: { id: registration.id },
        data: kind === "logo" ? { teamLogoKey: key } : { supportingDocumentKey: key }
      });
    }
  } catch (error) {
    await fs.unlink(filePath).catch((cleanupError) => {
      if (cleanupError.code !== "ENOENT") console.error("Could not remove unreferenced registration draft file:", cleanupError.message);
    });
    throw error;
  }
  res.json({ assetKey: key, fileName: file.originalname });
}));

app.patch("/api/participant/registrations/:registrationId/roster", requireAuth, asyncRoute(async (req, res) => {
  if (req.user.role !== "PARTICIPANT") throw apiError(403, "Akses khusus akun peserta.");
  const parsed = z.object({
    members: z.array(z.object({
      id: z.string().trim().min(1).optional(),
      draftId: z.string().trim().min(1).max(200),
      masterMemberId: z.string().trim().min(1).optional(),
      syncFromMaster: z.boolean().optional(),
      name: z.string().max(120),
      nisn: z.string().max(20).regex(/^\d*$/),
      gender: z.enum(["", "LAKI_LAKI", "PEREMPUAN"]),
      position: z.enum(["KOMANDAN", "DANTON", "PASUKAN", "PELATIH", "MANAJER", "OFFICIAL"]),
      photoKey: z.string().max(200).optional()
    }).strict()).max(30)
  }).strict().safeParse(req.body);
  if (!parsed.success) throw apiError(400, "Draf data personil tidak valid.");

  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, userId: req.user.id },
    select: {
      id: true,
      status: true,
      reregisteredAt: true,
      teamLogoKey: true,
      supportingDocumentKey: true,
      reRegistrationRequest: { select: { status: true, roster: true } }
    }
  });
  if (!registration) throw apiError(404, "Pendaftaran tidak ditemukan.");
  if (!["APPROVED", "REJECTED"].includes(registration.status)) {
    throw apiError(409, "Data personil dapat disimpan setelah pendaftaran disetujui atau ditolak.");
  }
  const revisionError = registrationReRegistrationRevisionError(
    registration.status,
    registration.reRegistrationRequest,
    registration.reregisteredAt
  );
  if (revisionError) throw apiError(revisionError.status, revisionError.message);
  const members = parsed.data.members;
  const draftIds = members.map(({ draftId: id }) => id);
  const memberIds = members.flatMap(({ id }) => id ? [id] : []);
  const masterMemberIds = members.flatMap(({ masterMemberId }) => masterMemberId ? [masterMemberId] : []);
  if (new Set(draftIds).size !== draftIds.length || new Set(memberIds).size !== memberIds.length) {
    throw apiError(400, "Identitas personil pada draf harus unik.");
  }
  if (new Set(masterMemberIds).size !== masterMemberIds.length) {
    throw apiError(400, "Anggota master hanya dapat dipilih satu kali.");
  }
  if (members.some(({ photoKey }) => photoKey && !isRegistrationDraftPhotoKey(registration.id, photoKey))) {
    throw apiError(400, "Referensi foto draf tidak sesuai dengan pendaftaran ini.");
  }
  if (memberIds.length) {
    const ownedMembers = await prisma.registrationMember.findMany({
      where: { registrationId: registration.id, id: { in: memberIds } },
      select: { id: true }
    });
    if (ownedMembers.length !== memberIds.length) {
      throw apiError(400, "Personil yang akan diperbarui tidak sesuai dengan pendaftaran ini.");
    }
  }

  const masterMembers = masterMemberIds.length
    ? await prisma.teamMember.findMany({
        where: { id: { in: masterMemberIds }, userId: req.user.id },
        select: { id: true, fullName: true, nisn: true, gender: true, defaultPosition: true, photoKey: true }
      })
    : [];
  if (masterMembers.length !== masterMemberIds.length) {
    throw apiError(400, "Anggota master yang dipilih tidak sesuai dengan akun ini.");
  }
  const masterMemberById = new Map(masterMembers.map((member) => [member.id, member]));
  const draftRoster = await Promise.all(members.map(async (member) => {
    const {
      id,
      draftId: rowId,
      masterMemberId,
      syncFromMaster,
      name,
      nisn,
      gender,
      position,
      photoKey: submittedPhotoKey
    } = member;
    const masterMember = masterMemberId ? masterMemberById.get(masterMemberId) : null;
    let photoKey = submittedPhotoKey || "";
    let snapshotName = name;
    let snapshotNisn = nisn || null;
    let snapshotGender = gender || null;
    if (masterMember && syncFromMaster) {
      snapshotName = masterMember.fullName;
      snapshotNisn = masterMember.nisn;
      snapshotGender = masterMember.gender;
      if (masterMember.photoKey) {
        const sourcePath = teamMemberPhotoPath(masterMember.photoKey);
        if (!sourcePath) throw apiError(400, "Referensi foto Data Anggota tidak valid.");
        const extension = path.extname(masterMember.photoKey).slice(1);
        photoKey = registrationDraftPhotoKey(registration.id, rowId, extension);
        const targetPath = registrationRosterFilePath(photoKey);
        try {
          await fs.access(sourcePath);
          await fs.mkdir(rosterPhotoDirectory, { recursive: true });
          await fs.copyFile(sourcePath, targetPath);
        } catch (error) {
          if (error.code === "ENOENT") throw apiError(400, `Foto ${masterMember.fullName} tidak ditemukan di Data Anggota.`);
          throw error;
        }
      }
    }
    return {
      ...(id ? { id } : {}),
      ...(masterMemberId ? { masterMemberId } : {}),
      draftId: rowId,
      name: snapshotName,
      nisn: snapshotNisn,
      gender: snapshotGender,
      position,
      photoKey
    };
  }));
  let savedRequest;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      savedRequest = await prisma.$transaction(async (tx) => {
        const previous = await tx.registrationReRegistration.findUnique({
          where: { registrationId: registration.id },
          select: { status: true, roster: true }
        });
        if (previous?.status === "PENDING" && previous.roster?.draftOnly !== true) {
          throw apiError(409, "Daftar ulang yang sudah diajukan tidak dapat diubah lewat autosave.");
        }
        const snapshot = registrationRosterWithRejection(draftRoster, previous?.roster);
        const roster = Array.isArray(snapshot)
          ? { members: snapshot, draftOnly: true }
          : { ...snapshot, draftOnly: true };
        return tx.registrationReRegistration.upsert({
          where: { registrationId: registration.id },
          create: {
            registrationId: registration.id,
            status: previous?.status || (registration.status === "REJECTED" ? "REJECTED" : "APPROVED"),
            roster,
            teamLogoKey: registration.teamLogoKey || "",
            supportingDocumentKey: registration.supportingDocumentKey
          },
          update: { roster },
          select: { updatedAt: true, roster: true }
        });
      });
      break;
    } catch (saveError) {
      if (saveError.code !== "P2002" || attempt === 1) throw saveError;
    }
  }
  res.json({
    savedAt: savedRequest.updatedAt,
    members: registrationSnapshotMembers(savedRequest.roster).map((member) => {
      const { photoKey, ...snapshot } = member;
      const draftPhotoKey = isRegistrationDraftPhotoKey(registration.id, photoKey) ? photoKey : "";
      return {
        ...snapshot,
        draftPhotoKey,
        photoUrl: draftPhotoKey
          ? `/api/participant/registrations/${encodeURIComponent(registration.id)}/draft-files/${encodeURIComponent(draftPhotoKey)}`
          : ""
      };
    })
  });
}));

app.post("/api/participant/registrations/:registrationId/roster", requireAuth, parseRegistrationRosterUpload, asyncRoute(async (req, res) => {
  if (req.user.role !== "PARTICIPANT") throw apiError(403, "Akses khusus akun peserta.");
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, userId: req.user.id },
    select: {
      id: true,
      status: true,
      reregisteredAt: true,
      registrationFee: true,
      paymentProofKey: true,
      teamLogoKey: true,
      supportingDocumentKey: true
    }
  });
  if (!registration) throw apiError(404, "Pendaftaran tidak ditemukan.");
  const registrationResubmission = registration.status === "REJECTED";
  if (registration.status !== "APPROVED" && !registrationResubmission) {
    throw apiError(409, "Daftar ulang personil dapat dilakukan setelah pendaftaran disetujui.");
  }

  let members;
  try {
    members = JSON.parse(req.body.members || "null");
  } catch {
    throw apiError(400, "Daftar personil tidak valid.");
  }
  if (!Array.isArray(members) || members.length < 1 || members.length > 30) {
    throw apiError(400, "Daftar personil harus berisi 1 sampai 30 orang.");
  }
  const validGenders = new Set(["LAKI_LAKI", "PEREMPUAN"]);
  const validPositions = new Set(["KOMANDAN", "DANTON", "PASUKAN", "PELATIH", "MANAJER", "OFFICIAL"]);
  if (members.some((member) => !member || typeof member.name !== "string"
    || member.name.trim().length < 2 || member.name.trim().length > 120
    || (member.nisn !== undefined && (typeof member.nisn !== "string" || member.nisn.length > 20 || !/^\d*$/.test(member.nisn)))
    || !validGenders.has(member.gender)
    || !validPositions.has(member.position)
    || (member.id !== undefined && (typeof member.id !== "string" || !member.id.trim()))
    || (member.draftId !== undefined && (typeof member.draftId !== "string" || !member.draftId.trim() || member.draftId.length > 200)))) {
    throw apiError(400, "Nama, NISN, jenis kelamin, atau posisi personil tidak valid.");
  }

  const uploadedFiles = Array.isArray(req.files) ? req.files : [];
  const totalFileBytes = uploadedFiles.reduce((total, file) => total + file.size, 0);
  if (totalFileBytes > 32 * 1024 * 1024) throw apiError(413, "Ukuran seluruh berkas pendaftaran maksimal 32 MB.");
  const filesByField = new Map();
  for (const file of uploadedFiles) {
    if (filesByField.has(file.fieldname)) throw apiError(400, "File yang sama tidak dapat dikirim lebih dari satu kali.");
    filesByField.set(file.fieldname, file);
  }
  const teamLogo = filesByField.get("teamLogo");
  const supportingDocument = filesByField.get("supportingDocument");
  const paymentProof = filesByField.get("paymentProof");
  if (paymentProof && !registrationResubmission) {
    throw apiError(400, "Bukti pembayaran hanya dapat diganti saat mengajukan ulang pendaftaran yang ditolak.");
  }
  if (!registration.teamLogoKey && !teamLogo) throw apiError(400, "Logo atau foto pasukan wajib diunggah.");
  if (registrationResubmission && registration.registrationFee > 0
    && !registration.paymentProofKey && !paymentProof) {
    throw apiError(400, "Unggah bukti pembayaran sebelum mengajukan ulang pendaftaran.");
  }
  if (teamLogo && (teamLogo.size < 1 || teamLogo.size > 3 * 1024 * 1024)) {
    throw apiError(413, "Logo pasukan harus JPEG, PNG, atau WebP dengan ukuran maksimal 3 MB.");
  }
  if (supportingDocument && (supportingDocument.size < 1 || supportingDocument.size > 5 * 1024 * 1024)) {
    throw apiError(413, "Dokumen pendukung maksimal 5 MB.");
  }
  const acceptedFileFields = new Set(["teamLogo", "supportingDocument", ...(registrationResubmission ? ["paymentProof"] : [])]);
  const filesByIndex = new Map();
  for (const file of uploadedFiles) {
    if (file.fieldname === "teamLogo") {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)
        || !validRegistrationFile(file.buffer, file.mimetype)) {
        throw apiError(415, "Logo pasukan harus berupa gambar JPEG, PNG, atau WebP yang valid.");
      }
      continue;
    }
    if (file.fieldname === "supportingDocument") {
      if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.mimetype)
        || !validRegistrationFile(file.buffer, file.mimetype)) {
        throw apiError(415, "Dokumen pendukung harus berupa JPEG, PNG, WebP, atau PDF yang valid.");
      }
      continue;
    }
    if (file.fieldname === "paymentProof") {
      if (file.size < 1 || file.size > 5 * 1024 * 1024 || !validRegistrationFile(file.buffer, file.mimetype)) {
        throw apiError(415, "Bukti pembayaran harus berupa JPEG, PNG, WebP, atau PDF yang valid dengan ukuran maksimal 5 MB.");
      }
      continue;
    }
    const match = /^photo-(\d+)$/.exec(file.fieldname);
    const index = match ? Number(match[1]) : -1;
    if (index < 0 || index >= members.length || filesByIndex.has(index)) {
      throw apiError(400, "Data foto personil tidak sesuai dengan daftar.");
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype) || file.size < 1
      || file.size > 2 * 1024 * 1024 || !validRegistrationFile(file.buffer, file.mimetype)) {
      throw apiError(415, "Isi file foto tidak sesuai dengan formatnya.");
    }
    acceptedFileFields.add(file.fieldname);
    filesByIndex.set(index, file);
  }
  if (uploadedFiles.some((file) => !acceptedFileFields.has(file.fieldname))) {
    throw apiError(400, "Nama field file pendaftaran tidak valid.");
  }

  const existing = await prisma.registrationMember.findMany({
    where: { registrationId: registration.id },
    select: { id: true, name: true, photoKey: true, nisn: true, gender: true, position: true }
  });
  const previousRequest = await prisma.registrationReRegistration.findUnique({
    where: { registrationId: registration.id }
  });
  const revisionError = registrationReRegistrationRevisionError(
    registration.status,
    previousRequest,
    registration.reregisteredAt
  );
  if (revisionError) throw apiError(revisionError.status, revisionError.message);
  const existingById = new Map(existing.map((member) => [member.id, member]));
  const submittedIds = members.flatMap((member) => member.id ? [member.id] : []);
  if (new Set(submittedIds).size !== submittedIds.length || submittedIds.some((id) => !existingById.has(id))) {
    throw apiError(400, "Personil yang akan diperbarui tidak sesuai dengan pendaftaran ini.");
  }

  const storedFiles = [];
  let newPaymentProofKey = registration.paymentProofKey;
  let newPaymentProofPath = null;
  let committed = false;
  try {
    const saveFile = async (file) => {
      const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[file.mimetype];
      const key = `${crypto.randomUUID()}.${extension}`;
      const filePath = registrationRosterFilePath(key);
      await fs.mkdir(rosterPhotoDirectory, { recursive: true });
      await fs.writeFile(filePath, file.buffer, { flag: "wx", mode: 0o600 });
      storedFiles.push({ key, path: filePath });
      return key;
    };
    if (paymentProof) {
      const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[paymentProof.mimetype];
      newPaymentProofKey = `${crypto.randomUUID()}.${extension}`;
      newPaymentProofPath = path.join(privateUploadPath, "registration-proofs", newPaymentProofKey);
      await fs.mkdir(path.dirname(newPaymentProofPath), { recursive: true });
      await fs.writeFile(newPaymentProofPath, paymentProof.buffer, { flag: "wx", mode: 0o600 });
      storedFiles.push({ key: newPaymentProofKey, path: newPaymentProofPath });
    }
    const teamLogoKey = teamLogo ? await saveFile(teamLogo) : registration.teamLogoKey;
    const supportingDocumentKey = supportingDocument ? await saveFile(supportingDocument) : registration.supportingDocumentKey;
    const updates = [];
    for (let index = 0; index < members.length; index += 1) {
      const member = members[index];
      const current = member.id ? existingById.get(member.id) : null;
      const file = filesByIndex.get(index);
      let photoKey = current?.photoKey || "";
      if (file) photoKey = await saveFile(file);
      else if (member.photoKey) {
        if (!isRegistrationDraftPhotoKey(registration.id, member.photoKey)) {
          throw apiError(400, `Foto untuk ${member.name.trim()} tidak sesuai dengan pendaftaran ini.`);
        }
        const stagedPhotoPath = registrationRosterFilePath(member.photoKey);
        try {
          await fs.access(stagedPhotoPath);
        } catch (error) {
          if (error.code === "ENOENT") throw apiError(400, `Foto untuk ${member.name.trim()} perlu diunggah kembali.`);
          throw error;
        }
        photoKey = member.photoKey;
      }
      else if (!current) {
        throw apiError(400, `Foto untuk ${member.name.trim()} wajib diunggah.`);
      }
      updates.push({
        name: member.name.trim(),
        gender: member.gender,
        position: member.position,
        nisn: member.nisn?.trim() || null,
        photoKey
      });
    }

    const roster = updates.map(({ name, gender, position, nisn, photoKey }, index) => ({
      ...(members[index].id ? { id: members[index].id } : {}),
      ...(members[index].draftId ? { draftId: members[index].draftId } : {}),
      name, gender, position, nisn, photoKey
    }));
    const submission = registrationReRegistrationSubmission(
      registration.status,
      previousRequest,
      roster,
      teamLogoKey,
      supportingDocumentKey
    );
    await prisma.$transaction([
      prisma.registrationReRegistration.upsert({
        where: { registrationId: registration.id },
        create: {
          registrationId: registration.id,
          status: submission.status,
          roster: submission.roster,
          teamLogoKey: submission.teamLogoKey,
          supportingDocumentKey: submission.supportingDocumentKey
        },
        update: {
          ...(registrationResubmission ? {} : { status: submission.status, reviewedAt: null }),
          roster: submission.roster,
          teamLogoKey: submission.teamLogoKey,
          supportingDocumentKey: submission.supportingDocumentKey
        }
      }),
      ...(registrationResubmission ? [
        prisma.registrationMember.deleteMany({ where: { registrationId: registration.id } }),
        prisma.registrationMember.createMany({
          data: updates.map((member) => ({ ...member, registrationId: registration.id }))
        }),
        prisma.eventRegistration.update({
          where: { id: registration.id },
          data: {
            status: "PENDING",
            teamLogoKey,
            supportingDocumentKey,
            paymentProofKey: newPaymentProofKey,
            reregisteredAt: null
          }
        })
      ] : [
        prisma.eventRegistration.update({
          where: { id: registration.id },
          data: { reregisteredAt: null }
        })
      ])
    ]);
    committed = true;

    const rosterMembers = await prisma.registrationMember.findMany({
      where: { registrationId: registration.id },
      select: { id: true, name: true, nisn: true, gender: true, position: true, createdAt: true, updatedAt: true },
      orderBy: { createdAt: "asc" }
    });
    res.json({
      message: registrationResubmission
        ? "Pendaftaran yang diperbaiki berhasil diajukan kembali dan menunggu verifikasi Admin/penyelenggara."
        : "Pengajuan daftar ulang berhasil dikirim dan menunggu persetujuan penyelenggara/Admin.",
      reRegistrationStatus: registrationResubmission ? null : "PENDING",
      registrationStatus: registrationResubmission ? "PENDING" : "APPROVED",
      teamLogoKey,
      supportingDocumentKey,
      hasPaymentProof: Boolean(newPaymentProofKey),
      rosterMembers
    });
  } catch (error) {
    if (!committed) {
      await Promise.all(storedFiles.map(({ path: filePath }) => fs.unlink(filePath).catch((cleanupError) => {
        if (cleanupError.code !== "ENOENT") console.error("Could not remove unreferenced registration file:", cleanupError.message);
      })));
    }
    throw error;
  }
}));

app.get("/api/participant/registrations/:registrationId/file/:kind", requireAuth, asyncRoute(async (req, res) => {
  if (req.user.role !== "PARTICIPANT") throw apiError(403, "Akses khusus akun peserta.");
  if (!["logo", "document", "payment-proof"].includes(req.params.kind)) throw apiError(404, "File pendaftaran tidak ditemukan.");
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, userId: req.user.id },
    select: { teamLogoKey: true, supportingDocumentKey: true, paymentProofKey: true }
  });
  const key = req.params.kind === "logo"
    ? registration?.teamLogoKey
    : req.params.kind === "document" ? registration?.supportingDocumentKey : registration?.paymentProofKey;
  if (isInlineDataUri(key)) return sendInlineMedia(res, key);
  const filePath = key && registrationRosterFilePath(key);
  if (!filePath) throw apiError(404, "File pendaftaran tidak ditemukan.");
  let contents;
  try {
    contents = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "File pendaftaran tidak ditemukan.");
    throw error;
  }
  const extension = path.extname(key).slice(1);
  res.set({
    "Content-Type": rosterPhotoMimeTypes[extension],
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(contents);
}));

app.get("/api/participant/registrations/:registrationId/draft-files/:fileKey", requireAuth, asyncRoute(async (req, res) => {
  if (req.user.role !== "PARTICIPANT") throw apiError(403, "Akses khusus akun peserta.");
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, userId: req.user.id },
    select: { id: true }
  });
  if (!registration || !isRegistrationDraftPhotoKey(registration.id, req.params.fileKey)) {
    throw apiError(404, "Foto draf tidak ditemukan.");
  }
  const filePath = registrationRosterFilePath(req.params.fileKey);
  let contents;
  try {
    contents = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "Foto draf tidak ditemukan.");
    throw error;
  }
  res.set({
    "Content-Type": rosterPhotoMimeTypes[path.extname(req.params.fileKey).slice(1)],
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(contents);
}));

app.get("/api/participant/registrations/:registrationId/draft-photo/:rowId", requireAuth, asyncRoute(async (req, res) => {
  if (req.user.role !== "PARTICIPANT") throw apiError(403, "Akses khusus akun peserta.");
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, userId: req.user.id },
    select: { id: true }
  });
  if (!registration) throw apiError(404, "Pendaftaran tidak ditemukan.");
  for (const extension of ["jpg", "png", "webp"]) {
    const assetKey = registrationDraftPhotoKey(registration.id, req.params.rowId, extension);
    try {
      await fs.access(registrationRosterFilePath(assetKey));
      return res.json({ assetKey });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  return res.json({ assetKey: null });
}));

app.get("/api/participant/roster/:memberId/photo", requireAuth, asyncRoute(async (req, res) => {
  if (req.user.role !== "PARTICIPANT") throw apiError(403, "Akses khusus akun peserta.");
  const member = await prisma.registrationMember.findFirst({
    where: { id: req.params.memberId, registration: { userId: req.user.id } },
    select: { photoKey: true }
  });
  const filePath = member && registrationRosterFilePath(member.photoKey);
  if (!filePath || path.extname(filePath) === ".pdf") throw apiError(404, "Foto personil tidak ditemukan.");
  let image;
  try {
    image = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "File foto personil tidak ditemukan.");
    throw error;
  }
  const extension = path.extname(member.photoKey).slice(1);
  res.set({
    "Content-Type": rosterPhotoMimeTypes[extension],
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(image);
}));

const teamMemberPhotoDirectory = path.join(privateUploadPath, "team-member-photos");
const teamMemberPhotoPath = (key) => {
  if (typeof key !== "string" || !/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(key)) return null;
  const resolved = path.resolve(teamMemberPhotoDirectory, key);
  return resolved.startsWith(`${path.resolve(teamMemberPhotoDirectory)}${path.sep}`) ? resolved : null;
};
const teamMemberPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
  fileFilter: (req, file, callback) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype);
    callback(allowed ? null : apiError(415, "Foto anggota harus JPEG, PNG, atau WebP."), allowed);
  }
});

function requireTeamMemberParticipant(req, res, next) {
  try {
    if (req.user.role !== "PARTICIPANT") throw apiError(403, "Akses khusus akun peserta.");
    requireParticipantProfile(req);
    next();
  } catch (error) {
    next(error);
  }
}

app.get("/api/participant/members", requireAuth, requireTeamMemberParticipant, asyncRoute(async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const position = typeof req.query.position === "string" ? req.query.position : "";
  if (position && position !== "ALL" && !teamMemberPositions.has(position)) {
    throw apiError(400, "Filter posisi anggota tidak valid.");
  }
  const members = await prisma.teamMember.findMany({
    where: {
      userId: req.user.id,
      ...(position && position !== "ALL" ? { defaultPosition: position } : {}),
      ...(query ? {
        OR: [
          { fullName: { contains: query, mode: "insensitive" } },
          { nisn: { contains: query } }
        ]
      } : {})
    },
    select: {
      id: true, fullName: true, nisn: true, gender: true, defaultPosition: true, photoKey: true, createdAt: true, updatedAt: true
    },
    orderBy: [{ defaultPosition: "asc" }, { fullName: "asc" }]
  });
  members.sort(compareTeamMembers);
  res.json({
    members: members.map(({ photoKey, ...member }) => ({
      ...member,
      photoUrl: photoKey ? `/api/participant/members/${encodeURIComponent(member.id)}/photo?v=${encodeURIComponent(photoKey)}` : ""
    })),
    count: members.length
  });
}));

app.post("/api/participant/members", requireAuth, requireTeamMemberParticipant, asyncRoute(async (req, res) => {
  const input = parseTeamMemberInput(req.body);
  if (!input) throw apiError(400, "Nama lengkap dan posisi anggota wajib diisi dengan data yang valid.");
  const member = await prisma.teamMember.create({
    data: { ...input, userId: req.user.id },
    select: { id: true, fullName: true, nisn: true, gender: true, defaultPosition: true, photoKey: true, createdAt: true, updatedAt: true }
  });
  res.status(201).json({
    member: {
      ...member,
      photoKey: undefined,
      photoUrl: ""
    }
  });
}));

app.patch("/api/participant/members/:memberId", requireAuth, requireTeamMemberParticipant, asyncRoute(async (req, res) => {
  const input = parseTeamMemberInput(req.body, { partial: true });
  if (!input) throw apiError(400, "Data anggota tidak valid.");
  const updated = await prisma.teamMember.updateMany({
    where: { id: req.params.memberId, userId: req.user.id },
    data: input
  });
  if (updated.count !== 1) throw apiError(404, "Anggota tidak ditemukan.");
  const member = await prisma.teamMember.findFirst({
    where: { id: req.params.memberId, userId: req.user.id },
    select: { id: true, fullName: true, nisn: true, gender: true, defaultPosition: true, photoKey: true, createdAt: true, updatedAt: true }
  });
  res.json({
    member: {
      ...member,
      photoKey: undefined,
      photoUrl: member.photoKey ? `/api/participant/members/${encodeURIComponent(member.id)}/photo?v=${encodeURIComponent(member.photoKey)}` : ""
    }
  });
}));

app.delete("/api/participant/members/:memberId", requireAuth, requireTeamMemberParticipant, asyncRoute(async (req, res) => {
  const member = await prisma.teamMember.findFirst({
    where: { id: req.params.memberId, userId: req.user.id },
    select: { id: true, photoKey: true }
  });
  if (!member) throw apiError(404, "Anggota tidak ditemukan.");
  const deleted = await prisma.teamMember.deleteMany({
    where: { id: member.id, userId: req.user.id }
  });
  if (deleted.count !== 1) throw apiError(404, "Anggota tidak ditemukan.");
  const filePath = teamMemberPhotoPath(member.photoKey);
  if (filePath) {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.error("Could not remove deleted team member photo:", error.message);
        throw error;
      }
    }
  }
  res.json({ message: "Anggota berhasil dihapus." });
}));

app.get("/api/participant/members/:memberId/photo", requireAuth, requireTeamMemberParticipant, asyncRoute(async (req, res) => {
  const member = await prisma.teamMember.findFirst({
    where: { id: req.params.memberId, userId: req.user.id },
    select: { photoKey: true }
  });
  const filePath = member && teamMemberPhotoPath(member.photoKey);
  if (!filePath) throw apiError(404, "Foto anggota tidak ditemukan.");
  let photo;
  try {
    photo = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "Foto anggota tidak ditemukan.");
    throw error;
  }
  const extension = path.extname(member.photoKey).slice(1);
  res.set({
    "Content-Type": rosterPhotoMimeTypes[extension],
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(photo);
}));

app.post("/api/participant/members/:memberId/photo", requireAuth, requireTeamMemberParticipant, (req, res, next) => {
  teamMemberPhotoUpload.single("photo")(req, res, (error) => {
    if (!error) return next();
    if (error.status) return next(error);
    if (error.code === "LIMIT_FILE_SIZE") return next(apiError(413, "Foto anggota melebihi batas 2 MB."));
    return next(apiError(400, "Unggahan foto anggota tidak valid."));
  });
}, asyncRoute(async (req, res) => {
  const file = req.file;
  if (!file || !validRegistrationFile(file.buffer, file.mimetype)) {
    throw apiError(415, "Foto anggota harus JPEG, PNG, atau WebP yang valid.");
  }
  const member = await prisma.teamMember.findFirst({
    where: { id: req.params.memberId, userId: req.user.id },
    select: { id: true, photoKey: true }
  });
  if (!member) throw apiError(404, "Anggota tidak ditemukan.");
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.mimetype];
  const photoKey = `${crypto.randomUUID()}.${extension}`;
  const filePath = teamMemberPhotoPath(photoKey);
  await fs.mkdir(teamMemberPhotoDirectory, { recursive: true });
  await fs.writeFile(filePath, file.buffer, { flag: "wx", mode: 0o600 });
  try {
    const updated = await prisma.teamMember.updateMany({
      where: { id: member.id, userId: req.user.id },
      data: { photoKey }
    });
    if (updated.count !== 1) throw apiError(404, "Anggota tidak ditemukan.");
  } catch (error) {
    await fs.unlink(filePath).catch((cleanupError) => {
      if (cleanupError.code !== "ENOENT") console.error("Could not remove unreferenced team member photo:", cleanupError.message);
    });
    throw error;
  }
  const previousPath = teamMemberPhotoPath(member.photoKey);
  if (previousPath) {
    await fs.unlink(previousPath).catch((error) => {
      if (error.code !== "ENOENT") console.error("Could not remove replaced team member photo:", error.message);
    });
  }
  res.json({ photoUrl: `/api/participant/members/${encodeURIComponent(member.id)}/photo?v=${encodeURIComponent(photoKey)}` });
}));

app.delete("/api/participant/members/:memberId/photo", requireAuth, requireTeamMemberParticipant, asyncRoute(async (req, res) => {
  const member = await prisma.teamMember.findFirst({
    where: { id: req.params.memberId, userId: req.user.id },
    select: { id: true, photoKey: true }
  });
  if (!member) throw apiError(404, "Anggota tidak ditemukan.");
  if (member.photoKey) {
    await prisma.teamMember.updateMany({
      where: { id: member.id, userId: req.user.id },
      data: { photoKey: null }
    });
    const filePath = teamMemberPhotoPath(member.photoKey);
    if (filePath) {
      try {
        await fs.unlink(filePath);
      } catch (error) {
        if (error.code !== "ENOENT") {
          console.error("Could not remove team member photo:", error.message);
          throw error;
        }
      }
    }
  }
  res.json({ message: "Foto anggota berhasil dihapus." });
}));

app.get("/api/registrations/:id/payment-proof", requireAuth, asyncRoute(async (req, res) => {
  const registration = await prisma.eventRegistration.findUnique({
    where: { id: req.params.id },
    select: { userId: true, eventId: true, paymentProofKey: true, event: { select: { organizerId: true } } }
  });
  if (!registration?.paymentProofKey) throw apiError(404, "Bukti pembayaran tidak ditemukan.");
  const canReview = isStaffRole(req.user.role)
    || (isOrganizerRole(req.user.role) && registration.event.organizerId === req.user.id)
    || (req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, registration.eventId, ["registrations"]));
  if (!canReview) throw apiError(403, "Anda tidak memiliki akses untuk melihat bukti pembayaran ini.");
  if (isInlineDataUri(registration.paymentProofKey)) {
    return sendInlineMedia(res, registration.paymentProofKey);
  }
  const filename = path.basename(registration.paymentProofKey);
  if (filename !== registration.paymentProofKey || !/^[a-f0-9-]+\.(jpg|png|webp|pdf)$/i.test(filename)) {
    throw apiError(404, "Bukti pembayaran tidak ditemukan.");
  }
  const mimeType = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" }[path.extname(filename).slice(1).toLowerCase()];
  res.type(mimeType);
  res.setHeader("Content-Disposition", `inline; filename="bukti-${filename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(path.join(privateUploadPath, "registration-proofs", filename), (error) => {
    if (error && !res.headersSent) res.status(error.code === "ENOENT" ? 404 : 500).json({ error: error.code === "ENOENT" ? "Bukti pembayaran tidak ditemukan." : "Bukti pembayaran tidak dapat dibuka." });
  });
}));

const defaultCatalogEntries = [
  {
    slug: "rekapitulasi-nilai-lkbb",
    category: "Layanan Platform",
    title: "Rekapitulasi Nilai LKBB",
    description: "Input nilai juri real-time, rekap otomatis, dan live leaderboard untuk lomba baris-berbaris.",
    features: ["Input nilai juri real-time", "Live leaderboard per tingkatan", "Kunci & fase penilaian", "Konfigurasi kriteria, bobot, dan penalti"],
    priceText: "Gratis",
    priceNote: "untuk penyelenggara, tanpa biaya per event",
    icon: "clipboard-list",
    accent: "blue",
    sortOrder: 10
  },
  {
    slug: "e-voting-pasukan",
    category: "Layanan Platform",
    title: "E-Voting Pasukan",
    description: "Voting digital untuk pasukan favorit dengan pembayaran QRIS dan penghitungan suara otomatis.",
    features: ["Pembayaran QRIS", "Voting per pasukan dengan batas waktu", "Rekap suara real-time", "Notifikasi konfirmasi via WhatsApp"],
    priceText: "Mulai Rp1.000",
    priceNote: "per suara; tarif ditentukan penyelenggara per event",
    icon: "vote",
    accent: "gold",
    sortOrder: 20
  },
  {
    slug: "e-ticketing-penonton",
    category: "Layanan Platform",
    title: "E-Tiketing Penonton",
    description: "Penjualan tiket penonton online dengan QR code masuk dan pencatatan transaksi.",
    features: ["Checkout publik", "QR code tiket untuk check-in", "Kategori tiket dan kuota", "Riwayat transaksi per event"],
    priceText: "Mulai Rp10.000",
    priceNote: "per tiket; kategori dan harga diatur penyelenggara",
    icon: "ticket-check",
    accent: "cyan",
    sortOrder: 30
  },
  {
    slug: "starter",
    category: "Paket Event",
    title: "Starter",
    description: "Untuk komunitas dan event mandiri.",
    features: ["Rekapitulasi Nilai LKBB", "1 event aktif", "Live leaderboard", "E-Voting dan E-Tiketing opsional"],
    priceText: "Gratis",
    priceNote: "biaya platform mengikuti transaksi",
    icon: "sparkles",
    accent: "blue",
    sortOrder: 40
  },
  {
    slug: "event-pro",
    category: "Paket Event",
    title: "Event Pro",
    description: "Paket untuk penyelenggara rutin.",
    features: ["Semua fitur Starter", "Event tanpa batas", "E-Voting dan E-Tiketing", "Notifikasi WhatsApp", "Dukungan prioritas hari-H"],
    priceText: "Biaya platform",
    priceNote: "dari transaksi event",
    icon: "sparkles",
    accent: "gold",
    badge: "Paling populer",
    sortOrder: 50
  },
  {
    slug: "enterprise",
    category: "Paket Event",
    title: "Enterprise",
    description: "Paket untuk kejuaraan berskala besar.",
    features: ["Semua fitur Event Pro", "Pendampingan setup dan pelatihan panitia", "Konfigurasi kriteria khusus", "Dukungan SLA"],
    priceText: "Hubungi Kami",
    priceNote: "penawaran khusus",
    icon: "sparkles",
    accent: "cyan",
    sortOrder: 60
  }
].map((entry) => ({ ...entry, isActive: true }));

async function ensureDefaultCatalogEntries() {
  const state = await prisma.catalogSeedState.upsert({
    where: { id: "default" },
    create: { id: "default" },
    update: {}
  });
  if (state.seeded) return;
  await prisma.$transaction(async (tx) => {
    const current = await tx.catalogSeedState.findUnique({ where: { id: "default" } });
    if (current?.seeded) return;
    await tx.catalogEntry.createMany({ data: defaultCatalogEntries, skipDuplicates: true });
    await tx.catalogSeedState.update({ where: { id: "default" }, data: { seeded: true } });
  });
}

app.get("/api/catalog", publicLimiter, asyncRoute(async (req, res) => {
  await ensureDefaultCatalogEntries();
  const entries = await prisma.catalogEntry.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
  });
  res.json({ entries });
}));

app.get("/api/merch", publicLimiter, asyncRoute(async (req, res) => {
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, description: true, imageUrl: true, price: true, stock: true, variants: { select: { id: true, size: true, stock: true }, orderBy: { size: "asc" } } }
  });
  res.json({ products });
}));

app.get("/api/merch/orders/mine", requireAuth, asyncRoute(async (req, res) => {
  const orders = await prisma.merchOrder.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { product: { select: { name: true, imageUrl: true, price: true } }, variant: { select: { size: true } }, payment: { select: { id: true, status: true } } }
  });
  res.json({ orders });
}));

app.post("/api/merch/orders", requireAuth, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    productId: z.string().min(1),
    variantId: z.string().min(1).optional(),
    quantity: z.number().int().min(1).max(10)
  }), req.body);
  const product = await prisma.product.findFirst({ where: { id: input.productId, active: true } });
  if (!product) throw apiError(404, "Produk tidak tersedia.");
  let variant = null;
  if (input.variantId) {
    variant = await prisma.productVariant.findFirst({ where: { id: input.variantId, productId: product.id } });
    if (!variant) throw apiError(400, "Varian produk tidak tersedia.");
  } else if (await prisma.productVariant.count({ where: { productId: product.id } })) {
    throw apiError(400, "Pilih ukuran produk sebelum mengajukan PO.");
  }
  const availableStock = variant ? variant.stock : product.stock;
  if (availableStock < input.quantity) throw apiError(409, "Stok produk tidak mencukupi.");
  const order = await prisma.merchOrder.create({
    data: {
      userId: req.user.id,
      productId: product.id,
      variantId: variant?.id,
      quantity: input.quantity
    },
    include: { product: { select: { name: true, imageUrl: true, price: true } }, variant: { select: { size: true } } }
  });
  res.status(201).json({ order });
}));

async function createTicketRecords(tx, payment, quantity = payment.quantity) {
  if (!payment.eventId || !payment.scheduleId || !payment.buyerName) {
    throw apiError(500, "Detail pembeli atau jadwal tiket tidak lengkap untuk menerbitkan e-tiket.");
  }
  const eventSchedule = await tx.eventSchedule.findUnique({
    where: { id: payment.scheduleId },
    select: { startsAt: true }
  });
  if (!eventSchedule) throw apiError(500, "Jadwal tiket tidak ditemukan saat menerbitkan e-tiket.");
  const { generateUniqueTicketCode } = await import("../src/utils/ticketCode.js");
  const reservedCodes = new Set();
  let ticketsRemaining = quantity;
  const qrBaseUrl = process.env.PUBLIC_APP_URL || appUrl;
  for (let attempt = 0; ticketsRemaining > 0 && attempt < 5; attempt += 1) {
    const tickets = [];
    for (let index = 0; index < ticketsRemaining; index += 1) {
      const ticketCode = await generateUniqueTicketCode(tx, { reservedCodes });
      tickets.push({
        code: ticketCode,
        ticketCode,
        qrCodeUrl: new URL(`/api/tickets/${encodeURIComponent(ticketCode)}/qr`, qrBaseUrl).toString(),
        paymentId: payment.id,
        eventId: payment.eventId,
        scheduleId: payment.scheduleId,
        ticketCategory: payment.ticketCategory || null,
        ticketCategoryId: payment.ticketCategoryId || null,
        qrToken: crypto.randomUUID(),
        validDate: eventSchedule.startsAt,
        isUsed: false,
        buyerName: payment.buyerName,
        buyerPhone: payment.buyerPhone || null
      });
    }
    const created = await tx.ticket.createMany({ data: tickets, skipDuplicates: true });
    ticketsRemaining -= created.count;
  }
  if (ticketsRemaining > 0) throw apiError(503, "Kode tiket unik tidak tersedia saat ini. Silakan coba proses pembayaran kembali.");
}

async function createPayment(req, res, type) {
  const input = parse(z.object({
    quantity: z.number().int().min(1).max(type === "VOTE" ? 1000 : 10).default(1),
    eventId: z.string().optional(),
    scheduleId: z.string().optional(),
    registrationId: z.string().optional(),
    tierId: z.string().optional(),
    productId: z.string().optional(),
    variantId: z.string().optional(),
    ticketCategoryId: z.string().max(80).optional(),
    merchOrderId: z.string().optional(),
    buyerName: z.string().trim().min(2).max(120).optional(),
    buyerPhone: z.string().trim().min(8).max(30).optional(),
    buyerEmail: z.string().trim().email().max(254).optional().or(z.literal("")),
    supportMessage: z.string().trim().max(280).optional()
  }), req.body);
  let event = null;
  let schedule = null;
  let product = null;
  let variant = null;
  let merchOrder = null;
  let ticketCategory = null;
  let ticketCategoryRecordId = null;
  let ticketParticipantName = "";
  let unitPrice = 0;
  let buyerName = input.buyerName || req.user?.name || "";
  let buyerPhone = normalizeIndonesianCheckoutPhone(input.buyerPhone || req.user?.phone || "");
  const buyerEmail = input.buyerEmail || req.user?.email || "";
  if (type === "TICKET" || type === "VOTE") {
    if (!buyerName) throw apiError(400, "Nama pembeli wajib diisi.");
    if (input.buyerPhone && !buyerPhone) throw apiError(400, "Nomor WhatsApp Indonesia tidak valid.");
    if (!input.eventId) throw apiError(400, "Event wajib dipilih.");
    event = await prisma.event.findUnique({
      where: { id: input.eventId },
      include: {
        scoringFormat: { select: { configuration: true } },
        votingTiers: { select: { tierId: true, votingClosedAt: true } },
        ticketCategories: { orderBy: [{ price: "asc" }, { name: "asc" }] }
      }
    });
    if (!event || !["APPROVED", "COMPLETED"].includes(event.status)) throw apiError(404, "Event tidak ditemukan atau belum tersedia.");
    if (isEventCompleted(event)) throw apiError(409, "Event sudah ditandai terlaksana sehingga tidak lagi menerima transaksi.");
    if (event.status !== "APPROVED") throw apiError(409, "Event tidak lagi menerima transaksi.");
    if (type === "VOTE" && event.votingConfiguration?.enabled === false) {
      throw apiError(409, "E-Voting event ini sedang dinonaktifkan oleh penyelenggara.");
    }
    if (type === "VOTE" && getVotingPaymentMode(event) === "QRIS_MANUAL") {
      throw apiError(409, "Event ini menggunakan QRIS Manual. Kirim bukti pembayaran melalui formulir E-Voting.");
    }
    if (type === "TICKET" && event.ticketConfiguration?.[0]?.ticketingEnabled === false) {
      throw apiError(409, "E-Tiketing event ini sedang dinonaktifkan oleh penyelenggara.");
    }
    if (type === "TICKET" && getTicketingPaymentMode(event) === "QRIS_MANUAL") {
      throw apiError(409, "Event ini menggunakan QRIS Manual. Kirim bukti pembayaran melalui formulir E-Tiketing.");
    }
    if (type === "TICKET") {
      if (!input.registrationId || !input.tierId) throw apiError(400, "Peserta dan tingkatan yang akan ditonton wajib dipilih.");
      if (!input.scheduleId) throw apiError(400, "Tanggal pelaksanaan tiket wajib dipilih.");
      const registration = await prisma.eventRegistration.findFirst({
        where: { id: input.registrationId, eventId: event.id, status: "APPROVED" },
        select: { id: true, scoringTierId: true, grandFinalTierId: true, participantName: true, teamName: true }
      });
      if (!registration) throw apiError(404, "Peserta tidak ditemukan atau belum tersedia untuk tiket.");
      const tiers = getRegistrationTiers(event.scoringConfiguration || event.scoringFormat?.configuration || {});
      const selectedTier = tiers.find((tier) => tier.id === input.tierId);
      if (!selectedTier) throw apiError(400, "Tingkatan tidak tersedia untuk event ini.");
      const regularTier = tiers.find((tier) => tier.system !== "GRAND_FINAL") || tiers[0];
      const assignedTierId = selectedTier.system === "GRAND_FINAL"
        ? registration.grandFinalTierId
        : registration.scoringTierId || regularTier?.id;
      if (assignedTierId !== selectedTier.id) throw apiError(400, "Peserta tidak terdaftar pada tingkatan yang dipilih.");
      ticketParticipantName = registration.teamName || registration.participantName;
      schedule = await prisma.eventSchedule.findFirst({ where: { id: input.scheduleId, eventId: event.id, active: true } });
      if (!schedule) throw apiError(400, "Tanggal tiket tidak tersedia untuk event ini.");
      const categories = getEventTicketCategories(event);
      ticketCategory = categories.find((category) => category.id === (input.ticketCategoryId || categories[0].id));
      if (!ticketCategory || ticketCategory.active === false) throw apiError(400, "Kategori tiket tidak tersedia untuk penjualan.");
      unitPrice = ticketCategory.price;
    }
    if (type === "VOTE") {
      if (!input.registrationId || !input.tierId) throw apiError(400, "Peserta dan tingkatan yang akan divoting wajib dipilih.");
      const registration = await prisma.eventRegistration.findFirst({
        where: { id: input.registrationId, eventId: event.id, status: "APPROVED" },
        select: { id: true, scoringTierId: true, grandFinalTierId: true, userId: true }
      });
      if (!registration) throw apiError(404, "Peserta tidak ditemukan atau belum tersedia untuk voting.");
      const tiers = getRegistrationTiers(event.scoringConfiguration || event.scoringFormat?.configuration || {});
      const selectedTier = tiers.find((tier) => tier.id === input.tierId);
      if (!selectedTier) throw apiError(400, "Tingkatan tidak tersedia untuk event ini.");
      const regularTier = tiers.find((tier) => tier.system !== "GRAND_FINAL") || tiers[0];
      const assignedTierId = selectedTier.system === "GRAND_FINAL"
        ? registration.grandFinalTierId
        : registration.scoringTierId || regularTier?.id;
      if (assignedTierId !== selectedTier.id) throw apiError(400, "Peserta tidak terdaftar pada tingkatan yang dipilih.");
      if (isTierVotingClosed(event, selectedTier)) throw tierVotingClosedError(event, selectedTier);
      const tierNominations = event.votingConfiguration?.registrationIdsByTier?.[input.tierId];
      const nominations = Array.isArray(tierNominations) ? tierNominations : event.votingConfiguration?.registrationIds;
      if (Array.isArray(nominations) && !nominations.includes(registration.id)) throw apiError(400, "Pasukan ini belum menjadi nominasi e-voting.");
      if (registration.userId && registration.userId === req.user?.id) throw apiError(400, "Anda tidak dapat membeli vote untuk akun peserta sendiri.");
      unitPrice = event.votePrice;
    }
  } else {
    if (input.merchOrderId) {
      merchOrder = await prisma.merchOrder.findFirst({
        where: { id: input.merchOrderId, userId: req.user.id, status: "APPROVED" },
        include: { product: true, variant: true }
      });
      if (!merchOrder) throw apiError(404, "PO tidak ditemukan atau belum disetujui.");
      if (input.quantity !== merchOrder.quantity) throw apiError(400, "Jumlah pembayaran harus sama dengan jumlah PO yang disetujui.");
      product = merchOrder.product;
      variant = merchOrder.variant;
      if (!product.active) throw apiError(409, "Produk sudah tidak tersedia.");
    } else {
      if (!input.productId) throw apiError(400, "Produk wajib dipilih.");
      product = await prisma.product.findFirst({ where: { id: input.productId, active: true } });
    }
    if (!product) throw apiError(404, "Produk tidak ditemukan.");
    if (merchOrder && input.variantId && input.variantId !== merchOrder.variantId) throw apiError(400, "Varian produk tidak sesuai dengan PO.");
    if (!merchOrder && input.variantId) {
      variant = await prisma.productVariant.findFirst({ where: { id: input.variantId, productId: product.id } });
      if (!variant) throw apiError(400, "Ukuran produk tidak tersedia.");
    } else if (!merchOrder && await prisma.productVariant.count({ where: { productId: product.id } })) {
      throw apiError(400, "Pilih ukuran produk sebelum melanjutkan.");
    }
    unitPrice = product.price;
  }
  if (unitPrice < 1) throw apiError(400, "Harga belum tersedia untuk transaksi ini.");
  await requireMidtrans();
  const amount = unitPrice * input.quantity;
  if (!Number.isSafeInteger(amount)) throw apiError(400, "Total pembayaran transaksi melebihi batas yang dapat diproses.");
  const orderId = `rb_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
  let payment;
  try {
    payment = await prisma.$transaction(async (tx) => {
      if (type === "TICKET" || type === "VOTE") {
        const currentEvent = await tx.event.findUnique({
          where: { id: event.id },
          select: {
            status: true,
            isCompleted: true,
            ticketPrice: true,
            votePrice: true,
            ticketConfiguration: true,
            votingConfiguration: true,
            votingClosedAt: true,
            votingTiers: { select: { tierId: true, votingClosedAt: true } },
            ticketCategories: { orderBy: [{ price: "asc" }, { name: "asc" }] },
            scoringConfiguration: true,
            scoringFormat: { select: { configuration: true } }
          }
        });
        if (!currentEvent) throw apiError(409, "Event tidak lagi menerima transaksi.");
        if (isEventCompleted(currentEvent)) throw apiError(409, "Event sudah ditandai terlaksana sehingga tidak lagi menerima transaksi.");
        if (currentEvent.status !== "APPROVED") throw apiError(409, "Event tidak lagi menerima transaksi.");
        if (type === "VOTE" && currentEvent.votingConfiguration?.enabled === false) {
          throw apiError(409, "E-Voting event ini sedang dinonaktifkan oleh penyelenggara.");
        }
        if (type === "VOTE" && getVotingPaymentMode(currentEvent) === "QRIS_MANUAL") {
          throw apiError(409, "Event ini menggunakan QRIS Manual. Kirim bukti pembayaran melalui formulir E-Voting.");
        }
        if (type === "TICKET" && currentEvent.ticketConfiguration?.[0]?.ticketingEnabled === false) {
          throw apiError(409, "E-Tiketing event ini sedang dinonaktifkan oleh penyelenggara.");
        }
        if (type === "TICKET" && getTicketingPaymentMode(currentEvent) === "QRIS_MANUAL") {
          throw apiError(409, "Event ini menggunakan QRIS Manual. Kirim bukti pembayaran melalui formulir E-Tiketing.");
        }
        if (input.registrationId) {
          const currentRegistration = await tx.eventRegistration.findFirst({
            where: { id: input.registrationId, eventId: event.id, status: "APPROVED" },
            select: { id: true, scoringTierId: true, grandFinalTierId: true }
          });
          const currentTiers = getRegistrationTiers(currentEvent.scoringConfiguration || currentEvent.scoringFormat?.configuration || {});
          const currentTier = currentTiers.find((tier) => tier.id === input.tierId);
          if (type === "VOTE" && !currentTier) throw apiError(409, "Tingkatan voting sudah tidak tersedia.");
          if (type === "VOTE" && isTierVotingClosed(currentEvent, currentTier)) {
            throw tierVotingClosedError(currentEvent, currentTier);
          }
          const regularTier = currentTiers.find((tier) => tier.system !== "GRAND_FINAL") || currentTiers[0];
          const assignedTierId = currentTier?.system === "GRAND_FINAL"
            ? currentRegistration?.grandFinalTierId
            : currentRegistration?.scoringTierId || regularTier?.id;
          if (!currentRegistration || assignedTierId !== input.tierId) {
            throw apiError(409, "Peserta tidak lagi terdaftar pada tingkatan yang dipilih.");
          }
        }
        if (type === "TICKET") {
          const configuredCategories = getEventTicketCategories(currentEvent);
          const currentCategory = configuredCategories.find((category) => category.id === ticketCategory.id);
          if (!currentCategory || currentCategory.active === false || currentCategory.price !== unitPrice) {
            throw apiError(409, "Konfigurasi kategori tiket berubah. Muat ulang event sebelum memesan.");
          }
          ticketCategory = currentCategory;
          const categoryRecord = await tx.ticketCategory.upsert({
            where: { eventId_categoryKey: { eventId: event.id, categoryKey: currentCategory.id } },
            create: {
              eventId: event.id,
              categoryKey: currentCategory.id,
              name: currentCategory.name,
              price: currentCategory.price,
              quota: currentCategory.quota || 0,
              active: currentCategory.active !== false
            },
            update: {
              name: currentCategory.name,
              price: currentCategory.price,
              quota: currentCategory.quota || 0,
              active: currentCategory.active !== false
            },
            select: { id: true }
          });
          ticketCategoryRecordId = categoryRecord.id;
        } else {
          const currentTierNominations = currentEvent.votingConfiguration?.registrationIdsByTier?.[input.tierId];
          const currentNominations = Array.isArray(currentTierNominations)
            ? currentTierNominations
            : currentEvent.votingConfiguration?.registrationIds;
          if ((Array.isArray(currentNominations) && !currentNominations.includes(input.registrationId))
            || currentEvent.votePrice !== unitPrice) {
            throw apiError(409, "Konfigurasi voting berubah. Muat ulang event sebelum memesan.");
          }
        }
      }
      if (type === "TICKET" && ticketCategory?.quota > 0) {
        const reservations = await tx.payment.aggregate({
          where: {
            eventId: event.id,
            type: "TICKET",
            ticketCategory: ticketCategory.id,
            status: { in: ["PENDING", "PAID", "SETTLED"] }
          },
          _sum: { quantity: true }
        });
        if ((reservations._sum.quantity || 0) + input.quantity > ticketCategory.quota) {
          throw apiError(409, `Kuota tiket ${ticketCategory.name} tidak mencukupi.`);
        }
      }
      if (product) {
        let stock;
        if (variant) {
          stock = await tx.productVariant.updateMany({ where: { id: variant.id, stock: { gte: input.quantity } }, data: { stock: { decrement: input.quantity } } });
          if (stock.count === 1) {
            const aggregateStock = await tx.product.updateMany({ where: { id: product.id, active: true, stock: { gte: input.quantity } }, data: { stock: { decrement: input.quantity } } });
            if (aggregateStock.count !== 1) throw apiError(409, "Stok agregat produk tidak konsisten. Periksa inventaris produk.");
          }
        } else {
          stock = await tx.product.updateMany({ where: { id: product.id, active: true, stock: { gte: input.quantity } }, data: { stock: { decrement: input.quantity } } });
        }
        if (stock.count !== 1) throw apiError(409, "Stok produk tidak mencukupi.");
      }
      if (merchOrder) {
        const reserved = await tx.merchOrder.updateMany({
          where: { id: merchOrder.id, status: "APPROVED" },
          data: { status: "PAYMENT_PENDING" }
        });
        if (reserved.count !== 1) throw apiError(409, "PO sudah diproses atau tidak lagi dapat dibayar.");
      }
      return tx.payment.create({
        data: {
          orderId,
          userId: req.user?.id,
          type,
          amount,
          quantity: input.quantity,
          eventId: event?.id,
          registrationId: type === "TICKET" || type === "VOTE" ? input.registrationId : undefined,
          ticketCategory: type === "TICKET" ? ticketCategory.id : undefined,
          ticketCategoryId: type === "TICKET" ? ticketCategoryRecordId : undefined,
          productId: product?.id,
          variantId: variant?.id,
          merchOrderId: merchOrder?.id,
          scheduleId: schedule?.id,
          buyerName: type === "TICKET" || type === "VOTE" ? buyerName : undefined,
          buyerPhone: type === "TICKET" || type === "VOTE" ? buyerPhone || undefined : undefined,
          buyerEmail: type === "TICKET" || type === "VOTE" ? buyerEmail || undefined : undefined,
          supportMessage: type === "TICKET" || type === "VOTE" ? input.supportMessage || undefined : undefined,
          unitPrice,
          itemName: type === "MERCH" ? `${product.name}${variant ? ` (${variant.size})` : ""}` : `${type === "VOTE" ? "Vote" : `Tiket ${ticketCategory?.name || ""}`} ${event?.name || ""}${type === "TICKET" && ticketParticipantName ? ` · Tonton ${ticketParticipantName}` : ""}`.trim().slice(0, 120)
        }
      });
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error.code === "P2034") throw apiError(409, "Konfigurasi atau ketersediaan berubah karena transaksi lain. Silakan muat ulang dan coba kembali.");
    throw error;
  }
  try {
    const transaction = await midtrans.createTransaction({
      transaction_details: { order_id: orderId, gross_amount: amount },
      callbacks: { finish: new URL(`/?paymentId=${encodeURIComponent(payment.id)}`, appUrl).toString() },
      customer_details: {
        first_name: buyerName || req.user?.name || "Pembeli",
        ...(buyerEmail ? { email: buyerEmail } : {}),
        ...(buyerPhone ? { phone: buyerPhone } : {})
      },
      item_details: [{
        id: type === "MERCH" ? (variant?.id || product.id) : (event?.id || type.toLowerCase()),
        price: unitPrice,
        quantity: input.quantity,
        name: type === "MERCH" ? `${product.name}${variant ? ` ${variant.size}` : ""}`.slice(0, 50) : `${type === "VOTE" ? "Vote" : `Tiket ${schedule?.startsAt.toLocaleDateString("id-ID")}`} ${event.name}`.slice(0, 50)
      }],
      enabled_payments: ["qris"]
    });
    res.status(201).json({
      paymentId: payment.id,
      orderId,
      token: transaction.token,
      redirectUrl: transaction.redirect_url,
      clientKey: process.env.MIDTRANS_CLIENT_KEY,
      isProduction: process.env.MIDTRANS_IS_PRODUCTION === "true"
    });
  } catch (error) {
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
      if (variant) {
        await tx.productVariant.update({ where: { id: variant.id }, data: { stock: { increment: input.quantity } } });
        await tx.product.update({ where: { id: product.id }, data: { stock: { increment: input.quantity } } });
      }
      else if (product) await tx.product.update({ where: { id: product.id }, data: { stock: { increment: input.quantity } } });
      if (merchOrder) await tx.merchOrder.update({ where: { id: merchOrder.id }, data: { status: "APPROVED" } });
    });
    console.error("Midtrans transaction creation failed:", error.message);
    throw apiError(502, "Transaksi QRIS tidak dapat dibuat. Silakan coba kembali.");
  }
}

app.post("/api/payments/ticket", publicCheckoutLimiter, asyncRoute((req, res) => createPayment(req, res, "TICKET")));
app.post("/api/payments/vote", publicVotingLimiter, publicCheckoutLimiter, asyncRoute((req, res) => createPayment(req, res, "VOTE")));
app.post("/api/payments/merch", requireAuth, asyncRoute((req, res) => createPayment(req, res, "MERCH")));

const manualPaymentStagingPath = path.join(privateUploadPath, "manual-payment-staging");
const manualVoteProofUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      fs.mkdir(manualPaymentStagingPath, { recursive: true })
        .then(() => callback(null, manualPaymentStagingPath), callback);
    },
    filename: (req, file, callback) => callback(null, crypto.randomUUID())
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 10, parts: 11 },
  fileFilter: (req, file, callback) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype);
    callback(allowed ? null : apiError(415, "Bukti pembayaran harus berupa JPG, PNG, atau WebP maksimal 5 MB."), allowed);
  }
});

function parseManualVoteProof(req, res, next) {
  if (Number(req.headers["content-length"] || 0) > 6 * 1024 * 1024) {
    return next(apiError(413, "Ukuran permintaan bukti pembayaran maksimal 6 MB."));
  }
  manualVoteProofUpload.single("proof")(req, res, (error) => {
    if (!error) {
      if (req.file?.path) {
        let cleaned = false;
        const cleanupStagingFile = () => {
          if (cleaned) return;
          cleaned = true;
          void fs.rm(req.file.path, { force: true }).catch((cleanupError) => {
            console.error("Could not remove a staged manual payment proof:", cleanupError.message);
          });
        };
        res.once("finish", cleanupStagingFile);
        res.once("close", cleanupStagingFile);
      }
      return next();
    }
    if (error.status) return next(error);
    if (error.code === "LIMIT_FILE_SIZE") return next(apiError(413, "Bukti pembayaran maksimal 5 MB."));
    return next(apiError(400, "Formulir bukti pembayaran tidak valid."));
  });
}

async function validManualPaymentProof(file) {
  const handle = await fs.open(file.path, "r");
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    return file.size > 0 && validRegistrationFile(header.subarray(0, bytesRead), file.mimetype);
  } finally {
    await handle.close();
  }
}

app.post("/api/payments/vote/manual", manualPaymentSubmissionLimiter, parseManualVoteProof, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    eventId: z.string().trim().min(1),
    registrationId: z.string().trim().min(1),
    tierId: z.string().trim().min(1),
    quantity: z.coerce.number().int().min(1).max(1000),
    buyerName: z.string().trim().min(2).max(120),
    buyerPhone: z.string().trim().min(8).max(30),
    supportMessage: z.string().trim().max(280).optional().default("")
  }), req.body);
  const proof = req.file;
  if (!proof) throw apiError(400, "Unggah bukti transaksi terlebih dahulu.");
  if (!await validManualPaymentProof(proof)) {
    throw apiError(415, "Bukti transaksi tidak valid atau format gambar tidak sesuai.");
  }
  const buyerPhone = normalizeIndonesianCheckoutPhone(input.buyerPhone);
  if (!buyerPhone) throw apiError(400, "Nomor WhatsApp Indonesia tidak valid.");

  const event = await prisma.event.findUnique({
    where: { id: input.eventId },
    include: {
      scoringFormat: { select: { configuration: true } },
      votingTiers: { select: { tierId: true, votingClosedAt: true } }
    }
  });
  if (!event || event.status !== "APPROVED" || isEventCompleted(event)) {
    throw apiError(404, "Event tidak tersedia untuk transaksi.");
  }
  if (getVotingPaymentMode(event) !== "QRIS_MANUAL") {
    throw apiError(409, "Event ini tidak sedang menggunakan QRIS Manual.");
  }
  if (event.votingConfiguration?.enabled === false) throw apiError(409, "E-Voting event ini sedang dinonaktifkan.");
  const tiers = getRegistrationTiers(event.scoringConfiguration || event.scoringFormat?.configuration || {});
  const tier = tiers.find((candidate) => candidate.id === input.tierId);
  if (!tier) throw apiError(400, "Tingkatan voting tidak tersedia.");
  if (isTierVotingClosed(event, tier)) throw tierVotingClosedError(event, tier);
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: input.registrationId, eventId: event.id, status: "APPROVED" },
    select: {
      id: true,
      scoringTierId: true,
      grandFinalTierId: true,
      userId: true,
      teamName: true,
      participantName: true,
      user: { select: { institution: true } }
    }
  });
  if (!registration) throw apiError(404, "Tim tidak tersedia untuk voting.");
  const regularTier = tiers.find((candidate) => candidate.system !== "GRAND_FINAL") || tiers[0];
  const assignedTierId = tier.system === "GRAND_FINAL"
    ? registration.grandFinalTierId
    : registration.scoringTierId || regularTier?.id;
  if (assignedTierId !== tier.id) throw apiError(400, "Tim tidak terdaftar pada tingkatan yang dipilih.");
  const nominations = event.votingConfiguration?.registrationIdsByTier?.[tier.id]
    ?? event.votingConfiguration?.registrationIds;
  if (Array.isArray(nominations) && !nominations.includes(registration.id)) {
    throw apiError(400, "Tim ini belum menjadi nominasi E-Voting.");
  }
  if (registration.userId && registration.userId === req.user?.id) {
    throw apiError(400, "Akun peserta tidak dapat membeli vote untuk timnya sendiri.");
  }
  const unitPrice = Number(event.votePrice);
  if (!Number.isSafeInteger(unitPrice) || unitPrice < 1) throw apiError(400, "Harga per vote belum tersedia.");
  if (!Number.isSafeInteger(unitPrice * input.quantity)) throw apiError(400, "Total pembayaran vote melebihi batas yang dapat diproses.");

  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[proof.mimetype];
  const proofKey = `${crypto.randomUUID()}.${extension}`;
  const proofDirectory = path.join(privateUploadPath, "manual-vote-proofs");
  const proofPath = path.join(proofDirectory, proofKey);
  await fs.mkdir(proofDirectory, { recursive: true });
  try {
    await fs.rename(proof.path, proofPath);
    const payment = await prisma.payment.create({
      data: {
        orderId: `qris_manual_${crypto.randomUUID()}`,
        type: "VOTE",
        status: "PENDING",
        amount: unitPrice * input.quantity,
        unitPrice,
        quantity: input.quantity,
        eventId: event.id,
        registrationId: registration.id,
        buyerName: input.buyerName,
        buyerPhone,
        itemName: `Vote ${event.name}`.slice(0, 120),
        supportMessage: `QRIS_MANUAL:${JSON.stringify({
          paymentMode: "QRIS_MANUAL",
          proofKey,
          tierId: tier.id,
          tierName: tier.name,
          requestedQuantity: input.quantity,
          requestedAmount: unitPrice * input.quantity,
          approvedQuantity: 0,
          supportMessage: input.supportMessage
        })}`
      },
      select: { id: true, amount: true, status: true }
    });
    const adminPhone = normalizeIndonesianCheckoutPhone(event.votingConfiguration?.adminNotificationPhone || "");
    if (adminPhone) {
      sendWhatsAppNonBlocking("manual voting pending", () => sendManualPaymentNotificationWhatsApp({
        phone: adminPhone,
        type: "VOTE",
        eventName: event.name,
        teamName: registration.user?.institution || registration.teamName || registration.participantName,
        buyerName: input.buyerName,
        buyerContact: buyerPhone,
        quantity: input.quantity,
        amount: payment.amount,
        supportMessage: input.supportMessage
      }));
    }
    io.to(manualPaymentAdminRoom).emit("manual-payment:created", {
      id: payment.id,
      paymentType: "VOTE",
      status: payment.status,
      createdAt: new Date().toISOString()
    });
    res.status(201).json({ paymentId: payment.id, status: payment.status, amount: payment.amount });
  } catch (error) {
    await fs.rm(proofPath, { force: true }).catch((cleanupError) => {
      console.error("Could not remove an unreferenced manual voting proof:", cleanupError.message);
    });
    throw error;
  }
}));

async function requireManualVotingPaymentActor(req, eventId, paymentType = "TICKET") {
  if (isStaffRole(req.user?.role)) return;
  if (!isOrganizerRole(req.user?.role)) throw apiError(403, "Akses khusus Admin atau penyelenggara event.");
  if (paymentType === "VOTE") throw apiError(403, "Verifikasi pembayaran E-Voting hanya dapat dilakukan Admin atau Tim Rekap.");
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { organizerId: true } });
  if (!event || event.organizerId !== req.user.id) throw apiError(403, "Anda tidak dapat mengelola transaksi event ini.");
}

app.get("/api/admin/voting/manual-payments", requireAuth, asyncRoute(async (req, res) => {
  const isStaff = isStaffRole(req.user.role);
  if (!isStaff && !isOrganizerRole(req.user.role)) throw apiError(403, "Akses khusus Admin atau penyelenggara event.");
  if (!isStaff) throw apiError(403, "Verifikasi pembayaran E-Voting hanya dapat dilakukan Admin atau Tim Rekap.");
  const eventId = typeof req.query.eventId === "string" ? req.query.eventId : "";
  const paymentType = ["VOTE", "TICKET", "ALL"].includes(req.query.type) ? req.query.type : "VOTE";
  const status = ["PENDING", "SETTLED", "CANCELLED", "ALL"].includes(req.query.status) ? req.query.status : "PENDING";
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 20));
  const manualOrderFilter = paymentType === "ALL"
    ? { OR: [{ orderId: { startsWith: "qris_manual_" } }, { orderId: { startsWith: "qris_manual_ticket_" } }] }
    : paymentType === "TICKET"
      ? { orderId: { startsWith: "qris_manual_ticket_" } }
      : {
          orderId: { startsWith: "qris_manual_" },
          NOT: { orderId: { startsWith: "qris_manual_ticket_" } }
        };
  const whereWithoutStatus = {
    type: paymentType === "ALL" ? { in: ["VOTE", "TICKET"] } : paymentType,
    ...manualOrderFilter,
    ...(eventId ? { eventId } : {})
  };
  const where = {
    ...whereWithoutStatus,
    ...(status !== "ALL" ? { status } : { status: { in: ["PENDING", "SETTLED", "CANCELLED"] } })
  };
  const summaryWhere = { type: { in: ["VOTE", "TICKET"] }, ...(eventId ? { eventId } : {}), OR: [
    { orderId: { startsWith: "qris_manual_" } },
    { orderId: { startsWith: "qris_manual_ticket_" } }
  ] };
  const [payments, total, selectedCounts, overallCounts] = await Promise.all([
    prisma.payment.findMany({
      where,
      orderBy: status === "PENDING" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        type: true,
        orderId: true,
        status: true,
        amount: true,
        quantity: true,
        unitPrice: true,
        eventId: true,
        registrationId: true,
        buyerName: true,
        buyerPhone: true,
        buyerEmail: true,
        ticketCategory: true,
        supportMessage: true,
        createdAt: true,
        settledAt: true,
        event: { select: { id: true, name: true } },
        registration: { select: { id: true, teamName: true, participantName: true, user: { select: { institution: true } } } }
      }
    }),
    prisma.payment.count({ where }),
    prisma.payment.groupBy({ by: ["status"], where: whereWithoutStatus, _count: { _all: true } }),
    paymentType === "ALL"
      ? Promise.resolve(null)
      : prisma.payment.groupBy({ by: ["status"], where: summaryWhere, _count: { _all: true } })
  ]);
  const statusSummary = Object.fromEntries(selectedCounts.map((entry) => [entry.status, entry._count._all]));
  const overallStatusSummary = Object.fromEntries((overallCounts || selectedCounts).map((entry) => [entry.status, entry._count._all]));
  const registrationIds = [...new Set(payments.filter((payment) => payment.type === "VOTE").map((payment) => payment.registrationId).filter(Boolean))];
  const voteTotals = registrationIds.length ? await prisma.payment.groupBy({
    by: ["registrationId"],
    where: publicVoteWhere({ ...(eventId ? { eventId } : {}), registrationId: { in: registrationIds } }),
    _sum: { quantity: true }
  }) : [];
  const votesByRegistration = new Map(voteTotals.map((row) => [row.registrationId, row._sum.quantity || 0]));
  res.json({
    payments: payments.flatMap((payment) => {
      const metadata = parseManualVoteMetadata(payment.supportMessage);
      const expectedMode = payment.type === "VOTE" ? "QRIS_MANUAL" : "QRIS_MANUAL_TICKET";
      if (metadata?.paymentMode !== expectedMode) return [];
      const requestedQuantity = metadata.requestedQuantity || payment.quantity;
      const approvedQuantity = payment.status === "SETTLED" ? (metadata.approvedQuantity || payment.quantity) : 0;
      const currentVotes = votesByRegistration.get(payment.registrationId) || 0;
      const votesBefore = payment.status === "SETTLED"
        ? Math.max(0, currentVotes - approvedQuantity)
        : currentVotes;
      const hasInlineProof = Boolean(manualPaymentInlineProof(metadata));
      return [{
        id: payment.id,
        paymentType: payment.type,
        eventId: payment.eventId,
        eventName: payment.event?.name || "Event",
        registrationId: payment.registrationId,
        teamName: payment.registration?.user?.institution || payment.registration?.teamName || payment.registration?.participantName || "Tim",
        categoryName: metadata.categoryName || payment.ticketCategory || "",
        buyerName: payment.buyerName || "",
        buyerPhone: payment.buyerPhone || "",
        buyerEmail: payment.buyerEmail || "",
        status: payment.status,
        requestedQuantity,
        requestedAmount: metadata.requestedAmount || payment.amount,
        approvedQuantity,
        approvedAmount: payment.status === "SETTLED" ? payment.amount : 0,
        votesBefore,
        votesAfterApproval: votesBefore + (payment.status === "SETTLED" ? approvedQuantity : 0),
        hasProof: Boolean((metadata.proofKey || hasInlineProof) && !metadata.proofPurgedAt),
        proofPurgedAt: metadata.proofPurgedAt || "",
        proofUrl: payment.type === "VOTE"
          ? `/api/admin/voting/manual-payments/${encodeURIComponent(payment.id)}/proof`
          : `/api/admin/ticketing/manual-payments/${encodeURIComponent(payment.id)}/proof`,
        supportMessage: manualPaymentSupportMessage(metadata),
        decisionStatus: metadata.decisionStatus || "",
        decisionReason: metadata.decisionReason || "",
        decisionAt: metadata.decisionAt || metadata.approvedAt || metadata.rejectedAt || "",
        decisionBy: metadata.decisionBy || metadata.approvedBy || metadata.rejectedBy || "",
        decisionWhatsAppUrl: metadata.decisionWhatsAppUrl || "",
        autoWhatsAppStatus: metadata.autoWhatsAppStatus || "",
        createdAt: payment.createdAt
      }];
    }),
    statusSummary: {
      pending: statusSummary.PENDING || 0,
      approved: statusSummary.SETTLED || 0,
      rejected: statusSummary.CANCELLED || 0
    },
    overallStatusSummary: {
      pending: overallStatusSummary.PENDING || 0,
      approved: overallStatusSummary.SETTLED || 0,
      rejected: overallStatusSummary.CANCELLED || 0
    },
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }
  });
}));

app.get("/api/admin/voting/manual-payments/:id/proof", requireAuth, asyncRoute(async (req, res) => {
  const payment = await prisma.payment.findFirst({
    where: { id: req.params.id, type: "VOTE", orderId: { startsWith: "qris_manual_" }, NOT: { orderId: { startsWith: "qris_manual_ticket_" } } },
    select: { id: true, eventId: true, supportMessage: true, event: { select: { id: true, organizerId: true } } }
  });
  if (!payment?.eventId || !payment.event) throw apiError(404, "Bukti transaksi tidak ditemukan.");
  await requireManualVotingPaymentActor(req, payment.eventId, "VOTE");
  const metadata = parseManualVoteMetadata(payment.supportMessage);
  if (metadata?.proofPurgedAt) throw apiError(404, "Bukti transaksi telah dihapus sesuai retensi.");
  const proofKey = metadata?.proofKey;
  if (typeof proofKey !== "string" || !/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(proofKey)) {
    const inlineProof = manualPaymentInlineProof(metadata);
    if (inlineProof) return sendInlineImage(res, inlineProof, "private, no-store");
    throw apiError(404, "Bukti transaksi tidak ditemukan.");
  }
  const mimeType = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[path.extname(proofKey).slice(1).toLowerCase()];
  const proofDirectory = path.resolve(privateUploadPath, "manual-vote-proofs");
  const proofPath = path.resolve(proofDirectory, proofKey);
  if (!proofPath.startsWith(`${proofDirectory}${path.sep}`)) throw apiError(404, "Bukti transaksi tidak ditemukan.");
  res.type(mimeType);
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(proofPath, (error) => {
    if (error && !res.headersSent) res.status(error.code === "ENOENT" ? 404 : 500).json({ error: error.code === "ENOENT" ? "Bukti transaksi tidak ditemukan." : "Bukti transaksi tidak dapat dibuka." });
  });
}));

async function updateManualVoteDecisionWhatsAppStatus(paymentId, status) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: { supportMessage: true }
  });
  const metadata = parseManualVoteMetadata(payment?.supportMessage);
  if (!metadata) return;
  await prisma.payment.update({
    where: { id: paymentId },
    data: {
      supportMessage: `QRIS_MANUAL:${JSON.stringify({ ...metadata, autoWhatsAppStatus: status })}`
    }
  });
}

function sendManualVoteDecisionNonBlocking({ paymentId, phone, message }) {
  if (!getFonnteConfig()) return "NOT_CONFIGURED";
  sendWhatsAppNonBlocking("manual vote decision", async () => {
    try {
      await sendManualVoteDecisionWhatsApp({ phone, message });
      await updateManualVoteDecisionWhatsAppStatus(paymentId, "SENT");
    } catch (error) {
      await updateManualVoteDecisionWhatsAppStatus(paymentId, "FAILED");
      throw error;
    }
  });
  return "PENDING";
}

app.post("/api/admin/voting/manual-payments/:id/approve", requireAuth, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    decision: z.enum(["FULL", "CUSTOM", "PARTIAL"]).optional(),
    quantity: z.number().int().min(1).max(1000).optional(),
    reason: z.string().trim().max(500).optional()
  }).strict(), req.body || {});
  const payment = await prisma.payment.findFirst({
    where: { id: req.params.id, type: "VOTE", orderId: { startsWith: "qris_manual_" } },
    include: {
      event: { select: { id: true, name: true, organizerId: true } },
      registration: { select: { teamName: true, participantName: true, user: { select: { institution: true } } } }
    }
  });
  if (!payment?.eventId || !payment.event || !payment.registrationId) throw apiError(404, "Transaksi QRIS Manual tidak ditemukan.");
  await requireManualVotingPaymentActor(req, payment.eventId, "VOTE");
  const metadata = parseManualVoteMetadata(payment.supportMessage);
  if (!metadata?.proofKey || payment.status !== "PENDING") throw apiError(409, "Transaksi sudah diproses atau bukan QRIS Manual.");
  let decision;
  try {
    decision = validateManualVoteApproval({
      requestedQuantity: metadata.requestedQuantity,
      quantity: input.quantity,
      decision: input.decision,
      reason: input.reason
    });
  } catch (error) {
    if (error instanceof RangeError) throw apiError(400, error.message);
    throw error;
  }
  const quantity = decision.approvedQuantity;
  const decisionAt = new Date().toISOString();
  const requestedQuantity = Number(metadata.requestedQuantity) || payment.quantity;
  const teamName = payment.registration.user?.institution || payment.registration.teamName || payment.registration.participantName || "Tim";
  const decisionMessage = decision.decision === "CUSTOM"
    ? buildManualVoteDecisionMessage({
        decision: "CUSTOM",
        buyerName: payment.buyerName,
        eventName: payment.event.name,
        teamName,
        requestedQuantity,
        approvedQuantity: quantity,
        reason: decision.reason
      })
    : "";
  const decisionWhatsAppUrl = decisionMessage
    ? buildManualVoteWhatsAppUrl(payment.buyerPhone, decisionMessage)
    : "";
  const autoWhatsAppStatus = decisionMessage && getFonnteConfig() ? "PENDING" : decisionMessage ? "NOT_CONFIGURED" : "";
  const nextMetadata = {
    ...metadata,
    decisionStatus: decision.decision,
    decisionReason: decision.reason,
    decisionRequestedQuantity: requestedQuantity,
    approvedQuantity: quantity,
    decisionAt,
    decisionBy: req.user.id,
    approvedAt: decisionAt,
    approvedBy: req.user.id,
    ...(decisionMessage ? { decisionWhatsAppUrl, autoWhatsAppStatus } : {})
  };
  const updated = await prisma.payment.updateMany({
    where: { id: payment.id, status: "PENDING", type: "VOTE", orderId: { startsWith: "qris_manual_" } },
    data: {
      status: "SETTLED",
      quantity,
      amount: (payment.unitPrice || 0) * quantity,
      settledAt: new Date(),
      supportMessage: `QRIS_MANUAL:${JSON.stringify(nextMetadata)}`
    }
  });
  if (updated.count !== 1) throw apiError(409, "Transaksi sudah diproses oleh pengguna lain.");
  publicEventCache.invalidate();
  const participantName = payment.registration.teamName || payment.registration.participantName || "Pasukan";
  io.to(`public-voting:${payment.eventId}`).emit("public-voting:vote", {
    eventId: payment.eventId,
    paymentId: payment.id,
    registrationId: payment.registrationId,
    participantName,
    supporterName: payment.buyerName || "Pendukung",
    supportMessage: getPublicVoteSupportMessage(payment.supportMessage),
    quantity
  });
  if (decisionMessage) {
    sendManualVoteDecisionNonBlocking({
      paymentId: payment.id,
      phone: payment.buyerPhone,
      message: decisionMessage
    });
  }
  res.json({
    status: "SETTLED",
    decision: decision.decision,
    requestedQuantity,
    quantity,
    reason: decision.reason,
    whatsappUrl: decisionWhatsAppUrl,
    autoWhatsAppStatus
  });
}));

app.post("/api/admin/voting/manual-payments/:id/reject", requireAuth, asyncRoute(async (req, res) => {
  const input = parse(z.object({ reason: z.string().max(500) }).strict(), req.body || {});
  let decisionReason;
  try {
    decisionReason = validateManualVoteRejectionReason(input.reason);
  } catch (error) {
    if (error instanceof RangeError) throw apiError(400, error.message);
    throw error;
  }
  const payment = await prisma.payment.findFirst({
    where: { id: req.params.id, type: "VOTE", orderId: { startsWith: "qris_manual_" } },
    include: {
      event: { select: { id: true, name: true, organizerId: true } },
      registration: { select: { teamName: true, participantName: true, user: { select: { institution: true } } } }
    }
  });
  if (!payment?.eventId || !payment.event || !payment.registrationId) throw apiError(404, "Transaksi QRIS Manual tidak ditemukan.");
  await requireManualVotingPaymentActor(req, payment.eventId, "VOTE");
  const metadata = parseManualVoteMetadata(payment.supportMessage);
  if (!metadata?.proofKey || !["PENDING", "SETTLED"].includes(payment.status)) {
    throw apiError(409, "Transaksi sudah ditolak/dianulir atau bukan QRIS Manual.");
  }
  const previousStatus = payment.status;
  const requestedQuantity = Number(metadata.requestedQuantity) || payment.quantity;
  const teamName = payment.registration.user?.institution || payment.registration.teamName || payment.registration.participantName || "Tim";
  const decisionAt = new Date().toISOString();
  const decisionMessage = buildManualVoteDecisionMessage({
    decision: "REJECTED",
    buyerName: payment.buyerName,
    eventName: payment.event.name,
    teamName,
    requestedQuantity,
    reason: decisionReason
  });
  const decisionWhatsAppUrl = buildManualVoteWhatsAppUrl(payment.buyerPhone, decisionMessage);
  const autoWhatsAppStatus = getFonnteConfig() ? "PENDING" : "NOT_CONFIGURED";
  const nextMetadata = {
    ...metadata,
    decisionStatus: "REJECTED",
    decisionReason,
    decisionRequestedQuantity: requestedQuantity,
    decisionApprovedQuantity: 0,
    approvedQuantity: previousStatus === "SETTLED" ? payment.quantity : 0,
    decisionAt,
    decisionBy: req.user.id,
    rejectedAt: decisionAt,
    rejectedBy: req.user.id,
    decisionWhatsAppUrl,
    autoWhatsAppStatus
  };
  const updated = await prisma.payment.updateMany({
    where: { id: payment.id, status: previousStatus, type: "VOTE", orderId: { startsWith: "qris_manual_" } },
    data: { status: "CANCELLED", supportMessage: `QRIS_MANUAL:${JSON.stringify(nextMetadata)}` }
  });
  if (updated.count !== 1) throw apiError(409, "Transaksi berubah saat diproses. Muat ulang daftar transaksi.");
  if (previousStatus === "SETTLED") {
    publicEventCache.invalidate();
    io.to(`public-voting:${payment.eventId}`).emit("public-voting:vote-reversed", {
      eventId: payment.eventId,
      paymentId: payment.id,
      registrationId: payment.registrationId,
      quantity: payment.quantity
    });
  }
  sendManualVoteDecisionNonBlocking({
    paymentId: payment.id,
    phone: payment.buyerPhone,
    message: decisionMessage
  });
  res.json({
    status: "CANCELLED",
    decision: "REJECTED",
    requestedQuantity,
    approvedQuantity: 0,
    reason: decisionReason,
    annulled: previousStatus === "SETTLED",
    whatsappUrl: decisionWhatsAppUrl,
    autoWhatsAppStatus
  });
}));

app.post("/api/payments/ticket/manual", manualPaymentSubmissionLimiter, parseManualVoteProof, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    eventId: z.string().trim().min(1),
    registrationId: z.string().trim().min(1),
    tierId: z.string().trim().min(1),
    scheduleId: z.string().trim().min(1),
    ticketCategoryId: z.string().trim().min(1).max(80),
    quantity: z.coerce.number().int().min(1).max(10),
    buyerName: z.string().trim().min(2).max(120),
    buyerEmail: z.string().trim().email().max(254).optional().or(z.literal("")),
    buyerPhone: z.string().trim().min(8).max(30).optional().or(z.literal("")),
    supportMessage: z.string().trim().max(280).optional().default("")
  }), req.body);
  const proof = req.file;
  if (!proof) throw apiError(400, "Unggah bukti transaksi terlebih dahulu.");
  if (!await validManualPaymentProof(proof)) {
    throw apiError(415, "Bukti transaksi tidak valid atau format gambar tidak sesuai.");
  }
  const buyerPhone = input.buyerPhone ? normalizeIndonesianCheckoutPhone(input.buyerPhone) : "";
  if (input.buyerPhone && !buyerPhone) throw apiError(400, "Nomor WhatsApp Indonesia tidak valid.");
  const buyerEmail = input.buyerEmail || "";
  if (!buyerEmail && !buyerPhone) throw apiError(400, "Isi minimal satu kontak: email atau nomor WhatsApp.");

  const event = await prisma.event.findUnique({
    where: { id: input.eventId },
    include: {
      scoringFormat: { select: { configuration: true } },
      ticketCategories: { orderBy: [{ price: "asc" }, { name: "asc" }] }
    }
  });
  if (!event || event.status !== "APPROVED" || isEventCompleted(event)) throw apiError(404, "Event tidak tersedia untuk transaksi.");
  if (getTicketingPaymentMode(event) !== "QRIS_MANUAL") throw apiError(409, "Event ini tidak sedang menggunakan QRIS Manual.");
  if (event.ticketConfiguration?.[0]?.ticketingEnabled === false) throw apiError(409, "E-Tiketing event ini sedang dinonaktifkan.");

  const proofExtension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[proof.mimetype];
  const proofKey = `${crypto.randomUUID()}.${proofExtension}`;
  const proofDirectory = path.join(privateUploadPath, "manual-ticket-proofs");
  const proofPath = path.join(proofDirectory, proofKey);
  await fs.mkdir(proofDirectory, { recursive: true });
  let notificationCategoryName = "";
  try {
    await fs.rename(proof.path, proofPath);
    const payment = await prisma.$transaction(async (tx) => {
      const currentEvent = await tx.event.findUnique({
        where: { id: event.id },
        include: {
          scoringFormat: { select: { configuration: true } },
          ticketCategories: { orderBy: [{ price: "asc" }, { name: "asc" }] }
        }
      });
      if (!currentEvent || currentEvent.status !== "APPROVED" || isEventCompleted(currentEvent)) {
        throw apiError(409, "Event tidak lagi menerima transaksi.");
      }
      if (getTicketingPaymentMode(currentEvent) !== "QRIS_MANUAL") {
        throw apiError(409, "Mode pembayaran event berubah. Muat ulang halaman.");
      }
      if (currentEvent.ticketConfiguration?.[0]?.ticketingEnabled === false) {
        throw apiError(409, "E-Tiketing event ini sedang dinonaktifkan.");
      }
      const tiers = getRegistrationTiers(currentEvent.scoringConfiguration || currentEvent.scoringFormat?.configuration || {});
      const tier = tiers.find((candidate) => candidate.id === input.tierId);
      if (!tier) throw apiError(400, "Tingkatan tiket tidak tersedia.");
      const registration = await tx.eventRegistration.findFirst({
        where: { id: input.registrationId, eventId: currentEvent.id, status: "APPROVED" },
        select: { id: true, scoringTierId: true, grandFinalTierId: true, teamName: true, participantName: true }
      });
      const regularTier = tiers.find((candidate) => candidate.system !== "GRAND_FINAL") || tiers[0];
      const assignedTierId = tier.system === "GRAND_FINAL"
        ? registration?.grandFinalTierId
        : registration?.scoringTierId || regularTier?.id;
      if (!registration || assignedTierId !== tier.id) throw apiError(400, "Tim tidak terdaftar pada tingkatan yang dipilih.");
      const schedule = await tx.eventSchedule.findFirst({
        where: { id: input.scheduleId, eventId: currentEvent.id, active: true },
        select: { id: true }
      });
      if (!schedule) throw apiError(400, "Jadwal tiket tidak tersedia untuk event ini.");
      const categories = getEventTicketCategories(currentEvent);
      const category = categories.find((candidate) => candidate.id === input.ticketCategoryId);
      if (!category || category.active === false) throw apiError(400, "Kategori tiket tidak tersedia untuk penjualan.");
      notificationCategoryName = category.name;
      const unitPrice = Number(category.price);
      if (!Number.isSafeInteger(unitPrice) || unitPrice < 1) throw apiError(400, "Harga tiket tidak tersedia.");
      if (category.quota > 0) {
        const reservations = await tx.payment.aggregate({
          where: {
            eventId: currentEvent.id,
            type: "TICKET",
            ticketCategory: category.id,
            status: { in: ["PENDING", "PAID", "SETTLED"] }
          },
          _sum: { quantity: true }
        });
        if ((reservations._sum.quantity || 0) + input.quantity > category.quota) {
          throw apiError(409, `Kuota tiket ${category.name} tidak mencukupi.`);
        }
      }
      const categoryRecord = await tx.ticketCategory.upsert({
        where: { eventId_categoryKey: { eventId: currentEvent.id, categoryKey: category.id } },
        create: {
          eventId: currentEvent.id,
          categoryKey: category.id,
          name: category.name,
          price: unitPrice,
          quota: category.quota || 0,
          active: category.active !== false
        },
        update: {
          name: category.name,
          price: unitPrice,
          quota: category.quota || 0,
          active: category.active !== false
        },
        select: { id: true }
      });
      const amount = unitPrice * input.quantity;
      return tx.payment.create({
        data: {
          orderId: `qris_manual_ticket_${crypto.randomUUID()}`,
          type: "TICKET",
          status: "PENDING",
          amount,
          unitPrice,
          quantity: input.quantity,
          eventId: currentEvent.id,
          registrationId: registration.id,
          scheduleId: schedule.id,
          ticketCategory: category.id,
          ticketCategoryId: categoryRecord.id,
          buyerName: input.buyerName,
          buyerEmail: buyerEmail || undefined,
          buyerPhone: buyerPhone || undefined,
          itemName: `Tiket ${category.name} ${currentEvent.name}`.slice(0, 120),
          supportMessage: `QRIS_MANUAL:${JSON.stringify({
            paymentMode: "QRIS_MANUAL_TICKET",
            proofKey,
            tierId: tier.id,
            tierName: tier.name,
            categoryId: category.id,
            categoryName: category.name,
            requestedQuantity: input.quantity,
            requestedAmount: amount,
            approvedQuantity: 0,
            supportMessage: input.supportMessage
          })}`
        },
        select: { id: true, amount: true, status: true }
      });
    }, { isolationLevel: "Serializable" });
    const adminPhone = normalizeIndonesianCheckoutPhone(getTicketingSettings(event).adminNotificationPhone || "");
    if (adminPhone) {
      sendWhatsAppNonBlocking("manual ticket pending", () => sendManualPaymentNotificationWhatsApp({
        phone: adminPhone,
        type: "TICKET",
        eventName: event.name,
        categoryName: notificationCategoryName,
        buyerName: input.buyerName,
        buyerContact: buyerPhone || buyerEmail,
        quantity: input.quantity,
        amount: payment.amount
      }));
    }
    const createdAt = new Date().toISOString();
    io.to(manualPaymentAdminRoom).emit("manual-payment:created", {
      id: payment.id,
      paymentType: "TICKET",
      status: payment.status,
      createdAt
    });
    io.to(`manual-payment-organizer:${event.id}`).emit("manual-payment:created", {
      id: payment.id,
      paymentType: "TICKET",
      status: payment.status,
      createdAt
    });
    res.status(201).json({
      paymentId: payment.id,
      receiptToken: createTicketReceiptToken(payment.id, jwtSecret),
      status: payment.status,
      amount: payment.amount
    });
  } catch (error) {
    await fs.rm(proofPath, { force: true }).catch((cleanupError) => {
      console.error("Could not remove an unreferenced manual ticket proof:", cleanupError.message);
    });
    if (error.code === "P2034") throw apiError(409, "Kuota atau kategori tiket sedang berubah. Muat ulang dan coba kembali.");
    throw error;
  }
}));

app.get("/api/admin/ticketing/manual-payments", requireAuth, asyncRoute(async (req, res) => {
  const isStaff = isStaffRole(req.user.role);
  if (!isStaff && !isOrganizerRole(req.user.role)) throw apiError(403, "Akses khusus Admin atau penyelenggara event.");
  const eventId = typeof req.query.eventId === "string" ? req.query.eventId : "";
  const status = ["PENDING", "SETTLED", "CANCELLED", "ALL"].includes(req.query.status) ? req.query.status : "PENDING";
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 20));
  const whereWithoutStatus = {
    type: "TICKET",
    orderId: { startsWith: "qris_manual_ticket_" },
    ...(eventId ? { eventId } : {}),
    ...(!isStaff ? { event: { organizerId: req.user.id } } : {})
  };
  const where = {
    ...whereWithoutStatus,
    ...(status !== "ALL" ? { status } : { status: { in: ["PENDING", "SETTLED", "CANCELLED"] } })
  };
  const [payments, total, statusCounts] = await Promise.all([
    prisma.payment.findMany({
    where,
    orderBy: status === "PENDING" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true, type: true, status: true, amount: true, quantity: true, eventId: true,
      registrationId: true, buyerName: true, buyerPhone: true, buyerEmail: true,
      ticketCategory: true, supportMessage: true, createdAt: true,
      event: { select: { id: true, name: true } },
      registration: { select: { teamName: true, participantName: true, user: { select: { institution: true } } } }
    }
    }),
    prisma.payment.count({ where }),
    prisma.payment.groupBy({ by: ["status"], where: whereWithoutStatus, _count: { _all: true } })
  ]);
  const counts = Object.fromEntries(statusCounts.map((entry) => [entry.status, entry._count._all]));
  res.json({ payments: payments.map((payment) => {
    const metadata = parseManualVoteMetadata(payment.supportMessage);
    if (metadata?.paymentMode !== "QRIS_MANUAL_TICKET") return null;
    return {
      id: payment.id,
      paymentType: "TICKET",
      eventId: payment.eventId,
      eventName: payment.event?.name || "Event",
      categoryName: metadata.categoryName || payment.ticketCategory || "Tiket",
      teamName: payment.registration?.user?.institution || payment.registration?.teamName || payment.registration?.participantName || "Tim",
      buyerName: payment.buyerName || "",
      buyerPhone: payment.buyerPhone || "",
      buyerEmail: payment.buyerEmail || "",
      status: payment.status,
      requestedQuantity: metadata.requestedQuantity || payment.quantity,
      requestedAmount: metadata.requestedAmount || payment.amount,
      approvedQuantity: payment.status === "SETTLED" ? payment.quantity : 0,
      hasProof: Boolean((metadata.proofKey || manualPaymentInlineProof(metadata)) && !metadata.proofPurgedAt),
      proofPurgedAt: metadata.proofPurgedAt || "",
      proofUrl: `/api/admin/ticketing/manual-payments/${encodeURIComponent(payment.id)}/proof`,
      supportMessage: manualPaymentSupportMessage(metadata),
      createdAt: payment.createdAt
    };
  }).filter(Boolean), statusSummary: {
    pending: counts.PENDING || 0,
    approved: counts.SETTLED || 0,
    rejected: counts.CANCELLED || 0
  }, overallStatusSummary: {
    pending: counts.PENDING || 0,
    approved: counts.SETTLED || 0,
    rejected: counts.CANCELLED || 0
  }, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
}));

app.get("/api/admin/ticketing/manual-payments/:id/proof", requireAuth, asyncRoute(async (req, res) => {
  const payment = await prisma.payment.findFirst({
    where: { id: req.params.id, type: "TICKET", orderId: { startsWith: "qris_manual_ticket_" } },
    select: { id: true, eventId: true, supportMessage: true, event: { select: { id: true, organizerId: true } } }
  });
  if (!payment?.eventId || !payment.event) throw apiError(404, "Bukti transaksi tidak ditemukan.");
  await requireManualVotingPaymentActor(req, payment.eventId);
  const metadata = parseManualVoteMetadata(payment.supportMessage);
  if (metadata?.proofPurgedAt) throw apiError(404, "Bukti transaksi telah dihapus sesuai retensi.");
  const proofKey = metadata?.paymentMode === "QRIS_MANUAL_TICKET" ? metadata.proofKey : null;
  if (typeof proofKey !== "string" || !/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(proofKey)) {
    const inlineProof = manualPaymentInlineProof(metadata);
    if (inlineProof) return sendInlineImage(res, inlineProof, "private, no-store");
    throw apiError(404, "Bukti transaksi tidak ditemukan.");
  }
  const mimeType = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[path.extname(proofKey).slice(1).toLowerCase()];
  const proofDirectory = path.resolve(privateUploadPath, "manual-ticket-proofs");
  const proofPath = path.resolve(proofDirectory, proofKey);
  if (!proofPath.startsWith(`${proofDirectory}${path.sep}`)) throw apiError(404, "Bukti transaksi tidak ditemukan.");
  res.type(mimeType);
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(proofPath, (error) => {
    if (error && !res.headersSent) res.status(error.code === "ENOENT" ? 404 : 500).json({ error: error.code === "ENOENT" ? "Bukti transaksi tidak ditemukan." : "Bukti transaksi tidak dapat dibuka." });
  });
}));

app.post("/api/admin/ticketing/manual-payments/:id/approve", requireAuth, asyncRoute(async (req, res) => {
  const input = parse(z.object({ quantity: z.number().int().min(1).optional() }), req.body || {});
  const payment = await prisma.payment.findFirst({
    where: { id: req.params.id, type: "TICKET", orderId: { startsWith: "qris_manual_ticket_" } },
    include: { event: { select: { id: true, organizerId: true } } }
  });
  if (!payment?.eventId || !payment.event) throw apiError(404, "Transaksi QRIS Manual tidak ditemukan.");
  await requireManualVotingPaymentActor(req, payment.eventId);
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.payment.findUnique({ where: { id: payment.id } });
    const metadata = parseManualVoteMetadata(current?.supportMessage);
    if (!current || current.status !== "PENDING" || metadata?.paymentMode !== "QRIS_MANUAL_TICKET" || !metadata.proofKey) {
      throw apiError(409, "Transaksi sudah diproses atau bukan QRIS Manual.");
    }
    const quantity = input.quantity ?? metadata.requestedQuantity;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > metadata.requestedQuantity) {
      throw apiError(400, "Jumlah tiket yang disetujui harus 1 hingga jumlah yang diajukan.");
    }
    const now = new Date();
    const nextMetadata = { ...metadata, approvedQuantity: quantity, approvedAt: now.toISOString(), approvedBy: req.user.id };
    const updated = await tx.payment.updateMany({
      where: { id: current.id, status: "PENDING", type: "TICKET", orderId: { startsWith: "qris_manual_ticket_" } },
      data: {
        status: "SETTLED",
        quantity,
        amount: (current.unitPrice || 0) * quantity,
        settledAt: now,
        supportMessage: `QRIS_MANUAL:${JSON.stringify(nextMetadata)}`
      }
    });
    if (updated.count !== 1) throw apiError(409, "Transaksi sudah diproses oleh pengguna lain.");
    await createTicketRecords(tx, { ...current, quantity });
    return { quantity, eventId: current.eventId, registrationId: current.registrationId, paymentId: current.id, buyerName: current.buyerName, message: nextMetadata.supportMessage || "" };
  }, { isolationLevel: "Serializable" });
  if (result.eventId && result.registrationId) {
    io.to(`public-voting:${result.eventId}`).emit("public-support:message", {
      paymentId: result.paymentId,
      eventId: result.eventId,
      registrationId: result.registrationId,
      participantName: "Penonton",
      supporterName: result.buyerName || "Penonton",
      supportMessage: result.message,
      type: "TICKET",
      quantity: result.quantity
    });
  }
  sendWhatsAppNonBlocking("manual ticket approval", () => deliverPaymentWhatsApp(result.paymentId));
  res.json({ status: "SETTLED", quantity: result.quantity });
}));

app.post("/api/admin/ticketing/manual-payments/:id/reject", requireAuth, asyncRoute(async (req, res) => {
  const payment = await prisma.payment.findFirst({
    where: { id: req.params.id, type: "TICKET", orderId: { startsWith: "qris_manual_ticket_" } },
    include: { event: { select: { id: true, organizerId: true } } }
  });
  if (!payment?.eventId || !payment.event) throw apiError(404, "Transaksi QRIS Manual tidak ditemukan.");
  await requireManualVotingPaymentActor(req, payment.eventId);
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.payment.findUnique({ where: { id: payment.id } });
    const metadata = parseManualVoteMetadata(current?.supportMessage);
    if (!current || !["PENDING", "SETTLED"].includes(current.status)
      || metadata?.paymentMode !== "QRIS_MANUAL_TICKET" || !metadata.proofKey) {
      throw apiError(409, "Transaksi sudah ditolak/dianulir atau bukan QRIS Manual.");
    }
    const previousStatus = current.status;
    const nextMetadata = { ...metadata, ...(previousStatus === "SETTLED" ? { approvedQuantity: current.quantity } : {}), rejectedAt: new Date().toISOString(), rejectedBy: req.user.id };
    const updated = await tx.payment.updateMany({
      where: { id: current.id, status: previousStatus, type: "TICKET", orderId: { startsWith: "qris_manual_ticket_" } },
      data: { status: "CANCELLED", supportMessage: `QRIS_MANUAL:${JSON.stringify(nextMetadata)}` }
    });
    if (updated.count !== 1) throw apiError(409, "Transaksi berubah saat diproses. Muat ulang daftar transaksi.");
    if (previousStatus === "SETTLED") {
      await tx.ticket.updateMany({
        where: { paymentId: current.id, status: { in: ["VALID", "CHECKED_IN"] } },
        data: { status: "CANCELLED" }
      });
    }
    return { previousStatus, eventId: current.eventId, registrationId: current.registrationId, paymentId: current.id, quantity: current.quantity };
  }, { isolationLevel: "Serializable" });
  if (result.previousStatus === "SETTLED" && result.eventId && result.registrationId) {
    io.to(`public-voting:${result.eventId}`).emit("public-support:ticket-reversed", {
      paymentId: result.paymentId,
      eventId: result.eventId,
      registrationId: result.registrationId,
      quantity: result.quantity
    });
  }
  res.json({ status: "CANCELLED", annulled: result.previousStatus === "SETTLED" });
}));

app.get("/api/payments/:id", requireAuth, asyncRoute(async (req, res) => {
  const payment = await prisma.payment.findFirst({
    where: { id: req.params.id, userId: req.user.id },
    include: { tickets: { select: { code: true, ticketCode: true, qrCodeUrl: true, validDate: true, status: true, schedule: { select: { startsAt: true } } } } }
  });
  if (!payment) throw apiError(404, "Transaksi tidak ditemukan.");
  res.json({
    payment: {
      ...payment,
      ...(payment.type === "MERCH" && payment.status === "SETTLED" && adminContactPhone ? { adminContactPhone } : {})
    }
  });
}));

app.get("/api/tickets/:ticketCode/qr", publicLimiter, asyncRoute(async (req, res) => {
  const ticket = await prisma.ticket.findUnique({
    where: { ticketCode: req.params.ticketCode },
    select: { ticketCode: true, qrToken: true, status: true, isRedeemed: true }
  });
  if (!ticket || ticket.status !== "VALID" || ticket.isRedeemed) {
    throw apiError(404, "QR tiket tidak ditemukan atau sudah tidak berlaku.");
  }
  const image = await QRCode.toBuffer(ticket.qrToken || ticket.ticketCode, {
    type: "png",
    errorCorrectionLevel: "H",
    margin: 1,
    width: 360
  });
  res.set({
    "Content-Type": "image/png",
    "Cache-Control": "public, max-age=300, stale-while-revalidate=60",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(image);
}));

// Poin 9: validasi QR daftar ulang peserta terverifikasi di meja daftar ulang.
app.post("/api/scan/search", requireAuth, asyncRoute(async (req, res) => {
  if (!isStaffRole(req.user.role) && !isOrganizerRole(req.user.role) && req.user.role !== "EVENT_STAFF") throw apiError(403, "Akses pencarian khusus Admin, Tim Rekap, penyelenggara, dan staf event.");
  const input = parse(z.object({
    type: z.enum(["registration", "ticket"]),
    query: z.string().trim().min(2).max(120)
  }), req.body);
  const organizerFilter = isOrganizerRole(req.user.role) ? { organizerId: req.user.id } : undefined;
  const staffAccesses = req.user.role === "EVENT_STAFF"
    ? await prisma.eventStaffAccess.findMany({
      where: { userId: req.user.id, permissions: { has: input.type === "registration" ? "registration-scanner" : "ticket-scanner" } },
      select: { eventId: true }
    })
    : [];
  const staffEventIds = staffAccesses.map((access) => access.eventId).filter(Boolean);
  if (req.user.role === "EVENT_STAFF" && !staffEventIds.length) throw apiError(403, "Akun staf tidak memiliki akses pemindaian yang sesuai.");
  if (input.type === "registration") {
    const registrations = await prisma.eventRegistration.findMany({
      where: {
        reregisteredAt: { not: null },
        reRegistrationQrToken: { not: null },
        ...(organizerFilter ? { event: organizerFilter } : {}),
        ...(req.user.role === "EVENT_STAFF" ? { eventId: { in: staffEventIds } } : {}),
        OR: [
          { teamName: { contains: input.query, mode: "insensitive" } },
          { participantName: { contains: input.query, mode: "insensitive" } },
          { reRegistrationQrToken: input.query }
        ]
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        status: true,
        teamName: true,
        participantName: true,
        teamLogoKey: true,
        reRegistrationQrToken: true,
        reRegistrationScannedAt: true,
        rosterMembers: { select: { name: true, gender: true, position: true, photoKey: true } },
        event: { select: { name: true } }
      }
    });
    const readyRegistrations = registrations.filter((registration) => participantRegistrationReadiness({
      registrationStatus: registration.status,
      reRegistrationStatus: "APPROVED",
      teamLogoKey: registration.teamLogoKey,
      rosterMembers: registration.rosterMembers
    }).checkInQrReady);
    return res.json({
      matches: readyRegistrations.map((registration) => ({
        token: registration.reRegistrationQrToken,
        code: registration.reRegistrationQrToken,
        name: registration.teamName || registration.participantName,
        eventName: registration.event.name,
        usedAt: registration.reRegistrationScannedAt,
        alreadyUsed: Boolean(registration.reRegistrationScannedAt)
      }))
    });
  }

  const tickets = await prisma.ticket.findMany({
    where: {
      ...(organizerFilter ? { event: organizerFilter } : {}),
      ...(req.user.role === "EVENT_STAFF" ? { eventId: { in: staffEventIds } } : {}),
      OR: [
        { ticketCode: { contains: input.query, mode: "insensitive" } },
        { qrToken: input.query },
        { buyerName: { contains: input.query, mode: "insensitive" } }
      ]
    },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      ticketCode: true,
      qrToken: true,
      buyerName: true,
      isUsed: true,
      isRedeemed: true,
      usedAt: true,
      validDate: true,
      status: true,
      event: { select: { name: true } }
    }
  });
  res.json({
    matches: tickets.map((ticket) => ({
      token: ticket.qrToken || ticket.ticketCode,
      code: ticket.ticketCode,
      name: ticket.buyerName,
      eventName: ticket.event.name,
      usedAt: ticket.usedAt,
      validDate: ticket.validDate,
      alreadyUsed: ticket.isUsed || ticket.isRedeemed || ticket.status !== "VALID"
    }))
  });
}));

app.post("/api/scan/re-registration", requireAuth, asyncRoute(async (req, res) => {
  if (!isStaffRole(req.user.role) && !isOrganizerRole(req.user.role) && req.user.role !== "EVENT_STAFF") throw apiError(403, "Akses pemindaian khusus Admin, Tim Rekap, penyelenggara, dan staf event.");
  const input = parse(z.object({ token: z.string().trim().min(8).max(128) }), req.body);
  const registration = await prisma.eventRegistration.findUnique({
    where: { reRegistrationQrToken: input.token },
    select: {
      id: true,
      teamName: true,
      participantName: true,
      status: true,
      teamLogoKey: true,
      reregisteredAt: true,
      reRegistrationQrToken: true,
      reRegistrationScannedAt: true,
      rosterMembers: { select: { name: true, gender: true, position: true, photoKey: true } },
      event: { select: { id: true, name: true, organizerId: true } },
      user: { select: { institution: true, name: true } }
    }
  });
  const readiness = registration && participantRegistrationReadiness({
    registrationStatus: registration.status,
    reRegistrationStatus: registration.reregisteredAt ? "APPROVED" : null,
    teamLogoKey: registration.teamLogoKey,
    rosterMembers: registration.rosterMembers
  });
  if (!readiness?.checkInQrReady || !registration.reregisteredAt) {
    throw apiError(404, "QR daftar ulang tidak valid atau belum diverifikasi.");
  }
  if (isOrganizerRole(req.user.role) && registration.event.organizerId !== req.user.id) {
    throw apiError(404, "QR daftar ulang tidak ditemukan untuk event milik Anda.");
  }
  if (req.user.role === "EVENT_STAFF"
    && !await hasEventStaffPermission(req.user.id, registration.event.id, ["registration-scanner"])) {
    throw apiError(404, "QR daftar ulang tidak ditemukan untuk event yang Anda layani.");
  }
  if (registration.reRegistrationScannedAt) {
    throw apiError(409, `Peserta sudah pernah di-scan pada ${formatWibDateTime(registration.reRegistrationScannedAt)}.`);
  }
  const scannedAt = new Date();
  const claimed = await prisma.eventRegistration.updateMany({
    where: {
      id: registration.id,
      reregisteredAt: { not: null },
      reRegistrationScannedAt: null
    },
    data: {
      reRegistrationScannedAt: scannedAt,
      reRegistrationScannedById: req.user.id
    }
  });
  if (claimed.count !== 1) {
    throw apiError(409, "QR daftar ulang baru saja digunakan di perangkat lain.");
  }
  res.json({
    valid: true,
    message: `Daftar ulang berhasil untuk ${registration.user?.institution || registration.teamName || registration.participantName} pada event ${registration.event.name}.`,
    registration: {
      id: registration.id,
      teamName: registration.teamName || registration.participantName,
      institution: registration.user?.institution || "",
      event: registration.event,
      reregisteredAt: registration.reregisteredAt,
      scannedAt
    }
  });
}));

// Poin 8 & 10: validasi QR tiket. Hanya berlaku pada tanggal berlakunya (1 hari)
// dan belum pernah dipakai. Sekali sukses, tiket ditandai terpakai permanen.
app.post("/api/scan/ticket", requireAuth, asyncRoute(async (req, res) => {
  if (!isStaffRole(req.user.role) && !isOrganizerRole(req.user.role) && req.user.role !== "EVENT_STAFF") throw apiError(403, "Akses pemindaian khusus Admin, Tim Rekap, penyelenggara, dan staf event.");
  const input = parse(z.object({ token: z.string().trim().min(8).max(128) }), req.body);
  const ticketSelection = {
    id: true,
    ticketCode: true,
    isUsed: true,
    isRedeemed: true,
    usedAt: true,
    validDate: true,
    status: true,
    buyerName: true,
    schedule: { select: { startsAt: true } },
    event: { select: { id: true, name: true, organizerId: true } }
  };
  const ticket = await prisma.ticket.findUnique({
    where: { qrToken: input.token },
    select: ticketSelection
  }) || await prisma.ticket.findUnique({
    where: { ticketCode: input.token },
    select: ticketSelection
  });
  if (!ticket) throw apiError(404, "QR tiket tidak ditemukan.");
  if (isOrganizerRole(req.user.role) && ticket.event.organizerId !== req.user.id) {
    throw apiError(404, "QR tiket tidak ditemukan untuk event milik Anda.");
  }
  if (req.user.role === "EVENT_STAFF"
    && !await hasEventStaffPermission(req.user.id, ticket.event.id, ["ticket-scanner"])) {
    throw apiError(404, "QR tiket tidak ditemukan untuk event yang Anda layani.");
  }
  if (ticket.isUsed || ticket.isRedeemed || ticket.status !== "VALID") {
    throw apiError(409, `Tiket sudah pernah di-scan pada ${formatWibDateTime(ticket.usedAt)}.`);
  }
  const validDate = ticket.validDate || ticket.schedule?.startsAt;
  if (!validDate) throw apiError(409, "Tiket ini tidak memiliki tanggal berlaku.");
  const now = new Date();
  if (formatWibDateKey(now) !== formatWibDateKey(validDate)) {
    throw apiError(409, `Tiket kedaluwarsa atau belum berlaku. Tiket hanya berlaku pada ${formatWibDateTime(validDate).slice(0, 10)}.`);
  }
  const claimed = await prisma.ticket.updateMany({
    where: { id: ticket.id, isUsed: false, isRedeemed: false, status: "VALID" },
    data: { isUsed: true, usedAt: now, status: "CHECKED_IN", checkedInAt: now }
  });
  if (claimed.count !== 1) throw apiError(409, "Tiket baru saja di-scan di perangkat lain.");
  res.json({
    valid: true,
    message: "Tiket valid dan berhasil di-scan.",
    ticket: {
      id: ticket.id,
      ticketCode: ticket.ticketCode,
      buyerName: ticket.buyerName,
      event: ticket.event,
      usedAt: now
    }
  });
}));

app.post("/api/public/ticket-payments/:id/receipt", publicLimiter, asyncRoute(async (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token : "";
  if (!isValidTicketReceiptToken(req.params.id, token, jwtSecret)) {
    throw apiError(404, "E-tiket tidak ditemukan.");
  }
  const payment = await prisma.payment.findUnique({
    where: { id: req.params.id },
    select: {
      type: true,
      status: true,
      tickets: {
        where: { status: "VALID", isRedeemed: false },
        orderBy: { createdAt: "asc" },
        select: { ticketCode: true, qrCodeUrl: true, validDate: true }
      }
    }
  });
  if (!payment || payment.type !== "TICKET") throw apiError(404, "E-tiket tidak ditemukan.");
  res.json({
    payment: {
      status: payment.status,
      tickets: payment.status === "SETTLED" ? payment.tickets : []
    }
  });
}));

function sendWhatsAppNonBlocking(label, delivery) {
  void Promise.resolve()
    .then(delivery)
    .catch((error) => console.warn(`WhatsApp ${label} notification failed:`, error.message));
}

function notifyRegistrationStatusNonBlocking(registrationId, status, reRegistration = false) {
  let rejectionReason = "";
  if (typeof reRegistration === "object" && reRegistration) {
    rejectionReason = reRegistration.reason || "";
    reRegistration = Boolean(reRegistration.reRegistration);
  }
  sendWhatsAppNonBlocking(reRegistration ? "re-registration" : "registration", async () => {
    const registration = await prisma.eventRegistration.findUnique({
      where: { id: registrationId },
      select: {
        participantName: true,
        teamName: true,
        contactWhatsApp: true,
        user: { select: { name: true, phone: true } },
        event: { select: { name: true } }
      }
    });
    const phone = registration?.contactWhatsApp || registration?.user?.phone;
    if (!phone) return;
    const statusLabel = reRegistration
      ? status === "APPROVED" ? "Daftar ulang terverifikasi — siap daftar ulang" : "Pengajuan daftar ulang ditolak"
      : status === "APPROVED" ? "Terverifikasi" : "Pendaftaran ditolak";
    await sendRegistrationStatusWhatsApp({
      phone,
      name: registration.user?.name || registration.participantName,
      eventName: registration.event.name,
      teamName: registration.teamName || registration.participantName,
      status: rejectionReason ? `${statusLabel}\nAlasan: ${rejectionReason}` : statusLabel
    });
  });
}

async function deliverPaymentWhatsApp(paymentId) {
  const now = new Date();
  const staleClaim = new Date(now.getTime() - 5 * 60 * 1000);
  const claim = await prisma.payment.updateMany({
    where: {
      id: paymentId,
      buyerNotifiedAt: null,
      OR: [{ notificationClaimedAt: null }, { notificationClaimedAt: { lt: staleClaim } }]
    },
    data: { notificationClaimedAt: now }
  });
  if (claim.count !== 1) return;

  try {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        event: { select: { name: true, startsAt: true } },
        schedule: { select: { startsAt: true } },
        registration: { select: { participantName: true, teamName: true } },
        user: { select: { phone: true, name: true } },
        tickets: { where: { status: "VALID", isRedeemed: false }, orderBy: { createdAt: "asc" } },
        product: { select: { name: true } }
      }
    });
    if (!payment) throw new Error("Settled payment disappeared before notification delivery.");
    const phone = payment.buyerPhone || payment.user?.phone;
    if (phone) {
      if (payment.type === "TICKET" && payment.tickets.length) {
        const eventDate = payment.schedule?.startsAt || payment.event?.startsAt;
        await sendTicketConfirmationWhatsApp({
          phone,
          buyerName: payment.buyerName || payment.user?.name,
          eventName: payment.event?.name,
          eventDate: eventDate
            ? new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(eventDate)
            : "Jadwal menyusul",
          quantity: payment.tickets.length,
          tickets: payment.tickets.map((ticket) => ({
            ticketCode: ticket.ticketCode,
            qrCodeUrl: ticket.qrCodeUrl || new URL(`/api/tickets/${encodeURIComponent(ticket.ticketCode)}/qr`, process.env.PUBLIC_APP_URL || appUrl).toString()
          }))
        });
      } else if (payment.type === "VOTE" && payment.registration) {
        await sendVoteConfirmationWhatsApp({
          phone,
          buyerName: payment.buyerName || payment.user?.name,
          eventName: payment.event?.name,
          participantName: payment.registration.teamName || payment.registration.participantName,
          quantity: payment.quantity
        });
      } else {
        await sendOrderStatusWhatsApp({
          phone,
          name: payment.buyerName || payment.user?.name,
          item: payment.itemName || payment.product?.name || "Merchandise",
          orderId: payment.orderId,
          status: "Lunas",
          amount: payment.amount
        });
      }
    }
    await prisma.payment.update({
      where: { id: payment.id },
      data: { buyerNotifiedAt: new Date(), notificationClaimedAt: null }
    });
  } catch (error) {
    await prisma.payment.updateMany({
      where: { id: paymentId },
      data: { notificationClaimedAt: null }
    });
    throw error;
  }
}

app.post("/api/payments/midtrans/notification", asyncRoute(async (req, res) => {
  const body = parse(z.object({
    order_id: z.string().min(1).max(100).refine((value) => value.trim() === value),
    status_code: z.string().regex(/^\d{3}$/),
    gross_amount: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/),
    signature_key: z.string().regex(/^[a-f\d]{128}$/i),
    transaction_status: z.enum(["settlement", "capture", "pending", "deny", "cancel", "expire", "failure", "refund", "partial_refund", "chargeback", "partial_chargeback", "authorize"]),
    fraud_status: z.enum(["accept", "challenge"]).optional(),
    transaction_id: z.string().max(100).optional()
  }), req.body);
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) throw apiError(503, "Webhook pembayaran belum dikonfigurasi.");
  if (!verifyNotificationSignature({
    orderId: body.order_id,
    statusCode: body.status_code,
    grossAmount: body.gross_amount,
    signatureKey: body.signature_key,
    serverKey
  })) {
    throw apiError(403, "Signature webhook tidak valid.");
  }
  const notification = classifyNotification(body.transaction_status, body.fraud_status);
  if (!notification.settled && !notification.failed) return res.json({ ok: true });
  const { settled, failed, status: nextStatus } = notification;
  const notificationResult = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { orderId: body.order_id } });
    if (!payment) return { paymentId: null, newlySettledVote: null, newlySettledSupportMessage: null };
    if (payment.orderId.startsWith("qris_manual_")) {
      return { paymentId: null, newlySettledVote: null, newlySettledSupportMessage: null };
    }
    const amount = Number(body.gross_amount);
    if (!Number.isSafeInteger(amount) || amount !== payment.amount) {
      throw apiError(400, "Nilai pembayaran tidak sesuai dengan transaksi.");
    }
    if (payment.status === "SETTLED" || payment.status === "PAID") {
      return { paymentId: null, newlySettledVote: null, newlySettledSupportMessage: null };
    }
    let newlySettledVote = null;
    let newlySettledSupportMessage = null;
    if (payment.status === "PENDING") {
      const claimed = await tx.payment.updateMany({
        where: { id: payment.id, status: "PENDING" },
        data: {
          status: nextStatus,
          settledAt: settled ? new Date() : null,
          midtransTransactionId: body.transaction_id
        }
      });
      if (claimed.count !== 1) return { paymentId: null, newlySettledVote: null, newlySettledSupportMessage: null };
      if (settled && payment.type === "TICKET") {
        await createTicketRecords(tx, payment);
      }
      if (settled && payment.type === "VOTE" && payment.eventId && payment.registrationId) {
        const registration = await tx.eventRegistration.findUnique({
          where: { id: payment.registrationId },
          select: { teamName: true, participantName: true }
        });
        if (registration) {
          newlySettledSupportMessage = {
            paymentId: payment.id,
            eventId: payment.eventId,
            registrationId: payment.registrationId,
            participantName: registration.teamName || registration.participantName,
            supporterName: payment.buyerName || "Pendukung",
            supportMessage: getPublicVoteSupportMessage(payment.supportMessage),
            type: payment.type,
            quantity: payment.quantity
          };
          newlySettledVote = {
            ...newlySettledSupportMessage,
            quantity: payment.quantity
          };
        }
      }
      if (settled && payment.type === "TICKET" && payment.eventId && payment.registrationId && payment.supportMessage) {
        const registration = await tx.eventRegistration.findUnique({
          where: { id: payment.registrationId },
          select: { teamName: true, participantName: true }
        });
        if (registration) {
          newlySettledSupportMessage = {
            paymentId: payment.id,
            eventId: payment.eventId,
            registrationId: payment.registrationId,
            participantName: registration.teamName || registration.participantName,
            supporterName: payment.buyerName || "Penonton",
            supportMessage: payment.supportMessage,
            type: payment.type,
            quantity: payment.quantity
          };
        }
      }
      if (failed && payment.productId) {
        if (payment.variantId) {
          await tx.productVariant.update({ where: { id: payment.variantId }, data: { stock: { increment: payment.quantity } } });
          await tx.product.update({ where: { id: payment.productId }, data: { stock: { increment: payment.quantity } } });
        } else {
          await tx.product.update({
            where: { id: payment.productId },
            data: { stock: { increment: payment.quantity } }
          });
        }
      }
      if (payment.merchOrderId) {
        await tx.merchOrder.update({
          where: { id: payment.merchOrderId },
          data: { status: settled ? "PAID" : "APPROVED" }
        });
      }
    }
    const isSettled = payment.status === "PENDING" || payment.status === "SETTLED" || payment.status === "PAID";
    return {
      paymentId: settled && isSettled ? payment.id : null,
      newlySettledVote,
      newlySettledSupportMessage
    };
  });

  const paymentId = notificationResult.paymentId;
  if (notificationResult.newlySettledVote) {
    publicEventCache.invalidate();
    io.to(`public-voting:${notificationResult.newlySettledVote.eventId}`)
      .emit("public-voting:vote", notificationResult.newlySettledVote);
  }
  if (notificationResult.newlySettledSupportMessage) {
    io.to(`public-voting:${notificationResult.newlySettledSupportMessage.eventId}`)
      .emit("public-support:message", notificationResult.newlySettledSupportMessage);
  }

  if (paymentId) {
    sendWhatsAppNonBlocking("payment", () => deliverPaymentWhatsApp(paymentId));
  }
  res.json({ ok: true });
}));

app.get("/api/admin/summary", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const [users, pendingUsers, events, pendingEvents, payments, votingPayments, ticketPayments, merchPayments, merchProducts] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { status: "PENDING" } }),
    prisma.event.count(),
    prisma.event.count({ where: { status: "PENDING" } }),
    prisma.payment.aggregate({ where: { status: "SETTLED" }, _sum: { amount: true }, _count: true }),
    prisma.payment.aggregate({ where: { status: "SETTLED", type: "VOTE" }, _sum: { quantity: true } }),
    prisma.payment.aggregate({ where: { status: "SETTLED", type: "TICKET" }, _sum: { quantity: true } }),
    prisma.payment.aggregate({ where: { status: "SETTLED", type: "MERCH" }, _sum: { amount: true } }),
    prisma.product.count()
  ]);
  res.json({ summary: {
    users,
    pendingUsers,
    events,
    pendingEvents,
    settledPayments: payments._count,
    revenue: payments._sum.amount || 0,
    votingVotes: votingPayments._sum.quantity || 0,
    ticketSales: ticketPayments._sum.quantity || 0,
    merchRevenue: merchPayments._sum.amount || 0,
    merchProducts
  } });
}));

function recapForTier(registration, tier) {
  const savedRecap = registration.scoringPhaseRecaps?.[tier.id];
  if (savedRecap && typeof savedRecap === "object") {
    return {
      scoringPenalties: savedRecap.penaltyQuantities || {},
      scoringTime: savedRecap.performanceTime || ""
    };
  }
  if (tier.system !== "GRAND_FINAL") {
    return {
      scoringPenalties: registration.scoringPenalties || {},
      scoringTime: registration.scoringTime || ""
    };
  }
  return { scoringPenalties: {}, scoringTime: "" };
}

async function getScoringEvent(eventId, requestedTierId, scoreReadOptions = null) {
  const judgeFormRead = Boolean(scoreReadOptions?.judgeId && scoreReadOptions?.registrationId);
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      criteria: { orderBy: { createdAt: "asc" } },
      scoringFormat: { select: { configuration: true } },
      registrations: {
        where: { status: "APPROVED" },
        orderBy: [
          { scoringTierId: "asc" },
          { scoringNumber: { sort: "asc", nulls: "last" } },
          { createdAt: "asc" },
          { participantName: "asc" },
          { id: "asc" }
        ],
        ...(judgeFormRead ? {
          select: {
            id: true,
            status: true,
            participantName: true,
            teamName: true,
            scoringTierId: true,
            grandFinalTierId: true,
            scoringNumber: true,
            createdAt: true,
            scoringPhaseRecaps: true,
            scoringTime: true,
            scoringPenalties: true,
            teamLogoKey: true,
            user: { select: { institution: true, image: true, avatarUrl: true } }
          }
        } : { include: { user: { select: { institution: true, image: true, avatarUrl: true } } } })
      },
      judgeAssignments: {
        include: { judge: { select: { id: true, name: true, username: true } } },
        orderBy: { createdAt: "asc" }
      },
      scores: judgeFormRead
        ? {
          where: {
            registrationId: scoreReadOptions.registrationId,
            judgeId: scoreReadOptions.judgeId
          },
          select: {
            eventId: true,
            registrationId: true,
            criterionId: true,
            judgeId: true,
            judgeLabel: true,
            value: true,
            zeroReason: true
          }
        }
        : true
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  event.registrations = event.registrations.filter((registration) => !isRegistrationWithdrawn(registration));
  const savedConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || null;
  const configuredTiers = normalizeScoringTiers(
    savedConfiguration?.tiers?.length
      ? savedConfiguration.tiers
      : [{ id: "default", name: "Tingkat 1", formatId: event.scoringFormatId || null, configuration: savedConfiguration }],
    savedConfiguration
  ).map((tier) => ({
    ...tier,
    voiceNoteEnabled: tier.voiceNoteEnabled !== false,
    participantScoreDetailsEnabled: tier.participantScoreDetailsEnabled !== false
  }));
  const activeTier = (requestedTierId
    ? configuredTiers.find((tier) => [tier.id, tier.name].some((value) => (
      normalizeScoringTierKey(value) === normalizeScoringTierKey(requestedTierId)
    )))
    : null) || configuredTiers[0];
  if (!activeTier) throw apiError(409, "Event belum memiliki tingkatan penilaian.");
  const savedTierConfiguration = activeTier.configuration || savedConfiguration;
  const tierConfiguration = savedTierConfiguration ? {
    ...savedTierConfiguration,
    settings: {
      ...(savedTierConfiguration.settings || {}),
      maxPerformanceTime: activeTier.maxPerformanceTime ?? savedTierConfiguration.settings?.maxPerformanceTime ?? ""
    }
  } : savedTierConfiguration;
  const scoringConfiguration = {
    ...(tierConfiguration || {}),
    tiers: configuredTiers,
    judges: event.judgeAssignments.map((assignment) => ({
      id: assignment.judgeId,
      label: assignment.judge.name && assignment.judge.username
        ? `${assignment.judge.name} (${assignment.judge.username})`
        : assignment.judge.username || assignment.judge.name || assignment.judgeId,
      categoryIds: assignment.assignedCategories
    }))
  };
  const allRegistrations = event.registrations;
  const regularTiers = configuredTiers.filter((tier) => tier.system !== "GRAND_FINAL");
  const defaultRegularTierId = regularTiers[0]?.id || "default";
  const tierRegistrationIds = new Set(allRegistrations
    .filter((registration) => registrationMatchesScoringTier(
      registration,
      activeTier,
      defaultRegularTierId
    ))
    .map((registration) => registration.id));
  const tierCriteria = event.criteria.filter((criterion) =>
    criterion.active && criterionMatchesScoringTier(criterion, activeTier, defaultRegularTierId));
  const activeRegistrations = event.registrations
    .filter((registration) => tierRegistrationIds.has(registration.id))
    .map((registration) => ({
      ...registration,
      ...recapForTier(registration, activeTier)
    }));
  return {
    ...event,
    criteria: tierCriteria,
    registrations: activeRegistrations,
    scores: event.scores.filter((score) => tierRegistrationIds.has(score.registrationId) && tierCriteria.some((criterion) => criterion.id === score.criterionId)),
    scoringConfiguration,
    formatConfiguration: tierConfiguration,
    scoringTiers: configuredTiers,
    activeTier,
    allRegistrations
  };
}

app.get("/api/results", publicResultsLimiter, publicResultCache, asyncRoute(async (req, res) => {
  const eventId = typeof req.query.eventId === "string" ? req.query.eventId : "";
  if (!eventId) {
    const events = await prisma.event.findMany({
      where: { status: { in: ["APPROVED", "COMPLETED"] } },
      orderBy: [{ startsAt: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        institution: true,
        category: true,
        posterUrl: true,
        status: true,
        startsAt: true,
        location: true,
        scoringConfiguration: true,
        votingConfiguration: true,
        scoringFormat: { select: { configuration: true } },
        _count: { select: { registrations: { where: { status: "APPROVED" } } } }
      }
    });
    res.json({
      events: events.map((event) => {
        const configuration = event.scoringConfiguration || event.scoringFormat?.configuration;
        const tiers = Array.isArray(configuration?.tiers) && configuration.tiers.length
          ? configuration.tiers
          : [{ id: "default", name: "Tingkat 1" }];
        return {
          id: event.id,
          name: event.name,
          institution: event.institution,
          category: event.category,
          posterUrl: event.posterUrl,
          status: event.status,
          startsAt: event.startsAt,
          competitionDateRange: competitionDateRange(
            eventCompetitionTiers(configuration),
            event.startsAt
          ),
          location: event.location,
          participantCount: event._count.registrations,
          tiers: tiers.map(({ id, name, system, leaderboardPublic, announcementPublished }) => ({
            id,
            name,
            competitionDate: formatDateDdMmYyyy(tiers.find((tier) => tier.id === id)?.competitionDate),
            system: system || "REGULAR",
            leaderboardPublic: leaderboardPublic === true,
            announcementPublished: announcementPublished === true
          }))
        };
      })
    });
    return;
  }

  const event = await prisma.event.findFirst({
    where: { id: eventId, status: { in: ["APPROVED", "COMPLETED"] } },
    select: { id: true, name: true, institution: true, startsAt: true, location: true }
  });
  if (!event) throw apiError(404, "Hasil event tidak ditemukan.");
  const scoringEvent = await getScoringEvent(event.id, typeof req.query.tierId === "string" ? req.query.tierId : undefined);
  const mode = req.query.mode === "announcement" ? "announcement" : "leaderboard";
  const publication = {
    leaderboardPublic: scoringEvent.activeTier.leaderboardPublic === true,
    announcementPublished: scoringEvent.activeTier.announcementPublished === true
  };
  const isPublished = mode === "announcement" ? publication.announcementPublished : publication.leaderboardPublic;
  const summary = isPublished ? scoringSummary(scoringEvent) : null;
  const registrationsById = new Map(scoringEvent.allRegistrations.map((registration) => [registration.id, registration]));
  const profilePhotoUrlFor = (registrationId) => publicParticipantProfilePhotoUrl(
    event.id,
    registrationId,
    registrationsById.get(registrationId)?.user
  );
  const rankingAwards = isPublished && mode === "announcement"
    ? scoringEvent.formatConfiguration?.settings?.rankingAwards || {}
    : {};
  const manualResults = Array.isArray(rankingAwards.manualResults) ? rankingAwards.manualResults : [];
  const awardCategories = (Array.isArray(rankingAwards.categories) ? rankingAwards.categories : [])
    .map((category, categoryIndex) => ({
      name: category.name || `Kategori ${categoryIndex + 1}`,
      placements: (Array.isArray(category?.placements) ? category.placements : []).map((placement, placementIndex) => ({
        id: placement.id || `award-${categoryIndex + 1}-${placementIndex + 1}`,
        name: placement.name || `Nomor kategori ${placementIndex + 1}`,
        championshipType: placement.championshipType || category.name || `Kategori ${categoryIndex + 1}`,
        scoreType: placement.scoreType || "",
        rankOrder: placement.rankOrder ?? ""
      }))
    }));
  const scoreCategories = [...new Map([
    ...(scoringEvent.formatConfiguration?.categories || []),
    ...(summary?.participants || []).flatMap((participant) => participant.categoryTotals || [])
  ].filter((category) => category?.id).map((category) => [category.id, {
    id: category.id,
    name: category.name || category.id,
    rankingGroup: category.rankingGroup
  }])).values()];
  res.json({
    event,
    tier: {
      id: scoringEvent.activeTier.id,
      name: scoringEvent.activeTier.name,
      system: scoringEvent.activeTier.system || "REGULAR"
    },
    mode,
    publication,
    announcement: mode === "announcement" && isPublished ? {
      categories: awardCategories,
      manualResults: manualResults.map((result) => ({
        placementId: result.placementId,
        displayNumber: result.displayNumber,
        schoolName: result.schoolName,
        totalScore: result.totalScore
      })),
      scoreCategories,
      judges: (scoringEvent.scoringConfiguration?.judges || []).map(({ id, label }) => ({ id, label }))
    } : null,
    rankings: (summary?.rankings || []).map((ranking) => ({
      id: ranking.id,
      name: ranking.name,
      categoryId: ranking.categoryId,
      formulaType: ranking.formulaType,
      categoryIds: ranking.categoryIds,
      comparisonLabel: ranking.comparisonLabel,
      participants: ranking.participants
        .filter((participant) => participant.rank !== null)
        .map((participant) => ({
          registrationId: participant.registrationId,
          rank: participant.rank,
          number: participant.number,
          profilePhotoUrl: profilePhotoUrlFor(participant.registrationId),
          logoUrl: participant.hasTeamLogo ? `/api/events/${encodeURIComponent(event.id)}/participants/${encodeURIComponent(participant.registrationId)}/logo` : "",
          participantName: participant.participantName,
          teamName: participant.teamName,
          schoolName: participant.institution,
          institution: participant.institution,
          tierName: scoringEvent.activeTier.name,
          total: participant.total,
          rankingTotal: participant.rankingTotal,
          categoryTotals: (participant.categoryTotals || []).map((category) => ({
            id: category.id,
            name: category.name,
            rankingGroup: category.rankingGroup,
            total: category.total
          })),
          performanceTime: participant.performanceTime,
          penaltyTotal: participant.penaltyTotal
        }))
    })).filter((ranking) => mode === "announcement" || Boolean(ranking.formulaType))
  });
}));

app.patch("/api/admin/scoring/:eventId/publication", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
 const input = parse(z.object({
   tierId: z.string().trim().min(1).max(80),
   leaderboardPublic: z.boolean().optional(),
   announcementPublished: z.boolean().optional(),
   voiceNoteEnabled: z.boolean().optional(),
   participantScoreDetailsEnabled: z.boolean().optional()
 }).refine((value) => (
   value.leaderboardPublic !== undefined
   || value.announcementPublished !== undefined
   || value.voiceNoteEnabled !== undefined
   || value.participantScoreDetailsEnabled !== undefined
 ), {
  message: "Pilih pengaturan tingkatan yang akan diubah."
 }), req.body);
 const event = await prisma.event.findUnique({
   where: { id: req.params.eventId },
   include: { scoringFormat: { select: { configuration: true } } }
 });
 if (!event) throw apiError(404, "Event tidak ditemukan.");

 const configuration = event.scoringConfiguration || event.scoringFormat?.configuration || {};
 const sourceTiers = Array.isArray(configuration.tiers) && configuration.tiers.length
   ? configuration.tiers
   : [{ id: "default", name: "Tingkat 1", formatId: event.scoringFormatId || null, configuration }];
 const tiers = normalizeScoringTiers(sourceTiers, configuration);
 const selectedTier = tiers.find((tier) => tier.id === input.tierId);
 if (!selectedTier) throw apiError(404, "Tingkatan event tidak ditemukan.");

 const updatedTier = {
   ...selectedTier,
   ...(input.leaderboardPublic !== undefined ? { leaderboardPublic: input.leaderboardPublic } : {}),
   ...(input.announcementPublished !== undefined ? { announcementPublished: input.announcementPublished } : {}),
   ...(input.voiceNoteEnabled !== undefined ? { voiceNoteEnabled: input.voiceNoteEnabled } : {}),
   ...(input.participantScoreDetailsEnabled !== undefined ? { participantScoreDetailsEnabled: input.participantScoreDetailsEnabled } : {})
 };
 const updatedConfiguration = {
   ...configuration,
   tiers: tiers.map((tier) => tier.id === updatedTier.id ? updatedTier : tier)
 };
 await prisma.event.update({
   where: { id: event.id },
   data: { scoringConfiguration: updatedConfiguration }
 });
 emitScoringConfigurationUpdate(event.id, updatedTier.id);
 res.json({ tier: updatedTier });
}));

app.patch("/api/admin/scoring/:eventId/tiers/:tierId/lock", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const input = parse(z.object({ locked: z.boolean() }), req.body);
  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    include: { scoringFormat: { select: { configuration: true } } }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const configuration = event.scoringConfiguration || event.scoringFormat?.configuration || {};
  const sourceTiers = Array.isArray(configuration.tiers) && configuration.tiers.length
    ? configuration.tiers
    : [{ id: "default", name: "Tingkat 1", configuration }];
  const tiers = normalizeScoringTiers(sourceTiers, configuration);
  const targetTier = tiers.find((tier) => tier.id === req.params.tierId);
  if (!targetTier) throw apiError(404, "Tingkatan event tidak ditemukan.");
  const updatedTiers = tiers.map((tier) => tier.id === targetTier.id
    ? { ...tier, scoresLocked: input.locked }
    : tier);
  const updatedConfiguration = { ...configuration, tiers: updatedTiers };
  await prisma.event.update({
    where: { id: event.id },
    data: { scoringConfiguration: updatedConfiguration }
  });
  emitScoringConfigurationUpdate(event.id, targetTier.id);
  res.json({ tier: { ...targetTier, scoresLocked: input.locked } });
}));

app.patch("/api/admin/scoring/:eventId/tiers/:tierId/participant-ranking", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  if (!canManageParticipantRanking(req.user?.role)) {
    throw apiError(403, "Hanya Admin yang dapat membuka atau menutup peringkat peserta.");
  }
  const input = parse(z.object({ published: z.boolean() }), req.body);
  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    include: { scoringFormat: { select: { configuration: true } } }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const configuration = event.scoringConfiguration || event.scoringFormat?.configuration || {};
  const update = updateTierRankingPublication(configuration, req.params.tierId, input.published);
  if (!update) throw apiError(404, "Tingkatan event tidak ditemukan.");
  const updatedAt = new Date().toISOString();
  await prisma.$transaction([
    prisma.event.update({
      where: { id: event.id },
      data: { scoringConfiguration: update.configuration }
    }),
    prisma.scoringAuditLog.create({
      data: {
        eventId: event.id,
        tierId: update.tier.id,
        actorId: req.user.id,
        actorName: req.user.name || req.user.username || req.user.id,
        actorRole: req.user.role,
        field: "participantRankingPublished",
        oldValue: { published: configuration.tiers?.find((tier) => tier.id === update.tier.id)?.participantRankingPublished === true },
        newValue: { published: input.published }
      }
    })
  ]);
  emitScoringConfigurationUpdate(event.id, update.tier.id);
  io.to(liveScoreRoom).emit("scoring:master-updated", {
    eventId: event.id,
    tierId: update.tier.id,
    updatedAt
  });
  res.json({ tier: update.tier });
}));

app.get("/api/admin/scoring/:eventId", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const mode = typeof req.query.mode === "string" ? req.query.mode : "score-edit";
  if (mode === "score-roster") {
    const tierId = typeof req.query.tierId === "string" ? req.query.tierId : undefined;
    const event = await getScoringEvent(req.params.eventId, tierId);
    const summary = scoringSummary(event);
    const scoreCounts = new Map();
    for (const entry of event.scores) {
      scoreCounts.set(entry.registrationId, (scoreCounts.get(entry.registrationId) || 0) + 1);
    }
    const participants = summary.participants.map((participant) => ({
      ...participant,
      savedScoreCount: scoreCounts.get(participant.registrationId) || 0,
      expectedScoreCount: participant.scores.reduce((count, score) => count + score.expected, 0)
    }));
    return res.json(buildScoreRosterPayload(event, event.activeTier, participants));
  }

  if (mode === "penalties") {
    const tierId = typeof req.query.tierId === "string" ? req.query.tierId : "";
    const registrationId = typeof req.query.registrationId === "string" ? req.query.registrationId : "";
    if (!tierId || !registrationId) throw apiError(400, "tierId dan registrationId wajib diisi.");

    const event = await prisma.event.findUnique({
      where: { id: req.params.eventId },
      select: {
        id: true,
        name: true,
        scoringConfiguration: true,
        scoringFormat: { select: { configuration: true } },
        registrations: {
          where: { id: registrationId, status: "APPROVED" },
          select: {
            id: true,
            participantName: true,
            teamName: true,
            scoringTierId: true,
            grandFinalTierId: true,
            scoringNumber: true,
            scoringTime: true,
            scoringPenalties: true,
            scoringPhaseRecaps: true
          }
        }
      }
    });
    if (!event) throw apiError(404, "Event tidak ditemukan.");
    const savedConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || null;
    const tiers = normalizeScoringTiers(
      savedConfiguration?.tiers?.length
        ? savedConfiguration.tiers
        : [{ id: "default", name: "Tingkat 1", configuration: savedConfiguration }],
      savedConfiguration
    );
    const activeTier = tiers.find((tier) => [tier.id, tier.name].some((value) => (
      normalizeScoringTierKey(value) === normalizeScoringTierKey(tierId)
    )));
    if (!activeTier) throw apiError(404, "Tingkatan event tidak ditemukan.");
    const registration = event.registrations[0];
    const defaultRegularTierId = tiers.find((tier) => tier.system !== "GRAND_FINAL")?.id || "default";
    if (!registration || isRegistrationWithdrawn(registration)
      || !registrationMatchesScoringTier(registration, activeTier, defaultRegularTierId)) {
      throw apiError(404, "Peserta tidak ditemukan pada tingkatan ini.");
    }

    const recap = recapForTier(registration, activeTier);
    return res.json(buildScorePenaltyEditPayload(event, activeTier, {
      ...registration,
      scoringPenalties: recap.scoringPenalties,
      scoringTime: recap.scoringTime
    }));
  }

  if (mode === "score-edit") {
    const event = await prisma.event.findUnique({
      where: { id: req.params.eventId },
      select: {
        id: true,
        name: true,
        scoringConfiguration: true,
        scoringFormatId: true,
        scoringFormat: { select: { id: true, name: true, configuration: true } },
        registrations: {
          where: { status: "APPROVED" },
          select: { scoringPhaseRecaps: true }
        }
      }
    });
    if (!event) throw apiError(404, "Event tidak ditemukan.");
    event._count = {
      registrations: event.registrations.filter((registration) => !isRegistrationWithdrawn(registration)).length
    };
    return res.json(buildScoreEditSelectionPayload(
      event,
      typeof req.query.tierId === "string" ? req.query.tierId : undefined
    ));
  }

  if (mode === "config") {
    const event = await prisma.event.findUnique({
      where: { id: req.params.eventId },
      select: {
        id: true,
        name: true,
        scoringConfiguration: true,
        scoringFormatId: true,
        scoringFormat: { select: { id: true, name: true, configuration: true } },
        judgeAssignments: {
          orderBy: { createdAt: "asc" },
          select: {
            judgeId: true,
            assignedCategories: true,
            judge: { select: { name: true, username: true } }
          }
        },
        registrations: {
          where: { status: "APPROVED" },
          select: {
            id: true,
            participantName: true,
            teamName: true,
            scoringTierId: true,
            grandFinalTierId: true,
            scoringNumber: true,
            scoringPhaseRecaps: true,
            user: { select: { institution: true } }
          }
        }
      }
    });
    if (!event) throw apiError(404, "Event tidak ditemukan.");
    event.participantAssignments = event.registrations.map((registration) => ({
      ...registration,
      withdrawn: isRegistrationWithdrawn(registration)
    }));
    return res.json(buildScoringConfigurationPayload(
      event,
      typeof req.query.tierId === "string" ? req.query.tierId : undefined
    ));
  }

  if (mode !== "full" && mode !== "results") throw apiError(400, "Mode data penilaian tidak valid.");
  const event = await getScoringEvent(req.params.eventId, typeof req.query.tierId === "string" ? req.query.tierId : undefined);
  const summary = scoringSummary(event);
  const registrationsById = new Map(event.allRegistrations.map((registration) => [registration.id, registration]));
  const participantPresentation = (participant) => {
    const registrationId = participant.registrationId || participant.id;
    const registration = registrationsById.get(registrationId);
    return {
      ...participant,
      profilePhotoUrl: registration
        ? publicParticipantProfilePhotoUrl(event.id, registrationId, registration.user)
        : "",
      logoUrl: participant.logoUrl || (registration?.teamLogoKey
        ? `/api/events/${encodeURIComponent(event.id)}/participants/${encodeURIComponent(registrationId)}/logo`
        : "")
    };
  };
  if (mode === "results") {
    return res.json(buildScoringResultsPayload({
      event,
      tiers: event.scoringTiers,
      activeTier: event.activeTier,
      configuration: event.formatConfiguration || {},
      summary,
      participantPresentation
    }));
  }
  const judgeSubmissions = await prisma.judgeScoreSubmission.findMany({
      where: { eventId: event.id, tierId: event.activeTier.id },
      orderBy: [{ registrationId: "asc" }, { submittedAt: "desc" }],
      select: {
        id: true,
        registrationId: true,
        judgeId: true,
        locked: true,
        submittedAt: true,
        judge: { select: { name: true, username: true } }
      }
    });
  res.json({
    event: { id: event.id, name: event.name },
    tiers: event.scoringTiers,
    activeTier: event.activeTier,
    participantAssignments: event.allRegistrations.map((registration) => ({
      registrationId: registration.id,
      participantName: registration.participantName,
      teamName: registration.teamName,
      tierId: registration.scoringTierId || event.scoringTiers.find((tier) => tier.system !== "GRAND_FINAL")?.id,
      grandFinalTierId: registration.grandFinalTierId,
      scoringNumber: registration.scoringNumber,
      profilePhotoUrl: publicParticipantProfilePhotoUrl(event.id, registration.id, registration.user),
      logoUrl: registration.teamLogoKey ? `/api/events/${encodeURIComponent(event.id)}/participants/${encodeURIComponent(registration.id)}/logo` : ""
    })),
    criteria: event.criteria,
    configuration: event.formatConfiguration,
    judges: event.scoringConfiguration?.judges || [],
    participants: summary.participants.map(participantPresentation),
    judgeSubmissions: judgeSubmissions.map(({ judge, ...submission }) => ({
      ...submission,
      judgeLabel: judge.name && judge.username
        ? `${judge.name} (${judge.username})`
        : judge.username || judge.name || submission.judgeId
    })),
    masterParticipants: summary.masterParticipants.map(participantPresentation),
    rankings: summary.rankings.map((ranking) => ({
      ...ranking,
      participants: ranking.participants.map(participantPresentation)
    })),
    settings: summary.settings,
    zeroScoreReasons,
    scoreEntries: event.scores.map(({ registrationId, criterionId, judgeId, judgeLabel, value, zeroReason }) => ({
      registrationId, criterionId, judgeId, judgeLabel, value, zeroReason
    })),
  });
}));

app.get("/api/admin/scoring/:eventId/audit", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const tierId = typeof req.query.tierId === "string" ? req.query.tierId : "";
  const registrationId = typeof req.query.registrationId === "string" ? req.query.registrationId : "";
  if (!tierId || !registrationId) throw apiError(400, "tierId dan registrationId wajib diisi.");
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: registrationId, eventId: req.params.eventId },
    select: { id: true }
  });
  if (!registration) throw apiError(404, "Peserta tidak ditemukan pada event ini.");
  const entries = await prisma.scoringAuditLog.findMany({
    where: { eventId: req.params.eventId, tierId, registrationId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      actorId: true,
      actorName: true,
      actorRole: true,
      field: true,
      oldValue: true,
      newValue: true,
      createdAt: true
    }
  });
  res.json({ entries });
}));

app.post("/api/admin/scoring/:eventId/participants", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    tierId: z.string().min(1).optional(),
    participants: z.array(z.object({
      participantName: z.string().trim().min(2).max(100),
      teamName: z.string().trim().max(120).optional()
    })).min(1).max(500)
  }), req.body);
  const event = await prisma.event.findUnique({ where: { id: req.params.eventId }, select: { id: true, scoringConfiguration: true } });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const configuredTiers = getRegistrationTiers(event.scoringConfiguration || {});
  const tierId = input.tierId || configuredTiers[0].id;
  if (!configuredTiers.some((tier) => tier.id === tierId)) throw apiError(400, "Tingkatan peserta tidak tersedia pada event ini.");
  const normalizedNames = input.participants.map(({ participantName }) => participantName.toLocaleLowerCase("id-ID"));
  if (new Set(normalizedNames).size !== normalizedNames.length) throw apiError(400, "Daftar peserta memuat nama atau nomor ganda.");
  const registrations = await prisma.$transaction(async (tx) => {
    const quota = event.scoringConfiguration?.eventDetails?.quota;
    if (quota !== null && quota !== undefined) {
      const approvedCount = await tx.eventRegistration.count({
        where: { eventId: event.id, status: "APPROVED" }
      });
      if (approvedCount + input.participants.length > Number(quota)) {
        throw apiError(409, "Jumlah peserta melebihi sisa kuota event.");
      }
    }
    return Promise.all(input.participants.map((participant) => tx.eventRegistration.create({
      data: {
        eventId: event.id,
        scoringTierId: tierId,
        participantName: participant.participantName,
        teamName: participant.teamName || "",
        status: "APPROVED"
      }
    })));
  }, { isolationLevel: "Serializable" }).catch((error) => {
    if (error.code === "P2002") throw apiError(409, "Nama peserta sudah terdaftar pada event ini.");
    if (error.code === "P2034") throw apiError(409, "Kuota event sedang diperbarui oleh proses lain. Muat ulang lalu coba kembali.");
    throw error;
  });
  res.status(201).json({ participants: registrations });
}));

app.post("/api/admin/scoring/:eventId/upload", requireAuth, requireAdminScoresOrStaffEvent, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    scores: z.array(z.object({
      registrationId: z.string().min(1),
      criterionId: z.string().min(1),
      judgeId: z.string().min(1).optional(),
      judgeLabel: z.string().trim().min(2).max(120).optional(),
      value: z.number().int().finite().nullable(),
      zeroReason: z.string().trim().max(500).nullable().optional()
    })).max(5000),
    recaps: z.array(z.object({
      registrationId: z.string().min(1),
      penaltyQuantities: z.record(z.number().int().min(0).max(100000)),
      performanceTime: z.string().trim().max(5).refine(isValidPerformanceTime, "Waktu tampil harus menggunakan format MM:SS.")
    })).max(500)
  }), req.body);
  if (input.scores.length && !canAdminEditJudgeScores(req.user?.role)) {
    throw apiError(403, "Hanya Admin yang dapat mengoreksi nilai Juri.");
  }
  const event = await getScoringEvent(req.params.eventId, typeof req.query.tierId === "string" ? req.query.tierId : undefined);
  if (input.scores.length > 0 && event.activeTier.scoresLocked === true) {
    throw apiError(423, `Nilai tingkat ${event.activeTier.name} sedang terkunci final.`);
  }
  const configuration = event.scoringConfiguration;
  const registrations = new Map(event.registrations
    .filter((registration) => registration.status === "APPROVED")
    .map((registration) => [registration.id, registration]));
  const criteria = new Map(event.criteria
    .filter((criterion) => criterion.active)
    .map((criterion) => [criterion.id, criterion]));
  const assignmentCategories = scoringCategoriesForEvent(event);
  const existingScoreForJudge = (scores, score, assignment, criterion) => {
    const byJudgeId = score.judgeId && scores.find((item) => item.judgeId === score.judgeId);
    if (byJudgeId) return byJudgeId;
    const byLegacyLabel = scores.find((item) => item.judgeId == null && item.judgeLabel === score.judgeLabel);
    if (byLegacyLabel) return byLegacyLabel;
    const eligibleAssignments = event.judgeAssignments.filter((item) => isCriterionAssignedToCategories(
      criterion,
      new Set((item.assignedCategories || []).map(normalizeScoringTierKey)),
      assignmentCategories
    ));
    const legacyScores = scores.filter((item) => item.judgeId == null);
    return assignment && eligibleAssignments.length === 1
      && eligibleAssignments[0].judgeId === assignment.judgeId
      && legacyScores.length === 1
      ? legacyScores[0]
      : null;
  };
  const scoreKeys = new Set();
  for (const score of input.scores) {
    const criterion = criteria.get(score.criterionId);
    if (!registrations.has(score.registrationId)) throw apiError(400, "Daftar nilai memuat peserta yang tidak aktif atau belum disetujui pada tingkatan ini.");
    if (!criterion) throw apiError(400, "Daftar nilai memuat kriteria yang tidak aktif pada event ini.");
    const assignment = score.judgeId
      ? event.judgeAssignments.find((item) => item.judgeId === score.judgeId)
      : event.judgeAssignments.find((item) => {
        const label = item.judge.name && item.judge.username
          ? `${item.judge.name} (${item.judge.username})`
          : item.judge.username || item.judge.name || item.judgeId;
        return label === score.judgeLabel;
      });
    const existingScores = event.scores.filter((item) => (
      item.registrationId === score.registrationId && item.criterionId === score.criterionId
    ));
    const existingScore = existingScoreForJudge(existingScores, score, assignment, criterion);
    const assignedCategoryIds = new Set((assignment?.assignedCategories || []).map(normalizeScoringTierKey));
    const assigned = Boolean(assignment
      && isCriterionAssignedToCategories(criterion, assignedCategoryIds, assignmentCategories));
    if (!assignment && !existingScore) throw apiError(400, "Daftar nilai memuat juri yang tidak dikenal untuk peserta dan kriteria tersebut.");
    if (!assigned && !existingScore) throw apiError(400, "Daftar nilai memuat juri yang tidak ditugaskan pada kategori tersebut.");
    const assignedJudgeLabel = assignment?.judge.name && assignment.judge.username
        ? `${assignment.judge.name} (${assignment.judge.username})`
        : assignment?.judge.username || assignment?.judge.name || assignment?.judgeId;
    const judgeLabel = assignedJudgeLabel || score.judgeLabel || existingScore?.judgeLabel;
    if (!judgeLabel) throw apiError(400, "Label juri wajib tersedia untuk menyimpan nilai.");
    const judgeId = score.judgeId || assignment?.judgeId || existingScore?.judgeId || null;
    const categoryScale = configuration?.categories
      ?.find((category) => category.id === criterion.categoryId)
      ?.scoreScales?.[criterion.name];
    const minimumScore = Number.isInteger(categoryScale?.minScore) ? categoryScale.minScore : 12;
    const increment = Number.isInteger(categoryScale?.increment) && categoryScale.increment > 0
      ? categoryScale.increment
      : 3;
    if (score.value !== null && score.value !== 0
      && (score.value < Math.max(minimumScore, criterion.minScore) || score.value > criterion.maxScore
        || (score.value - minimumScore) % increment !== 0)) {
      throw apiError(400, `Nilai untuk ${criterion.name} harus mengikuti rentang ${minimumScore} sampai ${criterion.maxScore} dengan kenaikan ${increment}.`);
    }
    score.judgeId = judgeId || undefined;
    score.judgeLabel = judgeLabel;
    score.zeroReason = score.value === 0 ? score.zeroReason || null : null;
    const key = `${score.registrationId}:${score.criterionId}:${judgeId || judgeLabel}`;
    if (scoreKeys.has(key)) throw apiError(400, "Daftar nilai memuat entri ganda.");
    scoreKeys.add(key);
  }
  const penaltyIds = new Set((configuration?.penalties || []).map((penalty) => penalty.id));
  const recapIds = new Set();
  for (const recap of input.recaps) {
    if (!registrations.has(recap.registrationId)) throw apiError(400, "Daftar rekap memuat peserta yang tidak aktif atau belum disetujui pada tingkatan ini.");
    if (recapIds.has(recap.registrationId)) throw apiError(400, "Daftar rekap memuat peserta ganda.");
    if (Object.keys(recap.penaltyQuantities).some((id) => !penaltyIds.has(id))) throw apiError(400, "Daftar rekap memuat pinalti yang tidak tersedia.");
    recapIds.add(recap.registrationId);
  }
  await prisma.$transaction(async (tx) => {
    for (const score of input.scores) {
      const matches = await tx.competitionScore.findMany({
        where: { registrationId: score.registrationId, criterionId: score.criterionId }
      });
      const criterion = criteria.get(score.criterionId);
      const assignment = score.judgeId
        ? event.judgeAssignments.find((item) => item.judgeId === score.judgeId)
        : event.judgeAssignments.find((item) => {
          const label = item.judge.name && item.judge.username
            ? `${item.judge.name} (${item.judge.username})`
            : item.judge.username || item.judge.name || item.judgeId;
          return label === score.judgeLabel;
        });
      const existing = existingScoreForJudge(matches, score, assignment, criterion);
      const labelCollision = matches.find((item) => item.judgeLabel === score.judgeLabel
        && item.judgeId != null && item.judgeId !== score.judgeId);
      if (labelCollision) throw apiError(409, `Label juri "${score.judgeLabel}" sudah digunakan oleh juri lain pada item ini.`);
      let savedScore = existing || null;
      if (score.value === null) {
        if (existing) await tx.competitionScore.delete({ where: { id: existing.id } });
      } else {
        const data = {
          judgeId: score.judgeId || existing?.judgeId || null,
          judgeLabel: score.judgeLabel,
          value: score.value,
          zeroReason: score.zeroReason
        };
        savedScore = existing
          ? await tx.competitionScore.update({ where: { id: existing.id }, data })
          : await tx.competitionScore.create({
            data: {
              eventId: event.id,
              registrationId: score.registrationId,
              criterionId: score.criterionId,
              ...data
            }
          });
      }
      const changed = score.value === null
        ? Boolean(existing)
        : existing?.value !== score.value
          || existing?.zeroReason !== score.zeroReason
          || existing?.judgeId !== savedScore?.judgeId
          || existing?.judgeLabel !== score.judgeLabel;
      if (changed) {
        await tx.scoringAuditLog.create({
          data: {
            eventId: event.id,
            tierId: event.activeTier.id,
            registrationId: score.registrationId,
            criterionId: score.criterionId,
            actorId: req.user.id,
            actorName: req.user.name || req.user.username || req.user.id,
            actorRole: req.user.role,
            field: `score:${score.criterionId}:${score.judgeId || score.judgeLabel}`,
            oldValue: existing ? {
              value: existing.value,
              zeroReason: existing.zeroReason,
              judgeId: existing.judgeId,
              judgeLabel: existing.judgeLabel
            } : {
              value: null,
              zeroReason: null,
              judgeId: score.judgeId || null,
              judgeLabel: score.judgeLabel
            },
            newValue: {
              value: score.value,
              zeroReason: score.zeroReason,
              judgeId: savedScore?.judgeId || score.judgeId || null,
              judgeLabel: score.judgeLabel
            }
          }
        });
      }
    }

    for (const recap of input.recaps) {
      const registration = event.allRegistrations.find((item) => item.id === recap.registrationId);
      const phaseRecap = {
        penaltyQuantities: recap.penaltyQuantities,
        performanceTime: recap.performanceTime
      };
      const oldRecap = recapForTier(registration || {}, event.activeTier);
      await tx.eventRegistration.update({
        where: { id: recap.registrationId },
        data: {
          scoringPhaseRecaps: {
            ...(registration?.scoringPhaseRecaps || {}),
            [event.activeTier.id]: phaseRecap
          },
          ...(event.activeTier.system !== "GRAND_FINAL" ? {
            scoringPenalties: recap.penaltyQuantities,
            scoringTime: recap.performanceTime
          } : {})
        }
      });
      const penaltyIdsToAudit = new Set([
        ...Object.keys(oldRecap.scoringPenalties || {}),
        ...Object.keys(recap.penaltyQuantities)
      ]);
      for (const penaltyId of penaltyIdsToAudit) {
        const oldQuantity = Number(oldRecap.scoringPenalties?.[penaltyId]) || 0;
        const newQuantity = Number(recap.penaltyQuantities[penaltyId]) || 0;
        if (oldQuantity === newQuantity) continue;
        await tx.scoringAuditLog.create({
          data: {
            eventId: event.id,
            tierId: event.activeTier.id,
            registrationId: recap.registrationId,
            actorId: req.user.id,
            actorName: req.user.name || req.user.username || req.user.id,
            actorRole: req.user.role,
            field: `penalty:${penaltyId}`,
            oldValue: { quantity: oldQuantity },
            newValue: { quantity: newQuantity }
          }
        });
      }
    }
  });
  const updatedAt = new Date().toISOString();
  for (const registrationId of new Set(input.scores.map((score) => score.registrationId))) {
    io.to(liveScoreRoom).emit("scoring:master-updated", {
      eventId: event.id,
      registrationId,
      tierId: event.activeTier.id,
      updatedAt
    });
  }
  if (input.recaps.length) {
    io.to(liveScoreRoom).emit("scoring:master-updated", {
      eventId: event.id,
      tierId: event.activeTier.id,
      updatedAt
    });
  }
  res.json({ uploadedScores: input.scores.length, uploadedRecaps: input.recaps.length });
}));

const scoringFormatConfigurationSchema = z.object({
  tiers: z.array(z.object({
    id: z.string().min(1),
    name: z.string().trim().min(1).max(80),
    formatId: z.string().nullable().optional(),
    configuration: z.unknown().optional()
  })).max(10).optional(),
  categories: z.array(z.object({
    id: z.string().min(1),
    name: z.string().trim().min(2).max(80),
    items: z.array(z.string().trim().min(1).max(120)),
    weights: z.record(z.string(), z.number().min(0).max(100)).optional(),
    scoreScales: z.record(z.string(), z.object({
      minScore: z.number().int().min(0).max(100000),
      columnCount: z.number().int().min(1).max(101),
      increment: z.number().int().min(1).max(100000)
    })).optional(),
    itemGroups: z.array(z.object({
      id: z.string().min(1),
      name: z.string().trim().min(1).max(80),
      items: z.array(z.string().trim().min(1).max(120)),
      subSections: z.array(z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(80),
        items: z.array(z.string().trim().min(1).max(120))
      })).optional()
    })).optional(),
    rankingGroup: z.enum(["pbb", "varfor", "danton", "kostum"]).optional(),
    maxTime: z.string().regex(/^\d{1,3}:[0-5]\d$/).optional(),
    timePenaltyPerSecond: z.number().min(0).max(100000).optional()
  })).min(1),
  penalties: z.array(z.object({
    id: z.string().min(1),
    name: z.string().trim().min(2).max(120),
    value: z.number().min(0).max(100000)
  })),
  settings: scoringSettingsSchema.optional()
});

function validateScoringFormatConfiguration(configuration) {
  const categoryNames = configuration.categories.map((category) => category.name.toLocaleLowerCase("id-ID"));
  if (new Set(categoryNames).size !== categoryNames.length) throw apiError(400, "Nama kategori tidak boleh berulang.");
  const categoryIds = new Set(configuration.categories.map((category) => category.id));
  if (categoryIds.size !== configuration.categories.length) throw apiError(400, "ID kategori tidak boleh berulang.");
  if (configuration.categories.some((category) => new Set(category.items.map((item) => item.toLocaleLowerCase("id-ID"))).size !== category.items.length)) {
    throw apiError(400, "Item penilaian tidak boleh berulang di dalam kategori yang sama.");
  }
  if (configuration.categories.some((category) => {
    if (!category.itemGroups) return false;
    const groupIds = category.itemGroups.map((group) => group.id);
    const groupNames = category.itemGroups.map((group) => group.name.toLocaleLowerCase("id-ID"));
    const subSections = category.itemGroups.flatMap((group) => group.subSections || []);
    const groupedItems = category.itemGroups.flatMap((group) => [
      ...group.items,
      ...(group.subSections || []).flatMap((subSection) => subSection.items)
    ]);
    return !category.itemGroups.length
      || new Set(groupIds).size !== groupIds.length
      || new Set(groupNames).size !== groupNames.length
      || subSections.some((subSection) => !subSection.name.trim())
      || subSections.some((subSection, index) => (
        subSections.findIndex((other) => other.id === subSection.id) !== index
      ))
      || groupedItems.length !== category.items.length
      || category.items.some((item) => groupedItems.filter((groupItem) => groupItem === item).length !== 1);
  })) {
    throw apiError(400, "Setiap item harus masuk tepat ke satu kelompok penilaian dengan nama kelompok unik.");
  }
  if (configuration.categories.some((category) => Object.entries(category.scoreScales || {}).some(([item, scale]) => (
    !category.items.includes(item)
    || scale.minScore + (scale.columnCount - 1) * scale.increment > 100000
  )))) {
    throw apiError(400, "Rentang nilai harus merujuk item aktif dan tidak boleh melebihi 100000.");
  }
  const tieBreakers = configuration.settings?.tieBreakers;
  const validSelection = (selection) => {
    if (!selection || selection.type === "time") return true;
    if (selection.type === "category" && selection.categoryId === "danton") {
      return configuration.categories.some((category) => category.rankingGroup === "danton"
        || `${category.name} ${category.id}`.toLocaleLowerCase("id-ID").includes("danton"));
    }
    const category = configuration.categories.find((item) => item.id === selection.categoryId);
    if (!category) return false;
    return selection.type !== "group" || category.itemGroups?.some((group) => group.id === selection.groupId);
  };
  if (!validSelection(tieBreakers?.overall)
    || Object.values(tieBreakers?.categories || {}).some((selection) => !validSelection(selection))) {
    throw apiError(400, "Nilai pembanding merujuk kategori atau bagian yang tidak tersedia.");
  }
  const formulaCategoryIds = configuration.settings?.scoreFormula?.categoryIds;
  if (formulaCategoryIds && (new Set(formulaCategoryIds).size !== formulaCategoryIds.length
    || formulaCategoryIds.some((id) => !categoryIds.has(id)))) {
    throw apiError(400, "Rumus nilai akhir merujuk unsur yang tidak tersedia atau berulang.");
  }
}

app.get("/api/admin/scoring-formats", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const formats = await prisma.scoringFormat.findMany({ orderBy: { updatedAt: "desc" } });
  res.json({ formats });
}));

function scoringCategoriesForEvent(event) {
  const savedConfigurations = [
    event.scoringFormatData,
    event.scoringFormat?.configuration,
    event.scoringConfiguration
  ].filter((configuration) => configuration && typeof configuration === "object");
  const tierConfigurations = savedConfigurations.flatMap((configuration) => (
    Array.isArray(configuration.tiers) && configuration.tiers.length
      ? [...configuration.tiers.map((tier) => tier.configuration || {}), configuration]
      : [configuration]
  ));
  const categories = new Map();
  for (const criterion of event.criteria || []) {
    if (criterion.categoryId && !categories.has(criterion.categoryId)) categories.set(criterion.categoryId, {
      id: criterion.categoryId,
      name: criterion.categoryName || criterion.categoryId,
      items: []
    });
    if (criterion.categoryId && criterion.name) {
      const category = categories.get(criterion.categoryId);
      if (!category.items.includes(criterion.name)) category.items.push(criterion.name);
    }
  }
  for (const configuration of tierConfigurations) {
    for (const category of configuration.categories || []) {
      if (category?.id) categories.set(category.id, {
        ...categories.get(category.id),
        id: category.id,
        name: category.name || category.id,
        rankingGroup: category.rankingGroup,
        itemGroups: Array.isArray(category.itemGroups) ? category.itemGroups : [],
        items: Array.isArray(category.items) ? category.items : []
      });
    }
  }
  return [...categories.values()].flatMap((category) => {
    const groups = Array.isArray(category.itemGroups) && category.itemGroups.length
      ? category.itemGroups
      : [];
    if (!groups.length) return [{ ...category, selectionType: "category" }];
    return groups.map((group) => ({
      id: `scoring-assignment-group:${category.id}:${group.id}`,
      name: group.name,
      selectionType: "group",
      parentCategoryId: category.id,
      parentCategoryName: category.name,
      rankingGroup: category.rankingGroup,
      items: [
        ...(Array.isArray(group.items) ? group.items : []),
        ...(Array.isArray(group.subSections) ? group.subSections.flatMap((subSection) => subSection.items || []) : [])
      ]
    }));
  });
}

function normalizeScoringTierKey(value) {
  return String(value || "").trim().toLocaleUpperCase("id-ID");
}

function criterionMatchesScoringTier(criterion, tier, defaultTierId) {
  if (!criterion.tierId) return normalizeScoringTierKey(tier?.id) === normalizeScoringTierKey(defaultTierId);
  const criterionTier = normalizeScoringTierKey(criterion.tierId);
  return criterionTier === normalizeScoringTierKey(tier?.id)
    || criterionTier === normalizeScoringTierKey(tier?.name);
}

function registrationMatchesScoringTier(registration, tier, defaultTierId) {
  const registrationTier = normalizeScoringTierKey(
    tier.system === "GRAND_FINAL"
      ? registration.grandFinalTierId
      : registration.scoringTierId || defaultTierId
  );
  return registrationTier === normalizeScoringTierKey(tier.id)
    || registrationTier === normalizeScoringTierKey(tier.name);
}

function scoringCategoryGroup(value) {
  const normalized = String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleUpperCase("id-ID");
  if (normalized.includes("DANTON")) return "DANTON";
  if (normalized.includes("KOSTUM")) return "KOSTUM";
  if (normalized.includes("VARFOR") || normalized.includes("VARIASI") || normalized.includes("FORMASI")) return "VARFOR";
  if (normalized.includes("PBB")) return "PBB";
  return normalized;
}

function normalizeAssignedCategories(categories, requestedCategories) {
  const assignedIds = new Set();
  for (const requestedValue of requestedCategories) {
    const normalized = String(requestedValue).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleUpperCase("id-ID");
    if (["WAKTU", "WAKTU_TAMPIL", "TIME", "PERFORMANCE_TIME"].includes(normalized)) {
      assignedIds.add("WAKTU");
      continue;
    }
    const group = scoringCategoryGroup(requestedValue);
    const exactCategories = categories.filter((category) => (
      [category.id, category.name, category.rankingGroup].filter(Boolean).some((value) => (
        String(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleUpperCase("id-ID") === normalized
      ))
    ));
    const parentMatches = categories.filter((category) => category.parentCategoryId
      && [category.parentCategoryId, category.parentCategoryName].filter(Boolean).some((value) => (
        String(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleUpperCase("id-ID") === normalized
      )));
    const matchingCategories = exactCategories.length ? exactCategories : parentMatches.length ? parentMatches : categories.filter((category) => (
      scoringCategoryGroup(category.id) === group
      || scoringCategoryGroup(category.name) === group
      || (category.rankingGroup && scoringCategoryGroup(category.rankingGroup) === group)
    ));
    if (!matchingCategories.length) return null;
    matchingCategories.forEach((category) => assignedIds.add(category.id));
  }
  return [...assignedIds];
}

const judgeAssignmentsRequestSchema = z.object({
  assignments: z.array(z.object({
    judgeId: z.string().trim().min(1).max(128),
    assignedCategories: z.array(z.string().trim().min(1).max(2000)).min(1).max(100)
  }).strict()).max(100)
}).strict();

app.get("/api/admin/events/:eventId/judge-assignments", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    select: {
      id: true,
      name: true,
      scoringConfiguration: true,
      scoringFormatData: true,
      scoringFormat: { select: { configuration: true } },
      criteria: { where: { active: true }, select: { categoryId: true, categoryName: true } }
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const [judges, assignments] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: "DEWAN_JURI",
        isVerified: true,
        isApproved: true,
        approvalStatus: "APPROVED",
        status: "ACTIVE"
      },
      select: { id: true, name: true, username: true, email: true, institution: true },
      orderBy: [{ name: "asc" }, { username: "asc" }]
    }),
    prisma.judgeAssignment.findMany({
      where: { eventId: event.id },
      include: { judge: { select: { id: true, name: true, username: true, email: true } } },
      orderBy: { createdAt: "asc" }
    })
  ]);
  res.json({
    event: { id: event.id, name: event.name },
    categories: scoringCategoriesForEvent(event),
    judges,
    assignments
  });
}));

app.put("/api/admin/events/:eventId/judge-assignments", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(judgeAssignmentsRequestSchema, req.body);
  const judgeIds = input.assignments.map((assignment) => assignment.judgeId);
  if (new Set(judgeIds).size !== judgeIds.length) {
    throw apiError(400, "Akun Dewan Juri tidak boleh ditugaskan lebih dari satu kali pada event yang sama.");
  }
  if (input.assignments.some((assignment) => new Set(assignment.assignedCategories).size !== assignment.assignedCategories.length)) {
    throw apiError(400, "Kategori pada setiap penugasan tidak boleh berulang.");
  }

  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    select: {
      id: true,
      scoringConfiguration: true,
      scoringFormat: { select: { configuration: true } },
      criteria: { where: { active: true }, select: { categoryId: true, categoryName: true } }
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const categories = scoringCategoriesForEvent(event);
  const normalizedAssignments = input.assignments.map((assignment) => {
    const assignedCategories = normalizeAssignedCategories(categories, assignment.assignedCategories);
    if (!assignedCategories?.length) {
      throw apiError(400, "Penugasan memuat kategori yang tidak tersedia pada konfigurasi event.");
    }
    return { ...assignment, assignedCategories };
  });

  if (judgeIds.length) {
    const eligibleJudges = await prisma.user.count({
      where: {
        id: { in: judgeIds },
        role: "DEWAN_JURI",
        isVerified: true,
        isApproved: true,
        approvalStatus: "APPROVED",
        status: "ACTIVE"
      }
    });
    if (eligibleJudges !== judgeIds.length) {
      throw apiError(400, "Penugasan hanya dapat diberikan kepada akun Dewan Juri aktif dan terverifikasi.");
    }
  }

  const assignments = await prisma.$transaction(async (transaction) => {
    await transaction.judgeAssignment.deleteMany({ where: { eventId: event.id } });
    if (input.assignments.length) {
      await transaction.judgeAssignment.createMany({
        data: normalizedAssignments.map((assignment) => ({ eventId: event.id, ...assignment }))
      });
    }
    return transaction.judgeAssignment.findMany({
      where: { eventId: event.id },
      include: { judge: { select: { id: true, name: true, username: true, email: true } } },
      orderBy: { createdAt: "asc" }
    });
  });
  emitScoringConfigurationUpdate(event.id);
  res.json({ assignments });
}));

const singleJudgeAssignmentRequestSchema = z.object({
  eventId: z.string().trim().min(1).max(128),
  judgeId: z.string().trim().min(1).max(128),
  assignedCategories: z.array(z.string().trim().min(1).max(2000)).min(1).max(100)
}).strict();

app.post("/api/admin/assign-judge", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(singleJudgeAssignmentRequestSchema, req.body);
  if (new Set(input.assignedCategories).size !== input.assignedCategories.length) {
    throw apiError(400, "Kategori pada penugasan tidak boleh berulang.");
  }

  const event = await prisma.event.findUnique({
    where: { id: input.eventId },
    select: {
      id: true,
      status: true,
      scoringConfiguration: true,
      scoringFormatData: true,
      scoringFormat: { select: { configuration: true } },
      criteria: { where: { active: true }, select: { categoryId: true, categoryName: true } }
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  if (event.status !== "APPROVED") throw apiError(400, "Penugasan hanya dapat diberikan pada event yang aktif.");

  const assignedCategories = normalizeAssignedCategories(scoringCategoriesForEvent(event), input.assignedCategories);
  if (!assignedCategories?.length) {
    throw apiError(400, "Pilih setidaknya satu kategori yang tersedia pada konfigurasi event.");
  }

  const eligibleJudge = await prisma.user.findFirst({
    where: {
      id: input.judgeId,
      role: "DEWAN_JURI",
      isVerified: true,
      isApproved: true,
      approvalStatus: "APPROVED",
      status: "ACTIVE"
    },
    select: { id: true }
  });
  if (!eligibleJudge) {
    throw apiError(400, "Penugasan hanya dapat diberikan kepada akun Dewan Juri aktif dan terverifikasi.");
  }

  const assignment = await prisma.judgeAssignment.upsert({
    where: { eventId_judgeId: { eventId: event.id, judgeId: eligibleJudge.id } },
    create: { eventId: event.id, judgeId: eligibleJudge.id, assignedCategories },
    update: { assignedCategories }
  });
  const assignments = await prisma.judgeAssignment.findMany({
    where: { eventId: event.id },
    include: { judge: { select: { id: true, name: true, username: true, email: true } } },
    orderBy: { createdAt: "asc" }
  });
  emitScoringConfigurationUpdate(event.id);
  res.json({ assignment, assignments });
}));

app.post("/api/admin/scoring-formats", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    name: z.string().trim().min(2).max(100),
    configuration: scoringFormatConfigurationSchema
  }), req.body);
  validateScoringFormatConfiguration(input.configuration);
  const format = await prisma.scoringFormat.create({
    data: {
      name: input.name,
      configuration: input.configuration,
      createdById: req.user.id
    }
  });
  res.status(201).json({ format });
}));

app.put("/api/admin/scoring-formats/:formatId", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    name: z.string().trim().min(2).max(100),
    configuration: scoringFormatConfigurationSchema
  }), req.body);
  validateScoringFormatConfiguration(input.configuration);
  const format = await prisma.scoringFormat.update({
    where: { id: req.params.formatId },
    data: { name: input.name, configuration: input.configuration }
  }).catch((error) => {
    if (error.code === "P2025") throw apiError(404, "Format penilaian tidak ditemukan.");
    throw error;
  });
  res.json({ format });
}));

app.delete("/api/admin/scoring-formats/:formatId", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const format = await prisma.scoringFormat.findUnique({ where: { id: req.params.formatId }, select: { id: true } });
  if (!format) throw apiError(404, "Format penilaian tidak ditemukan.");
  const linkedEvent = await prisma.event.findFirst({
    where: {
      OR: [
        { scoringFormatId: format.id },
        { scoringConfiguration: { path: ["tiers"], array_contains: [{ formatId: format.id }] } }
      ]
    },
    select: { id: true }
  });
  if (linkedEvent) throw apiError(409, "Format sedang digunakan oleh event. Lepaskan format dari tingkatan event terlebih dahulu.");
  await prisma.scoringFormat.delete({ where: { id: format.id } });
  res.status(204).end();
}));

app.patch("/api/admin/scoring/:eventId/tiers", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    tiers: z.array(z.object({
      id: z.string().trim().min(1).max(80),
      name: z.string().trim().min(1).max(80),
      system: z.enum(["REGULAR", "GRAND_FINAL"]).optional(),
      parentTierId: z.string().trim().min(1).max(80).optional(),
      maxPerformanceTime: z.string().max(5).regex(/^\d{2}:[0-5]\d$/).or(z.literal("")).optional()
    })).min(1).max(20)
  }), req.body);
  if (new Set(input.tiers.map((tier) => tier.id)).size !== input.tiers.length
    || new Set(input.tiers.map((tier) => tier.name.toLocaleLowerCase("id-ID"))).size !== input.tiers.length) {
    throw apiError(400, "ID dan nama tingkatan harus unik.");
  }
  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    include: {
    registrations: { select: { id: true, scoringTierId: true, grandFinalTierId: true, scores: { select: { id: true, criterion: { select: { tierId: true } } } } } },
    criteria: { select: { id: true, tierId: true } }
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const currentConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || {};
  const currentTiers = normalizeScoringTiers(
    currentConfiguration.tiers?.length
      ? currentConfiguration.tiers
      : [{ id: "default", name: "Tingkat 1", formatId: event.scoringFormatId || null, configuration: currentConfiguration }],
    currentConfiguration
  );
  const nextIds = new Set(input.tiers.map((tier) => tier.id));
  const removedIds = currentTiers.filter((tier) => !nextIds.has(tier.id)).map((tier) => tier.id);
  const hasDataInRemovedTier = event.registrations.some((registration) =>
    (removedIds.includes(registration.scoringTierId || currentTiers[0].id) || removedIds.includes(registration.grandFinalTierId))
    && registration.scores.some((score) => removedIds.includes(score.criterion.tierId)));
  const hasAssignedParticipant = event.registrations.some((registration) =>
    removedIds.includes(registration.scoringTierId || currentTiers.find((tier) => tier.system !== "GRAND_FINAL")?.id)
    || removedIds.includes(registration.grandFinalTierId));
  const hasCriteriaInRemovedTier = event.criteria.some((criterion) => removedIds.includes(criterion.tierId));
  if (hasDataInRemovedTier || hasAssignedParticipant || hasCriteriaInRemovedTier) {
    throw apiError(409, "Tingkatan tidak dapat dihapus selama masih memiliki peserta atau nilai. Pindahkan peserta terlebih dahulu.");
  }
  const tiers = input.tiers.map((tier) => ({
    ...currentTiers.find((existing) => existing.id === tier.id),
    ...tier,
    maxPerformanceTime: tier.maxPerformanceTime
      ?? currentTiers.find((existing) => existing.id === tier.id)?.maxPerformanceTime
      ?? ""
  }));
  const nextConfiguration = {
    ...currentConfiguration,
    tiers,
    categories: currentConfiguration.categories || [],
    penalties: currentConfiguration.penalties || []
  };
  delete nextConfiguration.judges;
  await prisma.event.update({ where: { id: event.id }, data: { scoringConfiguration: nextConfiguration } });
  emitScoringConfigurationUpdate(event.id);
  res.json({ tiers });
}));

app.patch("/api/admin/scoring/:eventId/participants/:registrationId/tier", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const input = parse(z.object({ tierId: z.string().min(1) }), req.body);
  const event = await prisma.event.findUnique({ where: { id: req.params.eventId }, select: { id: true, scoringConfiguration: true } });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const tiers = getRegistrationTiers(event.scoringConfiguration || {});
  if (!tiers.some((tier) => tier.id === input.tierId)) throw apiError(400, "Tingkatan tidak tersedia pada event ini.");
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, eventId: event.id, status: "APPROVED" },
    include: { scores: { select: { criterion: { select: { tierId: true } } } } }
  });
  if (!registration) throw apiError(404, "Peserta tidak ditemukan pada event ini.");
  if (registration.scores.some((score) => score.criterion.tierId !== input.tierId
    && score.criterion.tierId !== registration.grandFinalTierId)) {
    throw apiError(409, "Peserta sudah memiliki nilai pada tingkatan berbeda dan tidak dapat dipindahkan.");
  }
  const currentFinalTier = registration.grandFinalTierId
    ? normalizeScoringTiers(event.scoringConfiguration?.tiers, event.scoringConfiguration)
      .find((tier) => tier.id === registration.grandFinalTierId)
    : null;
  const nextFinalTier = currentFinalTier?.parentTierId === input.tierId ? currentFinalTier.id : null;
  if (currentFinalTier && !nextFinalTier && registration.scores.some((score) => score.criterion.tierId === currentFinalTier.id)) {
    throw apiError(409, "Tingkatan tidak dapat diubah karena peserta sudah memiliki nilai Grand Final.");
  }
  const updated = await prisma.eventRegistration.update({
    where: { id: registration.id },
    data: {
      scoringTierId: input.tierId,
      grandFinalTierId: nextFinalTier,
      ...(registration.scoringTierId !== input.tierId ? { scoringNumber: null } : {})
    }
  });
  res.json({ registration: updated });
}));

app.patch("/api/admin/scoring/:eventId/participants/:registrationId/grand-final", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const input = parse(z.object({ tierId: z.string().min(1).nullable() }), req.body);
  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    select: { id: true, scoringConfiguration: true }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const tiers = normalizeScoringTiers(event.scoringConfiguration?.tiers, event.scoringConfiguration);
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, eventId: event.id, status: "APPROVED" },
    include: { scores: { select: { criterion: { select: { tierId: true } } } } }
  });
  if (!registration) throw apiError(404, "Peserta tidak ditemukan pada event ini.");
  const regularTier = getRegistrationTiers(event.scoringConfiguration || {})
    .find((tier) => tier.id === registration.scoringTierId) || getRegistrationTiers(event.scoringConfiguration || {})[0];
  const finalTier = input.tierId ? tiers.find((tier) => tier.id === input.tierId && tier.system === "GRAND_FINAL") : null;
  if (input.tierId && (!finalTier || finalTier.parentTierId !== regularTier?.id)) {
    throw apiError(400, "Babak Grand Final tidak sesuai dengan tingkatan peserta.");
  }
  if (registration.grandFinalTierId && registration.grandFinalTierId !== input.tierId
    && registration.scores.some((score) => score.criterion.tierId === registration.grandFinalTierId)) {
    throw apiError(409, "Peserta sudah memiliki nilai Grand Final dan tidak dapat dikeluarkan dari babak tersebut.");
  }
  const updated = await prisma.eventRegistration.update({
    where: { id: registration.id },
    data: { grandFinalTierId: input.tierId }
  });
  res.json({ registration: updated });
}));

app.patch("/api/admin/scoring/:eventId/participants/:registrationId/number", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const input = parse(z.object({ number: z.number().int().min(1).max(100).nullable() }), req.body);
  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    select: { id: true, scoringConfiguration: true }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const tiers = getRegistrationTiers(event.scoringConfiguration || {});
  try {
    const registration = await prisma.$transaction(async (tx) => {
      const current = await tx.eventRegistration.findFirst({
        where: { id: req.params.registrationId, eventId: event.id, status: "APPROVED" },
        select: { id: true, scoringTierId: true }
      });
      if (!current) throw apiError(404, "Peserta tidak ditemukan pada event ini.");
      const tierId = tiers.some((tier) => tier.id === current.scoringTierId)
        ? current.scoringTierId
        : tiers[0].id;
      if (input.number !== null) {
        const duplicate = await tx.eventRegistration.findFirst({
          where: {
            eventId: event.id,
            scoringTierId: tierId,
            scoringNumber: input.number,
            id: { not: current.id }
          },
          select: { id: true }
        });
        if (duplicate) throw apiError(409, `Nomor tampil ${input.number} sudah digunakan pada tingkatan ini.`);
      }
      return tx.eventRegistration.update({
        where: { id: current.id },
        data: { scoringTierId: tierId, scoringNumber: input.number }
      });
    }, { isolationLevel: "Serializable" });
    res.json({ registration });
  } catch (error) {
    if (error.code === "P2002") throw apiError(409, `Nomor tampil ${input.number} sudah digunakan pada tingkatan ini.`);
    if (error.code === "P2034") throw apiError(409, "Nomor tampil sedang diperbarui oleh admin lain. Silakan coba kembali.");
    throw error;
  }
}));

app.post("/api/admin/scoring-formats/apply", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    eventId: z.string().min(1),
    formatId: z.string().min(1),
    tierId: z.string().min(1).optional(),
    preserveTierPerformanceTime: z.boolean().optional()
  }), req.body);
  const [event, format] = await Promise.all([
    prisma.event.findUnique({
      where: { id: input.eventId },
      select: {
        id: true,
        scoringFormatId: true,
        scoringConfiguration: true,
        criteria: {
          select: {
            id: true,
            tierId: true,
            categoryId: true,
            name: true,
            active: true,
            scores: { select: { value: true } }
          }
        }
      }
    }),
    prisma.scoringFormat.findUnique({ where: { id: input.formatId } })
  ]);
  if (!event || !format) throw apiError(404, "Event atau format penilaian tidak ditemukan.");
  const currentConfiguration = event.scoringConfiguration || format.configuration;
  const tiers = normalizeScoringTiers(
    currentConfiguration.tiers?.length
      ? currentConfiguration.tiers
      : [{ id: "default", name: "Tingkat 1", formatId: event.scoringFormatId || null, configuration: currentConfiguration }],
    currentConfiguration
  );
  const tierId = input.tierId || tiers[0].id;
  const tier = tiers.find((item) => item.id === tierId);
  if (!tier) throw apiError(400, "Tingkatan tidak tersedia pada event ini.");
  const configuration = input.preserveTierPerformanceTime
    ? {
      ...format.configuration,
      settings: {
        ...(format.configuration.settings || {}),
        maxPerformanceTime: tier.maxPerformanceTime || ""
      }
    }
    : format.configuration;
  const criteria = configuration.categories.flatMap((category) => category.items.map((name) => {
    const scale = category.scoreScales?.[name];
    return {
      eventId: event.id,
      tierId,
      categoryId: category.id,
      categoryName: category.name,
      name,
      weight: category.weights?.[name] ?? 1,
      minScore: scale?.minScore ?? 0,
      maxScore: scale
        ? scale.minScore + (scale.columnCount - 1) * scale.increment
        : 100,
      active: true
    };
  }));
  const activeTierCriteria = event.criteria.filter((criterion) =>
    (criterion.tierId || tiers[0].id) === tierId);
  const desiredKeys = new Set(criteria.map((criterion) => `${criterion.categoryId}\u0000${criterion.name}`));
  const existingByKey = new Map(activeTierCriteria.map((criterion) =>
    [`${criterion.categoryId}\u0000${criterion.name}`, criterion]));
  for (const criterion of criteria) {
    const existing = existingByKey.get(`${criterion.categoryId}\u0000${criterion.name}`);
    const scale = configuration.categories.find((category) => category.id === criterion.categoryId)?.scoreScales?.[criterion.name];
    if (existing?.scores?.some((score) => (
      score.value < criterion.minScore
      || score.value > criterion.maxScore
      || (scale && (score.value - scale.minScore) % scale.increment !== 0)
    ))) {
      throw apiError(409, `Rentang nilai untuk “${criterion.name}” tidak dapat diubah karena ada nilai tersimpan di luar rentang baru.`);
    }
  }
  await prisma.$transaction(async (tx) => {
    const legacyIds = activeTierCriteria
      .filter((criterion) => !criterion.tierId && criterion.id)
      .map((criterion) => criterion.id);
    if (legacyIds.length) {
      await tx.scoringCriterion.updateMany({
        where: { id: { in: legacyIds }, tierId: "" },
        data: { tierId }
      });
    }
    const updatedAt = new Date();
    if (criteria.length) {
      await tx.$executeRaw(Prisma.sql`
        INSERT INTO "ScoringCriterion"
          ("id", "eventId", "tierId", "categoryId", "categoryName", "name", "weight", "minScore", "maxScore", "active", "createdAt", "updatedAt")
        VALUES ${Prisma.join(criteria.map((criterion) => Prisma.sql`
          (${existingByKey.get(`${criterion.categoryId}\u0000${criterion.name}`)?.id || crypto.randomUUID()},
            ${criterion.eventId}, ${criterion.tierId}, ${criterion.categoryId}, ${criterion.categoryName},
            ${criterion.name}, ${criterion.weight}, ${criterion.minScore}, ${criterion.maxScore}, ${criterion.active},
            ${updatedAt}, ${updatedAt})
        `))}
        ON CONFLICT ("eventId", "tierId", "categoryId", "name")
        DO UPDATE SET
          "categoryName" = EXCLUDED."categoryName",
          "weight" = EXCLUDED."weight",
          "minScore" = EXCLUDED."minScore",
          "maxScore" = EXCLUDED."maxScore",
          "active" = EXCLUDED."active",
          "updatedAt" = EXCLUDED."updatedAt"
      `);
    }
    const obsoleteIds = activeTierCriteria
      .filter((criterion) => !desiredKeys.has(`${criterion.categoryId}\u0000${criterion.name}`) && criterion.active)
      .map((criterion) => criterion.id);
    if (obsoleteIds.length) {
      await tx.scoringCriterion.updateMany({
        where: { id: { in: obsoleteIds } },
        data: { active: false }
      });
    }
    await tx.event.update({
      where: { id: event.id },
      data: {
        scoringFormatId: event.scoringFormatId || format.id,
        scoringFormatAppliedAt: new Date(),
        scoringConfiguration: {
          ...configuration,
          tiers: tiers.map((item) => item.id === tierId ? { ...item, formatId: format.id, configuration } : item)
        }
      }
    });
  }, { maxWait: 10000, timeout: 30000 });
  emitScoringConfigurationUpdate(event.id, tierId);
  res.json({ message: "Format diterapkan ke tingkatan event. Nilai yang sudah ada pada item yang tetap digunakan.", eventId: event.id, formatId: format.id, tierId });
}));

app.patch("/api/admin/scoring/:eventId/settings", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(z.object({ tierId: z.string().min(1).optional(), settings: scoringSettingsSchema }), req.body);
  const event = await getScoringEvent(req.params.eventId, input.tierId);
  const currentConfiguration = event.scoringConfiguration;
  if (!currentConfiguration) throw apiError(409, "Terapkan format penilaian terlebih dahulu.");
  const settings = { ...(currentConfiguration.settings || {}), ...input.settings };
  if (settings.maxPerformanceTime && !/^\d{2}:[0-5]\d$/.test(settings.maxPerformanceTime)) {
    throw apiError(400, "Waktu maksimal harus menggunakan format MM:SS.");
  }
  if (settings.maxPerformanceTime) {
    const [maxMinutes, maxSeconds] = settings.maxPerformanceTime.split(":").map(Number);
    const maximumSeconds = maxMinutes * 60 + maxSeconds;
    const existingTimeOverLimit = event.registrations.some((registration) => {
      const match = /^(\d{2}):([0-5]\d)$/.exec(registration.scoringTime || "");
      return match && Number(match[1]) * 60 + Number(match[2]) > maximumSeconds;
    });
    if (existingTimeOverLimit) throw apiError(409, "Waktu maksimal tidak dapat lebih rendah dari waktu tampil yang sudah tersimpan.");
  }
  const configuration = { ...currentConfiguration, settings };
  const tiers = event.scoringTiers.map((tier) => tier.id === event.activeTier.id ? { ...tier, configuration } : tier);
  const updatedConfiguration = { ...currentConfiguration, settings, tiers };
  await prisma.event.update({ where: { id: event.id }, data: { scoringConfiguration: updatedConfiguration } });
  emitScoringConfigurationUpdate(event.id, event.activeTier.id);
  res.json({ settings });
}));

app.post("/api/events/:eventId/scores", requireAuth, asyncRoute(async (req, res) => {
  throw apiError(403, "Nilai hanya dapat dikirim oleh Juri pemilik submission melalui formulir penilaian.");
}));

app.put("/api/admin/scoring/:eventId/participants/:registrationId/recap", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    penaltyQuantities: z.record(z.number().int().min(0).max(100000)),
    performanceTime: z.string().trim().max(5).refine(isValidPerformanceTime, "Waktu tampil harus menggunakan format MM:SS.")
  }), req.body);
  const targetRegistration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, eventId: req.params.eventId, status: "APPROVED" },
    select: { scoringTierId: true }
  });
  if (!targetRegistration) throw apiError(404, "Peserta tidak terdaftar atau belum disetujui pada event ini.");
  const selectedTierId = typeof req.query.tierId === "string" ? req.query.tierId : targetRegistration.scoringTierId;
  const event = await getScoringEvent(req.params.eventId, selectedTierId || undefined);
  if (event.activeTier.scoresLocked === true) {
    throw apiError(423, `Nilai tingkat ${event.activeTier.name} sedang terkunci final.`);
  }
  const registration = event.registrations.find((item) => item.id === req.params.registrationId);
  if (!registration) throw apiError(404, "Peserta tidak terdaftar atau belum disetujui pada event ini.");
  const configuration = event.scoringConfiguration;
  const availableIds = new Set((configuration?.penalties || []).map((penalty) => penalty.id));
  if (Object.keys(input.penaltyQuantities).some((id) => !availableIds.has(id))) {
    throw apiError(400, "Daftar pinalti berisi pilihan yang tidak valid.");
  }
  const originalRegistration = event.allRegistrations.find((item) => item.id === registration.id);
  const recap = {
    penaltyQuantities: input.penaltyQuantities,
    performanceTime: input.performanceTime
  };
  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.eventRegistration.update({
      where: { id: registration.id },
      data: {
        scoringPhaseRecaps: {
          ...(originalRegistration?.scoringPhaseRecaps || {}),
          [event.activeTier.id]: recap
        },
        ...(event.activeTier.system !== "GRAND_FINAL" ? {
          scoringPenalties: input.penaltyQuantities,
          scoringTime: input.performanceTime
        } : {})
      }
    });
    const oldQuantities = recapForTier(originalRegistration || {}, event.activeTier).scoringPenalties || {};
    for (const penaltyId of new Set([...Object.keys(oldQuantities), ...Object.keys(input.penaltyQuantities)])) {
      const oldQuantity = Number(oldQuantities[penaltyId]) || 0;
      const newQuantity = Number(input.penaltyQuantities[penaltyId]) || 0;
      if (oldQuantity === newQuantity) continue;
      await tx.scoringAuditLog.create({
        data: {
          eventId: event.id,
          tierId: event.activeTier.id,
          registrationId: registration.id,
          actorId: req.user.id,
          actorName: req.user.name || req.user.username || req.user.id,
          actorRole: req.user.role,
          field: `penalty:${penaltyId}`,
          oldValue: { quantity: oldQuantity },
          newValue: { quantity: newQuantity }
        }
      });
    }
    return saved;
  });
  io.to(liveScoreRoom).emit("scoring:master-updated", {
    eventId: event.id,
    registrationId: registration.id,
    tierId: event.activeTier.id,
    updatedAt: updated.updatedAt.toISOString()
  });
  res.json({ penalties: recap.penaltyQuantities, performanceTime: recap.performanceTime });
}));

app.get("/api/admin/scoring/:eventId/ranking", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const event = await getScoringEvent(req.params.eventId);
  const summary = scoringSummary(event);
  const registrationsById = new Map(event.allRegistrations.map((registration) => [registration.id, registration]));
  const participantPresentation = (participant) => {
    const registration = registrationsById.get(participant.registrationId || participant.id);
    return {
      ...participant,
      profilePhotoUrl: registration
        ? publicParticipantProfilePhotoUrl(event.id, registration.id, registration.user)
        : "",
      logoUrl: registration?.teamLogoKey
        ? `/api/events/${encodeURIComponent(event.id)}/participants/${encodeURIComponent(registration.id)}/logo`
        : ""
    };
  };
  res.json({
    event: { id: event.id, name: event.name },
    method: "Jumlah nilai label juri yang ditugaskan per item, dikalikan bobot dan dikurangi penalti untuk klasemen akhir.",
    participants: summary.participants.map(participantPresentation),
    rankings: summary.rankings.map((ranking) => ({
      ...ranking,
      participants: ranking.participants.map(participantPresentation)
    })),
    settings: summary.settings
  });
}));

app.get("/api/admin/users", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const parsePositiveInteger = (value, fallback) => {
    if (typeof value !== "string" || !/^\d+$/.test(value)) return fallback;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : fallback;
  };
  const parseInteger = (value, fallback) => {
    if (typeof value !== "string" || !/^-?\d+$/.test(value)) return fallback;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : fallback;
  };
  const limit = Math.min(Math.max(parseInteger(req.query.limit, 100), 1), 100);
  const page = Math.min(parsePositiveInteger(req.query.page, 1), Math.floor(2147483647 / limit) + 1);
  const status = ["PENDING", "ACTIVE", "REJECTED"].includes(req.query.status) ? req.query.status : undefined;
  const roleGroups = {
    ADMIN: ["ADMIN"],
    TEAM: ["TEAM", "TIM_REKAP"],
    TIM_REKAP: ["TEAM", "TIM_REKAP"],
    PARTICIPANT: ["PARTICIPANT", "PESERTA"],
    PESERTA: ["PARTICIPANT", "PESERTA"],
    DEWAN_JURI: ["DEWAN_JURI"],
    JURI: ["DEWAN_JURI"],
    ORGANIZER: ["ORGANIZER", "PENYELENGGARA"],
    PENYELENGGARA: ["ORGANIZER", "PENYELENGGARA"]
  };
  const roles = Object.prototype.hasOwnProperty.call(roleGroups, req.query.role)
    ? roleGroups[req.query.role]
    : undefined;
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 120) : "";
  const where = {
    ...(status ? { status } : {}),
    ...(roles ? { role: { in: roles } } : {}),
    ...(search ? {
      OR: ["name", "email", "username", "institution", "eventName"].map((field) => ({
        [field]: { contains: search, mode: "insensitive" }
      }))
    } : {})
  };
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true, name: true, username: true, email: true, googleId: true, phone: true,
        institution: true, eventName: true, role: true, status: true, isVerified: true,
        isApproved: true, approvalStatus: true, rejectionReason: true, identityDocumentKey: true, createdAt: true
      }
    }),
    prisma.user.count({ where })
  ]);
  res.json({
    users: users.map(({ identityDocumentKey, ...user }) => ({
      ...user,
      documents: identityDocumentKey ? [{
        type: "IDENTITY",
        label: "Berkas Identitas / Kartu Pelajar",
        url: `/api/admin/users/${encodeURIComponent(user.id)}/identity-document`
      }] : []
    })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
  });
}));

app.post("/api/admin/users", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(passwordAccountSchema, req.body);
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: input.email }, { phone: normalizePhone(input.phone) }] },
    select: { id: true }
  });
  if (existing) throw apiError(409, "Email atau nomor WhatsApp sudah digunakan akun lain.");

  try {
    const passwordHash = await hashPassword(input.password);
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          phone: normalizePhone(input.phone),
          passwordHash,
          role: input.role,
          status: registrationAccountStatus(input.role),
          isVerified: registrationAccountStatus(input.role) === "ACTIVE",
          isApproved: registrationAccountStatus(input.role) === "ACTIVE",
          approvalStatus: registrationAccountStatus(input.role) === "ACTIVE" ? "APPROVED" : "PENDING",
          institution: input.institution,
          eventName: input.role === "ORGANIZER" ? input.eventName : undefined
        }
      });
      if (created.role === "ORGANIZER") {
        await tx.event.create({
          data: {
            organizerId: created.id,
            name: input.eventName,
            institution: input.institution
          }
        });
      }
      return created;
    });
    res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === "P2002") throw apiError(409, "Email atau nomor WhatsApp sudah digunakan akun lain.");
    throw error;
  }
}));

app.get("/api/admin/users/:id/identity-document", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: { identityDocumentKey: true }
  });
  if (!user?.identityDocumentKey) throw apiError(404, "Berkas identitas tidak ditemukan.");
  const filename = path.basename(user.identityDocumentKey);
  if (filename !== user.identityDocumentKey || !/^[a-f0-9-]+\.(jpg|png|webp|pdf)$/i.test(filename)) {
    throw apiError(404, "Berkas identitas tidak ditemukan.");
  }
  const identityPath = path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(projectRoot, "private-uploads"), "identity-documents", filename);
  const mimeType = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" }[path.extname(filename).slice(1).toLowerCase()];
  res.type(mimeType);
  res.setHeader("Content-Disposition", `inline; filename="identity-${user.identityDocumentKey}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(identityPath, (error) => {
    if (error && !res.headersSent) res.status(error.code === "ENOENT" ? 404 : 500).json({ error: error.code === "ENOENT" ? "Berkas identitas tidak ditemukan." : "Berkas identitas tidak dapat dibuka." });
  });
}));

app.get("/api/admin/users/:id/profile-photo", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: { image: true, avatarUrl: true }
  });
  const source = user?.avatarUrl || user?.image || "";
  if (isInlineDataUri(source)) return sendInlineImage(res, source);
  const requestedKey = privateProfilePhotoKey(source);
  if (!requestedKey) throw apiError(404, "Foto profil tidak ditemukan.");
  let contents;
  try {
    contents = await fs.readFile(path.join(privateUploadPath, "profile-photos", requestedKey));
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "Foto profil tidak ditemukan.");
    throw error;
  }
  const extension = path.extname(requestedKey).slice(1).toLowerCase();
  res.set({
    "Content-Type": { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[extension],
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(contents);
}));

app.get("/api/admin/users/metrics", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const grouped = await prisma.user.groupBy({
    by: ["role", "status", "isVerified"],
    _count: { _all: true }
  });
  const roleGroups = {
    ADMIN: ["ADMIN"],
    TEAM: ["TEAM", "TIM_REKAP"],
    PARTICIPANT: ["PARTICIPANT", "PESERTA"],
    DEWAN_JURI: ["DEWAN_JURI"],
    ORGANIZER: ["ORGANIZER", "PENYELENGGARA"]
  };
  const metrics = Object.fromEntries(Object.entries(roleGroups).map(([category, roles]) => {
    const counts = grouped.filter((item) => roles.includes(item.role));
    return [category, {
      total: counts.reduce((total, item) => total + item._count._all, 0),
      pending: counts.filter((item) => item.status === "PENDING" && !item.isVerified)
        .reduce((total, item) => total + item._count._all, 0)
    }];
  }));
  res.json({ metrics });
}));

app.patch("/api/admin/users/:id/status", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    status: z.enum(["ACTIVE", "REJECTED"]),
    reason: z.string().trim().min(5).max(1000).optional()
  }).superRefine((value, context) => {
    if (value.status === "REJECTED" && !value.reason) {
      context.addIssue({ code: "custom", path: ["reason"], message: "Alasan penolakan wajib diisi." });
    }
  }), req.body);
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target || STAFF_ROLES.includes(target.role)) throw apiError(404, "Akun tidak ditemukan.");
  const isApproved = input.status === "ACTIVE";
  const user = await prisma.user.update({
    where: { id: target.id },
    data: {
      status: input.status,
      isVerified: isApproved,
      isApproved,
      approvalStatus: isApproved ? "APPROVED" : "REJECTED",
      approvedById: req.user.id,
      rejectionReason: isApproved ? null : input.reason
    }
  });
  if (isApproved) return res.json({ user: publicUser(user) });

  const recipient = whatsappRecipient(user.phone || "");
  if (!recipient) {
    console.warn(`Account rejection saved without WhatsApp notification: user ${user.id} has no valid phone number.`);
    return res.json({
      user: publicUser(user),
      notification: { sent: false, message: "Akun ditolak, tetapi nomor WhatsApp valid tidak tersedia sehingga notifikasi tidak terkirim." }
    });
  }
  try {
    await sendAccountRejectionWhatsApp({ phone: recipient, name: user.name, reason: input.reason });
    res.json({ user: publicUser(user), notification: { sent: true } });
  } catch (error) {
    console.error("Account rejection WhatsApp notification failed:", error.message);
    res.json({
      user: publicUser(user),
      notification: { sent: false, message: `Akun ditolak, tetapi notifikasi WhatsApp gagal dikirim: ${error.message}` }
    });
  }
}));

app.delete("/api/admin/users/:id", requireAuth, asyncRoute(async (req, res) => {
  try {
    await prisma.$transaction(async (tx) => {
      const actor = await tx.user.findUnique({
        where: { id: req.user.id },
        select: { id: true, isSuperAdmin: true }
      });
      if (!isSuperAdminUser(actor)) {
        throw apiError(403, "Anda tidak memiliki hak akses untuk menghapus akun");
      }
      if (req.params.id === actor.id) throw apiError(400, "Akun yang sedang digunakan tidak dapat dihapus dari sini.");

      const target = await tx.user.findUnique({
        where: { id: req.params.id },
        select: {
          id: true,
          role: true,
          _count: {
            select: {
              organizedEvents: true,
              judgeAssignments: true,
              judgedScores: true,
              createdScoringFormats: true,
              merchOrders: true
            }
          }
        }
      });
      if (!target) throw apiError(404, "Akun tidak ditemukan.");
      if (!canDeleteAccountRole(target.role)) {
        throw apiError(403, "Hanya akun peserta, penyelenggara, atau Dewan Juri yang dapat dihapus.");
      }

      const blockers = accountDeletionBlockers(target._count);
      if (blockers.length) {
        throw apiError(409, `Akun tidak dapat dihapus karena masih terhubung dengan ${blockers.join(", ")}. Lepaskan atau pindahkan data tersebut terlebih dahulu.`);
      }

      if (target._count.organizedEvents > 0) {
        await tx.event.updateMany({
          where: { organizerId: target.id },
          data: { organizerId: actor.id }
        });
      }
      await tx.user.delete({ where: { id: target.id } });
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error.code === "P2003" || error.code === "P2014") {
      throw apiError(409, "Akun masih memiliki data terkait yang harus dipertahankan. Hapus atau pindahkan data terkait terlebih dahulu.");
    }
    if (error.code === "P2025") throw apiError(404, "Akun tidak ditemukan.");
    if (error.code === "P2034") throw apiError(409, "Data akun berubah saat penghapusan. Muat ulang data akun lalu coba kembali.");
    throw error;
  }
  res.json({ deleted: true, id: req.params.id });
}));

app.get("/api/admin/events/:id/poster", requireAuth, asyncRoute(async (req, res) => {
  const event = await prisma.event.findUnique({
    where: { id: req.params.id },
    select: { id: true, organizerId: true, posterUrl: true }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  if (!isStaffRole(req.user.role)
    && !(isOrganizerRole(req.user.role) && event.organizerId === req.user.id)
    && !(req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, event.id, [
      "registrations", "registration-scanner", "score-edit", "leaderboard", "ticket-scanner"
    ]))) {
    throw apiError(403, "Anda tidak memiliki akses untuk melihat poster event ini.");
  }
  if (!/^data:image\//i.test(event.posterUrl || "")) {
    throw apiError(404, "Poster event tidak ditemukan.");
  }
  sendInlineImage(res, event.posterUrl);
}));

app.get("/api/admin/events", requireAuth, asyncRoute(async (req, res) => {
  if (!isStaffRole(req.user.role) && !isOrganizerRole(req.user.role)) {
    throw apiError(403, "Akses khusus Admin, Tim Rekap, atau penyelenggara event.");
  }
  const status = ["PENDING", "APPROVED", "REJECTED", "COMPLETED"].includes(req.query.status) ? req.query.status : undefined;
  const where = isOrganizerRole(req.user.role)
    ? { organizerId: req.user.id, ...(status ? { status } : {}) }
    : status ? { status } : {};
  if (isOrganizerRole(req.user.role)) {
    const events = await prisma.event.findMany({
      where,
      orderBy: [{ startsAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        category: true,
        institution: true,
        description: true,
        posterUrl: true,
        startsAt: true,
        endsAt: true,
        votingClosedAt: true,
        location: true,
        status: true,
        isCompleted: true,
        scoringConfiguration: true,
        schedules: { where: { active: true }, orderBy: { startsAt: "asc" } },
        _count: { select: { registrations: true } }
      }
    });
    return res.json({
      events: events.map((event) => ({
        ...event,
        competitionDateRange: competitionDateRange(
          eventCompetitionTiers(event.scoringConfiguration || {}),
          event.startsAt
        ),
        votingClosed: isVotingClosed(event)
      }))
    });
  }
  const events = await prisma.event.findMany({
    where,
    orderBy: [{ startsAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    include: {
      schedules: { where: { active: true }, orderBy: { startsAt: "asc" } },
      organizer: { select: { name: true, email: true } },
      _count: { select: { registrations: true } }
    }
  });
  res.json({
    events: events.map((event) => ({
      ...event,
      competitionDateRange: competitionDateRange(
        eventCompetitionTiers(event.scoringConfiguration || event.scoringFormat?.configuration || {}),
        event.startsAt
      ),
      votingClosed: isVotingClosed(event)
    }))
  });
}));

app.patch("/api/admin/events/:id/status", requireAuth, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    status: z.enum(["APPROVED", "REJECTED", "COMPLETED"]).optional(),
    isCompleted: z.boolean().optional()
  }).refine((value) => value.status !== undefined || value.isCompleted !== undefined, {
    message: "Tentukan status event atau flag terlaksana."
  }).refine((value) => !(value.status === "COMPLETED" && value.isCompleted === false)
    && !(value.status === "REJECTED" && value.isCompleted === true), {
    message: "Status event dan flag terlaksana tidak boleh bertentangan."
  }), req.body);
  const existing = await prisma.event.findUnique({
    where: { id: req.params.id },
    select: { id: true, organizerId: true, status: true, isCompleted: true }
  });
  if (!existing) throw apiError(404, "Event tidak ditemukan.");
  const isStaff = isStaffRole(req.user.role);
  const isOwner = isOrganizerRole(req.user.role) && existing.organizerId === req.user.id;
  if (!isStaff && !isOwner) throw apiError(403, "Anda tidak memiliki akses untuk mengubah status event ini.");
  if (!isStaff && input.status === "REJECTED") {
    throw apiError(403, "Penyelenggara tidak dapat menolak event.");
  }
  if (!isStaff && input.status === "APPROVED" && existing.status !== "COMPLETED" && !existing.isCompleted) {
    throw apiError(403, "Penyelenggara hanya dapat membuka kembali event miliknya yang telah ditandai terlaksana.");
  }
  if (input.status === "COMPLETED" && !["APPROVED", "COMPLETED"].includes(existing.status)) {
    throw apiError(409, "Hanya event yang sudah disetujui yang dapat ditandai selesai.");
  }
  const data = {};
  if (input.status !== undefined) {
    data.status = input.status;
    data.isCompleted = input.status === "COMPLETED";
  }
  if (input.isCompleted !== undefined) {
    data.isCompleted = input.isCompleted;
    if (!input.isCompleted && existing.status === "COMPLETED") data.status = "APPROVED";
  }
  if (data.isCompleted && !["APPROVED", "COMPLETED"].includes(data.status || existing.status)) {
    throw apiError(409, "Event harus disetujui sebelum ditandai terlaksana.");
  }
  const updated = await prisma.event.updateMany({
    where: {
      id: req.params.id,
      status: existing.status,
      isCompleted: existing.isCompleted,
      ...(isOwner ? { organizerId: req.user.id } : {})
    },
    data
  });
  if (!updated.count) {
    throw apiError(409, "Status event berubah. Muat ulang data event lalu coba kembali.");
  }
  const event = await prisma.event.findUnique({ where: { id: req.params.id } });
  res.json({ event });
}));

app.get("/api/admin/events/:id/participants", requireAuth, asyncRoute(async (req, res) => {
  const event = await prisma.event.findUnique({ where: { id: req.params.id }, select: { id: true, organizerId: true, scoringConfiguration: true } });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  if (!isStaffRole(req.user.role)
    && !(isOrganizerRole(req.user.role) && event.organizerId === req.user.id)
    && !(req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, event.id, ["registrations"]))) {
    throw apiError(403, "Anda tidak memiliki akses untuk melihat pendaftar event ini.");
  }
  const registrations = await prisma.eventRegistration.findMany({
    where: { eventId: req.params.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      eventId: true,
      userId: true,
      participantName: true,
      teamName: true,
      scoringTierId: true,
      scoringNumber: true,
      scoringPhaseRecaps: true,
      registrationFee: true,
      paymentProofKey: true,
      receiptNumber: true,
      receiptIssuedAt: true,
      teamLogoKey: true,
      status: true,
      reregisteredAt: true,
      reRegistrationScannedAt: true,
      createdAt: true,
      user: { select: { name: true, email: true, phone: true, institution: true, eventName: true, avatarUrl: true, image: true } },
      rosterMembers: { select: { id: true } },
      reRegistrationRequest: { select: { status: true, updatedAt: true, roster: true } }
    }
  });
  const tierNames = new Map((event.scoringConfiguration?.tiers || []).map((tier) => [tier.id, tier.name]));
  const savedTiers = Array.isArray(event.scoringConfiguration?.eventDetails?.registrationTiers)
    ? event.scoringConfiguration.eventDetails.registrationTiers
    : [];
  const savedTierDates = new Map(savedTiers.map((tier) => [tier.id, tier.competitionDate]));
  const tiers = Array.isArray(event.scoringConfiguration?.tiers)
    ? event.scoringConfiguration.tiers.map(({ id, name, system }) => ({
        id,
        name,
        system,
        competitionDate: formatDateDdMmYyyy(savedTierDates.get(id))
      }))
    : [{ id: "default", name: "Tingkat 1", system: "REGULAR", competitionDate: "" }];
  res.json({
    tiers,
    registrations: registrations.map(({ paymentProofKey, teamLogoKey, rosterMembers, reRegistrationRequest, user, scoringPhaseRecaps, ...registration }) => ({
    ...registration,
    user: { institution: user?.institution || "" },
    withdrawn: isRegistrationWithdrawn({ scoringPhaseRecaps }),
    profilePhotoUrl: adminParticipantProfilePhotoUrl(registration.id, user),
    tierName: tierNames.get(registration.scoringTierId) || "Tingkat 1",
    hasPaymentProof: Boolean(paymentProofKey),
    teamLogoUrl: teamLogoKey
      ? isInlineDataUri(teamLogoKey)
        ? `/api/admin/registrations/${encodeURIComponent(registration.id)}/legacy-media/logo`
        : `/api/admin/registrations/${encodeURIComponent(registration.id)}/files/${encodeURIComponent(teamLogoKey)}`
      : "",
    rosterCount: rosterMembers.length,
    reRegistrationStatus: registration.reregisteredAt
      ? "APPROVED"
      : registration.status === "APPROVED" ? reRegistrationRequest?.status || null : null,
    registrationRejectionReason: registrationRejection(reRegistrationRequest?.roster)?.type === "REGISTRATION"
      ? registrationRejection(reRegistrationRequest.roster).reason
      : null,
    reRegistrationRejectionReason: registrationRejection(reRegistrationRequest?.roster)?.type === "REREGISTRATION"
      ? registrationRejection(reRegistrationRequest.roster).reason
      : null,
    reRegistrationScannedAt: registration.reRegistrationScannedAt
  })) });
}));

app.get("/api/admin/events/:eventId/attendance", requireAuth, requireAdminOrOwnedEvent, asyncRoute(async (req, res) => {
  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    select: {
      id: true,
      scoringConfiguration: true,
      scoringFormat: { select: { configuration: true } }
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const savedConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || {};
  const tiers = normalizeScoringTiers(savedConfiguration.tiers, savedConfiguration);
  const publicTiers = tiers.map(({ id, name, system }) => ({ id, name, system }));
  const tierId = typeof req.query.tierId === "string" ? req.query.tierId : "";
  if (!tierId) return res.json({ tiers: publicTiers, participants: [], total: 0, attendedCount: 0, page: 1, hasMore: false });
  const selectedTier = tiers.find((tier) => tier.id === tierId);
  if (!selectedTier) throw apiError(404, "Tingkatan event tidak ditemukan.");
  const requestedPage = req.query.page === undefined ? 1 : Number(req.query.page);
  if (!Number.isSafeInteger(requestedPage) || requestedPage < 1 || requestedPage > 10000) {
    throw apiError(400, "Nomor halaman absensi tidak valid.");
  }
  const registrations = await prisma.eventRegistration.findMany({
    where: { eventId: event.id, status: "APPROVED" },
    orderBy: [
      { scoringNumber: { sort: "asc", nulls: "last" } },
      { createdAt: "asc" },
      { participantName: "asc" }
    ],
    select: {
      id: true,
      teamName: true,
      scoringTierId: true,
      grandFinalTierId: true,
      scoringNumber: true,
      scoringPhaseRecaps: true,
      user: { select: { institution: true } }
    }
  });
  const defaultRegularTierId = tiers.find((tier) => tier.system !== "GRAND_FINAL")?.id || "default";
  const activeParticipants = registrations
    .filter((registration) => !isRegistrationWithdrawn(registration)
      && registrationMatchesScoringTier(registration, selectedTier, defaultRegularTierId))
    .map((registration) => ({
      ...registration,
      teamName: registration.teamName || registration.user?.institution || "Tim tanpa nama"
    }));
  let pagePayload;
  try {
    pagePayload = buildAttendanceListPage(activeParticipants, requestedPage);
  } catch (error) {
    if (error instanceof RangeError) throw apiError(413, error.message);
    throw error;
  }
  res.json({ tiers: publicTiers, ...pagePayload });
}));

app.get("/api/admin/events/:eventId/attendance/:registrationId", requireAuth, requireAdminOrOwnedEvent, asyncRoute(async (req, res) => {
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: req.params.registrationId, eventId: req.params.eventId, status: "APPROVED" },
    select: {
      id: true,
      teamName: true,
      scoringNumber: true,
      scoringPhaseRecaps: true,
      user: { select: { institution: true } },
      rosterMembers: {
        orderBy: { createdAt: "asc" },
        take: 30,
        select: { id: true, name: true, position: true, photoKey: true }
      }
    }
  });
  if (!registration || isRegistrationWithdrawn(registration)) throw apiError(404, "Peserta tidak ditemukan.");
  const personnel = registration.rosterMembers.map(({ photoKey, ...member }) => {
    let photoUrl = "";
    if (photoKey && isInlineDataUri(photoKey)) {
      photoUrl = `/api/admin/registrations/${encodeURIComponent(registration.id)}/legacy-roster-photo/${encodeURIComponent(member.id)}`;
    } else if (photoKey && registrationRosterFilePath(photoKey)) {
      photoUrl = `/api/admin/registrations/${encodeURIComponent(registration.id)}/files/${encodeURIComponent(photoKey)}`;
    }
    return { ...member, photoUrl };
  });
  const { attended, markedAt } = getAttendanceState(registration.scoringPhaseRecaps);
  res.json({
    registration: {
      id: registration.id,
      teamName: registration.teamName || registration.user?.institution || "Tim tanpa nama",
      displayNumber: registration.scoringNumber,
      attended,
      markedAt
    },
    personnel
  });
}));

app.patch("/api/admin/events/:eventId/attendance/:registrationId", requireAuth, requireAdminOrOwnedEvent, asyncRoute(async (req, res) => {
  const input = z.object({ attended: z.boolean() }).strict().safeParse(req.body);
  if (!input.success) throw apiError(400, "Status absensi harus berupa nilai benar atau salah.");
  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const current = await tx.eventRegistration.findFirst({
        where: { id: req.params.registrationId, eventId: req.params.eventId, status: "APPROVED" },
        select: { id: true, scoringPhaseRecaps: true }
      });
      if (!current || isRegistrationWithdrawn(current)) throw apiError(404, "Peserta tidak ditemukan.");
      return tx.eventRegistration.update({
        where: { id: current.id },
        data: {
          scoringPhaseRecaps: setAttendanceState(
            current.scoringPhaseRecaps,
            input.data.attended,
            req.user.id
          )
        },
        select: { scoringPhaseRecaps: true }
      });
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error.code === "P2034") throw apiError(409, "Status peserta sedang diperbarui. Muat ulang lalu coba kembali.");
    throw error;
  }
  res.json(getAttendanceState(updated.scoringPhaseRecaps));
}));

app.get("/api/admin/registrations/:id/preview", requireAuth, asyncRoute(async (req, res) => {
  const registration = await prisma.eventRegistration.findUnique({
    where: { id: req.params.id },
    include: {
      user: { select: { id: true, name: true, username: true, email: true, phone: true, institution: true, eventName: true, avatarUrl: true, image: true } },
      event: { select: { id: true, organizerId: true, name: true, category: true, institution: true, startsAt: true, location: true, scoringConfiguration: true } },
      rosterMembers: {
        select: { id: true, name: true, nisn: true, gender: true, position: true, photoKey: true },
        orderBy: { createdAt: "asc" }
      },
      reRegistrationRequest: true
    }
  });
  if (!registration) throw apiError(404, "Pendaftaran peserta tidak ditemukan.");
  if (!isStaffRole(req.user.role)
    && !(isOrganizerRole(req.user.role) && registration.event.organizerId === req.user.id)
    && !(req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, registration.event.id, ["registrations"]))) {
    throw apiError(403, "Anda tidak memiliki akses untuk melihat data pendaftaran ini.");
  }
  const fileUrl = (key, field = "file") => {
    if (!key) return "";
    if (isInlineDataUri(key)) {
      return `/api/admin/registrations/${encodeURIComponent(registration.id)}/legacy-media/${field}`;
    }
    return `/api/admin/registrations/${encodeURIComponent(registration.id)}/files/${encodeURIComponent(key)}`;
  };
  const rosterPhotoUrl = (memberId, key, snapshotIndex = null) => {
    if (!key) return "";
    if (isInlineDataUri(key)) {
      const photoRef = snapshotIndex === null ? memberId : `request-${snapshotIndex}`;
      return `/api/admin/registrations/${encodeURIComponent(registration.id)}/legacy-roster-photo/${encodeURIComponent(photoRef)}`;
    }
    return fileUrl(key);
  };
  const {
    user,
    event,
    teamLogoKey,
    supportingDocumentKey,
    paymentProofKey,
    rosterMembers,
    reRegistrationRequest,
    ...registrationDetails
  } = registration;
  const paymentProofMedia = parseInlineMediaDataUri(paymentProofKey);
  const paymentProofExtension = paymentProofMedia
    ? ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[paymentProofMedia.contentType] || "")
    : path.extname(paymentProofKey || "").slice(1).toLowerCase();
  const mediaMimeType = (key) => {
    const inlineMedia = parseInlineMediaDataUri(key);
    if (inlineMedia) return inlineMedia.contentType;
    return {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
      ".pdf": "application/pdf"
    }[path.extname(key || "").toLowerCase()] || "";
  };
  const request = reRegistrationRequest && reRegistrationRequest.roster?.draftOnly !== true && {
    status: reRegistrationRequest.status,
    updatedAt: reRegistrationRequest.updatedAt,
    rejectionReason: registrationRejection(reRegistrationRequest.roster)?.type === "REREGISTRATION"
      ? registrationRejection(reRegistrationRequest.roster).reason
      : null,
    rejectionType: registrationRejection(reRegistrationRequest.roster)?.type || null,
    teamLogoUrl: fileUrl(reRegistrationRequest.teamLogoKey, "reregistration-logo"),
    teamLogoMimeType: mediaMimeType(reRegistrationRequest.teamLogoKey),
    supportingDocumentUrl: fileUrl(reRegistrationRequest.supportingDocumentKey, "reregistration-document"),
    supportingDocumentMimeType: mediaMimeType(reRegistrationRequest.supportingDocumentKey),
    rosterMembers: registrationSnapshotMembers(reRegistrationRequest.roster).map((member, index) => ({
      id: `${reRegistrationRequest.id}-${index}`,
      name: member.name,
      gender: member.gender,
      position: member.position,
      nisn: member.nisn || "",
      photoUrl: rosterPhotoUrl(null, member.photoKey, index)
    }))
  };
  const { scoringConfiguration, ...eventPublic } = event;
  const profilePhotoUrl = adminParticipantProfilePhotoUrl(registration.id, user);
  const { image: _image, avatarUrl: _avatarUrl, ...participantDetails } = user;
  res.json({
    registration: {
      ...registrationDetails,
      registrationRejectionReason: registrationRejection(reRegistrationRequest?.roster)?.type === "REGISTRATION"
        ? registrationRejection(reRegistrationRequest.roster).reason
        : null,
      competitionDate: formatDateDdMmYyyy(
        (scoringConfiguration?.eventDetails?.registrationTiers || []).find((tier) => tier.id === registration.scoringTierId)?.competitionDate
      ) || "",
      teamLogoUrl: fileUrl(teamLogoKey, "logo"),
      teamLogoMimeType: mediaMimeType(teamLogoKey),
      supportingDocumentUrl: fileUrl(supportingDocumentKey, "document"),
      supportingDocumentMimeType: mediaMimeType(supportingDocumentKey),
      paymentProofUrl: paymentProofKey
        ? `/api/registrations/${encodeURIComponent(registration.id)}/payment-proof`
        : "",
      paymentProofFileName: paymentProofKey
        ? isInlineDataUri(paymentProofKey) ? `bukti-pembayaran.${paymentProofExtension}` : path.basename(paymentProofKey)
        : "",
      paymentProofMimeType: paymentProofExtension
        ? { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" }[paymentProofExtension]
        : ""
    },
    participant: {
      ...participantDetails,
      image: profilePhotoUrl,
      avatarUrl: profilePhotoUrl || null,
      profilePhotoUrl
    },
    event: { ...eventPublic, organizerId: undefined },
    rosterMembers: rosterMembers.map(({ photoKey, ...member }) => ({
      ...member,
      photoUrl: rosterPhotoUrl(member.id, photoKey)
    })),
    reRegistrationRequest: request
  });
}));

app.get("/api/admin/registrations/:id/legacy-media/:field", requireAuth, asyncRoute(async (req, res) => {
  const registration = await prisma.eventRegistration.findUnique({
    where: { id: req.params.id },
    select: {
      teamLogoKey: true,
      supportingDocumentKey: true,
      paymentProofKey: true,
      reRegistrationRequest: { select: { teamLogoKey: true, supportingDocumentKey: true } },
      event: { select: { id: true, organizerId: true } }
    }
  });
  if (!registration) throw apiError(404, "Pendaftaran peserta tidak ditemukan.");
  if (!isStaffRole(req.user.role)
    && !(isOrganizerRole(req.user.role) && registration.event.organizerId === req.user.id)
    && !(req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, registration.event.id, ["registrations"]))) {
    throw apiError(403, "Anda tidak memiliki akses untuk melihat berkas pendaftaran ini.");
  }
  const sources = {
    logo: registration.teamLogoKey,
    document: registration.supportingDocumentKey,
    "payment-proof": registration.paymentProofKey,
    "reregistration-logo": registration.reRegistrationRequest?.teamLogoKey,
    "reregistration-document": registration.reRegistrationRequest?.supportingDocumentKey
  };
  const source = sources[req.params.field];
  if (!isInlineDataUri(source)) throw apiError(404, "Berkas pendaftaran tidak ditemukan.");
  sendInlineMedia(res, source);
}));

app.get("/api/admin/registrations/:id/legacy-roster-photo/:photoRef", requireAuth, asyncRoute(async (req, res) => {
  const registration = await prisma.eventRegistration.findUnique({
    where: { id: req.params.id },
    select: {
      rosterMembers: { select: { id: true, photoKey: true } },
      reRegistrationRequest: { select: { id: true, roster: true } },
      event: { select: { id: true, organizerId: true } }
    }
  });
  if (!registration) throw apiError(404, "Pendaftaran peserta tidak ditemukan.");
  if (!isStaffRole(req.user.role)
    && !(isOrganizerRole(req.user.role) && registration.event.organizerId === req.user.id)
    && !(req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, registration.event.id, ["registrations"]))) {
    throw apiError(403, "Anda tidak memiliki akses untuk melihat foto personil ini.");
  }
  let source = registration.rosterMembers.find((member) => member.id === req.params.photoRef)?.photoKey;
  const snapshotMatch = /^request-(\d+)$/.exec(req.params.photoRef);
  if (snapshotMatch) {
    const member = registrationSnapshotMembers(registration.reRegistrationRequest?.roster)[Number(snapshotMatch[1])];
    source = member?.photoKey;
  }
  if (!isInlineDataUri(source)) throw apiError(404, "Foto personil tidak ditemukan.");
  sendInlineImage(res, source);
}));

app.get("/api/admin/registrations/:id/profile-photo", requireAuth, asyncRoute(async (req, res) => {
  const registration = await prisma.eventRegistration.findUnique({
    where: { id: req.params.id },
    select: {
      status: true,
      user: { select: { avatarUrl: true, image: true } },
      event: { select: { id: true, organizerId: true, status: true } }
    }
  });
  if (!registration) throw apiError(404, "Pendaftaran peserta tidak ditemukan.");
  let assignedJudge = false;
  if (req.user.role === "DEWAN_JURI") {
    assertApprovedJudge(req.user);
    assignedJudge = registration.status === "APPROVED"
      && registration.event.status === "APPROVED"
      && Boolean(await prisma.judgeAssignment.findFirst({
        where: { eventId: registration.event.id, judgeId: req.user.id },
        select: { id: true }
      }));
  }
  if (!isStaffRole(req.user.role)
    && !(isOrganizerRole(req.user.role) && registration.event.organizerId === req.user.id)
    && !(req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, registration.event.id, ["registrations"]))
    && !assignedJudge) {
    throw apiError(403, "Anda tidak memiliki akses untuk melihat foto profil peserta ini.");
  }
  const source = profilePhotoSource(registration.user);
  if (/^data:image\//i.test(source)) return sendInlineImage(res, source);
  const { bytes, contentType } = await readPrivateProfilePhoto(source);
  res.set({
    "Cache-Control": "private, max-age=300",
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff"
  });
  res.send(bytes);
}));

app.get("/api/admin/registrations/:id/files/:key", requireAuth, asyncRoute(async (req, res) => {
  const registration = await prisma.eventRegistration.findUnique({
    where: { id: req.params.id },
    select: {
      teamLogoKey: true,
      supportingDocumentKey: true,
      rosterMembers: { select: { photoKey: true } },
      reRegistrationRequest: { select: { teamLogoKey: true, supportingDocumentKey: true, roster: true } },
      event: { select: { id: true, organizerId: true } }
    }
  });
  if (!registration) throw apiError(404, "Berkas pendaftaran tidak ditemukan.");
  if (!isStaffRole(req.user.role)
    && !(isOrganizerRole(req.user.role) && registration.event.organizerId === req.user.id)
    && !(req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, registration.event.id, ["registrations"]))) {
    throw apiError(403, "Anda tidak memiliki akses untuk melihat berkas pendaftaran ini.");
  }
  const requestRoster = registrationSnapshotMembers(registration.reRegistrationRequest?.roster);
  const keys = [
    registration.teamLogoKey,
    registration.supportingDocumentKey,
    ...registration.rosterMembers.map((member) => member.photoKey),
    registration.reRegistrationRequest?.teamLogoKey,
    registration.reRegistrationRequest?.supportingDocumentKey,
    ...requestRoster.map((member) => member?.photoKey)
  ];
  const key = req.params.key;
  if (!keys.includes(key)) throw apiError(404, "Berkas pendaftaran tidak ditemukan.");
  if (isInlineDataUri(key)) return sendInlineMedia(res, key);
  const filePath = registrationRosterFilePath(key);
  if (!filePath) throw apiError(404, "Berkas pendaftaran tidak ditemukan.");
  let contents;
  try {
    contents = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT") throw apiError(404, "Berkas pendaftaran tidak ditemukan.");
    throw error;
  }
  res.set({
    "Content-Type": rosterPhotoMimeTypes[path.extname(key).slice(1)],
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff"
  });
  res.send(contents);
}));

app.get("/api/admin/events/:id/voting-config", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const event = await prisma.event.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      status: true,
      votePrice: true,
      votingClosedAt: true,
      votingConfiguration: true,
      votingTiers: { select: { tierId: true, votingClosedAt: true } }
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const registrationIds = Array.isArray(event.votingConfiguration?.registrationIds) ? event.votingConfiguration.registrationIds : [];
  const registrationIdsByTier = event.votingConfiguration?.registrationIdsByTier
    && typeof event.votingConfiguration.registrationIdsByTier === "object"
    && !Array.isArray(event.votingConfiguration.registrationIdsByTier)
    ? event.votingConfiguration.registrationIdsByTier
    : {};
  const manualPaymentSettings = {
    paymentMode: getVotingPaymentMode(event),
    qrisImageUrl: typeof event.votingConfiguration?.qrisImageUrl === "string" && /^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/.test(event.votingConfiguration.qrisImageUrl)
      ? event.votingConfiguration.qrisImageUrl
      : "/qris/qris-voting.png",
    qrisMerchantName: typeof event.votingConfiguration?.qrisMerchantName === "string" ? event.votingConfiguration.qrisMerchantName : "",
    qrisInstructions: typeof event.votingConfiguration?.qrisInstructions === "string" ? event.votingConfiguration.qrisInstructions : "",
    adminNotificationPhone: typeof event.votingConfiguration?.adminNotificationPhone === "string"
      ? normalizeIndonesianCheckoutPhone(event.votingConfiguration.adminNotificationPhone) || ""
      : ""
  };
  const voteSales = await prisma.payment.groupBy({
    by: ["registrationId"],
    where: publicVoteWhere({ eventId: event.id, registrationId: { not: null } }),
    _sum: { quantity: true }
  });
  const votesByRegistration = Object.fromEntries(voteSales.map((row) => [row.registrationId, row._sum.quantity || 0]));
  res.json({
    ...(req.user.role === "ADMIN" ? { pricePerVote: event.votePrice } : {}),
    enabled: event.votingConfiguration?.enabled !== false,
    ...manualPaymentSettings,
    votingClosedAt: event.votingClosedAt,
    tierVotingClosedAt: {
      ...(event.votingConfiguration?.tierVotingClosedAt || {}),
      ...Object.fromEntries(event.votingTiers
        .filter((tier) => tier.votingClosedAt)
        .map((tier) => [tier.tierId, tier.votingClosedAt.toISOString()]))
    },
    votingClosed: isVotingClosed(event),
    votingStatus: isVotingClosed(event) ? "CLOSED" : "OPEN",
    registrationIds,
    registrationIdsByTier,
    votesByRegistration
  });
}));

app.put("/api/admin/events/:id/voting-config", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const isOrganizer = isOrganizerRole(req.user.role);
  if (Object.prototype.hasOwnProperty.call(req.body || {}, "pricePerVote") && req.user.role !== "ADMIN") {
    throw apiError(403, "Hanya Admin yang dapat mengubah harga vote.");
  }
  const input = isOrganizer
    ? parse(z.object({
      enabled: z.boolean().optional(),
      tierId: z.string().min(1).optional(),
      registrationIds: z.array(z.string().min(1)).max(1000).optional(),
      votingClosedAt: z.string().trim().regex(/^\d{2}-\d{2}-\d{4} \d{2}:\d{2}$/).nullable().optional(),
      paymentMode: z.enum(["MIDTRANS", "QRIS_MANUAL"]).optional(),
      qrisImageUrl: z.string().regex(/^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/).optional(),
      qrisMerchantName: z.string().trim().max(100).optional(),
      qrisInstructions: z.string().trim().max(500).optional(),
      adminNotificationPhone: z.string().trim().max(30).optional(),
      tierVotingClosedAt: z.object({
        tierId: z.string().min(1).max(80),
        votingClosedAt: z.string().trim().regex(/^\d{2}-\d{2}-\d{4} \d{2}:\d{2}$/).nullable()
      }).optional()
    }).refine((value) => value.enabled !== undefined || value.registrationIds !== undefined || value.votingClosedAt !== undefined || value.tierVotingClosedAt !== undefined || value.paymentMode !== undefined || value.qrisImageUrl !== undefined || value.qrisMerchantName !== undefined || value.qrisInstructions !== undefined || value.adminNotificationPhone !== undefined, {
      message: "Perbarui nominasi atau jadwal penutupan E-Voting."
    }), req.body)
    : parse(z.object({
      enabled: z.boolean().optional(),
      pricePerVote: z.number().int().min(1).max(10000000).optional(),
      tierId: z.string().min(1).optional(),
      registrationIds: z.array(z.string().min(1)).max(1000).optional(),
      votingClosedAt: z.string().trim().regex(/^\d{2}-\d{2}-\d{4} \d{2}:\d{2}$/).nullable().optional(),
      paymentMode: z.enum(["MIDTRANS", "QRIS_MANUAL"]).optional(),
      qrisImageUrl: z.string().regex(/^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/).optional(),
      qrisMerchantName: z.string().trim().max(100).optional(),
      qrisInstructions: z.string().trim().max(500).optional(),
      adminNotificationPhone: z.string().trim().max(30).optional(),
      tierVotingClosedAt: z.object({
        tierId: z.string().min(1).max(80),
        votingClosedAt: z.string().trim().regex(/^\d{2}-\d{2}-\d{4} \d{2}:\d{2}$/).nullable()
      }).optional()
    }).refine((value) => value.enabled !== undefined || value.pricePerVote !== undefined || value.registrationIds !== undefined || value.votingClosedAt !== undefined || value.tierVotingClosedAt !== undefined || value.paymentMode !== undefined || value.qrisImageUrl !== undefined || value.qrisMerchantName !== undefined || value.qrisInstructions !== undefined || value.adminNotificationPhone !== undefined, {
      message: "Perbarui harga, pembagian nominasi, atau jadwal penutupan E-Voting."
    }).refine((value) => !value.tierId || value.registrationIds !== undefined, {
      message: "Pilih daftar nominasi untuk tingkatan yang diperbarui."
    }), req.body);
  const event = await prisma.event.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      status: true,
      votePrice: true,
      votingClosedAt: true,
      scoringConfiguration: true,
      scoringFormat: { select: { configuration: true } },
      votingConfiguration: true,
      votingTiers: { select: { tierId: true, votingClosedAt: true } }
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const normalizedAdminNotificationPhone = normalizeAdminNotificationPhone(input.adminNotificationPhone);
  const parsedVotingClosedAt = input.votingClosedAt === undefined
    ? undefined
    : input.votingClosedAt === null
      ? null
      : parseWibDateTime(input.votingClosedAt);
  if (input.votingClosedAt && !parsedVotingClosedAt) {
    throw apiError(400, "Jadwal penutupan harus menggunakan tanggal dan waktu WIB yang valid dengan format dd-mm-yyyy HH:mm.");
  }
  const selectedTier = input.tierId && input.registrationIds !== undefined
    ? getRegistrationTiers(event.scoringConfiguration || event.scoringFormat?.configuration || {}).find((tier) => tier.id === input.tierId)
    : null;
  if (input.tierId && input.registrationIds !== undefined && !selectedTier) throw apiError(400, "Tingkatan tidak tersedia untuk event ini.");
  let updatedVotingConfiguration = event.votingConfiguration && typeof event.votingConfiguration === "object"
    ? event.votingConfiguration
    : {};
  if (input.enabled !== undefined) {
    updatedVotingConfiguration = { ...updatedVotingConfiguration, enabled: input.enabled };
  }
  if (input.paymentMode !== undefined || input.qrisImageUrl !== undefined
    || input.qrisMerchantName !== undefined || input.qrisInstructions !== undefined
    || normalizedAdminNotificationPhone !== undefined) {
    updatedVotingConfiguration = {
      ...updatedVotingConfiguration,
      ...(input.paymentMode !== undefined ? { paymentMode: input.paymentMode } : {}),
      ...(input.qrisImageUrl !== undefined ? { qrisImageUrl: input.qrisImageUrl } : {}),
      ...(input.qrisMerchantName !== undefined ? { qrisMerchantName: input.qrisMerchantName } : {}),
      ...(input.qrisInstructions !== undefined ? { qrisInstructions: input.qrisInstructions } : {}),
      ...(normalizedAdminNotificationPhone !== undefined ? { adminNotificationPhone: normalizedAdminNotificationPhone } : {})
    };
  }
  let votingClosureTier = null;
  let tierClosedAtValue = undefined;
  if (input.registrationIds !== undefined) {
    if (new Set(input.registrationIds).size !== input.registrationIds.length) throw apiError(400, "Nominasi pasukan tidak boleh berulang.");
    const approvedRegistrations = await prisma.eventRegistration.findMany({
      where: { id: { in: input.registrationIds }, eventId: event.id, status: "APPROVED" },
      select: { id: true, scoringTierId: true, grandFinalTierId: true }
    });
    if (approvedRegistrations.length !== input.registrationIds.length) throw apiError(400, "Nominasi hanya dapat dipilih dari peserta yang sudah disetujui di event ini.");
    if (selectedTier) {
      const regularTier = getRegistrationTiers(event.scoringConfiguration || event.scoringFormat?.configuration || {})
        .find((tier) => tier.system !== "GRAND_FINAL");
      const eligibleIds = new Set(approvedRegistrations.filter((registration) => (
        selectedTier.system === "GRAND_FINAL"
          ? registration.grandFinalTierId === selectedTier.id
          : (registration.scoringTierId || regularTier?.id) === selectedTier.id
      )).map((registration) => registration.id));
      if (input.registrationIds.some((id) => !eligibleIds.has(id))) {
        throw apiError(400, "Nominasi hanya dapat dipilih dari peserta pada tingkatan ini.");
      }
    }
    const currentByTier = updatedVotingConfiguration.registrationIdsByTier
      && typeof updatedVotingConfiguration.registrationIdsByTier === "object"
      && !Array.isArray(updatedVotingConfiguration.registrationIdsByTier)
      ? updatedVotingConfiguration.registrationIdsByTier
      : {};
    const registrationIdsByTier = { ...currentByTier };
    if (selectedTier) {
      const tiers = getRegistrationTiers(event.scoringConfiguration || event.scoringFormat?.configuration || {});
      const missingTierIds = tiers.filter((tier) => !Array.isArray(registrationIdsByTier[tier.id]));
      let legacyRegistrations = [];
      if (missingTierIds.length && Array.isArray(updatedVotingConfiguration.registrationIds)) {
        legacyRegistrations = await prisma.eventRegistration.findMany({
          where: { id: { in: updatedVotingConfiguration.registrationIds }, eventId: event.id, status: "APPROVED" },
          select: { id: true, scoringTierId: true, grandFinalTierId: true }
        });
      }
      const defaultRegularTier = tiers.find((tier) => tier.system !== "GRAND_FINAL") || tiers[0];
      for (const tier of missingTierIds) {
        registrationIdsByTier[tier.id] = legacyRegistrations.filter((registration) => (
          tier.system === "GRAND_FINAL"
            ? registration.grandFinalTierId === tier.id
            : (registration.scoringTierId || defaultRegularTier?.id) === tier.id
        )).map((registration) => registration.id);
      }
      registrationIdsByTier[selectedTier.id] = input.registrationIds;
    }
    const allRegistrationIds = selectedTier
      ? [...new Set(Object.values(registrationIdsByTier).flatMap((ids) => Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : []))]
      : input.registrationIds;
    updatedVotingConfiguration = {
      ...updatedVotingConfiguration,
      registrationIds: allRegistrationIds,
      registrationIdsByTier
    };
  }
  if (input.tierVotingClosedAt) {
    tierClosedAtValue = input.tierVotingClosedAt.votingClosedAt === null
      ? null
      : parseWibDateTime(input.tierVotingClosedAt.votingClosedAt);
    if (input.tierVotingClosedAt.votingClosedAt !== null && !tierClosedAtValue) {
      throw apiError(400, "Jadwal penutupan tingkatan harus format dd-mm-yyyy HH:mm (WIB).");
    }
    const allTiers = getRegistrationTiers(event.scoringConfiguration || event.scoringFormat?.configuration || {});
    votingClosureTier = allTiers.find((tier) => tier.id === input.tierVotingClosedAt.tierId);
    if (!votingClosureTier) throw apiError(400, "Tingkatan tidak tersedia untuk event ini.");
    const currentTierMap = updatedVotingConfiguration.tierVotingClosedAt
      && typeof updatedVotingConfiguration.tierVotingClosedAt === "object"
      && !Array.isArray(updatedVotingConfiguration.tierVotingClosedAt)
      ? updatedVotingConfiguration.tierVotingClosedAt
      : {};
    const nextTierMap = { ...currentTierMap };
    if (tierClosedAtValue === null) delete nextTierMap[input.tierVotingClosedAt.tierId];
    else nextTierMap[input.tierVotingClosedAt.tierId] = tierClosedAtValue.toISOString();
    updatedVotingConfiguration = { ...updatedVotingConfiguration, tierVotingClosedAt: nextTierMap };
  }
  const updated = await prisma.$transaction(async (tx) => {
    const updatedEvent = await tx.event.update({
      where: { id: event.id },
      data: {
        ...(!isOrganizer && input.pricePerVote !== undefined ? { votePrice: input.pricePerVote } : {}),
        ...(parsedVotingClosedAt !== undefined ? { votingClosedAt: parsedVotingClosedAt } : {}),
        ...(input.enabled !== undefined || input.registrationIds !== undefined || input.tierVotingClosedAt !== undefined
          || input.paymentMode !== undefined || input.qrisImageUrl !== undefined
          || input.qrisMerchantName !== undefined || input.qrisInstructions !== undefined
          || normalizedAdminNotificationPhone !== undefined
          ? { votingConfiguration: updatedVotingConfiguration } : {})
      },
      select: { id: true, status: true, votePrice: true, votingClosedAt: true, votingConfiguration: true }
    });
    if (input.tierVotingClosedAt && votingClosureTier) {
      await tx.eventTier.upsert({
        where: { eventId_tierId: { eventId: event.id, tierId: votingClosureTier.id } },
        create: {
          eventId: event.id,
          tierId: votingClosureTier.id,
          name: votingClosureTier.name,
          votingClosedAt: tierClosedAtValue
        },
        update: {
          name: votingClosureTier.name,
          votingClosedAt: tierClosedAtValue
        }
      });
    }
    return updatedEvent;
  });
  publicEventCache.invalidate();
  res.json(isOrganizer
    ? {
      registrationIds: updated.votingConfiguration?.registrationIds || [],
      registrationIdsByTier: updated.votingConfiguration?.registrationIdsByTier || {},
      enabled: updated.votingConfiguration?.enabled !== false,
      paymentMode: getVotingPaymentMode(updated),
      qrisImageUrl: typeof updated.votingConfiguration?.qrisImageUrl === "string" && /^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/.test(updated.votingConfiguration.qrisImageUrl)
        ? updated.votingConfiguration.qrisImageUrl
        : "/qris/qris-voting.png",
      qrisMerchantName: updated.votingConfiguration?.qrisMerchantName || "",
      qrisInstructions: updated.votingConfiguration?.qrisInstructions || "",
      adminNotificationPhone: updated.votingConfiguration?.adminNotificationPhone || "",
      votingClosedAt: updated.votingClosedAt,
      votingClosed: isVotingClosed(updated),
      votingStatus: isVotingClosed(updated) ? "CLOSED" : "OPEN"
    }
    : {
      pricePerVote: updated.votePrice,
      registrationIds: updated.votingConfiguration?.registrationIds || [],
      registrationIdsByTier: updated.votingConfiguration?.registrationIdsByTier || {},
      enabled: updated.votingConfiguration?.enabled !== false,
      paymentMode: getVotingPaymentMode(updated),
      qrisImageUrl: typeof updated.votingConfiguration?.qrisImageUrl === "string" && /^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/.test(updated.votingConfiguration.qrisImageUrl)
        ? updated.votingConfiguration.qrisImageUrl
        : "/qris/qris-voting.png",
      qrisMerchantName: updated.votingConfiguration?.qrisMerchantName || "",
      qrisInstructions: updated.votingConfiguration?.qrisInstructions || "",
      adminNotificationPhone: updated.votingConfiguration?.adminNotificationPhone || "",
      votingClosedAt: updated.votingClosedAt,
      votingClosed: isVotingClosed(updated),
      votingStatus: isVotingClosed(updated) ? "CLOSED" : "OPEN"
    });
}));

app.get("/api/admin/events/:id/ticket-config", requireAuth, requireStaffOrOwnedEvent, asyncRoute(async (req, res) => {
  const event = await prisma.event.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      ticketPrice: true,
      ticketConfiguration: true,
      ticketCategories: { orderBy: [{ price: "asc" }, { name: "asc" }] }
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const [sales, ticketStatuses, ticketSales] = await Promise.all([
    prisma.payment.groupBy({
      by: ["ticketCategory"],
      where: { eventId: event.id, type: "TICKET", status: "SETTLED" },
      _sum: { quantity: true },
      _count: { _all: true }
    }),
    prisma.ticket.groupBy({
      by: ["status"],
      where: { eventId: event.id },
      _count: { _all: true }
    }),
    prisma.payment.groupBy({
      by: ["registrationId"],
      where: { eventId: event.id, type: "TICKET", status: "SETTLED", registrationId: { not: null } },
      _sum: { quantity: true }
    })
  ]);
  const salesByCategory = new Map(sales.map((item) => [item.ticketCategory || "regular", {
    sold: item._sum.quantity || 0,
    orders: item._count._all
  }]));
  const ticketStatusCounts = new Map(ticketStatuses.map((item) => [item.status, item._count._all]));
  const configuredCategories = getEventTicketCategories(event);
  const categorySummary = configuredCategories.map((category) => ({
    id: category.id,
    name: category.name,
    sold: salesByCategory.get(category.id)?.sold || 0,
    orders: salesByCategory.get(category.id)?.orders || 0
  }));
  res.json({
    enabled: event.ticketConfiguration?.[0]?.ticketingEnabled !== false,
    paymentMode: getTicketingPaymentMode(event),
    qrisImageUrl: typeof event.ticketConfiguration?.[0]?.qrisImageUrl === "string"
      && /^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/.test(event.ticketConfiguration[0].qrisImageUrl)
      ? event.ticketConfiguration[0].qrisImageUrl
      : "/qris/qris-voting.png",
    qrisMerchantName: typeof event.ticketConfiguration?.[0]?.qrisMerchantName === "string" ? event.ticketConfiguration[0].qrisMerchantName : "",
    qrisInstructions: typeof event.ticketConfiguration?.[0]?.qrisInstructions === "string" ? event.ticketConfiguration[0].qrisInstructions : "",
    adminNotificationPhone: normalizeIndonesianCheckoutPhone(getTicketingSettings(event).adminNotificationPhone || "") || "",
    categories: req.user.role === "ADMIN" || isOrganizerRole(req.user.role)
      ? configuredCategories
      : categorySummary,
    summary: {
      ticketsSold: categorySummary.reduce((total, category) => total + category.sold, 0),
      orders: categorySummary.reduce((total, category) => total + category.orders, 0),
      checkedIn: ticketStatusCounts.get("CHECKED_IN") || 0,
      valid: ticketStatusCounts.get("VALID") || 0
    },
    ticketsByRegistration: Object.fromEntries(ticketSales.map((row) => [row.registrationId, row._sum.quantity || 0]))
  });
}));

app.put("/api/admin/events/:id/ticket-config", requireAuth, requireAdminOrOwnedEvent, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    enabled: z.boolean().optional(),
    paymentMode: z.enum(["MIDTRANS", "QRIS_MANUAL"]).optional(),
    qrisImageUrl: z.string().regex(/^\/qris\/(?!.*\.\.)[A-Za-z0-9._-]{1,180}$/).optional(),
    qrisMerchantName: z.string().trim().max(100).optional(),
    qrisInstructions: z.string().trim().max(500).optional(),
    adminNotificationPhone: z.string().trim().max(30).optional(),
    categories: z.array(z.object({
      id: z.string().regex(/^[a-z0-9_-]{1,80}$/),
      name: z.string().trim().min(2).max(40),
      price: z.number().int().min(1).max(100000000),
      quota: z.number().int().min(0).max(1000000),
      active: z.boolean().optional()
    })).min(1).max(10).optional()
  }).refine((value) => value.enabled !== undefined || value.categories !== undefined || value.paymentMode !== undefined || value.qrisImageUrl !== undefined || value.qrisMerchantName !== undefined || value.qrisInstructions !== undefined || value.adminNotificationPhone !== undefined, {
    message: "Perbarui status E-Tiketing atau kategori tiket."
  }), req.body);
  const event = await prisma.event.findUnique({ where: { id: req.params.id }, select: { id: true } });
  if (!event) throw apiError(404, "Event tidak ditemukan.");
  const normalizedAdminNotificationPhone = normalizeAdminNotificationPhone(input.adminNotificationPhone);
  if (input.categories && new Set(input.categories.map((category) => category.id)).size !== input.categories.length) {
    throw apiError(400, "ID kategori tiket tidak boleh berulang.");
  }
  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const current = await tx.event.findUnique({
        where: { id: event.id },
        select: {
          ticketPrice: true,
          ticketConfiguration: true,
          ticketCategories: { orderBy: [{ price: "asc" }, { name: "asc" }] }
        }
      });
      if (!current) throw apiError(404, "Event tidak ditemukan.");
      const currentCategories = getEventTicketCategories(current);
      const categories = input.categories || currentCategories;
      const enabled = input.enabled ?? current.ticketConfiguration?.[0]?.ticketingEnabled !== false;
      if (input.categories) {
        const priorCategoryIds = currentCategories.map((category) => category.id);
        for (const category of input.categories) {
          if (!category.quota) continue;
          const reservations = await tx.payment.aggregate({
            where: {
              eventId: event.id,
              type: "TICKET",
              ticketCategory: category.id,
              status: { in: ["PENDING", "PAID", "SETTLED"] }
            },
            _sum: { quantity: true }
          });
          if ((reservations._sum.quantity || 0) > category.quota) {
            throw apiError(409, `Kuota ${category.name} tidak boleh lebih kecil dari tiket terpesan.`);
          }
        }
        const removedCategoryWithReservations = await Promise.all(priorCategoryIds
          .filter((id) => !input.categories.some((category) => category.id === id))
          .map(async (id) => {
            const reservations = await tx.payment.aggregate({
              where: { eventId: event.id, type: "TICKET", ticketCategory: id, status: { in: ["PENDING", "PAID", "SETTLED"] } },
              _sum: { quantity: true }
            });
            return (reservations._sum.quantity || 0) > 0;
          }));
        if (removedCategoryWithReservations.some(Boolean)) throw apiError(409, "Kategori yang sudah memiliki tiket terpesan tidak dapat dihapus.");
        for (const category of input.categories) {
          await tx.ticketCategory.upsert({
            where: { eventId_categoryKey: { eventId: event.id, categoryKey: category.id } },
            create: {
              eventId: event.id,
              categoryKey: category.id,
              name: category.name,
              price: category.price,
              quota: category.quota,
              active: category.active !== false
            },
            update: {
              name: category.name,
              price: category.price,
              quota: category.quota,
              active: category.active !== false
            }
          });
        }
        await tx.ticketCategory.updateMany({
          where: { eventId: event.id, categoryKey: { notIn: input.categories.map((category) => category.id) } },
          data: { active: false }
        });
      }
      const currentSettings = current.ticketConfiguration?.[0] || {};
      const ticketConfiguration = categories.map((category, index) => ({
        ...category,
        ticketingEnabled: enabled,
        ...(index === 0 ? {
          paymentMode: input.paymentMode ?? currentSettings.paymentMode ?? "QRIS_MANUAL",
          qrisImageUrl: input.qrisImageUrl ?? currentSettings.qrisImageUrl ?? "/qris/qris-voting.png",
          qrisMerchantName: input.qrisMerchantName ?? currentSettings.qrisMerchantName ?? "",
          qrisInstructions: input.qrisInstructions ?? currentSettings.qrisInstructions ?? "",
          adminNotificationPhone: normalizedAdminNotificationPhone ?? currentSettings.adminNotificationPhone ?? ""
        } : {})
      }));
      return tx.event.update({
        where: { id: event.id },
        data: {
          ticketConfiguration,
          ...(input.categories ? { ticketPrice: input.categories[0].price } : {})
        },
        select: {
          ticketConfiguration: true,
          ticketPrice: true,
          ticketCategories: { orderBy: [{ price: "asc" }, { name: "asc" }] }
        }
      });
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error.code === "P2034") throw apiError(409, "Kuota tiket sedang berubah karena transaksi lain. Silakan coba kembali.");
    throw error;
  }
  publicEventCache.invalidate();
  res.json({
    categories: updated.ticketConfiguration,
    ticketPrice: updated.ticketPrice,
    enabled: updated.ticketConfiguration?.[0]?.ticketingEnabled !== false,
    paymentMode: getTicketingPaymentMode(updated),
    qrisImageUrl: updated.ticketConfiguration?.[0]?.qrisImageUrl || "/qris/qris-voting.png",
    qrisMerchantName: updated.ticketConfiguration?.[0]?.qrisMerchantName || "",
    qrisInstructions: updated.ticketConfiguration?.[0]?.qrisInstructions || "",
    adminNotificationPhone: normalizeIndonesianCheckoutPhone(getTicketingSettings(updated).adminNotificationPhone || "") || ""
  });
}));

app.get("/api/admin/events/:id/summary", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const event = await prisma.event.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      name: true,
      category: true,
      institution: true,
      posterUrl: true,
      status: true,
      startsAt: true,
      endsAt: true,
      location: true
    }
  });
  if (!event) throw apiError(404, "Event tidak ditemukan.");

  const [registrations, scoringEvent, paymentGroups] = await Promise.all([
    prisma.eventRegistration.findMany({
      where: { eventId: event.id },
      orderBy: { participantName: "asc" },
      select: {
        id: true,
        participantName: true,
        teamName: true,
        status: true,
        scoringTierId: true,
        createdAt: true,
        user: { select: { institution: true } }
      }
    }),
    getScoringEvent(event.id),
    prisma.payment.groupBy({
      by: ["type", "status"],
      where: { eventId: event.id, type: { in: ["TICKET", "VOTE"] } },
      _count: { _all: true },
      _sum: { amount: true, quantity: true }
    })
  ]);
  const scoreSummary = scoringSummary(scoringEvent);
  const scoreByRegistration = new Map(scoreSummary.participants.map((participant) => [participant.registrationId, participant]));
  const sales = Object.fromEntries(["TICKET", "VOTE"].map((type) => {
    const groups = paymentGroups.filter((group) => group.type === type);
    const settled = groups.filter((group) => group.status === "SETTLED");
    return [type.toLowerCase(), {
      transactions: groups.reduce((total, group) => total + group._count._all, 0),
      settledTransactions: settled.reduce((total, group) => total + group._count._all, 0),
      quantity: settled.reduce((total, group) => total + (group._sum.quantity || 0), 0),
      revenue: settled.reduce((total, group) => total + (group._sum.amount || 0), 0)
    }];
  }));
  res.json({
    event,
    participants: registrations.map((registration) => {
      const score = scoreByRegistration.get(registration.id);
      const { user, ...participant } = registration;
      return {
        ...participant,
        institution: user?.institution || "",
        totalScore: score?.total ?? null,
        rank: score?.rank ?? null,
        scoreComplete: score?.complete ?? false
      };
    }),
    rankings: scoreSummary.rankings,
    sales
  });
}));

app.delete("/api/admin/registrations/:id", requireAuth, asyncRoute(async (req, res) => {
  let fileKeys = [];
  let paymentProofKey = "";
  try {
    await prisma.$transaction(async (tx) => {
      const registration = await tx.eventRegistration.findUnique({
        where: { id: req.params.id },
        select: {
          id: true,
          eventId: true,
          scoringPhaseRecaps: true,
          teamLogoKey: true,
          supportingDocumentKey: true,
          paymentProofKey: true,
          receiptNumber: true,
          receiptIssuedAt: true,
          reRegistrationScannedAt: true,
          rosterMembers: { select: { photoKey: true } },
          reRegistrationRequest: {
            select: { teamLogoKey: true, supportingDocumentKey: true, roster: true }
          },
          event: { select: { organizerId: true, votingConfiguration: true } }
        }
      });
      if (!registration) throw apiError(404, "Pendaftaran peserta tidak ditemukan.");
      if (req.user.role !== "ADMIN"
        && !(isOrganizerRole(req.user.role) && registration.event.organizerId === req.user.id)) {
        throw apiError(403, "Anda tidak memiliki akses untuk menghapus pendaftaran peserta ini.");
      }
      const withdrawn = isRegistrationWithdrawn(registration);

      const votingConfiguration = registration.event.votingConfiguration || {};
      const configuredForVoting = (Array.isArray(votingConfiguration.registrationIds)
        && votingConfiguration.registrationIds.includes(registration.id))
        || Object.values(votingConfiguration.registrationIdsByTier || {}).some((ids) => (
          Array.isArray(ids) && ids.includes(registration.id)
        ));
      if (configuredForVoting) {
        throw apiError(409, "Peserta masih tercantum dalam konfigurasi nominasi E-Voting. Lepaskan nominasi terlebih dahulu.");
      }
      const receiptDeletionError = registrationReceiptDeletionError({ ...registration, withdrawn });
      if (receiptDeletionError) throw apiError(receiptDeletionError.status, receiptDeletionError.message);
      if (registration.reRegistrationScannedAt) {
        throw apiError(409, "QR daftar ulang peserta sudah dipindai. Pendaftaran tidak dapat dihapus agar riwayat kehadiran tetap utuh.");
      }

      const [
        scoreCount,
        submissionCount,
        paymentCount,
        voiceNoteCount,
        auditCount,
        unattributedReviewCount
      ] = await Promise.all([
        tx.competitionScore.count({ where: { registrationId: registration.id } }),
        tx.judgeScoreSubmission.count({ where: { registrationId: registration.id } }),
        tx.payment.count({ where: { registrationId: registration.id } }),
        tx.judgeVoiceNote.count({ where: { registrationId: registration.id } }),
        tx.scoringAuditLog.count({ where: { registrationId: registration.id } }),
        tx.unattributedCompetitionScoreReview.count({ where: { registrationId: registration.id } })
      ]);
      if (scoreCount || submissionCount || auditCount || unattributedReviewCount) {
        throw apiError(409, "Pendaftaran sudah memiliki data penilaian atau audit. Data tersebut harus dipertahankan; peserta tidak dihapus.");
      }
      if (paymentCount) {
        throw apiError(409, "Pendaftaran masih memiliki transaksi pembayaran, voting, atau tiket terkait. Selesaikan atau pertahankan riwayat transaksi sebelum menghapus peserta.");
      }
      if (voiceNoteCount) {
        throw apiError(409, "Pendaftaran memiliki rekaman catatan suara juri yang harus dipertahankan; peserta tidak dihapus.");
      }

      const reRegistrationRoster = registrationSnapshotMembers(registration.reRegistrationRequest?.roster);
      fileKeys = [
        registration.teamLogoKey,
        registration.supportingDocumentKey,
        ...registration.rosterMembers.map((member) => member.photoKey),
        registration.reRegistrationRequest?.teamLogoKey,
        registration.reRegistrationRequest?.supportingDocumentKey,
        ...reRegistrationRoster.map((member) => member?.photoKey)
      ].filter((key) => typeof key === "string" && key);
      paymentProofKey = registration.paymentProofKey || "";
      await tx.eventRegistration.delete({ where: { id: registration.id } });
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error.code === "P2003" || error.code === "P2014") {
      throw apiError(409, "Pendaftaran masih memiliki data terkait yang harus dipertahankan. Hapus atau pindahkan data terkait terlebih dahulu.");
    }
    if (error.code === "P2025") throw apiError(404, "Pendaftaran peserta tidak ditemukan.");
    if (error.code === "P2034") throw apiError(409, "Data pendaftaran berubah saat penghapusan. Muat ulang daftar peserta lalu coba kembali.");
    throw error;
  }
  const cleanupFailures = [];
  await Promise.all(fileKeys.map(async (key) => {
    const filePath = registrationRosterFilePath(key);
    if (!filePath) {
      cleanupFailures.push(key);
      return;
    }
    try {
      await fs.unlink(filePath);
    } catch (error) {
      if (error.code !== "ENOENT") {
        cleanupFailures.push(key);
        console.error("Could not remove deleted registration file:", error.message);
      }
    }
  }));
  if (paymentProofKey) {
    if (!/^[a-f0-9-]+\.(jpg|png|webp|pdf)$/i.test(paymentProofKey)) {
      cleanupFailures.push(paymentProofKey);
    } else {
      try {
        await fs.unlink(path.join(privateUploadPath, "registration-proofs", paymentProofKey));
      } catch (error) {
        if (error.code !== "ENOENT") {
          cleanupFailures.push(paymentProofKey);
          console.error("Could not remove deleted registration payment proof:", error.message);
        }
      }
    }
  }
  res.json({
    deleted: true,
    id: req.params.id,
    ...(cleanupFailures.length ? {
      cleanupWarning: true,
      message: "Pendaftaran dihapus, tetapi beberapa file tidak dapat dibersihkan. Hubungi administrator untuk pemeriksaan."
    } : {})
  });
}));

app.patch("/api/admin/registrations/:id/status", requireAuth, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    status: z.enum(["APPROVED", "REJECTED"]),
    reason: z.string().trim().min(10, "Alasan penolakan minimal 10 karakter.").max(1000).optional()
  }).refine((value) => value.status !== "REJECTED" || Boolean(value.reason), {
    path: ["reason"],
    message: "Alasan penolakan wajib diisi."
  }), req.body);
  let registration;
  let statusChanged = false;
  try {
    for (let receiptNumberRetry = 0; ; receiptNumberRetry += 1) {
      try {
        registration = await prisma.$transaction(async (tx) => {
          const existing = await tx.eventRegistration.findUnique({
            where: { id: req.params.id },
            select: {
              id: true,
              eventId: true,
              status: true,
              registrationFee: true,
              paymentProofKey: true,
              teamLogoKey: true,
              supportingDocumentKey: true,
              rosterMembers: { select: { name: true, nisn: true, gender: true, position: true, photoKey: true } },
              reRegistrationRequest: { select: { id: true, status: true, roster: true } },
              receiptNumber: true,
              receiptVerificationCode: true,
              payments: { select: { status: true } },
              event: { select: { organizerId: true, name: true, scoringConfiguration: true } }
            }
          });
          if (!existing) throw apiError(404, "Pendaftaran peserta tidak ditemukan.");
          if (!isStaffRole(req.user.role)
            && !(isOrganizerRole(req.user.role) && existing.event.organizerId === req.user.id)
            && !(req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, existing.eventId, ["registrations"]))) {
            throw apiError(403, "Anda tidak memiliki akses untuk memverifikasi pendaftaran ini.");
          }
          statusChanged = existing.status !== input.status;

          const quota = existing.event.scoringConfiguration?.eventDetails?.quota;
          if (input.status === "APPROVED" && existing.status !== "APPROVED" && quota !== null && quota !== undefined) {
            const approvedCount = await tx.eventRegistration.count({
              where: { eventId: existing.eventId, status: "APPROVED" }
            });
            if (approvedCount >= Number(quota)) throw apiError(409, "Kuota event sudah terpenuhi; pendaftaran ini tidak dapat disetujui.");
          }

          const paymentVerified = existing.registrationFee <= 0
            || Boolean(existing.paymentProofKey)
            || existing.payments.some((payment) => ["PAID", "SETTLED"].includes(payment.status));
          const receiptIssued = input.status === "APPROVED" && paymentVerified;
          const eventCode = `${existing.event.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toUpperCase().slice(0, 8) || "EVENT"}-${existing.eventId.slice(-4).toUpperCase()}`;
          const receiptPrefix = `KWT/RB/${new Date().getFullYear()}/${eventCode}/`;
          let receiptNumber;
          if (receiptIssued && !existing.receiptNumber) {
            const existingReceiptNumbers = await tx.eventRegistration.findMany({
              where: { receiptNumber: { startsWith: receiptPrefix } },
              select: { receiptNumber: true }
            });
            receiptNumber = nextReceiptNumber(
              existingReceiptNumbers.map((record) => record.receiptNumber),
              receiptPrefix
            );
          }
          const receiptCode = existing.receiptVerificationCode || crypto.randomBytes(18).toString("hex");
          if (input.status === "REJECTED") {
            const members = existing.reRegistrationRequest
              ? registrationSnapshotMembers(existing.reRegistrationRequest.roster)
              : existing.rosterMembers;
            const reviewRoster = registrationRosterWithRejection(
              members,
              existing.reRegistrationRequest?.roster,
              { type: "REGISTRATION", reason: input.reason }
            );
            await tx.registrationReRegistration.upsert({
              where: { registrationId: existing.id },
              create: {
                registrationId: existing.id,
                status: "REJECTED",
                roster: reviewRoster,
                teamLogoKey: existing.teamLogoKey || "",
                supportingDocumentKey: existing.supportingDocumentKey
              },
              update: {
                status: "REJECTED",
                roster: reviewRoster,
                teamLogoKey: existing.teamLogoKey || "",
                supportingDocumentKey: existing.supportingDocumentKey,
                reviewedAt: new Date()
              }
            });
          } else if (registrationRejection(existing.reRegistrationRequest?.roster)?.type === "REGISTRATION") {
            await tx.registrationReRegistration.delete({
              where: { registrationId: existing.id }
            });
          }
          return tx.eventRegistration.update({
            where: { id: existing.id },
            data: {
              status: input.status,
              ...(input.status === "REJECTED" ? { reregisteredAt: null } : {}),
              ...(receiptNumber ? {
                receiptNumber,
                receiptVerificationCode: receiptCode,
                receiptIssuedAt: new Date(),
                receiptVerifiedById: req.user.id
              } : {})
            }
          });
        }, { isolationLevel: "Serializable" });
        break;
      } catch (error) {
        if (!isReceiptNumberUniqueViolation(error) || receiptNumberRetry >= 3) throw error;
      }
    }
  } catch (error) {
    console.error("[admin registration status]", error);
    if (error.code === "P2034") throw apiError(409, "Kuota event sedang diperbarui oleh proses lain. Muat ulang pendaftar lalu coba kembali.");
    throw error;
  }
  if (statusChanged || input.reason) {
    notifyRegistrationStatusNonBlocking(registration.id, input.status, {
      reason: input.reason,
      reRegistration: false
    });
  }
  res.json({ registration });
}));

app.patch("/api/admin/registrations/:id/withdrawal", requireAuth, asyncRoute(async (req, res) => {
  const input = parse(z.object({ withdrawn: z.boolean() }).strict(), req.body);
  const registration = await prisma.$transaction(async (tx) => {
    const existing = await tx.eventRegistration.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        eventId: true,
        status: true,
        scoringNumber: true,
        scoringPhaseRecaps: true,
        event: { select: { organizerId: true } }
      }
    });
    if (!existing) throw apiError(404, "Pendaftaran peserta tidak ditemukan.");
    if (!isStaffRole(req.user.role)
      && !(isOrganizerRole(req.user.role) && existing.event.organizerId === req.user.id)
      && !(req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, existing.eventId, ["registrations"]))) {
      throw apiError(403, "Anda tidak memiliki akses untuk mengubah status keaktifan peserta ini.");
    }
    if (existing.status !== "APPROVED") {
      throw apiError(409, "Hanya pendaftaran yang sudah disetujui yang dapat mengundurkan diri atau diaktifkan kembali.");
    }
    return tx.eventRegistration.update({
      where: { id: existing.id },
      data: {
        scoringPhaseRecaps: setRegistrationWithdrawn(
          existing.scoringPhaseRecaps,
          input.withdrawn,
          req.user.id
        ),
        ...(input.withdrawn ? { scoringNumber: null } : {})
      },
      select: { id: true, scoringNumber: true, scoringPhaseRecaps: true }
    });
  }, { isolationLevel: "Serializable" });
  res.json({
    id: registration.id,
    scoringNumber: registration.scoringNumber,
    withdrawn: isRegistrationWithdrawn(registration)
  });
}));

const receiptAssetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 2 },
  fileFilter: (req, file, callback) => {
    if (!["image/jpeg", "image/png"].includes(file.mimetype)) {
      return callback(apiError(415, "Stempel dan tanda tangan harus berupa JPEG atau PNG."));
    }
    callback(null, true);
  }
}).fields([{ name: "stamp", maxCount: 1 }, { name: "signature", maxCount: 1 }]);

app.post("/api/organizer/events/:eventId/receipt-assets", requireAuth, requireEventOwnerOrAdmin, (req, res, next) => {
  receiptAssetUpload(req, res, (error) => error ? next(error) : next());
}, asyncRoute(async (req, res) => {
  const files = req.files || {};
  const entries = [
    ["stamp", "receiptStampKey"],
    ["signature", "receiptSignatureKey"]
  ].flatMap(([field, key]) => (files[field] || []).map((file) => ({ field, key, file })));
  if (!entries.length) throw apiError(400, "Pilih minimal satu gambar stempel atau tanda tangan.");
  for (const { file } of entries) {
    const signature = file.mimetype === "image/png" ? file.buffer.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
      : file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
    if (!signature) throw apiError(415, "Format gambar tidak valid atau isi file tidak sesuai.");
  }
  const directory = path.join(privateUploadPath, "event-receipts");
  await fs.mkdir(directory, { recursive: true });
  const updateData = {};
  for (const { key, file } of entries) {
    const extension = { "image/jpeg": "jpg", "image/png": "png" }[file.mimetype];
    const filename = `${crypto.randomUUID()}.${extension}`;
    await fs.writeFile(path.join(directory, filename), file.buffer, { flag: "wx" });
    updateData[key] = filename;
  }
  await prisma.event.update({ where: { id: req.params.eventId }, data: updateData });
  res.json({ message: "Gambar kuitansi berhasil diperbarui." });
}));

app.get("/api/receipts/verify/:code", publicLimiter, asyncRoute(async (req, res) => {
  if (!/^[a-f0-9]{36}$/i.test(req.params.code)) throw apiError(400, "Kode verifikasi kuitansi tidak valid.");
  const registration = await prisma.eventRegistration.findFirst({
    where: { receiptVerificationCode: req.params.code, receiptNumber: { not: null } },
    select: {
      receiptNumber: true, receiptIssuedAt: true, status: true, registrationFee: true, teamName: true, participantName: true,
      event: { select: { name: true, institution: true, category: true } }
    }
  });
  if (!registration) throw apiError(404, "Kuitansi tidak ditemukan atau kode verifikasi tidak valid.");
  res.json({
    verified: registration.status === "APPROVED",
    receiptNumber: registration.receiptNumber,
    issuedAt: registration.receiptIssuedAt,
    status: registration.status === "APPROVED" ? "TERVERIFIKASI" : "TIDAK AKTIF",
    amount: registration.registrationFee,
    teamName: registration.teamName || registration.participantName,
    event: registration.event
  });
}));

app.patch("/api/admin/registrations/:id/re-registration", requireAuth, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    status: z.enum(["APPROVED", "REJECTED"]),
    reason: z.string().trim().min(10, "Alasan penolakan minimal 10 karakter.").max(1000).optional()
  }).refine((value) => value.status !== "REJECTED" || Boolean(value.reason), {
    path: ["reason"],
    message: "Alasan penolakan wajib diisi."
  }), req.body);
  const existing = await prisma.eventRegistration.findUnique({
    where: { id: req.params.id },
    include: {
      event: { select: { organizerId: true, name: true } },
      user: { select: { name: true, phone: true } },
      rosterMembers: { select: { id: true, name: true, nisn: true, gender: true, position: true, photoKey: true } },
      reRegistrationRequest: true
    }
  });
  if (!existing) throw apiError(404, "Pendaftaran peserta tidak ditemukan.");
  if (!isStaffRole(req.user.role)
    && !(isOrganizerRole(req.user.role) && existing.event.organizerId === req.user.id)
    && !(req.user.role === "EVENT_STAFF" && await hasEventStaffPermission(req.user.id, existing.eventId, ["registrations"]))) {
    throw apiError(403, "Anda tidak memiliki akses untuk meninjau daftar ulang ini.");
  }
  const request = existing.reRegistrationRequest;
  const transitionError = reRegistrationTransitionError(request?.status || null, input.status, input.reason);
  if (transitionError) throw apiError(transitionError.status, transitionError.message);

  if (request?.status === "APPROVED" && input.status === "REJECTED") {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.eventRegistration.update({
          where: { id: existing.id },
          data: { reregisteredAt: null }
        });
        await tx.registrationReRegistration.update({
          where: { id: request.id },
          data: {
            status: "REJECTED",
            reviewedAt: new Date(),
            roster: registrationRosterWithRejection(
              existing.rosterMembers,
              request.roster,
              { type: "REREGISTRATION", reason: input.reason }
            )
          }
        });
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (error.code === "P2034") throw apiError(409, "Daftar ulang sedang diperbarui. Muat ulang data lalu coba kembali.");
      throw error;
    }

    const teamName = existing.teamName || existing.participantName;
    const whatsappUrl = registrationRevisionWhatsAppUrl(
      existing.contactWhatsApp || existing.user?.phone,
      { teamName, eventName: existing.event?.name, reason: input.reason }
    );
    notifyRegistrationStatusNonBlocking(existing.id, "REJECTED", {
      reRegistration: true,
      reason: input.reason
    });
    return res.json({
      reRegistrationStatus: "REJECTED",
      reregisteredAt: null,
      whatsappUrl
    });
  }

  if (!request || request.status !== "PENDING") {
    if (input.status !== "APPROVED") {
      throw apiError(409, "Tidak ada pengajuan daftar ulang yang dapat ditolak.");
    }
    const readiness = participantRegistrationReadiness({
      registrationStatus: existing.status,
      reRegistrationStatus: "APPROVED",
      teamLogoKey: existing.teamLogoKey,
      rosterMembers: existing.rosterMembers
    });
    if (!readiness.checkInQrReady) {
      if (existing.status !== "APPROVED") {
        throw apiError(409, "Pendaftaran event harus disetujui sebelum QR daftar ulang diterbitkan.");
      }
      throw apiError(409, `Berkas daftar ulang belum lengkap: ${readiness.missingRequirements.join(", ")}.`);
    }
    const updated = await prisma.eventRegistration.update({
      where: { id: existing.id },
      data: {
        reregisteredAt: new Date(),
        reRegistrationQrToken: existing.reRegistrationQrToken || crypto.randomUUID()
      },
      select: { reregisteredAt: true }
    });
    if (!existing.reregisteredAt) notifyRegistrationStatusNonBlocking(existing.id, "APPROVED", true);
    return res.json({ reRegistrationStatus: "APPROVED", reregisteredAt: updated.reregisteredAt });
  }

  let nextKeys = [];
  const previousKeys = [
    existing.teamLogoKey,
    existing.supportingDocumentKey,
    ...existing.rosterMembers.map((member) => member.photoKey)
  ].filter(Boolean);
  try {
    await prisma.$transaction(async (tx) => {
      if (input.status === "APPROVED") {
        const members = registrationSnapshotMembers(request.roster);
        if (members.length < 1 || members.length > 30 || members.some((member) => (
          !member || typeof member.name !== "string" || member.name.trim().length < 2
          || member.name.trim().length > 120 || !["LAKI_LAKI", "PEREMPUAN"].includes(member.gender)
          || (member.nisn != null && (typeof member.nisn !== "string" || member.nisn.length > 20 || !/^\d*$/.test(member.nisn)))
          || !["KOMANDAN", "DANTON", "PASUKAN", "PELATIH", "MANAJER", "OFFICIAL"].includes(member.position)
          || typeof member.photoKey !== "string" || !registrationRosterFilePath(member.photoKey)
        ))) {
          throw apiError(409, "Data daftar ulang tidak lengkap atau tidak valid.");
        }
        if (!request.teamLogoKey || !registrationRosterFilePath(request.teamLogoKey)) {
          throw apiError(409, "Logo pasukan pada daftar ulang tidak valid.");
        }
        if (request.supportingDocumentKey && !registrationRosterFilePath(request.supportingDocumentKey)) {
          throw apiError(409, "Dokumen pendukung pada daftar ulang tidak valid.");
        }
        nextKeys = registrationSnapshotFileKeys(request);
        await tx.registrationMember.deleteMany({ where: { registrationId: existing.id } });
        await tx.eventRegistration.update({
          where: { id: existing.id },
          data: {
            teamLogoKey: request.teamLogoKey,
            supportingDocumentKey: request.supportingDocumentKey,
            reregisteredAt: new Date(),
            // Poin 9: terbitkan token QR daftar ulang saat status diverifikasi,
            // tanpa menimpa token yang sudah ada.
            reRegistrationQrToken: existing.reRegistrationQrToken || crypto.randomUUID()
          }
        });
        await tx.registrationMember.createMany({
          data: members.map((member) => ({
            registrationId: existing.id,
            name: member.name.trim(),
            nisn: member.nisn || null,
            gender: member.gender,
            position: member.position,
            photoKey: member.photoKey
          }))
        });
      }
      if (input.status === "REJECTED") {
        await tx.eventRegistration.update({
          where: { id: existing.id },
          data: { reregisteredAt: null }
        });
      }
      await tx.registrationReRegistration.update({
        where: { id: request.id },
        data: {
          status: input.status,
          reviewedAt: new Date(),
          roster: input.status === "REJECTED"
            ? registrationRosterWithRejection(
              registrationSnapshotMembers(request.roster),
              request.roster,
              { type: "REREGISTRATION", reason: input.reason }
            )
            : registrationSnapshotMembers(request.roster)
        }
      });
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error.code === "P2034") throw apiError(409, "Daftar ulang sedang diperbarui. Muat ulang data lalu coba kembali.");
    throw error;
  }

  if (input.status === "APPROVED") {
    await removeRegistrationFiles(previousKeys.filter((key) => !nextKeys.includes(key)));
  }
  notifyRegistrationStatusNonBlocking(existing.id, input.status, {
    reRegistration: true,
    reason: input.reason
  });
  res.json({ reRegistrationStatus: input.status, reregisteredAt: input.status === "APPROVED" ? new Date() : null });
}));

app.get("/api/admin/payments", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const payments = await prisma.payment.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { user: { select: { name: true, email: true } }, event: { select: { name: true } }, product: { select: { name: true } } }
  });
  res.json({ payments });
}));

app.get("/api/admin/products", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const products = await prisma.product.findMany({ orderBy: { createdAt: "desc" }, include: { variants: { orderBy: { size: "asc" } } } });
  res.json({ products });
}));

const catalogEntrySchema = z.object({
  slug: z.string().trim().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  category: z.string().trim().min(1).max(80),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).default(""),
  features: z.array(z.string().trim().min(1).max(200)).max(24).default([]),
  priceText: z.string().trim().min(1).max(100),
  priceNote: z.string().trim().max(300).default(""),
  imageUrl: z.string().trim().max(1000).default("").refine((value) => !value || value.startsWith("/uploads/") || /^https:\/\//i.test(value), "Foto katalog harus berupa URL HTTPS atau berkas /uploads/."),
  icon: z.enum(["clipboard-list", "credit-card", "ticket-check", "vote", "sparkles"]).default("sparkles"),
  accent: z.enum(["blue", "gold", "cyan", "purple", "green"]).default("blue"),
  badge: z.string().trim().max(80).default(""),
  sortOrder: z.number().int().min(0).max(100000).default(0),
  isActive: z.boolean().default(true)
}).strict();

app.get("/api/admin/catalog", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  await ensureDefaultCatalogEntries();
  const entries = await prisma.catalogEntry.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
  });
  res.json({ entries });
}));

app.post("/api/admin/catalog", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(catalogEntrySchema, req.body);
  try {
    const entry = await prisma.catalogEntry.create({ data: input });
    res.status(201).json({ entry });
  } catch (error) {
    if (error.code === "P2002") throw apiError(409, "Slug katalog sudah digunakan. Ubah slug lalu coba kembali.");
    throw error;
  }
}));

app.patch("/api/admin/catalog/:id", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(catalogEntrySchema.partial(), req.body);
  try {
    const entry = await prisma.catalogEntry.update({ where: { id: req.params.id }, data: input });
    res.json({ entry });
  } catch (error) {
    if (error.code === "P2025") throw apiError(404, "Kartu katalog tidak ditemukan.");
    if (error.code === "P2002") throw apiError(409, "Slug katalog sudah digunakan. Ubah slug lalu coba kembali.");
    throw error;
  }
}));

app.delete("/api/admin/catalog/:id", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  try {
    await prisma.catalogEntry.delete({ where: { id: req.params.id } });
  } catch (error) {
    if (error.code === "P2025") throw apiError(404, "Kartu katalog tidak ditemukan.");
    throw error;
  }
  res.status(204).end();
}));

app.get("/api/admin/merch/orders", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const orders = await prisma.merchOrder.findMany({
    orderBy: { createdAt: "desc" },
    take: 300,
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      product: { select: { id: true, name: true, imageUrl: true, price: true, stock: true } },
      variant: { select: { id: true, size: true, stock: true } },
      payment: { select: { id: true, status: true, amount: true } }
    }
  });
  res.json({ orders: merchOrdersForRole(req.user.role, orders) });
}));

app.patch("/api/admin/merch/orders/:id", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(z.object({ status: z.enum(["APPROVED", "REJECTED"]) }), req.body);
  const updated = await prisma.merchOrder.updateMany({
    where: { id: req.params.id, status: "PENDING" },
    data: { status: input.status }
  });
  if (updated.count !== 1) {
    const order = await prisma.merchOrder.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!order) throw apiError(404, "Pesanan PO tidak ditemukan.");
    throw apiError(409, "Pesanan sudah diproses dan tidak dapat diubah.");
  }
  const order = await prisma.merchOrder.findUnique({
    where: { id: req.params.id },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      product: { select: { id: true, name: true, imageUrl: true, price: true, stock: true } },
      variant: { select: { id: true, size: true, stock: true } }
    }
  });
  res.json({ order });
}));

const productImageSchema = z.string().trim().max(1000).optional().or(z.literal("")).refine((value) => !value || value.startsWith("/uploads/") || /^https?:\/\//i.test(value), "Foto produk tidak valid.");

app.post("/api/admin/products", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const variantSchema = z.array(z.object({ size: z.string().trim().min(1).max(24), stock: z.number().int().min(0).max(100000) })).max(30).default([]);
  const input = parse(z.object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).optional(),
    imageUrl: productImageSchema,
    price: z.number().int().min(1).max(100000000),
    stock: z.number().int().min(0).max(100000),
    variants: variantSchema
  }), req.body);
  const { variants, ...productData } = input;
  if (new Set(variants.map((variant) => variant.size.toLowerCase())).size !== variants.length) throw apiError(400, "Ukuran produk tidak boleh berulang.");
  const initialStock = variants.length ? variants.reduce((total, variant) => total + variant.stock, 0) : productData.stock;
  const product = await prisma.product.create({ data: { ...productData, stock: initialStock, ...(variants.length ? { variants: { create: variants } } : {}) }, include: { variants: true } });
  res.status(201).json({ product });
}));

app.patch("/api/admin/products/:id", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(z.object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(2000).optional(),
    imageUrl: productImageSchema,
    price: z.number().int().min(1).max(100000000).optional(),
    stock: z.number().int().min(0).max(100000).optional(),
    active: z.boolean().optional()
  }), req.body);
  const product = await prisma.product.update({ where: { id: req.params.id }, data: input })
    .catch((error) => {
      if (error.code === "P2025") throw apiError(404, "Produk tidak ditemukan.");
      throw error;
    });
  res.json({ product });
}));

app.patch("/api/admin/product-variants/:id", requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const input = parse(z.object({ stock: z.number().int().min(0).max(100000) }), req.body);
  const variant = await prisma.$transaction(async (tx) => {
    const existing = await tx.productVariant.findUnique({ where: { id: req.params.id } });
    if (!existing) throw apiError(404, "Varian tidak ditemukan.");
    const updated = await tx.productVariant.update({ where: { id: existing.id }, data: { stock: input.stock } });
    await tx.product.update({ where: { id: existing.productId }, data: { stock: { increment: input.stock - existing.stock } } });
    return updated;
  });
  res.json({ variant });
}));

app.use("/api", (req, res) => res.status(404).json({ error: "API tidak ditemukan." }));

app.use("/uploads", express.static(uploadPath, { dotfiles: "deny", index: false, maxAge: production ? "1h" : 0 }));
app.use(express.static(path.join(projectRoot, "public"), { index: false, maxAge: production ? "1h" : 0 }));
app.use((req, res) => res.status(404).json({ error: "Endpoint tidak ditemukan." }));

app.use((error, req, res, next) => {
  if (error.code === "ECONNABORTED" || req.aborted || res.destroyed) return;
  if (res.headersSent) return next(error);
  const status = error.type === "entity.too.large" ? 413 : Number.isInteger(error.status) ? error.status : 500;
  if (error.code === "LIMIT_FILE_SIZE") error.message = "Ukuran bukti pembayaran maksimal 5 MB.";
  else if (status === 413) error.message = "Ukuran permintaan maksimal 5 MB.";
  if (status >= 500) console.error("Request failed:", error);
  res.status(status).json({
    ...(error.code === "VOTING_CLOSED" ? { status: "VOTING_CLOSED", code: "VOTING_CLOSED" } : {}),
    error: status === 500 ? "Terjadi kesalahan pada server." : error.message
  });
});

const voiceNoteCleanupTimer = setInterval(() => {
  void runVoiceNoteCleanup("Scheduled");
}, 24 * 60 * 60 * 1000);
voiceNoteCleanupTimer.unref();

let manualPaymentProofCleanupRunning = false;
async function runManualPaymentProofCleanup(label) {
  if (manualPaymentProofCleanupRunning) return;
  manualPaymentProofCleanupRunning = true;
  try {
    const summary = await cleanupExpiredManualPaymentProofs({
      prisma,
      directories: {
        vote: path.join(privateUploadPath, "manual-vote-proofs"),
        ticket: path.join(privateUploadPath, "manual-ticket-proofs")
      }
    });
    console.log(
      `${label} manual payment proof cleanup: ${summary.files} files, ${summary.inlineProofs} inline proofs, approximately ${summary.bytesFreed} bytes freed (${summary.scanned} transactions scanned).`
    );
  } catch (error) {
    console.error(`${label} manual payment proof cleanup failed:`, error);
  } finally {
    manualPaymentProofCleanupRunning = false;
  }
}

const manualPaymentProofCleanupTimer = setInterval(() => {
  void runManualPaymentProofCleanup("Scheduled");
}, 24 * 60 * 60 * 1000);
manualPaymentProofCleanupTimer.unref();

async function runVoiceNoteCleanup(label) {
  const retryDelays = [2000, 5000];
  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    try {
      await cleanupExpiredVoiceNotes({ prisma, directory: judgeVoiceNoteDirectory });
      if (attempt > 0) console.log(`${label} judge voice note cleanup succeeded after ${attempt} retry attempt(s).`);
      return;
    } catch (error) {
      if (attempt === retryDelays.length) {
        console.error(`${label} judge voice note cleanup failed after ${attempt + 1} attempts:`, error);
        return;
      }
      console.warn(`${label} judge voice note cleanup attempt ${attempt + 1} failed; retrying shortly:`, error.message);
      await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
    }
  }
}

server.listen(port, () => {
  console.log(`Rekap Baris listening on port ${port}`);
  setTimeout(() => { void runVoiceNoteCleanup("Initial"); }, 1000);
  setTimeout(() => { void runManualPaymentProofCleanup("Initial"); }, 5000);
});

async function shutdown(signal) {
  console.log(`${signal} received; shutting down.`);
  clearInterval(voiceNoteCleanupTimer);
  clearInterval(manualPaymentProofCleanupTimer);
  io.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

module.exports = { io };
