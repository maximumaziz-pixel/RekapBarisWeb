import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  buildScoringConfigurationPayload,
  getRegistrationTiers,
  normalizeScoringTiers
} = require("../backend/scoring-phases.cjs");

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
