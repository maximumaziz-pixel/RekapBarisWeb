const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const { z } = require("zod");
const { isReceiptNumberUniqueViolation, nextReceiptNumber } = require("../backend/receipt-number.cjs");
const {
  reRegistrationTransitionError,
  registrationRejection,
  registrationRosterWithRejection,
  registrationSnapshotMembers,
  registrationRevisionWhatsAppUrl
} = require("../backend/registration-review.cjs");

const serverSource = fs.readFileSync(path.join(__dirname, "../backend/server.cjs"), "utf8").replace(/\r\n/g, "\n");

function registerStatusRoute(app, dependencies) {
  const routePath = "/api/admin/registrations/:id/status";
  const start = serverSource.indexOf(`app.patch("${routePath}"`);
  assert.notEqual(start, -1, "registration status route exists");
  const end = serverSource.indexOf("\n}));", start) + 5;
  assert.ok(end > start, "registration status route body is readable");
  const declaration = serverSource.slice(start, end);
  const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
  new Function(
    "app", "requireAuth", "asyncRoute", "parse", "z", "apiError", "isStaffRole",
    "isOrganizerRole", "hasEventStaffPermission", "crypto", "notifyRegistrationStatusNonBlocking",
    "isReceiptNumberUniqueViolation", "nextReceiptNumber",
    "registrationRejection", "registrationRosterWithRejection", "registrationSnapshotMembers",
    "prisma", "console", declaration
  )(
    app,
    (req, _res, next) => { req.user = { id: "admin-1", role: "ADMIN" }; next(); },
    asyncRoute,
    (schema, value) => {
      const result = schema.safeParse(value);
      if (!result.success) throw Object.assign(new Error("Invalid input"), { status: 400 });
      return result.data;
    },
    z,
    (status, message) => Object.assign(new Error(message), { status }),
    (role) => role === "ADMIN",
    () => false,
    async () => false,
    crypto,
    () => {},
    isReceiptNumberUniqueViolation,
    nextReceiptNumber,
    registrationRejection,
    registrationRosterWithRejection,
    registrationSnapshotMembers,
    dependencies.prisma,
    dependencies.console || console
  );
}

function registerReregistrationRoute(app, dependencies) {
  const routePath = "/api/admin/registrations/:id/re-registration";
  const start = serverSource.indexOf(`app.patch("${routePath}"`);
  assert.notEqual(start, -1, "re-registration review route exists");
  const end = serverSource.indexOf("\n}));", start) + 5;
  assert.ok(end > start, "re-registration review route body is readable");
  const declaration = serverSource.slice(start, end);
  const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
  new Function(
    "app", "requireAuth", "asyncRoute", "parse", "z", "apiError", "isStaffRole",
    "isOrganizerRole", "hasEventStaffPermission", "participantRegistrationReadiness", "crypto",
    "prisma", "reRegistrationTransitionError", "registrationSnapshotMembers", "registrationRosterWithRejection",
    "registrationRevisionWhatsAppUrl",
    "registrationSnapshotFileKeys", "removeRegistrationFiles", "notifyRegistrationStatusNonBlocking",
    "console", declaration
  )(
    app,
    (req, _res, next) => { req.user = { id: "admin-1", role: "ADMIN" }; next(); },
    asyncRoute,
    (schema, value) => {
      const result = schema.safeParse(value);
      if (!result.success) throw Object.assign(new Error("Invalid input"), { status: 400 });
      return result.data;
    },
    z,
    (status, message) => Object.assign(new Error(message), { status }),
    (role) => role === "ADMIN",
    () => false,
    async () => false,
    () => ({ checkInQrReady: true, missingRequirements: [] }),
    crypto,
    dependencies.prisma,
    reRegistrationTransitionError,
    registrationSnapshotMembers,
    registrationRosterWithRejection,
    registrationRevisionWhatsAppUrl,
    () => [],
    async () => {},
    (...args) => dependencies.notifications?.push(args),
    dependencies.console || console
  );
}

test("registration verification issues the next receipt number after the highest existing number", async (t) => {
  const calls = {};
  const existing = {
    id: "registration-1",
    eventId: "event-1",
    status: "PENDING",
    registrationFee: 0,
    paymentProofKey: null,
    receiptNumber: null,
    receiptVerificationCode: null,
    payments: [],
    event: { organizerId: "organizer-1", name: "Event Uji", scoringConfiguration: null }
  };
  const prisma = {
    $transaction: async (callback) => callback({
      eventRegistration: {
        findUnique: async () => existing,
        findMany: async ({ where }) => {
          calls.receiptNumbersWhere = where;
          return [
            { receiptNumber: `${where.receiptNumber.startsWith}000001` },
            { receiptNumber: `${where.receiptNumber.startsWith}000003` }
          ];
        },
        update: async ({ data }) => ({ ...existing, ...data })
      }
    })
  };
  const app = express();
  app.use(express.json());
  registerStatusRoute(app, { prisma });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/registrations/registration-1/status`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "APPROVED" })
  });

  assert.equal(response.status, 200);
  assert.equal(calls.receiptNumbersWhere.receiptNumber.startsWith.startsWith("KWT/RB/"), true);
  const body = await response.json();
  assert.match(body.registration.receiptNumber, /\/000004$/);
});

test("registration verification retries a receipt number collision in a fresh transaction", async (t) => {
  const existing = {
    id: "registration-1",
    eventId: "event-1",
    status: "PENDING",
    registrationFee: 0,
    paymentProofKey: null,
    receiptNumber: null,
    receiptVerificationCode: null,
    payments: [],
    event: { organizerId: "organizer-1", name: "Event Uji", scoringConfiguration: null }
  };
  const receiptNumbers = [];
  const transactions = [];
  let updateCalls = 0;
  const prisma = {
    $transaction: async (callback) => {
      const tx = {
        eventRegistration: {
          findUnique: async () => existing,
          findMany: async ({ where }) => receiptNumbers
            .filter((receiptNumber) => receiptNumber.startsWith(where.receiptNumber.startsWith))
            .map((receiptNumber) => ({ receiptNumber })),
          update: async ({ data }) => {
            updateCalls += 1;
            if (updateCalls === 1) {
              receiptNumbers.push(data.receiptNumber);
              throw Object.assign(new Error("Unique constraint failed"), {
                code: "P2002",
                meta: { target: ["receiptNumber"] }
              });
            }
            return { ...existing, ...data };
          }
        }
      };
      transactions.push(tx);
      return callback(tx);
    }
  };
  const app = express();
  app.use(express.json());
  registerStatusRoute(app, { prisma });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/registrations/registration-1/status`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "APPROVED" })
  });

  assert.equal(response.status, 200);
  assert.equal(transactions.length, 2);
  assert.notEqual(transactions[0], transactions[1]);
  const body = await response.json();
  assert.match(body.registration.receiptNumber, /\/000002$/);
});

test("registration rejection requires a reason and stores it with the submitted roster", async (t) => {
  const existing = {
    id: "registration-1",
    eventId: "event-1",
    status: "PENDING",
    registrationFee: 0,
    paymentProofKey: null,
    teamLogoKey: "team.jpg",
    supportingDocumentKey: null,
    rosterMembers: [{ name: "Peserta", photoKey: "person.jpg", gender: "LAKI_LAKI", position: "PASUKAN" }],
    reRegistrationRequest: null,
    receiptNumber: null,
    receiptVerificationCode: null,
    payments: [],
    event: { organizerId: "organizer-1", name: "Event Uji", scoringConfiguration: null }
  };
  let savedReview;
  const prisma = {
    $transaction: async (callback) => callback({
      eventRegistration: {
        findUnique: async () => existing,
        update: async ({ data }) => ({ ...existing, ...data })
      },
      registrationReRegistration: {
        upsert: async ({ create }) => { savedReview = create; }
      }
    })
  };
  const app = express();
  app.use(express.json());
  registerStatusRoute(app, { prisma });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/registrations/registration-1/status`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "REJECTED", reason: "Foto pasukan belum terlihat jelas." })
  });

  assert.equal(response.status, 200);
  assert.equal(savedReview.status, "REJECTED");
  assert.deepEqual(registrationRejection(savedReview.roster), {
    type: "REGISTRATION",
    reason: "Foto pasukan belum terlihat jelas."
  });
  assert.equal(registrationSnapshotMembers(savedReview.roster)[0].name, "Peserta");
});

test("registration rejection cannot be submitted without a reason", async (t) => {
  const app = express();
  app.use(express.json());
  registerStatusRoute(app, { prisma: {} });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/registrations/registration-1/status`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "REJECTED" })
  });

  assert.equal(response.status, 400);
});

test("re-registration rejection saves its reason and keeps roster data", async (t) => {
  const existing = {
    id: "registration-1",
    eventId: "event-1",
    status: "APPROVED",
    reregisteredAt: null,
    reRegistrationQrToken: null,
    event: { organizerId: "organizer-1" },
    rosterMembers: [],
    reRegistrationRequest: {
      id: "request-1",
      status: "PENDING",
      roster: [{ name: "Peserta", photoKey: "person.jpg" }],
      teamLogoKey: "team.jpg",
      supportingDocumentKey: null
    }
  };
  let savedRequest;
  const notifications = [];
  const prisma = {
    eventRegistration: { findUnique: async () => existing },
    $transaction: async (callback) => callback({
      eventRegistration: { update: async () => {} },
      registrationReRegistration: {
        update: async ({ data }) => { savedRequest = data; }
      }
    })
  };
  const app = express();
  app.use(express.json());
  registerReregistrationRoute(app, { prisma, notifications });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/registrations/registration-1/re-registration`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "REJECTED", reason: "Foto personil belum sesuai ketentuan." })
  });

  assert.equal(response.status, 200);
  assert.equal(savedRequest.status, "REJECTED");
  assert.deepEqual(registrationRejection(savedRequest.roster), {
    type: "REREGISTRATION",
    reason: "Foto personil belum sesuai ketentuan."
  });
  assert.equal(registrationSnapshotMembers(savedRequest.roster)[0].name, "Peserta");
  assert.deepEqual(notifications[0][2], {
    reRegistration: true,
    reason: "Foto personil belum sesuai ketentuan."
  });
});

test("approved re-registration can be revoked without changing saved team data", async (t) => {
  const existing = {
    id: "registration-1",
    eventId: "event-1",
    status: "APPROVED",
    reregisteredAt: new Date("2025-01-01T00:00:00.000Z"),
    reRegistrationQrToken: "existing-token",
    teamName: "Garuda",
    participantName: "Penanggung Jawab",
    contactWhatsApp: "081234567890",
    event: { name: "Kejuaraan", organizerId: "organizer-1" },
    rosterMembers: [{
      id: "current-member-id",
      name: "Personil",
      nisn: "123",
      gender: "LAKI_LAKI",
      position: "PASUKAN",
      photoKey: "person.jpg"
    }],
    reRegistrationRequest: {
      id: "request-1",
      status: "APPROVED",
      roster: [{ id: "old-member-id", name: "Personil", nisn: "123", gender: "LAKI_LAKI", position: "PASUKAN", photoKey: "person.jpg" }],
      teamLogoKey: "team.jpg",
      supportingDocumentKey: "document.pdf"
    }
  };
  const registrationUpdates = [];
  let savedRequest;
  const prisma = {
    eventRegistration: { findUnique: async () => existing },
    $transaction: async (callback) => callback({
      eventRegistration: {
        update: async ({ data }) => { registrationUpdates.push(data); }
      },
      registrationReRegistration: {
        update: async ({ data }) => { savedRequest = data; }
      }
    })
  };
  const notifications = [];
  const app = express();
  app.use(express.json());
  registerReregistrationRoute(app, { prisma, notifications });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/registrations/registration-1/re-registration`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "REJECTED", reason: "Dokumen pendukung belum lengkap." })
  });

  assert.equal(response.status, 200);
  assert.deepEqual(registrationUpdates, [{ reregisteredAt: null }]);
  assert.equal(savedRequest.status, "REJECTED");
  assert.equal(savedRequest.roster.rejectionReason, "Dokumen pendukung belum lengkap.");
  assert.deepEqual(registrationSnapshotMembers(savedRequest.roster), existing.rosterMembers);
  const body = await response.json();
  assert.match(body.whatsappUrl, /^https:\/\/wa\.me\/6281234567890\?text=/);
  assert.deepEqual(notifications[0][2], {
    reRegistration: true,
    reason: "Dokumen pendukung belum lengkap."
  });
});

test("registration verification logs unexpected transaction errors before returning a server error", async (t) => {
  const failure = new Error("unexpected database failure");
  const logged = [];
  const app = express();
  app.use(express.json());
  registerStatusRoute(app, {
    prisma: { $transaction: async () => { throw failure; } },
    console: { error: (...args) => logged.push(args) }
  });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  t.after(() => server.close());

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/registrations/registration-1/status`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "APPROVED" })
  });

  assert.equal(response.status, 500);
  assert.deepEqual(logged, [["[admin registration status]", failure]]);
});
