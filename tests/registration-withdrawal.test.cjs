const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isRegistrationWithdrawn,
  setRegistrationWithdrawn
} = require("../backend/registration-withdrawal.cjs");

test("withdrawal metadata preserves existing scoring recaps and can be removed for reactivation", () => {
  const original = {
    tierOne: { phase: "REGULAR", score: 92 },
    __registrationState: { existingFlag: "preserved" }
  };
  const withdrawnRecaps = setRegistrationWithdrawn(original, true, "admin-1", new Date("2025-01-01T00:00:00.000Z"));

  assert.equal(isRegistrationWithdrawn({ scoringPhaseRecaps: withdrawnRecaps }), true);
  assert.deepEqual(withdrawnRecaps.tierOne, original.tierOne);
  assert.equal(withdrawnRecaps.__registrationState.existingFlag, "preserved");
  assert.deepEqual(setRegistrationWithdrawn(withdrawnRecaps, false, "admin-1"), original);
  assert.equal(isRegistrationWithdrawn({ scoringPhaseRecaps: original }), false);
});
