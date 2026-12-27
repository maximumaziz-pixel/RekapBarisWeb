const assert = require("node:assert/strict");
const test = require("node:test");
const { buildScoringResultsPayload } = require("../backend/scoring-results.cjs");

test("admin results payload omits duplicated score details and stays below 100 KB", () => {
  const participants = Array.from({ length: 35 }, (_, index) => ({
    registrationId: `participant-${index}`,
    participantName: `Peserta ${index}`,
    teamName: `Tim ${index}`,
    institution: "Sekolah",
    number: index + 1,
    hasTeamLogo: false,
    performanceTime: "08:00",
    penaltyTotal: 0,
    total: 100,
    rank: index + 1,
    rankingTotal: 100,
    comparisonValue: 480,
    categoryTotals: [{ id: "pbb", name: "PBB", rankingGroup: "pbb", total: 100, complete: true }],
    scores: Array.from({ length: 30 }, (_, criterionIndex) => ({
      criterionId: `criterion-${criterionIndex}`,
      name: `Item ${criterionIndex}`,
      judgeScores: Array.from({ length: 10 }, (_, judgeIndex) => ({
        judgeId: `judge-${judgeIndex}`,
        value: 10,
        zeroReason: null
      }))
    }))
  }));
  const rankings = Array.from({ length: 8 }, (_, rankingIndex) => ({
    id: `formula:${rankingIndex}`,
    name: `Ranking ${rankingIndex}`,
    formulaType: `Formula ${rankingIndex}`,
    categoryIds: ["pbb"],
    comparisonLabel: "Waktu tampil",
    comparisonTypes: ["time"],
    participants: participants.map((participant, index) => ({
      ...participant,
      rank: index + 1,
      rankingTotal: 100
    }))
  }));
  const payload = buildScoringResultsPayload({
    event: { id: "event-1", name: "Event" },
    tiers: [{ id: "tier-1", name: "SMP", configuration: { large: "unused" } }],
    activeTier: { id: "tier-1", name: "SMP", system: "REGULAR" },
    configuration: {
      categories: [{ id: "pbb", name: "PBB", rankingGroup: "pbb", items: Array(500).fill("unused") }],
      judges: [{ id: "judge-1", label: "Juri", categoryIds: ["pbb"], profile: { large: "unused" } }],
      settings: { rankingAwards: { categories: [{ name: "Juara", placements: [] }], manualResults: [] } }
    },
    summary: { participants, rankings },
    participantPresentation: (participant) => participant
  });
  const serialized = JSON.stringify(payload);

  assert.ok(Buffer.byteLength(serialized) < 100 * 1024);
  assert.equal(payload.participants[0].scores, undefined);
  assert.equal(payload.participants[0].rank, 1);
  assert.equal(payload.participants[0].rankingTotal, 100);
  assert.equal(payload.rankings[0].participants[0].teamName, undefined);
  assert.equal(payload.rankings[0].participants[0].registrationId, "participant-0");
});
