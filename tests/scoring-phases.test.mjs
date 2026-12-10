import test from "node:test";
import assert from "node:assert/strict";
import { resolveScoringPhaseTier } from "../src/utils/scoring-phases.js";

test("phase selection keeps the chosen tier when it already matches the phase", () => {
  const regular = { id: "smp-prelim", name: "SMP Penyisihan", system: "REGULAR" };
  assert.equal(resolveScoringPhaseTier([regular], regular, "REGULAR"), regular);
});

test("phase selection pairs tiers by their shared level name", () => {
  const preliminary = { id: "smp-prelim", name: "SMP Penyisihan", system: "REGULAR" };
  const final = { id: "smp-final", name: "SMP Grand Final", system: "GRAND_FINAL" };
  assert.equal(resolveScoringPhaseTier([preliminary, final], preliminary, "GRAND_FINAL"), final);
});

test("phase selection can use a sole configured tier when names differ", () => {
  const preliminary = { id: "smp", name: "SMP", system: "REGULAR" };
  const final = { id: "final", name: "Babak Final", system: "GRAND_FINAL" };
  assert.equal(resolveScoringPhaseTier([preliminary, final], preliminary, "GRAND_FINAL"), final);
});

test("phase selection pairs Indonesian 'Gran Final' tier labels", () => {
  const preliminary = { id: "smp", name: "SMP/MTs", system: "REGULAR" };
  const final = { id: "smp-final", name: "GRAN FINAL SMP/MTs", system: "GRAND_FINAL" };
  assert.equal(resolveScoringPhaseTier([preliminary, final], preliminary, "GRAND_FINAL"), final);
});

test("phase selection does not guess among multiple unrelated tiers", () => {
  const preliminary = { id: "smp", name: "SMP", system: "REGULAR" };
  const finals = [
    { id: "final-sd", name: "SD Grand Final", system: "GRAND_FINAL" },
    { id: "final-sma", name: "SMA Grand Final", system: "GRAND_FINAL" }
  ];
  assert.equal(resolveScoringPhaseTier([preliminary, ...finals], preliminary, "GRAND_FINAL"), null);
});
