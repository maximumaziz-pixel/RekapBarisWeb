const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const { z } = require("zod");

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
    dependencies.prisma,
    dependencies.console || console
  );
}

test("registration verification selects the timestamp used to issue a receipt number", async (t) => {
  const createdAt = new Date("2026-12-20T10:00:00.000Z");
  const calls = {};
  const existing = {
    id: "registration-1",
    eventId: "event-1",
    status: "PENDING",
    registrationFee: 0,
    createdAt,
    paymentProofKey: null,
    receiptNumber: null,
    receiptVerificationCode: null,
    payments: [],
    event: { organizerId: "organizer-1", name: "Event Uji", scoringConfiguration: null }
  };
  const prisma = {
    $transaction: async (callback) => callback({
      eventRegistration: {
        findUnique: async ({ select }) => {
          calls.select = select;
          return Object.fromEntries(Object.entries(existing).filter(([key]) => select[key]));
        },
        count: async ({ where }) => {
          calls.countWhere = where;
          return 4;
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
  assert.equal(calls.select.createdAt, true);
  assert.deepEqual(calls.countWhere.OR, [
    { createdAt: { lt: createdAt } },
    { createdAt, id: { lte: "registration-1" } }
  ]);
  const body = await response.json();
  assert.match(body.registration.receiptNumber, /\/000004$/);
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
