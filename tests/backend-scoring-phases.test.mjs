import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  buildScorePenaltyEditPayload,
  buildScoreRosterPayload,
  buildScoreEditSelectionPayload,
  buildScoringConfigurationPayload,
  getRegistrationTiers,
  normalizeScoringTiers
} = require("../backend/scoring-phases.cjs");
const {
  parseInlineImageDataUri,
  parseInlineMediaDataUri,
  sanitizeApiPayload
} = require("../backend/api-payload-sanitizer.cjs");

test("builds a minimal ready-to-edit time and penalties payload with empty saved recaps", () => {
  const largeMedia = `data:audio/webm;base64,${"a".repeat(250_000)}`;
  const event = {
    id: "event-penalties",
    name: "Event Penalti",
    scoringConfiguration: {
      posterUrl: largeMedia,
      tiers: [{
        id: "smp",
        name: "SMP/MTs",
        maxPerformanceTime: "10:00",
        configuration: {
          penalties: [{ id: "late", name: "Terlambat", value: 5 }],
          settings: { maxPerformanceTime: "09:00", voiceNote: largeMedia }
        }
      }]
    }
  };

  const payload = buildScorePenaltyEditPayload(
    event,
    event.scoringConfiguration.tiers[0],
    {
      id: "registration-1",
      participantName: "Regu Uji",
      teamName: "SMP Uji",
      scoringNumber: 4,
      scoringTime: "",
      scoringPenalties: {}
    }
  );

  assert.equal(payload.event.id, "event-penalties");
  assert.deepEqual(payload.activeTier, { id: "smp", name: "SMP/MTs", scoresLocked: false });
  assert.equal(payload.configuration.settings.maxPerformanceTime, "10:00");
  assert.deepEqual(payload.configuration.penalties, [{ id: "late", name: "Terlambat", value: 5 }]);
  assert.deepEqual(payload.participants, [{
    registrationId: "registration-1",
    participantName: "Regu Uji",
    teamName: "SMP Uji",
    number: 4,
    performanceTime: "",
    penalties: []
  }]);
  assert.ok(Buffer.byteLength(JSON.stringify(payload)) < 2_000);
});

test("builds a compact score roster payload with precomputed status counts", () => {
  const payload = buildScoreRosterPayload(
    { id: "event-roster", name: "Event Roster", posterUrl: `data:image/png;base64,${"x".repeat(250_000)}` },
    { id: "tier-smp", name: "SMP/MTs", scoresLocked: true },
    [{
      registrationId: "registration-1",
      participantName: "Regu Uji",
      teamName: "SMP Uji",
      number: 4,
      savedScoreCount: 6,
      expectedScoreCount: 8,
      scores: Array.from({ length: 8 }, () => ({ judgeScores: [{ value: 10 }] }))
    }]
  );

  assert.deepEqual(payload.activeTier, { id: "tier-smp", name: "SMP/MTs", scoresLocked: true });
  assert.deepEqual(payload.participants, [{
    registrationId: "registration-1",
    participantName: "Regu Uji",
    teamName: "SMP Uji",
    number: 4,
    savedScoreCount: 6,
    expectedScoreCount: 8
  }]);
  assert.ok(Buffer.byteLength(JSON.stringify(payload)) < 1_000);
});

test("normalizes each grand-final tier as a distinct phase paired to its regular tier", () => {
  const tiers = normalizeScoringTiers([
    { id: "smp", name: "SMP", system: "REGULAR" },
    { id: "smp-final", name: "Grand Final SMP", system: "GRAND_FINAL" },
    { id: "sma", name: "SMA", system: "REGULAR" },
    { id: "sma-final", name: "Grand Final SMA", system: "GRAND_FINAL" }
  ]);

  assert.deepEqual(tiers.map(({ id, system, parentTierId }) => [id, system, parentTierId]), [
    ["smp", "REGULAR", undefined],
    ["sma", "REGULAR", undefined],
    ["smp-final", "GRAND_FINAL", "smp"],
    ["sma-final", "GRAND_FINAL", "sma"]
  ]);
});

test("pairs legacy 'Gran Final' labels to the matching regular tier", () => {
  const tiers = normalizeScoringTiers([
    { id: "smp", name: "SMP/MTs", system: "REGULAR" },
    { id: "smp-final", name: "GRAN FINAL SMP/MTs", system: "GRAND_FINAL" }
  ]);
  assert.equal(tiers.find((tier) => tier.id === "smp-final")?.parentTierId, "smp");
});

test("exposes regular registration tiers only when a tier has a grand-final phase", () => {
  const tiers = getRegistrationTiers({
    eventDetails: {
      registrationTiers: [
        { id: "smp", name: "SMP", registrationFee: 10000, system: "REGULAR" },
        { id: "smp-final", name: "Grand Final SMP", system: "GRAND_FINAL" }
      ]
    }
  });

  assert.deepEqual(tiers.map(({ id, system, hasGrandFinal }) => [id, system, hasGrandFinal]), [
    ["smp", "REGULAR", true]
  ]);
});

test("normalizes a legacy grand-final-only entry into a regular signup tier and its final phase", () => {
  const tiers = normalizeScoringTiers([
    { id: "legacy-smp-final", name: "Grand Final SMP", system: "GRAND_FINAL" }
  ]);

  assert.equal(tiers[0].system, "REGULAR");
  assert.equal(tiers[0].name, "SMP");
  assert.equal(tiers[1].system, "GRAND_FINAL");
  assert.equal(tiers[1].parentTierId, tiers[0].id);
});

test("builds a lightweight scoring-configuration payload without participant or score data", () => {
  const event = {
    id: "event-1",
    name: "Event Uji",
    scoringConfiguration: {
      tiers: [{
        id: "smp",
        name: "SMP",
        configuration: { categories: [{ id: "pbb", name: "PBB" }] }
      }]
    },
    scoringFormatId: "format-1",
    scoringFormat: { id: "format-1", name: "Format", configuration: null },
    judgeAssignments: [{
      judgeId: "judge-1",
      assignedCategories: ["pbb"],
      judge: { name: "Juri", username: "juri" }
    }],
    _count: { registrations: 24 },
    registrations: [{ user: { image: `data:image/png;base64,${"x".repeat(100_000)}` } }],
    scores: [{ value: 10 }]
  };

  const payload = buildScoringConfigurationPayload(event);
  assert.equal(payload.event.participantCount, 24);
  assert.equal(payload.activeTier.id, "smp");
  assert.equal(payload.configuration.categories[0].id, "pbb");
  assert.deepEqual(payload.judges.map(({ id }) => id), ["judge-1"]);
  assert.equal("registrations" in payload, false);
  assert.equal("scores" in payload, false);
  assert.ok(Buffer.byteLength(JSON.stringify(payload)) < 50_000);
});

test("configuration payload keeps active participant assignments minimal and excludes withdrawn participants from counts", () => {
  const payload = buildScoringConfigurationPayload({
    id: "event-2",
    name: "Event Baru",
    scoringConfiguration: { tiers: [{ id: "tier-1", name: "Tingkat 1" }] },
    participantAssignments: [
      {
        id: "active-registration",
        participantName: "Peserta Aktif",
        teamName: "Tim Aktif",
        scoringTierId: "tier-1",
        scoringNumber: 7,
        scoringPhaseRecaps: { __registrationState: { withdrawal: { active: false } } },
        withdrawn: false,
        user: {
          institution: "Sekolah Aktif",
          image: `data:image/png;base64,${"x".repeat(100_000)}`
        }
      },
      {
        id: "withdrawn-registration",
        participantName: "Peserta Mundur",
        teamName: "Tim Mundur",
        scoringTierId: "tier-1",
        scoringNumber: null,
        withdrawn: true
      }
    ]
  });

  assert.equal(payload.event.participantCount, 1);
  assert.deepEqual(payload.participantAssignments, [{
    registrationId: "active-registration",
    participantName: "Peserta Aktif",
    teamName: "Tim Aktif",
    institution: "Sekolah Aktif",
    tierId: "tier-1",
    grandFinalTierId: null,
    scoringNumber: 7,
    withdrawn: false
  }, {
    registrationId: "withdrawn-registration",
    participantName: "Peserta Mundur",
    teamName: "Tim Mundur",
    institution: "",
    tierId: "tier-1",
    grandFinalTierId: null,
    scoringNumber: null,
    withdrawn: true
  }]);
});

test("keeps new-event score-edit and event serializers free of inline base64 media", () => {
  const largeImage = `data:image/png;base64,${"a".repeat(250_000)}`;
  const largeAudio = `data:audio/webm;base64,${"b".repeat(100_000)}`;
  const event = {
    id: "event-new",
    name: "Event Baru",
    scoringConfiguration: {
      posterUrl: largeImage,
      tiers: [{
        id: "regular",
        name: "Umum",
        scoresLocked: true,
        participantRankingPublished: true,
        voiceNoteEnabled: false,
        participantScoreDetailsEnabled: false,
        configuration: {
          categories: [{ id: "pbb", name: "PBB", image: largeImage }],
          settings: { voiceNote: largeAudio }
        }
      }]
    },
    scoringFormat: { id: "format", name: "Format", configuration: { image: largeImage } },
    _count: { registrations: 17 }
  };
  const scoreEditPayload = buildScoreEditSelectionPayload(event);
  const detailPayload = buildScoringConfigurationPayload(event);
  const summaryPayload = sanitizeApiPayload({
    event: { id: event.id, posterUrl: largeImage },
    participant: { id: "registration-1", participantName: "Tim Baru", profilePhotoUrl: largeImage },
    document: `data:application/pdf;base64,${"c".repeat(80_000)}`
  });

  assert.equal(scoreEditPayload.event.participantCount, 17);
  assert.equal(scoreEditPayload.activeTier.scoresLocked, true);
  assert.equal(scoreEditPayload.activeTier.participantRankingPublished, true);
  assert.equal(scoreEditPayload.activeTier.voiceNoteEnabled, false);
  assert.equal(scoreEditPayload.activeTier.participantScoreDetailsEnabled, false);
  for (const payload of [scoreEditPayload, detailPayload, summaryPayload]) {
    const serialized = JSON.stringify(payload);
    assert.doesNotMatch(serialized, /data:(?:image|audio|application)\//i);
    assert.ok(Buffer.byteLength(serialized) < 50_000);
  }
  assert.equal(summaryPayload.event.posterUrl, "/api/events/event-new/poster");
  assert.equal(summaryPayload.event.hasPoster, true);
  assert.equal(summaryPayload.participant.profilePhotoUrl, "/api/events/event-new/participants/registration-1/profile-photo");
  assert.equal(parseInlineImageDataUri("data:image/png;base64,iVBORw0KGgo=")?.contentType, "image/png");
  assert.equal(parseInlineMediaDataUri("data:application/pdf;base64,JVBERi0xLjQK")?.contentType, "application/pdf");
});
