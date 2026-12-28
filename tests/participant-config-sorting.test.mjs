import assert from "node:assert/strict";
import test from "node:test";
import { sortParticipantsByDisplayNumber } from "../src/utils/participant-config-sorting.js";

test("participant cards sort live display numbers ascending with unnumbered entries stable at the end", () => {
  const participants = [
    { registrationId: "five", scoringNumber: 5 },
    { registrationId: "blank-a", scoringNumber: null },
    { registrationId: "one", scoringNumber: 1 },
    { registrationId: "two", scoringNumber: "2" },
    { registrationId: "blank-b", scoringNumber: "" }
  ];

  assert.deepEqual(
    sortParticipantsByDisplayNumber(participants).map(({ registrationId }) => registrationId),
    ["one", "two", "five", "blank-a", "blank-b"]
  );
  assert.deepEqual(
    participants.map(({ registrationId }) => registrationId),
    ["five", "blank-a", "one", "two", "blank-b"]
  );
});
