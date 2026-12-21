const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const fs = require("node:fs");
const path = require("node:path");

const serverSource = fs.readFileSync(path.join(__dirname, "../backend/server.cjs"), "utf8").replace(/\r\n/g, "\n");

function registerRoute(app, routePath, prisma, name = "users") {
  const start = serverSource.indexOf(`app.get("${routePath}"`);
  assert.notEqual(start, -1, `${routePath} exists`);
  const end = serverSource.indexOf("\n}));", start) + 5;
  assert.ok(end > start, `${routePath} body is readable`);
  const declaration = serverSource.slice(start, end);
  const pass = (_req, _res, next) => next();
  const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
  new Function("app", "requireAuth", "requireStaff", "asyncRoute", "prisma", declaration)(
    app,
    pass,
    pass,
    asyncRoute,
    prisma,
  );
}

function matchesWhere(user, where) {
  if (where.status && user.status !== where.status) return false;
  if (where.role && !where.role.in.includes(user.role)) return false;
  if (where.OR && !where.OR.some((condition) => {
    const [field, filter] = Object.entries(condition)[0];
    return String(user[field] || "").toLocaleLowerCase("en").includes(filter.contains.toLocaleLowerCase("en"));
  })) return false;
  return true;
}

function createApi(users) {
  const calls = { findMany: [], count: [], select: null };
  const prisma = {
    user: {
      findMany: async (args) => {
        calls.findMany.push(args);
        calls.select = args.select;
        return users.filter((user) => matchesWhere(user, args.where))
          .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
          .slice(args.skip, args.skip + args.take)
          .map(({ passwordHash, resetToken, identityDocumentKey, ...user }) => ({
            ...user,
            ...(identityDocumentKey ? { identityDocumentKey } : {}),
          }));
      },
      count: async (args) => {
        calls.count.push(args);
        return users.filter((user) => matchesWhere(user, args.where)).length;
      },
      groupBy: async () => [
        { role: "ADMIN", status: "ACTIVE", isVerified: true, _count: { _all: 1 } },
        { role: "TEAM", status: "ACTIVE", isVerified: true, _count: { _all: 2 } },
        { role: "TIM_REKAP", status: "PENDING", isVerified: false, _count: { _all: 3 } },
        { role: "PARTICIPANT", status: "ACTIVE", isVerified: true, _count: { _all: 4 } },
        { role: "PESERTA", status: "PENDING", isVerified: false, _count: { _all: 5 } },
        { role: "DEWAN_JURI", status: "ACTIVE", isVerified: true, _count: { _all: 6 } },
        { role: "ORGANIZER", status: "ACTIVE", isVerified: true, _count: { _all: 7 } },
        { role: "PENYELENGGARA", status: "PENDING", isVerified: false, _count: { _all: 8 } },
      ],
    },
  };
  const app = express();
  registerRoute(app, "/api/admin/users", prisma);
  registerRoute(app, "/api/admin/users/metrics", prisma, "metrics");
  app.use((error, _req, res, _next) => res.status(500).json({ error: error.message }));
  return { app, calls };
}

function fixture(index, fields = {}) {
  return {
    id: `user-${index}`,
    name: `Account ${index}`,
    username: `user${index}`,
    email: `user${index}@example.test`,
    googleId: null,
    phone: "08123456789",
    institution: "Sekolah",
    eventName: "Kejuaraan",
    role: "PARTICIPANT",
    status: "ACTIVE",
    isVerified: true,
    isApproved: true,
    approvalStatus: "APPROVED",
    rejectionReason: null,
    identityDocumentKey: null,
    passwordHash: "must-not-be-selected",
    resetToken: "must-not-be-selected",
    createdAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
    ...fields,
  };
}

async function withServer(t, api) {
  const server = api.app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  return `http://127.0.0.1:${server.address().port}`;
}

test("admin users keeps the users key and adds safe default pagination metadata", async (t) => {
  const api = createApi(Array.from({ length: 105 }, (_, index) => fixture(index, index === 104 ? { identityDocumentKey: "identity/key" } : {})));
  const baseUrl = await withServer(t, api);
  const response = await fetch(`${baseUrl}/api/admin/users`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.users.length, 100);
  assert.deepEqual(body.pagination, { page: 1, limit: 100, total: 105, totalPages: 2 });
  assert.deepEqual(api.calls.findMany[0].orderBy, { createdAt: "desc" });
  assert.equal(api.calls.findMany[0].skip, 0);
  assert.equal(api.calls.findMany[0].take, 100);
  assert.deepEqual(api.calls.count[0].where, api.calls.findMany[0].where);
  assert.equal(body.users.some((user) => "passwordHash" in user || "resetToken" in user || "identityDocumentKey" in user), false);
  assert.deepEqual(body.users[0].documents, [{
    type: "IDENTITY",
    label: "Berkas Identitas / Kartu Pelajar",
    url: "/api/admin/users/user-104/identity-document",
  }]);
  assert.equal("passwordHash" in api.calls.select, false);
  assert.equal("resetToken" in api.calls.select, false);
});

test("admin users validates page and caps limit while applying offsets", async (t) => {
  const api = createApi(Array.from({ length: 205 }, (_, index) => fixture(index)));
  const baseUrl = await withServer(t, api);
  const invalid = await (await fetch(`${baseUrl}/api/admin/users?page=0&limit=1000`)).json();
  const secondPage = await (await fetch(`${baseUrl}/api/admin/users?page=2&limit=40`)).json();
  const minimumLimit = await (await fetch(`${baseUrl}/api/admin/users?limit=0`)).json();

  assert.deepEqual(invalid.pagination, { page: 1, limit: 100, total: 205, totalPages: 3 });
  assert.equal(api.calls.findMany[1].skip, 40);
  assert.equal(api.calls.findMany[1].take, 40);
  assert.deepEqual(secondPage.pagination, { page: 2, limit: 40, total: 205, totalPages: 6 });
  assert.equal(minimumLimit.pagination.limit, 1);
});

test("admin users applies status, case-insensitive safe-field search, and role aliases", async (t) => {
  const api = createApi([
    fixture(0, { name: "Tim Beta", role: "TEAM", status: "PENDING" }),
    fixture(1, { name: "Tim Gamma", role: "TIM_REKAP", status: "PENDING", institution: "Beta School" }),
    fixture(2, { name: "Participant", role: "PARTICIPANT", status: "PENDING" }),
    fixture(3, { name: "Peserta", role: "PESERTA", status: "PENDING" }),
    fixture(4, { name: "Organizer", role: "ORGANIZER", status: "ACTIVE" }),
    fixture(5, { name: "Panitia", role: "PENYELENGGARA", status: "ACTIVE" }),
    fixture(6, { name: "Juri", role: "DEWAN_JURI", status: "ACTIVE" }),
  ]);
  const baseUrl = await withServer(t, api);
  const staff = await (await fetch(`${baseUrl}/api/admin/users?role=TIM_REKAP&status=PENDING&search=beta&limit=20`)).json();
  const participant = await (await fetch(`${baseUrl}/api/admin/users?role=PESERTA`)).json();
  const organizer = await (await fetch(`${baseUrl}/api/admin/users?role=PENYELENGGARA`)).json();
  const juror = await (await fetch(`${baseUrl}/api/admin/users?role=JURI`)).json();
  const invalidRole = await (await fetch(`${baseUrl}/api/admin/users?role=constructor`)).json();

  assert.deepEqual(staff.users.map((user) => user.role), ["TIM_REKAP", "TEAM"]);
  assert.deepEqual(api.calls.findMany[0].where.role, { in: ["TEAM", "TIM_REKAP"] });
  assert.deepEqual(api.calls.findMany[0].where.status, "PENDING");
  assert.deepEqual(api.calls.findMany[0].where.OR.map((item) => Object.keys(item)[0]), [
    "name", "email", "username", "institution", "eventName",
  ]);
  assert.deepEqual(participant.users.map((user) => user.role).sort(), ["PARTICIPANT", "PESERTA"]);
  assert.deepEqual(organizer.users.map((user) => user.role).sort(), ["ORGANIZER", "PENYELENGGARA"]);
  assert.deepEqual(juror.users.map((user) => user.role), ["DEWAN_JURI"]);
  assert.equal(invalidRole.users.length, 7);
  assert.equal("role" in api.calls.findMany.at(-1).where, false);
});

test("metrics aliases and Super Admin transaction guard remain intact", async (t) => {
  const api = createApi([]);
  const baseUrl = await withServer(t, api);
  const metrics = await (await fetch(`${baseUrl}/api/admin/users/metrics`)).json();
  assert.deepEqual(metrics.metrics.TEAM, { total: 5, pending: 3 });
  assert.deepEqual(metrics.metrics.PARTICIPANT, { total: 9, pending: 5 });
  assert.deepEqual(metrics.metrics.ORGANIZER, { total: 15, pending: 8 });
  assert.match(serverSource, /const actor = await tx\.user\.findUnique\(\{\s*where: \{ id: req\.user\.id \},\s*select: \{ id: true, isSuperAdmin: true \}/);
  assert.match(serverSource, /if \(!isSuperAdminUser\(actor\)\)/);
});
