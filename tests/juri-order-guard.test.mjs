import assert from "node:assert/strict";
import test from "node:test";
import { findJuriOrderJump } from "../app/juri/order-guard.js";

function assignment(key, number, { scored = false, withdrawn = false, eventId = "event-1", tierId = "tier-1" } = {}) {
  return {
    key,
    event: { id: eventId },
    participant: {
      id: key,
      number,
      teamName: `Tim ${number}`,
      scored,
      withdrawn,
      phaseTierId: tierId
    },
    scored
  };
}

test("blocks a click that skips the first unscored display number", () => {
  const twelve = assignment("12", 12);
  const thirteen = assignment("13", 13);
  const result = findJuriOrderJump([thirteen, twelve], "13");
  assert.equal(result.firstUnscored, twelve);
  assert.equal(result.clicked, thirteen);
});

test("allows clicking the first unscored participant", () => {
  assert.equal(findJuriOrderJump([assignment("12", 12), assignment("13", 13)], "12"), null);
});

test("allows editing participants whose score is already saved", () => {
  assert.equal(findJuriOrderJump([
    assignment("12", 12),
    assignment("13", 13, { scored: true })
  ], "13"), null);
});

test("allows a later participant when all earlier active participants are scored", () => {
  assert.equal(findJuriOrderJump([
    assignment("12", 12, { scored: true }),
    assignment("12-withdrawn", 12.5, { withdrawn: true }),
    assignment("13", 13)
  ], "13"), null);
});

test("checks order independently for each event and tier", () => {
  const eventTwoFirst = assignment("event-2-first", 1, { eventId: "event-2" });
  const eventOneTarget = assignment("event-1-target", 13);
  assert.equal(findJuriOrderJump([eventTwoFirst, eventOneTarget], "event-1-target"), null);
});
