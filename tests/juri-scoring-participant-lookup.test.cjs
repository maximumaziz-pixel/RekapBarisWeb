const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { isRegistrationWithdrawn } = require("../backend/registration-withdrawal.cjs");

const serverPath = path.join(__dirname, "../backend/server.cjs");
const serverSource = fs.readFileSync(serverPath, "utf8").replace(/\r\n/g, "\n");

function extractFunction(name, nextMarker) {
  const asyncStart = serverSource.indexOf(`async function ${name}(`);
  const start = asyncStart >= 0 ? asyncStart : serverSource.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} exists`);
  const end = serverSource.indexOf(nextMarker, start);
  assert.ok(end > start, `${name} source ends before its next declaration`);
  return serverSource.slice(start, end).trim();
}

function createScoringEventReader(event) {
  const queryCalls = [];
  const prisma = {
    event: {
      findUnique: async (args) => {
        queryCalls.push(args);
        const registrationSelect = args.include.registrations.select;
        const registrations = event.registrations
          .filter((registration) => registration.status === args.include.registrations.where.status)
          .map((registration) => Object.fromEntries(
            Object.keys(registrationSelect)
              .filter((key) => registrationSelect[key])
              .map((key) => [key, registration[key]])
          ));
        return { ...event, registrations };
      }
    }
  };
  const helpers = new Function(
    `${extractFunction("normalizeScoringTierKey", "\nfunction criterionMatchesScoringTier(")}
     ${extractFunction("criterionMatchesScoringTier", "\nfunction registrationMatchesScoringTier(")}
     ${extractFunction("registrationMatchesScoringTier", "\nfunction scoringCategoryGroup(")}
     return { normalizeScoringTierKey, criterionMatchesScoringTier, registrationMatchesScoringTier };`
  )();
  const readSource = extractFunction("getScoringEvent", '\n\napp.get("/api/results"');
  const readScoringEvent = new Function(
    "prisma",
    "apiError",
    "normalizeScoringTiers",
    "recapForTier",
    "normalizeScoringTierKey",
    "criterionMatchesScoringTier",
    "registrationMatchesScoringTier",
    "isRegistrationWithdrawn",
    `${readSource}; return getScoringEvent;`
  )(
    prisma,
    (status, message) => Object.assign(new Error(message), { status }),
    (tiers) => tiers,
    () => ({}),
    helpers.normalizeScoringTierKey,
    helpers.criterionMatchesScoringTier,
    helpers.registrationMatchesScoringTier,
    isRegistrationWithdrawn
  );
  return { readScoringEvent, queryCalls };
}

test("judge scoring lookup keeps approved status and matches tier names used by dashboard registrations", async () => {
  const event = {
    id: "event-lkbb",
    status: "APPROVED",
    scoringConfiguration: {
      tiers: [{
        id: "tier-1",
        name: "SMP/MTs",
        system: "REGULAR",
        configuration: {}
      }]
    },
    scoringFormat: null,
    scoringFormatId: null,
    criteria: [{
      id: "criterion-1",
      tierId: "SMP/MTs",
      active: true,
      categoryId: "pbb"
    }],
    registrations: [{
      id: "registration-1",
      status: "APPROVED",
      scoringTierId: "SMP/MTs",
      grandFinalTierId: null
    }],
    judgeAssignments: [{
      judgeId: "judge-1",
      assignedCategories: ["PBB"],
      judge: { name: "Juri Satu", username: "juri-satu" }
    }],
    scores: []
  };
  const { readScoringEvent, queryCalls } = createScoringEventReader(event);
  const scoreEvent = await readScoringEvent("event-lkbb", "tier-1", {
    judgeId: "judge-1",
    registrationId: "registration-1"
  });
  const participant = scoreEvent.allRegistrations.find((registration) => (
    registration.id === "registration-1" && registration.status === "APPROVED"
  ));

  assert.equal(queryCalls[0].include.registrations.where.status, "APPROVED");
  assert.equal(queryCalls[0].include.registrations.select.status, true);
  assert.equal(participant?.id, "registration-1");
  assert.equal(scoreEvent.activeTier.id, "tier-1");
  assert.deepEqual(scoreEvent.registrations.map(({ id }) => id), ["registration-1"]);
  assert.deepEqual(scoreEvent.criteria.map(({ id }) => id), ["criterion-1"]);
  assert.equal(scoreEvent.judgeAssignments.find(({ judgeId }) => judgeId === "judge-1")?.judgeId, "judge-1");
});

test("judge form keeps backend error messages and status instead of replacing all failures", () => {
  const scoreEntry = fs.readFileSync(
    path.join(__dirname, "../app/juri/scoring/[eventId]/[participantId]/ScoreEntry.jsx"),
    "utf8"
  );
  const scoreApi = fs.readFileSync(path.join(__dirname, "../app/api/juri/score/route.ts"), "utf8");

  assert.match(scoreEntry, /result\.error \|\| 'Data dan konfigurasi penilaian gagal dimuat\.'/);
  assert.match(scoreEntry, /setError\(requestError instanceof Error \? requestError\.message/);
  assert.match(scoreApi, /return new NextResponse\(body, \{ status: upstream\.status, headers \}\)/);
});
