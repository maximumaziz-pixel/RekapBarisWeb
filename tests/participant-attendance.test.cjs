const test = require("node:test");
const assert = require("node:assert/strict");
const {
  ATTENDANCE_STATE_KEY,
  MAX_ATTENDANCE_RESPONSE_BYTES,
  buildAttendanceListPage,
  getAttendanceState,
  setAttendanceState
} = require("../backend/participant-attendance.cjs");

test("attendance metadata is namespaced and preserves scoring and withdrawal state", () => {
  const original = {
    regular: { penaltyQuantities: { late: 2 } },
    __registrationState: { withdrawal: { active: false } }
  };
  const markedAt = new Date("2026-12-28T10:00:00.000Z");
  const updated = setAttendanceState(original, true, "organizer-id", markedAt);

  assert.deepEqual(updated.regular, original.regular);
  assert.deepEqual(updated.__registrationState, original.__registrationState);
  assert.deepEqual(updated[ATTENDANCE_STATE_KEY], {
    attended: true,
    markedAt: markedAt.toISOString(),
    markedBy: "organizer-id"
  });
  assert.deepEqual(getAttendanceState(updated), { attended: true, markedAt: markedAt.toISOString() });
  assert.deepEqual(getAttendanceState(setAttendanceState(updated, false, "organizer-id")), {
    attended: false,
    markedAt: null
  });
  assert.equal(updated.regular.penaltyQuantities.late, 2);
});

test("invalid attendance JSON is treated as not attended", () => {
  assert.deepEqual(getAttendanceState({ __attendance: { attended: true, markedAt: "invalid" } }), {
    attended: false,
    markedAt: null
  });
  assert.deepEqual(getAttendanceState(null), { attended: false, markedAt: null });
});

test("attendance list pages whitelist compact fields and stay below 500 kB", () => {
  const registrations = Array.from({ length: 501 }, (_, index) => ({
    id: `registration-${index}`,
    teamName: `Tim ${index}`,
    scoringNumber: index || null,
    scoringPhaseRecaps: index === 0
      ? { __attendance: { attended: true, markedAt: "2026-12-28T10:00:00.000Z" } }
      : {},
    privateRosterPhoto: `data:image/png;base64,${"A".repeat(900000)}`
  }));
  const firstPage = buildAttendanceListPage(registrations);
  const secondPage = buildAttendanceListPage(registrations, 2);

  assert.equal(firstPage.participants.length, 500);
  assert.equal(firstPage.total, 501);
  assert.equal(firstPage.attendedCount, 1);
  assert.equal(firstPage.hasMore, true);
  assert.equal(secondPage.participants.length, 1);
  assert.equal(secondPage.hasMore, false);
  assert.ok(Buffer.byteLength(JSON.stringify(firstPage)) < MAX_ATTENDANCE_RESPONSE_BYTES);
  assert.deepEqual(Object.keys(firstPage.participants[0]).sort(), [
    "attended",
    "displayNumber",
    "registrationId",
    "teamName"
  ]);
  assert.equal("privateRosterPhoto" in firstPage.participants[0], false);
});

test("attendance list rejects a page that exceeds the response size limit", () => {
  const registration = {
    id: "registration-large",
    teamName: "T".repeat(MAX_ATTENDANCE_RESPONSE_BYTES),
    scoringPhaseRecaps: {}
  };
  assert.throws(() => buildAttendanceListPage([registration]), RangeError);
});
