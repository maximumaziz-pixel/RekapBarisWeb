const assert = require("node:assert/strict");
const test = require("node:test");
const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const {
  getAssignedCategoryLabels,
  getJudgeScoringReadiness,
  hasTimeAssignment,
  isCriterionAssignedToCategories
} = require("../backend/scoring-assignment.cjs");
const { isRegistrationWithdrawn } = require("../backend/registration-withdrawal.cjs");

const serverSource = fs.readFileSync(path.join(__dirname, "../backend/server.cjs"), "utf8").replace(/\r\n/g, "\n");

test("dashboard readiness is true for assigned scoring item-group IDs", () => {
  const categories = [{
    id: "scoring-assignment-group:cat-pbb:gerakan",
    selectionType: "group",
    parentCategoryId: "cat-pbb",
    items: ["Langkah Tegap"],
  }];
  const assignedCategoryIds = new Set(["SCORING-ASSIGNMENT-GROUP:CAT-PBB:GERAKAN"]);
  const readiness = getJudgeScoringReadiness([{
    id: "criterion-step",
    categoryId: "cat-pbb",
    name: "Langkah Tegap",
  }], assignedCategoryIds, categories, "SMP");

  assert.equal(readiness.scoringReady, true);
  assert.equal(readiness.scoringReadinessIssue, "");
  assert.deepEqual(readiness.allowedCriteria.map((criterion) => criterion.id), ["criterion-step"]);
  assert.equal(isCriterionAssignedToCategories({
    categoryId: "cat-pbb",
    name: "Langkah Tegap",
  }, assignedCategoryIds, categories), true);
  assert.equal(isCriterionAssignedToCategories({
    categoryId: "cat-pbb",
    name: "Hormat",
  }, assignedCategoryIds, categories), false);
});

test("dashboard readiness returns a visible issue when no assigned criteria match", () => {
  const readiness = getJudgeScoringReadiness([{
    id: "criterion-step",
    categoryId: "cat-pbb",
    name: "Langkah Tegap",
  }], new Set(["SCORING-ASSIGNMENT-GROUP:CAT-PBB:GERAKAN"]), [{
    id: "scoring-assignment-group:cat-pbb:gerakan",
    selectionType: "group",
    parentCategoryId: "cat-pbb",
    items: ["Hormat"],
  }], "SMP");

  assert.equal(readiness.scoringReady, false);
  assert.equal(readiness.scoringReadinessIssue, "Kategori penilaian aktif belum cocok dengan penugasan juri.");
});

test("dashboard readiness still recognizes whole-category assignments", () => {
  const assignedCategoryIds = new Set(["CAT-PBB"]);

  assert.equal(isCriterionAssignedToCategories({
    categoryId: "cat-pbb",
    name: "Hormat",
  }, assignedCategoryIds, []), true);
});

test("assigned group labels are deduplicated and disambiguated by parent category", () => {
  const assignedCategoryIds = new Set([
    "SCORING-ASSIGNMENT-GROUP:CAT-PBB:GERAKAN-1",
    "SCORING-ASSIGNMENT-GROUP:CAT-PBB:GERAKAN-2",
    "SCORING-ASSIGNMENT-GROUP:CAT-DANTON:GERAKAN-3",
  ]);
  const categories = [
    { id: "scoring-assignment-group:cat-pbb:gerakan-1", name: "Gerakan Tambahan", parentCategoryName: "PBB" },
    { id: "scoring-assignment-group:cat-pbb:gerakan-2", name: "  gerakan   tambahan ", parentCategoryName: "PBB" },
    { id: "scoring-assignment-group:cat-danton:gerakan-3", name: "Gerakan Tambahan", parentCategoryName: "Danton" },
  ];

  assert.deepEqual(getAssignedCategoryLabels(categories, assignedCategoryIds), [
    "Gerakan Tambahan (PBB)",
    "Gerakan Tambahan (Danton)",
  ]);
});

test("dashboard time assignment recognizes normalized aliases", () => {
  assert.equal(hasTimeAssignment(["  waktu_tampil "]), true);
  assert.equal(hasTimeAssignment(["performance_time"]), true);
  assert.equal(hasTimeAssignment(["nilai"]), false);
});

test("dashboard API marks a participant ready for an assigned scoring group", async (t) => {
  const routeStart = serverSource.indexOf('app.get("/api/dashboard"');
  const routeEnd = serverSource.indexOf("\n}));", routeStart) + 5;
  assert.notEqual(routeStart, -1, "dashboard route exists");
  assert.ok(routeEnd > routeStart, "dashboard route body is readable");
  const groupId = "scoring-assignment-group:cat-pbb:gerakan";
  const criteria = [{
    id: "criterion-step",
    name: "Langkah Tegap",
    active: true,
    tierId: "tier-smp",
    categoryId: "cat-pbb",
    categoryName: "PBB",
    weight: 1,
  }];
  const categories = [{
    id: groupId,
    name: "Gerakan",
    selectionType: "group",
    parentCategoryId: "cat-pbb",
    parentCategoryName: "PBB",
    items: ["Langkah Tegap"],
  }];
  const event = {
    id: "event-1",
    name: "Kejuaraan",
    institution: "Sekolah",
    startsAt: null,
    scoringConfiguration: { tiers: [{ id: "tier-smp", name: "SMP", system: "REGULAR" }] },
    scoringFormat: null,
    criteria,
    registrations: [{
      id: "participant-1",
      status: "APPROVED",
      participantName: "Tim Satu",
      teamName: "Tim Satu",
      scoringTierId: "tier-smp",
      grandFinalTierId: null,
      scoringNumber: 1,
      scoringTime: null,
      scoringPhaseRecaps: {},
      createdAt: new Date(0),
      user: { institution: "Sekolah", image: null },
      scores: [],
    }],
  };
  const prisma = {
    judgeAssignment: {
      findMany: async (args) => {
        const selected = args.include.event.select.criteria.select;
        const projectedEvent = {
          ...event,
          criteria: event.criteria.map((criterion) => Object.fromEntries(
            Object.keys(selected).filter((key) => selected[key]).map((key) => [key, criterion[key]])
          )),
        };
        return [{ assignedCategories: [groupId], event: projectedEvent }];
      },
    },
  };
  const app = express();
  app.use((req, _res, next) => {
    req.user = { id: "judge-1", role: "DEWAN_JURI" };
    next();
  });
  const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
  const normalizeScoringTierKey = (value) => String(value || "").trim().toLocaleUpperCase("id-ID");
  const route = serverSource.slice(routeStart, routeEnd);
  new Function(
    "app",
    "requireAuth",
    "asyncRoute",
    "prisma",
    "isAdminRole",
    "isOrganizerRole",
    "getJudgeScoringReadiness",
    "getAssignedCategoryLabels",
    "hasTimeAssignment",
    "scoringCategoriesForEvent",
    "normalizeAssignedCategories",
    "normalizeScoringTierKey",
    "adminParticipantProfilePhotoUrl",
    "publicEventPosterUrl",
    "normalizeScoringTiers",
    "criterionMatchesScoringTier",
    "registrationMatchesScoringTier",
    "recapForTier",
    "isRegistrationWithdrawn",
    "eventCompetitionTiers",
    "competitionDateRange",
    route
  )(
    app,
    (_req, _res, next) => next(),
    asyncRoute,
    prisma,
    () => false,
    () => false,
    getJudgeScoringReadiness,
    getAssignedCategoryLabels,
    hasTimeAssignment,
    () => categories,
    (_categories, assigned) => assigned,
    normalizeScoringTierKey,
    () => "",
    (_eventId, posterUrl) => posterUrl || "",
    (tiers) => tiers,
    () => true,
    () => true,
    () => ({}),
    isRegistrationWithdrawn,
    () => [],
    () => ""
  );
  app.use((error, _req, res, _next) => res.status(500).json({ error: error.message }));
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/dashboard`);
  const body = await response.json();

  assert.equal(response.status, 200, body.error);
  assert.equal(body.events[0].participants[0].scoringReady, true);
  assert.equal(body.events[0].participants[0].scoringReadinessIssue, "");
  assert.deepEqual(body.events[0].assignedCategories, ["Gerakan"]);
});
