const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  isValidPerformanceTime,
  parsePerformanceTime,
  scoringHistoryForParticipant,
  scoringSummary
} = require("../backend/scoring.cjs");
const { canAdminEditJudgeScores } = require("../backend/scoring-admin-edit.cjs");
const { normalizeScoringTiers } = require("../backend/scoring-phases.cjs");
const {
  canManageParticipantRanking,
  updateTierRankingPublication
} = require("../backend/scoring-ranking-publication.cjs");

function eventFixture() {
  return {
    criteria: [
      { id: "pbb", name: "PBB", categoryId: "pbb-category", categoryName: "PBB", weight: 2, minScore: 0, maxScore: 100, active: true },
      { id: "costume", name: "Kostum", categoryId: "costume-category", categoryName: "Kostum", weight: 1, minScore: 0, maxScore: 100, active: true },
      { id: "inactive", name: "Tidak dipakai", weight: 10, minScore: 0, maxScore: 100, active: false }
    ],
    scoringConfiguration: {
      categories: [
        { id: "pbb-category", name: "PBB", rankingGroup: "pbb" },
        { id: "costume-category", name: "Kostum", rankingGroup: "kostum" }
      ],
      judges: [
        { label: "Juri 1", categoryIds: ["pbb-category", "costume-category"] },
        { label: "Juri 2", categoryIds: ["pbb-category", "costume-category"] }
      ],
      settings: { klasemenAkhir: true, kejuaraanApproved: true }
    },
    registrations: [
      { id: "r1", participantName: "Tim A", teamName: "A" },
      { id: "r2", participantName: "Tim B", teamName: "B" },
      { id: "r3", participantName: "Tim C", teamName: "C" }
    ],
    scores: [
      { registrationId: "r1", criterionId: "pbb", judgeLabel: "Juri 1", value: 80 },
      { registrationId: "r1", criterionId: "pbb", judgeLabel: "Juri 2", value: 100 },
      { registrationId: "r1", criterionId: "costume", judgeLabel: "Juri 1", value: 70 },
      { registrationId: "r1", criterionId: "costume", judgeLabel: "Juri 2", value: 80 },
      { registrationId: "r2", criterionId: "pbb", judgeLabel: "Juri 1", value: 90 },
      { registrationId: "r2", criterionId: "costume", judgeLabel: "Juri 2", value: 50 },
      { registrationId: "r3", criterionId: "pbb", judgeLabel: "Juri tidak dikenal", value: 100 }
    ]
  };
}

test("weighted ranking sums configured judge labels and ignores unknown labels", () => {
  const results = scoringSummary(eventFixture()).participants;
  assert.equal(results[0].registrationId, "r1");
  assert.equal(results[0].scores[0].average, 90);
  assert.equal(results[0].scores[0].total, 180);
  assert.equal(results[0].scores[0].maxScore, 100);
  assert.equal(results[0].total, 510);
  assert.equal(results[2].scores[0].average, null);
  assert.equal(results[2].rank, null);
});

test("judge form matches normalized tier names and only assigned item groups", async () => {
  const { buildJudgeScoringForm } = await import("../app/api/juri/scoring-config.js");
  const event = {
    scoringConfiguration: {
      tiers: [{
        id: "tier-smp",
        name: "SMP",
        configuration: {
          categories: [{
            id: "cat-pbb",
            name: "PBB",
            items: ["Langkah Tegap", "Hormat"],
            itemGroups: [
              { id: "gerakan-dasar", name: "Gerakan Dasar", items: ["Langkah Tegap"] },
              { id: "penghormatan", name: "Penghormatan", items: ["Hormat"] },
            ],
          }],
          settings: {},
        },
      }],
    },
    judgeAssignments: [{
      judgeId: "judge-1",
      assignedCategories: ["scoring-assignment-group:CAT-PBB:GERAKAN-DASAR"],
    }],
    criteria: [
      { id: "smp-step", tierId: " smp ", categoryId: "CAT-PBB", categoryName: "PBB", name: "Langkah Tegap", active: true, minScore: 12, maxScore: 100, weight: 1 },
      { id: "smp-salute", tierId: "SMP", categoryId: "cat-pbb", categoryName: "PBB", name: "Hormat", active: true, minScore: 12, maxScore: 100, weight: 1 },
      { id: "sma-step", tierId: "SMA", categoryId: "cat-pbb", categoryName: "PBB", name: "Langkah Tegap", active: true, minScore: 12, maxScore: 100, weight: 1 },
    ],
  };
  const registration = { scoringTierId: " TIER-SMP " };
  const form = buildJudgeScoringForm(event, registration, { id: "judge-1", name: "Juri", username: "juri" });

  assert.ok(!form.error, form.error);
  assert.equal(form.tierName, "SMP");
  assert.deepEqual(form.fields.map((field) => field.id), ["smp-step"]);
});

test("equal totals share a rank and the next distinct total gets the next rank", () => {
  const event = eventFixture();
  event.scores = [
    { registrationId: "r1", criterionId: "pbb", judgeLabel: "Juri 1", value: 90 },
    { registrationId: "r1", criterionId: "costume", judgeLabel: "Juri 1", value: 50 },
    { registrationId: "r2", criterionId: "pbb", judgeLabel: "Juri 1", value: 90 },
    { registrationId: "r2", criterionId: "costume", judgeLabel: "Juri 1", value: 50 },
    { registrationId: "r3", criterionId: "pbb", judgeLabel: "Juri 1", value: 70 },
    { registrationId: "r3", criterionId: "costume", judgeLabel: "Juri 1", value: 40 }
  ];
  event.scoringConfiguration.judges = [{ label: "Juri 1", categoryIds: ["pbb-category", "costume-category"] }];
  const results = scoringSummary(event);
  assert.deepEqual(results.participants.map((item) => item.rank), [1, 1, 2]);
});

test("configured category tie-breaker separates equal totals", () => {
  const event = eventFixture();
  event.scoringConfiguration.settings.tieBreakers = {
    overall: { type: "category", categoryId: "pbb-category" }
  };
  event.scores = [
    { registrationId: "r1", criterionId: "pbb", judgeLabel: "Juri 1", value: 80 },
    { registrationId: "r1", criterionId: "costume", judgeLabel: "Juri 1", value: 50 },
    { registrationId: "r2", criterionId: "pbb", judgeLabel: "Juri 1", value: 90 },
    { registrationId: "r2", criterionId: "costume", judgeLabel: "Juri 1", value: 30 }
  ];
  event.scoringConfiguration.judges = [{ label: "Juri 1", categoryIds: ["pbb-category", "costume-category"] }];

  const results = scoringSummary(event).participants;
  assert.deepEqual(results.map((item) => item.registrationId), ["r2", "r1", "r3"]);
  assert.deepEqual(results.slice(0, 2).map((item) => item.rank), [1, 2]);
  assert.equal(results[0].comparisonValue, 180);
});

test("ordered tie-breakers apply the next configured comparison when the first is still equal", () => {
  const event = eventFixture();
  event.scoringConfiguration.settings.maxPerformanceTime = "05:00";
  event.scoringConfiguration.settings.tieBreakers = {
    overall: [
      { type: "category", categoryId: "pbb-category" },
      { type: "time" }
    ]
  };
  event.registrations[0].scoringTime = "04:10";
  event.registrations[1].scoringTime = "04:50";
  event.scores = [
    { registrationId: "r1", criterionId: "pbb", judgeLabel: "Juri 1", value: 80 },
    { registrationId: "r1", criterionId: "costume", judgeLabel: "Juri 1", value: 70 },
    { registrationId: "r2", criterionId: "pbb", judgeLabel: "Juri 1", value: 80 },
    { registrationId: "r2", criterionId: "costume", judgeLabel: "Juri 1", value: 70 }
  ];
  event.scoringConfiguration.judges = [{ label: "Juri 1", categoryIds: ["pbb-category", "costume-category"] }];

  const results = scoringSummary(event).participants;
  assert.deepEqual(results.slice(0, 2).map((item) => item.registrationId), ["r2", "r1"]);
  assert.deepEqual(results.slice(0, 2).map((item) => item.comparisonValue), [[160, 290], [160, 250]]);
  assert.deepEqual(results.slice(0, 2).map((item) => item.rank), [1, 2]);
});

test("over-limit performance time remains valid and loses the time tie-break without being truncated", () => {
  const event = eventFixture();
  event.scoringConfiguration.settings.maxPerformanceTime = "09:00";
  event.scoringConfiguration.settings.tieBreakers = { overall: { type: "time" } };
  event.registrations.forEach((registration) => { registration.scoringTime = "04:00"; });
  event.registrations[0].scoringTime = "08:50";
  event.registrations[1].scoringTime = "09:00";
  event.registrations[2].scoringTime = "09:05";
  event.scores = [
    ...["r1", "r2", "r3"].flatMap((registrationId) => [
      { registrationId, criterionId: "pbb", judgeLabel: "Juri 1", value: 80 },
      { registrationId, criterionId: "costume", judgeLabel: "Juri 1", value: 50 }
    ])
  ];
  event.scoringConfiguration.judges = [{ label: "Juri 1", categoryIds: ["pbb-category", "costume-category"] }];

  const results = scoringSummary(event).participants;
  assert.equal(isValidPerformanceTime("09:05"), true);
  assert.equal(parsePerformanceTime("09:05"), 545);
  assert.equal(isValidPerformanceTime("09:60"), false);
  assert.deepEqual(results.slice(0, 3).map((item) => item.registrationId), ["r2", "r1", "r3"]);
  assert.deepEqual(results.slice(0, 3).map((item) => item.rank), [1, 2, 3]);
  assert.equal(results[2].performanceTime, "09:05");
  assert.equal(results[2].comparisonValue, null);
});

test("combined Danton standings use the configured category comparison chain", () => {
  const event = eventFixture();
  event.criteria.push(
    { id: "danton-pbb", name: "Danton PBB", categoryId: "danton-pbb", categoryName: "Danton PBB", weight: 1, minScore: 0, maxScore: 100, active: true },
    { id: "danton-varfor", name: "Danton VARFOR", categoryId: "danton-varfor", categoryName: "Danton VARFOR", weight: 1, minScore: 0, maxScore: 100, active: true }
  );
  event.scoringConfiguration.categories.push(
    { id: "danton-pbb", name: "Danton PBB", rankingGroup: "pbb" },
    { id: "danton-varfor", name: "Danton Variasi dan Formasi", rankingGroup: "varfor" }
  );
  event.scoringConfiguration.judges = [{ label: "Juri 1", categoryIds: ["pbb-category", "costume-category", "danton-pbb", "danton-varfor"] }];
  event.scoringConfiguration.settings.tieBreakers = {
    categories: { danton: { type: "category", categoryId: "danton" } }
  };
  event.scores = [
    { registrationId: "r1", criterionId: "danton-pbb", judgeLabel: "Juri 1", value: 90 },
    { registrationId: "r1", criterionId: "danton-varfor", judgeLabel: "Juri 1", value: 10 },
    { registrationId: "r2", criterionId: "danton-pbb", judgeLabel: "Juri 1", value: 80 },
    { registrationId: "r2", criterionId: "danton-varfor", judgeLabel: "Juri 1", value: 20 }
  ];

  const danton = scoringSummary(event).rankings.find((item) => item.id === "danton");
  assert.deepEqual(danton.participants.slice(0, 2).map((item) => item.registrationId), ["r1", "r2"]);
  assert.deepEqual(danton.participants.slice(0, 2).map((item) => item.rank), [1, 1]);
  assert.equal(danton.comparisonLabel, "Total Danton");
  assert.equal(danton.participants[0].rankingTotal, 100);
  assert.equal(danton.participants[0].comparisonValue, 100);
  assert.equal(scoringSummary(event).rankings.find((item) => item.id === "pbb").participants
    .find((item) => item.registrationId === "r1").rankingTotal, null);
});

test("no active criteria leaves every participant unranked", () => {
  const event = eventFixture();
  event.criteria.forEach((criterion) => { criterion.active = false; });
  assert.ok(scoringSummary(event).participants.every((item) => !item.complete && item.rank === null));
});

test("configured penalties are deducted from completed totals", () => {
  const event = eventFixture();
  event.scoringConfiguration.penalties = [{ id: "line", name: "Injak garis", value: 25 }];
  event.registrations[0].scoringPenalties = { line: 2 };
  const results = scoringSummary(event).participants;
  const firstParticipant = results.find((item) => item.registrationId === "r1");
  assert.equal(firstParticipant.penaltyTotal, 50);
  assert.equal(firstParticipant.total, 460);
});

test("configured final-score formula includes selected categories and can omit penalties", () => {
  const event = eventFixture();
  event.scoringConfiguration.settings.scoreFormula = {
    categoryIds: ["pbb-category"],
    subtractPenalties: false
  };
  event.scoringConfiguration.penalties = [{ id: "line", name: "Injak garis", value: 25 }];
  event.registrations[0].scoringPenalties = { line: 2 };

  const firstParticipant = scoringSummary(event).participants.find((item) => item.registrationId === "r1");
  assert.equal(firstParticipant.penaltyTotal, 50);
  assert.equal(firstParticipant.total, 360);
});

test("configured final-score terms add categories and subtract the configured penalty total", () => {
  const event = eventFixture();
  event.scoringConfiguration.settings.scoreFormula = {
    categoryIds: ["pbb-category"],
    subtractPenalties: true,
    formulas: [{
      type: "Nilai Akhir",
      terms: [
        { kind: "category", value: "pbb-category", operator: "+" },
        { kind: "penalty", value: "total", operator: "-" }
      ]
    }]
  };
  event.scoringConfiguration.penalties = [{ id: "line", name: "Injak garis", value: 25 }];
  event.registrations[0].scoringPenalties = { line: 2 };

  const firstParticipant = scoringSummary(event).participants.find((item) => item.registrationId === "r1");
  assert.equal(firstParticipant.penaltyTotal, 50);
  assert.equal(firstParticipant.total, 310);
});

test("final-score category terms always add and penalty terms always subtract", () => {
  const event = eventFixture();
  event.scoringConfiguration.settings.scoreFormula = {
    categoryIds: ["pbb-category"],
    subtractPenalties: false,
    formulas: [{
      type: "Nilai Akhir",
      terms: [
        { kind: "category", value: "pbb-category", operator: "-" },
        { kind: "penalty", value: "total", operator: "+" }
      ]
    }]
  };
  event.scoringConfiguration.penalties = [{ id: "line", name: "Injak garis", value: 25 }];
  event.registrations[0].scoringPenalties = { line: 2 };

  const firstParticipant = scoringSummary(event).participants.find((item) => item.registrationId === "r1");
  assert.equal(firstParticipant.total, 310);
});

test("category leaderboards are ranked independently from the overall standings", () => {
  const result = scoringSummary(eventFixture());
  const pbb = result.rankings.find((ranking) => ranking.id === "pbb");
  const kostum = result.rankings.find((ranking) => ranking.id === "kostum");
  const overall = result.rankings.find((ranking) => ranking.id === "overall");
  assert.equal(pbb.participants[0].registrationId, "r1");
  assert.equal(pbb.participants[0].rankingTotal, 360);
  assert.equal(kostum.participants[0].rankingTotal, 150);
  assert.equal(overall.enabled, true);
  assert.equal(overall.participants[0].rankingTotal, 510);
});

test("master order stays unchanged while Danton ranking combines Danton PBB and VARFOR", () => {
  const event = eventFixture();
  event.registrations = [event.registrations[2], event.registrations[0], event.registrations[1]];
  event.criteria.push(
    { id: "danton-pbb", name: "Danton PBB", categoryId: "danton-pbb-category", categoryName: "Danton PBB", weight: 1, minScore: 0, maxScore: 100, active: true },
    { id: "danton-varfor", name: "Danton VARFOR", categoryId: "danton-varfor-category", categoryName: "Danton VARFOR", weight: 1, minScore: 0, maxScore: 100, active: true }
  );
  event.scoringConfiguration.categories.push(
    { id: "danton-pbb-category", name: "Danton PBB", rankingGroup: "pbb" },
    { id: "danton-varfor-category", name: "Danton Variasi dan Formasi", rankingGroup: "varfor" }
  );
  event.scoringConfiguration.judges = [{
    label: "Juri 1",
    categoryIds: ["pbb-category", "costume-category", "danton-pbb-category", "danton-varfor-category"]
  }];
  event.scores.push(
    { registrationId: "r1", criterionId: "danton-pbb", judgeLabel: "Juri 1", value: 35 },
    { registrationId: "r1", criterionId: "danton-varfor", judgeLabel: "Juri 1", value: 45 }
  );

  const result = scoringSummary(event);
  const danton = result.rankings.find((ranking) => ranking.id === "danton");
  assert.deepEqual(result.masterParticipants.map((participant) => participant.registrationId), ["r3", "r1", "r2"]);
  assert.equal(danton.participants.find((participant) => participant.registrationId === "r1").rankingTotal, 80);
  assert.equal(result.rankings.find((ranking) => ranking.id === "pbb").participants
    .find((participant) => participant.registrationId === "r1").rankingTotal, 160);
  assert.equal(result.rankings.find((ranking) => ranking.id === "varfor").participants
    .find((participant) => participant.registrationId === "r1").rankingTotal, null);
});

test("overall standings remain available without the publication approval flag", () => {
  const event = eventFixture();
  event.scoringConfiguration.settings.kejuaraanApproved = false;
  const rankings = scoringSummary(event).rankings;
  assert.ok(rankings.some((ranking) => ranking.id === "pbb"));
  assert.ok(rankings.some((ranking) => ranking.id === "overall"));
  assert.ok(rankings.some((ranking) => ranking.id === "category:pbb-category"));
  assert.ok(rankings.some((ranking) => ranking.id === "category:costume-category"));
  assert.equal(rankings.find((ranking) => ranking.id === "overall").enabled, true);
});

test("configured Nilai Akhir is included first in formula rankings with its configured label", () => {
  const event = eventFixture();
  event.scoringConfiguration.settings.scoreFormula = {
    formulas: [
      {
        type: "PBB Terbaik",
        terms: [{ kind: "category", value: "pbb-category", operator: "+" }]
      },
      {
        type: "Nilai Akhir",
        terms: [
          { kind: "category", value: "pbb-category", operator: "+" },
          { kind: "category", value: "costume-category", operator: "+" }
        ]
      }
    ]
  };

  const formulaRankings = scoringSummary(event).rankings.filter((ranking) => ranking.formulaType);
  assert.deepEqual(formulaRankings.map((ranking) => ranking.name), ["Nilai Akhir", "PBB Terbaik"]);
  assert.equal(formulaRankings[0].id, "overall");
  assert.equal(formulaRankings[0].formulaType, "Nilai Akhir");
  assert.equal(formulaRankings[1].id, "formula:PBB Terbaik");
});

test("configured categories and formulas produce independent ranked scoreboards", () => {
  const event = eventFixture();
  event.scoringConfiguration.penalties = [{ id: "line", name: "Injak garis", value: 25 }];
  event.registrations[0].scoringPenalties = { line: 1 };
  event.scoringConfiguration.settings.scoreFormula = {
    formulas: [
      {
        type: "Nilai Akhir",
        terms: [
          { kind: "category", value: "pbb-category", operator: "+" },
          { kind: "category", value: "costume-category", operator: "+" },
          { kind: "penalty", value: "total", operator: "-" }
        ]
      },
      {
        type: "Kostum Setelah Penalti",
        terms: [
          { kind: "category", value: "costume-category", operator: "+" },
          { kind: "penalty", value: "total", operator: "-" }
        ]
      }
    ]
  };

  const rankings = scoringSummary(event).rankings;
  const costume = rankings.find((ranking) => ranking.id === "category:costume-category");
  const formula = rankings.find((ranking) => ranking.id === "formula:Kostum Setelah Penalti");
  assert.equal(costume.name, "Kostum");
  assert.equal(costume.participants[0].registrationId, "r1");
  assert.equal(costume.participants[0].rankingTotal, 150);
  assert.equal(formula.participants[0].registrationId, "r1");
  assert.equal(formula.participants[0].rankingTotal, 125);
});

test("custom category names are ranked without relying on legacy leaderboard groups", () => {
  const event = eventFixture();
  event.scoringConfiguration.categories.push({ id: "precision-category", name: "Ketepatan Gerak" });
  event.criteria.push({
    id: "precision",
    name: "Kekompakan gerakan",
    categoryId: "precision-category",
    categoryName: "Ketepatan Gerak",
    weight: 2,
    minScore: 0,
    maxScore: 100,
    active: true
  });
  event.scoringConfiguration.judges.push({ label: "Juri Ketepatan", categoryIds: ["precision-category"] });
  event.scores.push(
    { registrationId: "r1", criterionId: "precision", judgeLabel: "Juri Ketepatan", value: 90 },
    { registrationId: "r2", criterionId: "precision", judgeLabel: "Juri Ketepatan", value: 80 },
    { registrationId: "r3", criterionId: "precision", judgeLabel: "Juri Ketepatan", value: 95 }
  );

  const ranking = scoringSummary(event).rankings.find((item) => item.id === "category:precision-category");
  assert.equal(ranking.name, "Ketepatan Gerak");
  assert.deepEqual(ranking.participants.map((participant) => participant.registrationId), ["r3", "r1", "r2"]);
  assert.deepEqual(ranking.participants.map((participant) => participant.rank), [1, 2, 3]);
  assert.deepEqual(ranking.participants.map((participant) => participant.rankingTotal), [190, 180, 160]);
});

test("participant assessment history contains only the requested registration", () => {
  const summary = scoringSummary(eventFixture());
  const history = scoringHistoryForParticipant(summary, "r1", { categories: [] }, { id: "tier-1", name: "Tingkat 1" });

  assert.equal(history.participant.registrationId, "r1");
  assert.equal(history.overall.registrationId, "r1");
  assert.ok(history.rankings.every((ranking) => ranking.participant?.registrationId === "r1" || ranking.participant === null));
  assert.equal(JSON.stringify(history).includes('"registrationId":"r2"'), false);
  assert.deepEqual(history.tier, {
    id: "tier-1",
    name: "Tingkat 1",
    participantRankingPublished: false
  });
});

test("scoring summary resolves assigned group scores by judgeId when labels change", () => {
  const event = {
    criteria: [{
      id: "criterion-a",
      name: "Langkah Tegap",
      categoryId: "category-a",
      categoryName: "PBB",
      weight: 1,
      minScore: 0,
      maxScore: 100,
      active: true
    }],
    scoringConfiguration: {
      categories: [{
        id: "category-a",
        name: "PBB",
        itemGroups: [{ id: "group-a", name: "Gerakan Dasar", items: ["Langkah Tegap"] }]
      }],
      judges: [{
        id: "judge-a",
        label: "Nama Baru (juri-a)",
        categoryIds: ["scoring-assignment-group:category-a:group-a"]
      }],
      settings: {}
    },
    registrations: [{ id: "registration-a", participantName: "Tim A", teamName: "Sekolah A" }],
    scores: [{
      registrationId: "registration-a",
      criterionId: "criterion-a",
      judgeId: "judge-a",
      judgeLabel: "Nama Lama (juri-a)",
      value: 81,
      zeroReason: null
    }]
  };

  const participant = scoringSummary(event).masterParticipants[0];
  assert.equal(participant.scores[0].expected, 1);
  assert.equal(participant.scores[0].submitted, 1);
  assert.deepEqual(participant.scores[0].judgeScores[0], {
    judgeId: "judge-a",
    label: "Nama Baru (juri-a)",
    value: 81,
    zeroReason: null
  });
  assert.equal(participant.total, 81);
});

test("legacy scores match configured judges by judgeLabel when judgeId is null", () => {
  const event = {
    criteria: [{
      id: "criterion-a",
      name: "Langkah Tegap",
      categoryId: "category-a",
      categoryName: "PBB",
      weight: 1,
      minScore: 0,
      maxScore: 100,
      active: true
    }],
    scoringConfiguration: {
      categories: [{ id: "category-a", name: "PBB" }],
      judges: [{ id: "judge-a", label: "Nama Lama", categoryIds: ["category-a"] }],
      settings: {}
    },
    registrations: [{ id: "registration-a", participantName: "Tim A", teamName: "Sekolah A" }],
    scores: [{
      registrationId: "registration-a",
      criterionId: "criterion-a",
      judgeId: null,
      judgeLabel: "Nama Lama",
      value: 55,
      zeroReason: null
    }]
  };

  const score = scoringSummary(event).masterParticipants[0].scores[0];
  assert.equal(score.total, 55);
  assert.equal(score.submitted, 1);
  assert.equal(score.judgeScores.find((item) => item.label === "Nama Lama")?.value, 55);
});

test("participant history exposes JuriScoreTable fields and judge score maps", () => {
  const event = eventFixture();
  event.criteria[0].minScore = 12;
  event.scoringConfiguration.judges = [{
    id: "judge-a",
    label: "Juri 1",
    categoryIds: ["pbb-category", "costume-category"]
  }];
  event.scores = [{
    registrationId: "r1",
    criterionId: "pbb",
    judgeId: "judge-a",
    judgeLabel: "Juri 1",
    value: 80,
    zeroReason: null
  }];
  const summary = scoringSummary(event);
  const history = scoringHistoryForParticipant(
    summary,
    "r1",
    {
      categories: [
        { id: "pbb-category", name: "PBB", items: ["PBB"], scoreScales: { PBB: { minScore: 9, columnCount: 3, increment: 3 } } },
        { id: "costume-category", name: "Kostum", items: ["Kostum"] }
      ],
      judges: event.scoringConfiguration.judges,
      settings: {}
    },
    { id: "tier-1", name: "Tingkat 1" }
  );

  assert.equal(history.scoreColumnCount, 8);
  assert.deepEqual(history.categories.map((category) => category.id), ["pbb-category", "costume-category"]);
  assert.equal(history.fields[0].scoreOptions[0].value, 12);
  assert.deepEqual(history.judges[0].scores, { pbb: 80 });
  assert.deepEqual(history.judges[0].zeroReasons, {});
});

test("only exact ADMIN role may correct judge scores", () => {
  assert.equal(canAdminEditJudgeScores("ADMIN"), true);
  for (const role of ["TEAM", "TIM_REKAP", "PENYELENGGARA", "EVENT_STAFF", "SUPER_ADMIN"]) {
    assert.equal(canAdminEditJudgeScores(role), false);
  }
});

test("admin scoring form matches group assignments without case sensitivity", async () => {
  const { isCriterionAssignedToCategories } = await import("../src/utils/scoring-assignment.js");
  const assignedCategoryIds = new Set(["Scoring-Assignment-Group:CAT-PBB:GERAKAN-DASAR"]);
  const categories = [{
    id: "cat-pbb",
    itemGroups: [{ id: "gerakan-dasar", items: ["Langkah Tegap"] }]
  }];

  assert.equal(isCriterionAssignedToCategories({
    categoryId: "cat-pbb",
    name: "langkah tegap"
  }, assignedCategoryIds, categories), true);
});

test("shared judge filter scopes group-assigned tables and their counts and subtotals", async () => {
  const { filterCriteriaForJudge } = await import("../src/utils/scoring-assignment.js");
  const categories = [
    {
      id: "danton",
      name: "DANTON",
      itemGroups: [
        { id: "dragon", items: ["Sikap", "Penguasaan Materi", "Penguasaan Lapangan"] },
        { id: "sabo", items: ["Aba-Aba Variasi", "Aba-Aba Formasi"] }
      ]
    },
    { id: "pbb", name: "PBB", itemGroups: [{ id: "pbb-basic", items: ["Langkah Tegap"] }] },
    { id: "varfor", name: "VARFOR", itemGroups: [{ id: "varfor-basic", items: ["Variasi Formasi"] }] }
  ];
  const criteria = [
    ...["Sikap", "Penguasaan Materi", "Penguasaan Lapangan", "Aba-Aba Variasi", "Aba-Aba Formasi"]
      .map((name, index) => ({ id: `danton-${index}`, name, categoryId: "danton", weight: 1 })),
    { id: "pbb-1", name: "Langkah Tegap", categoryId: "pbb", weight: 1 },
    { id: "varfor-1", name: "Variasi Formasi", categoryId: "varfor", weight: 1 }
  ];
  const dragon = {
    id: "dragon",
    label: "Dragon",
    categoryIds: ["SCORING-ASSIGNMENT-GROUP:DANTON:DRAGON"],
    scores: { "danton-0": 10, "danton-1": 20, "danton-2": 30 }
  };
  const sabo = {
    id: "sabo",
    label: "Sabo",
    categoryIds: ["scoring-assignment-group:danton:sabo"],
    scores: { "danton-3": 30, "danton-4": 60 }
  };
  const pbbJudge = { id: "pbb-judge", label: "PBB Judge", categoryIds: ["scoring-assignment-group:pbb:pbb-basic"] };
  const varforJudge = { id: "varfor-judge", label: "VARFOR Judge", categoryIds: ["scoring-assignment-group:varfor:varfor-basic"] };
  const dragonFields = filterCriteriaForJudge(criteria, dragon, categories);
  const saboFields = filterCriteriaForJudge(criteria, sabo, categories);
  const pbbFields = filterCriteriaForJudge(criteria, pbbJudge, categories);
  const varforFields = filterCriteriaForJudge(criteria, varforJudge, categories);
  const dragonValues = Object.fromEntries(dragonFields.map((field, index) => [field.id, (index + 1) * 10]));
  const saboValues = Object.fromEntries(saboFields.map((field, index) => [field.id, (index + 1) * 30]));

  assert.deepEqual(dragonFields.map((field) => field.name), ["Sikap", "Penguasaan Materi", "Penguasaan Lapangan"]);
  assert.deepEqual(dragonFields.map((_, index) => index + 1), [1, 2, 3]);
  assert.equal(dragonFields.length, 3);
  assert.equal(dragonFields.filter((field) => dragon.scores[field.id] !== undefined).length, dragonFields.length);
  assert.equal(dragonFields.reduce((sum, field) => sum + dragonValues[field.id], 0), 60);
  assert.deepEqual(saboFields.map((field) => field.name), ["Aba-Aba Variasi", "Aba-Aba Formasi"]);
  assert.deepEqual(saboFields.map((_, index) => index + 1), [1, 2]);
  assert.equal(saboFields.length, 2);
  assert.equal(saboFields.filter((field) => sabo.scores[field.id] !== undefined).length, saboFields.length);
  assert.equal(saboFields.reduce((sum, field) => sum + saboValues[field.id], 0), 90);
  assert.equal(pbbFields.length, 1);
  assert.equal(pbbFields[0].name, "Langkah Tegap");
  assert.equal(varforFields.length, 1);
  assert.equal(varforFields[0].name, "Variasi Formasi");
});

test("shared judge filter retains legacy saved scores but never label-matches identified judges", async () => {
  const { filterCriteriaForJudge } = await import("../src/utils/scoring-assignment.js");
  const categories = [{ id: "danton", itemGroups: [] }];
  const criteria = [
    {
      id: "legacy-item",
      name: "Aba-Aba Formasi",
      categoryId: "danton",
      judgeScores: [{ judgeId: null, label: "Dragon", value: 30 }]
    },
    {
      id: "identified-item",
      name: "Aba-Aba Variasi",
      categoryId: "danton",
      judgeScores: [{ judgeId: "other-judge", label: "Dragon", value: 45 }]
    }
  ];

  assert.deepEqual(filterCriteriaForJudge(criteria, {
    id: "dragon",
    label: "Dragon",
    categoryIds: []
  }, categories).map((criterion) => criterion.id), ["legacy-item"]);
  assert.deepEqual(filterCriteriaForJudge(criteria, {
    id: "other-judge",
    label: "Renamed Judge",
    categoryIds: []
  }, categories).map((criterion) => criterion.id), ["identified-item"]);
});

test("participant read-only score views opt into the desktop matrix without changing judge entry defaults", () => {
  const read = (file) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
  const table = read("src/components/JuriScoreTable.jsx");
  const wrapper = read("src/components/ReadOnlyJudgeAssessment.jsx");
  const appShared = read("src/AppShared.jsx");
  const assessmentHistory = read("app/peserta/assessment-history/[eventSlug]/[registrationId]/AssessmentHistory.jsx");
  const judgeHistory = read("app/peserta/assessment-history/[eventSlug]/[registrationId]/judge/JudgeAssessmentHistory.jsx");
  const judgeForm = read("src/components/JuriScoringForm.jsx");
  const scoreEntry = read("app/juri/scoring/[eventId]/[participantId]/ScoreEntry.jsx");
  const css = read("app/globals.css");

  assert.match(table, /forceDesktopTable\s*=\s*false/);
  assert.match(table, /if\s*\(cardLayout\s*&&\s*!forceDesktopTable\)/);
  assert.match(table, /juri-score-table-wrap--desktop-fixed/);
  assert.match(wrapper, /forceDesktopTable\s*=\s*false/);
  assert.match(wrapper, /forceDesktopTable=\{forceDesktopTable\}/);
  assert.match(appShared, /forceDesktopTable/);
  assert.match(assessmentHistory, /forceDesktopTable/);
  assert.match(judgeHistory, /forceDesktopTable/);
  assert.doesNotMatch(judgeForm, /forceDesktopTable/);
  assert.doesNotMatch(scoreEntry, /forceDesktopTable/);

  const fixedRulesStart = css.lastIndexOf(".juri-score-table-shell.juri-score-table-shell--desktop-fixed {");
  assert.ok(fixedRulesStart > css.indexOf(".juri-score-page .juri-score-table col {"));
  const fixedRules = css.slice(fixedRulesStart);
  assert.match(fixedRules, /overflow-x:\s*auto\s*!important/);
  assert.match(fixedRules, /-webkit-overflow-scrolling:\s*touch/);
  assert.match(fixedRules, /min-width:\s*760px\s*!important/);
  assert.match(fixedRules, /display:\s*table-header-group\s*!important/);
  assert.match(fixedRules, /display:\s*table-row-group\s*!important/);
  assert.match(fixedRules, /display:\s*table-cell\s*!important/);
});

test("participant ranking publication defaults to closed for existing tiers", () => {
  const [tier] = normalizeScoringTiers([{
    id: "tier-1",
    name: "SMP",
    scoresLocked: true,
    leaderboardPublished: true
  }]);

  assert.equal(tier.participantRankingPublished, false);
  assert.equal(tier.scoresLocked, true);
  assert.equal(tier.leaderboardPublished, true);
});

test("closed participant history omits every ranking position but retains score totals", () => {
  const event = eventFixture();
  const summary = scoringSummary(event);
  const history = scoringHistoryForParticipant(
    summary,
    "r1",
    event.scoringConfiguration,
    { id: "tier-1", name: "SMP" }
  );
  const serialized = JSON.stringify(history);

  assert.equal(history.participantRankingPublished, false);
  assert.equal(history.rankingPublished, false);
  assert.equal(history.tier.participantRankingPublished, false);
  assert.deepEqual(history.rankings, []);
  assert.equal(Object.hasOwn(history.overall, "rank"), false);
  assert.equal(history.overall.total, summary.participants.find((item) => item.registrationId === "r1").total);
  assert.equal(serialized.includes('"rank":1'), false);
  assert.equal(serialized.includes('"position":1'), false);
  assert.equal(serialized.includes('"registrationId":"r2"'), false);
});

test("published participant rankings deduplicate duplicate category sources and label awards", () => {
  const event = eventFixture();
  event.scoringConfiguration.settings.scoreFormula = {
    subtractPenalties: true,
    formulas: [
      { type: "Nilai Akhir", terms: [{ kind: "category", value: "pbb-category" }] },
      { type: "PBB Terbaik", terms: [{ kind: "category", value: "pbb-category" }] }
    ]
  };
  const summary = scoringSummary(event);
  const history = scoringHistoryForParticipant(
    summary,
    "r1",
    event.scoringConfiguration,
    { id: "tier-1", name: "SMP", participantRankingPublished: true }
  );
  const pbbRankings = history.rankings.filter((ranking) => ranking.name.toLocaleLowerCase("id-ID") === "pbb");

  assert.equal(history.participantRankingPublished, true);
  assert.equal(history.overall.rank, 1);
  assert.equal(pbbRankings.length, 1);
  assert.ok(history.rankings.some((ranking) => ranking.kind === "category"));
  assert.ok(history.rankings.some((ranking) => ranking.kind === "award" && ranking.name === "PBB Terbaik"));
  assert.ok(history.rankings.every((ranking) => ranking.participant.registrationId === "r1"));
});

test("tier ranking publication updates preserve all other tier and configuration keys", () => {
  const source = {
    settings: { kejuaraanApproved: true },
    tiers: [
      { id: "tier-1", name: "SMP", scoresLocked: true, leaderboardPublished: true, custom: "preserve" },
      { id: "tier-2", name: "SMA", participantRankingPublished: true }
    ]
  };
  const result = updateTierRankingPublication(source, "tier-1", true);

  assert.equal(result.tier.participantRankingPublished, true);
  assert.equal(result.tier.scoresLocked, true);
  assert.equal(result.tier.leaderboardPublished, true);
  assert.equal(result.tier.custom, "preserve");
  assert.equal(result.configuration.settings.kejuaraanApproved, true);
  assert.equal(result.configuration.tiers[1].participantRankingPublished, true);
});

test("only ADMIN may toggle participant ranking publication", () => {
  assert.equal(canManageParticipantRanking("ADMIN"), true);
  for (const role of ["TEAM", "TIM_REKAP", "PENYELENGGARA", "EVENT_STAFF", "SUPER_ADMIN", "JURI"]) {
    assert.equal(canManageParticipantRanking(role), false);
  }
});
