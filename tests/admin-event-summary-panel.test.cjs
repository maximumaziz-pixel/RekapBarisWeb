const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { transformSync } = require("next/dist/build/swc");

const projectRoot = path.resolve(__dirname, "..");
const componentPath = path.join(projectRoot, "app/dashboard/AdminEventSummaryPanel.jsx");
const componentSource = fs.readFileSync(componentPath, "utf8");

async function loadView() {
  const rankingUtilities = await import(pathToFileURL(path.join(projectRoot, "src/utils/ranking-awards.js")).href);
  const dateUtilities = await import(pathToFileURL(path.join(projectRoot, "src/utils/eventDates.js")).href);
  const actionButtonSource = fs.readFileSync(path.join(projectRoot, "src/components/ActionButton.jsx"), "utf8");
  const eventRowCardSource = fs.readFileSync(path.join(projectRoot, "src/components/EventRowCard.jsx"), "utf8");
  const actionButtonCompiled = transformSync(actionButtonSource, {
    jsc: {
      parser: { syntax: "ecmascript", jsx: true },
      target: "es2020",
      transform: { react: { runtime: "automatic" } },
    },
    module: { type: "commonjs" },
  }).code;
  const actionButtonModule = { exports: {} };
  const requireActionButtonDependency = (name) => {
    if (name === "react/jsx-runtime" || name === "lucide-react") return require(name);
    throw new Error(`Unexpected ActionButton dependency: ${name}`);
  };
  new Function("require", "module", "exports", actionButtonCompiled)(
    requireActionButtonDependency,
    actionButtonModule,
    actionButtonModule.exports,
  );
  const eventRowCardCompiled = transformSync(eventRowCardSource, {
    jsc: {
      parser: { syntax: "ecmascript", jsx: true },
      target: "es2020",
      transform: { react: { runtime: "automatic" } },
    },
    module: { type: "commonjs" },
  }).code;
  const eventRowCardModule = { exports: {} };
  new Function("require", "module", "exports", eventRowCardCompiled)(
    (name) => {
      if (name === "react/jsx-runtime") return require(name);
      throw new Error(`Unexpected EventRowCard dependency: ${name}`);
    },
    eventRowCardModule,
    eventRowCardModule.exports,
  );
  const compiled = transformSync(componentSource, {
    jsc: {
      parser: { syntax: "ecmascript", jsx: true },
      target: "es2020",
      transform: { react: { runtime: "automatic" } },
    },
    module: { type: "commonjs" },
  }).code;
  const module = { exports: {} };
  const requireDependency = (name) => {
    if (name === "react") return React;
    if (name === "react/jsx-runtime") return require(name);
    if (name === "lucide-react") return require(name);
    if (name.endsWith("ActionButton.jsx")) return actionButtonModule.exports.default;
    if (name.endsWith("EventRowCard.jsx")) return eventRowCardModule.exports.default;
    if (name.endsWith("IconButton.jsx")) {
      return ({ icon: Icon, label }) => React.createElement(
        "button",
        { "aria-label": label, title: label },
        Icon ? React.createElement(Icon, { size: 18 }) : null,
      );
    }
    if (name.endsWith("ranking-awards.js")) return rankingUtilities;
    if (name.endsWith("eventDates.js")) return dateUtilities;
    throw new Error(`Unexpected component dependency: ${name}`);
  };
  new Function("require", "module", "exports", compiled)(requireDependency, module, module.exports);
  return module.exports;
}

test("native event summary panel renders the event picker and its empty state", async () => {
  const { EventSummaryView } = await loadView();
  const events = [{
    id: "event-1",
    name: "Kejuaraan Baris",
    category: "PBB",
    institution: "Sekolah",
    startsAt: "2026-12-15T00:00:00.000Z",
  }];
  const markup = renderToStaticMarkup(React.createElement(EventSummaryView, { events }));
  assert.match(markup, /Ringkasan Per Event/);
  assert.match(markup, /Kejuaraan Baris/);
  assert.match(markup, /event-row-card/);
  assert.match(markup, /aria-label="Lihat ringkasan Kejuaraan Baris"/);
  assert.doesNotMatch(markup, /<img/);

  const emptyMarkup = renderToStaticMarkup(React.createElement(EventSummaryView, { events: [] }));
  assert.match(emptyMarkup, /Belum ada event untuk diringkas/);
});

test("native event summary view renders loading and error states", async () => {
  const { EventSummaryView } = await loadView();
  const loadingMarkup = renderToStaticMarkup(React.createElement(EventSummaryView, {
    selectedId: "event-1",
    loading: true,
  }));
  assert.match(loadingMarkup, /Memuat ringkasan event/);

  const errorMarkup = renderToStaticMarkup(React.createElement(EventSummaryView, {
    selectedId: "event-1",
    error: "API tidak tersedia",
  }));
  assert.match(errorMarkup, /API tidak tersedia/);
  assert.doesNotMatch(errorMarkup, /Coba lagi/);
});

test("native event summary renders API metrics and keeps transaction data aggregate-only", async () => {
  const { EventSummaryView } = await loadView();
  const summary = {
    eventId: "event-1",
    data: {
      event: { id: "event-1", name: "Kejuaraan Baris", status: "APPROVED", institution: "Sekolah" },
      participants: [{
        id: "registration-1",
        teamName: "Tim A",
        participantName: "Tim A",
        institution: "Sekolah A",
        status: "APPROVED",
        totalScore: 90,
        rank: 1,
      }],
      rankings: [{
        id: "overall",
        participants: [{ registrationId: "registration-1", rank: 1, teamName: "Tim A", total: 90, complete: true }],
      }],
      sales: {
        ticket: { quantity: 3, settledTransactions: 2, revenue: 150000 },
        vote: { quantity: 4, settledTransactions: 1, revenue: 40000 },
      },
    },
  };
  const markup = renderToStaticMarkup(React.createElement(EventSummaryView, {
    selectedId: "event-1",
    summary,
  }));
  assert.match(markup, /Tim A · Sekolah A/);
  assert.match(markup, /Rp\s*150\.000/);
  assert.match(markup, /Rp\s*40\.000/);
  assert.match(markup, /Rp\s*190\.000/);
  assert.match(markup, /Peserta &amp; nilai/);
  assert.match(markup, /Klasemen keseluruhan/);
  assert.doesNotMatch(markup, /payment-1|orderId|buyer@example/);

  const staleMarkup = renderToStaticMarkup(React.createElement(EventSummaryView, {
    selectedId: "event-2",
    summary,
  }));
  assert.doesNotMatch(staleMarkup, /Kejuaraan Baris|Rp190\.000/);
});

test("event summary uses one existing Express API callback and ignores stale requests", () => {
  const clientSource = fs.readFileSync(path.join(projectRoot, "app/dashboard/AdminDashboardClient.jsx"), "utf8");
  const serverSource = fs.readFileSync(path.join(projectRoot, "backend/server.cjs"), "utf8");
  const shellSource = fs.readFileSync(path.join(projectRoot, "app/dashboard/AdminDashboardShell.jsx"), "utf8");

  assert.match(clientSource, /const loadEventSummary = useCallback\(\(eventId\) => \(\s*request\(`\/admin\/events\/\$\{encodeURIComponent\(eventId\)\}\/summary`/);
  assert.match(clientSource, /<AdminEventSummaryPanel events=\{data\.events\} onLoadSummary=\{loadEventSummary\} \/>/);
  assert.match(clientSource, /request\(`\/admin\/events\/\$\{encodeURIComponent\(eventId\)\}\/summary`/);
  assert.match(clientSource, /section === 'overview' \|\| section === 'event-summary'/);
  assert.match(clientSource, /section === 'event-summary' \? <AdminEventSummaryPanel/);
  assert.match(shellSource, /activeSection/);
  assert.match(componentSource, /let active = true/);
  assert.match(componentSource, /return \(\) => \{ active = false; \}/);
  assert.match(serverSource, /app\.get\("\/api\/admin\/events\/:id\/summary", requireAuth, requireStaff,/);
  assert.doesNotMatch(componentSource, /@prisma\/client|PrismaClient|from ['"][^'"]*prisma/);
});
