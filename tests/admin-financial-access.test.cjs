const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const jwt = require("jsonwebtoken");
const { merchOrdersForRole } = require("../backend/merch-order-response.cjs");

const serverSource = fs.readFileSync(path.join(__dirname, "../backend/server.cjs"), "utf8").replace(/\r\n/g, "\n");
const merchSectionSource = fs.readFileSync(path.join(__dirname, "../src/components/MerchandiseAdminSection.jsx"), "utf8");

function loadServerMiddleware(name, dependencies = {}) {
  const start = serverSource.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} middleware exists`);
  const end = serverSource.indexOf("\n}\n", start) + 2;
  assert.ok(end > start, `${name} middleware has a body`);
  const declaration = serverSource.slice(start, end);
  const asyncPrefix = serverSource.slice(start - 6, start) === "async " ? "async " : "";
  return new Function(...Object.keys(dependencies), `${asyncPrefix}${declaration}; return ${name};`)(...Object.values(dependencies));
}

function invokeMiddleware(middleware, req) {
  return new Promise((resolve) => {
    let passed = false;
    middleware(req, {}, (error) => {
      if (error) resolve({ status: error.status, message: error.message });
      else {
        passed = true;
        resolve({ passed });
      }
    });
  });
}

function apiError(status, message) {
  return Object.assign(new Error(message), { status });
}

function registerServerGetRoute(app, routePath, dependencies) {
  const start = serverSource.indexOf(`app.get("${routePath}"`);
  assert.notEqual(start, -1, `${routePath} GET route exists`);
  const end = serverSource.indexOf("\n}));", start) + 5;
  assert.ok(end > start, `${routePath} GET route has a body`);
  const declaration = serverSource.slice(start, end);
  new Function("app", ...Object.keys(dependencies), declaration)(app, ...Object.values(dependencies));
}

function createFinancialApi() {
  const users = new Map();
  const prisma = {
    user: { findUnique: async ({ where }) => users.get(where.id) || null },
    payment: { findMany: async () => [{
      id: "payment-1",
      amount: 100000,
      status: "SETTLED",
      type: "MERCH",
      orderId: "tx-1",
      user: { name: "Buyer", email: "buyer@example.test" },
      event: null,
      product: { name: "Shirt" },
    }] },
    merchOrder: { findMany: async () => [sampleOrder] },
  };
  const cookieName = "rb_session";
  const jwtSecret = "isolated-admin-financial-test-secret";
  const requireAuth = loadServerMiddleware("requireAuth", {
    apiError,
    cookieName,
    jwt,
    jwtSecret,
    prisma,
    isAccountActiveForSession: (user) => Boolean(user),
  });
  const requireAdmin = loadServerMiddleware("requireAdmin", { apiError });
  const requireStaff = loadServerMiddleware("requireStaff", {
    apiError,
    isStaffRole: (role) => ["ADMIN", "TEAM", "TIM_REKAP"].includes(role),
  });
  const app = express();
  app.use((req, _res, next) => {
    req.cookies = Object.fromEntries(
      (req.headers.cookie || "").split(";").filter(Boolean).map((part) => {
        const [name, ...value] = part.trim().split("=");
        return [name, value.join("=")];
      }),
    );
    next();
  });
  const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
  const routeDependencies = { requireAuth, requireAdmin, requireStaff, asyncRoute, prisma, merchOrdersForRole };
  registerServerGetRoute(app, "/api/admin/payments", routeDependencies);
  registerServerGetRoute(app, "/api/admin/merch/orders", routeDependencies);
  app.use((error, _req, res, _next) => {
    res.status(error.status || 500).json({ error: error.message });
  });
  return {
    app,
    sessionFor(role, identity = {}) {
      const id = `fixture-${role}-${users.size}`;
      users.set(id, { id, role, authVersion: 1, ...identity });
      return `${cookieName}=${jwt.sign({ sub: id, ver: 1 }, jwtSecret, { issuer: "rekapbaris.com" })}`;
    },
  };
}

const sampleOrder = {
  id: "po-1",
  quantity: 2,
  status: "PENDING",
  createdAt: "2026-12-15T00:00:00.000Z",
  user: { id: "buyer-1", name: "Buyer", email: "buyer@example.test", phone: "08123456789" },
  product: { id: "product-1", name: "Shirt", price: 50000 },
  variant: { id: "variant-1", size: "M" },
  payment: { id: "payment-1", amount: 100000, status: "SETTLED", orderId: "tx-1" },
};

test("admin payments endpoint authenticates then requires ADMIN without changing its query", () => {
  assert.match(serverSource, /app\.get\("\/api\/admin\/payments", requireAuth, requireAdmin,/);
  assert.doesNotMatch(serverSource, /app\.get\("\/api\/admin\/payments", requireAuth, requireStaff,/);
  assert.match(serverSource, /app\.get\("\/api\/admin\/payments"[\s\S]*?orderBy: \{ createdAt: "desc" \},\s*take: 100,/);
  assert.match(serverSource, /app\.get\("\/api\/admin\/payments"[\s\S]*?res\.json\(\{ payments \}\);/);
});

test("both endpoints use authentication and return 401 when the session cookie is absent", async () => {
  assert.match(serverSource, /app\.get\("\/api\/admin\/payments", requireAuth,/);
  assert.match(serverSource, /app\.get\("\/api\/admin\/merch\/orders", requireAuth,/);
  const requireAuth = loadServerMiddleware("requireAuth", {
    apiError,
    cookieName: "rb_session",
    jwt: {},
    prisma: {},
    isAccountActiveForSession: () => true,
  });
  assert.deepEqual(await invokeMiddleware(requireAuth, { cookies: {} }), {
    status: 401,
    message: "Silakan masuk terlebih dahulu.",
  });
});

test("payments endpoint denies non-ADMIN roles and allows all ADMIN identities", async () => {
  const requireAdmin = loadServerMiddleware("requireAdmin", { apiError });
  for (const role of ["TEAM", "TIM_REKAP", "PARTICIPANT", "ORGANIZER"]) {
    assert.equal((await invokeMiddleware(requireAdmin, { user: { role } })).status, 403, `${role} is denied`);
  }
  assert.deepEqual(await invokeMiddleware(requireAdmin, { user: { role: "ADMIN", username: "admin" } }), { passed: true });
  assert.deepEqual(await invokeMiddleware(requireAdmin, {
    user: { role: "ADMIN", username: "monkey_d_luffy", email: "super@example.test" },
  }), { passed: true });
});

test("financial endpoints enforce the role matrix and return the expected HTTP payloads", async (t) => {
  const { app, sessionFor } = createFinancialApi();
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const { port } = server.address();
  const request = (route, cookie) => fetch(`http://127.0.0.1:${port}${route}`, {
    headers: cookie ? { cookie } : {},
  });

  for (const route of ["/api/admin/payments", "/api/admin/merch/orders"]) {
    assert.equal((await request(route)).status, 401, `${route} rejects missing sessions`);
  }

  const nonStaffSession = sessionFor("PARTICIPANT");
  assert.equal((await request("/api/admin/payments", nonStaffSession)).status, 403);
  assert.equal((await request("/api/admin/merch/orders", nonStaffSession)).status, 403);

  for (const role of ["TEAM", "TIM_REKAP"]) {
    const cookie = sessionFor(role);
    assert.equal((await request("/api/admin/payments", cookie)).status, 403, `${role} cannot read global payments`);
    const merchResponse = await request("/api/admin/merch/orders", cookie);
    assert.equal(merchResponse.status, 200);
    const { orders } = await merchResponse.json();
    assert.equal(Object.hasOwn(orders[0], "payment"), false);
    assert.deepEqual(orders[0].user, sampleOrder.user);
    assert.equal(orders[0].quantity, sampleOrder.quantity);
  }

  for (const identity of [{ username: "admin" }, { username: "monkey_d_luffy", email: "super@example.test" }]) {
    const cookie = sessionFor("ADMIN", identity);
    const paymentsResponse = await request("/api/admin/payments", cookie);
    assert.equal(paymentsResponse.status, 200);
    assert.equal((await paymentsResponse.json()).payments[0].amount, 100000);
    const merchResponse = await request("/api/admin/merch/orders", cookie);
    assert.equal((await merchResponse.json()).orders[0].payment.status, "SETTLED");
  }
});

test("merch orders retain payment details for ADMIN", () => {
  const result = merchOrdersForRole("ADMIN", [sampleOrder]);
  assert.equal(result[0].payment.amount, 100000);
  assert.equal(result[0].payment.status, "SETTLED");
  assert.equal(result[0].payment.orderId, "tx-1");
});

for (const role of ["TEAM", "TIM_REKAP"]) {
  test(`merch orders for ${role} omit payment details and retain operational PO data`, () => {
    const result = merchOrdersForRole(role, [sampleOrder]);
    const order = result[0];
    assert.equal(Object.hasOwn(order, "payment"), false);
    assert.deepEqual(order.user, sampleOrder.user);
    assert.deepEqual(order.product, sampleOrder.product);
    assert.deepEqual(order.variant, sampleOrder.variant);
    assert.equal(order.id, sampleOrder.id);
    assert.equal(order.quantity, sampleOrder.quantity);
    assert.equal(order.status, sampleOrder.status);
    assert.equal(order.createdAt, sampleOrder.createdAt);
    assert.doesNotMatch(JSON.stringify(order), /payment-1|100000|SETTLED|tx-1/);
  });
}

test("merch order operations, aggregate summaries, and payment proof routes keep staff access", () => {
  assert.match(serverSource, /app\.get\("\/api\/admin\/merch\/orders", requireAuth, requireStaff,/);
  assert.match(serverSource, /app\.patch\("\/api\/admin\/merch\/orders\/:id", requireAuth, requireStaff,/);
  assert.match(serverSource, /app\.get\("\/api\/admin\/summary", requireAuth, requireStaff,/);
  assert.match(serverSource, /app\.get\("\/api\/admin\/events\/:id\/summary", requireAuth, requireStaff,/);
  assert.match(serverSource, /app\.get\("\/api\/registrations\/:id\/payment-proof", requireAuth,/);
  assert.match(merchSectionSource, /order\.payment\?\.status \|\| "—"/);
  assert.match(merchSectionSource, /order\.status === "PENDING"[\s\S]*onOrderStatus/);
});
