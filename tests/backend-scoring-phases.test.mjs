import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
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
