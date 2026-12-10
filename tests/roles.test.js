const test = require("node:test");
const assert = require("node:assert/strict");
const { isOrganizerRole, isStaffRole } = require("../backend/roles.cjs");

test("organizer role aliases can manage event submissions", () => {
  assert.equal(isOrganizerRole("ORGANIZER"), true);
  assert.equal(isOrganizerRole("PENYELENGGARA"), true);
  assert.equal(isOrganizerRole("PARTICIPANT"), false);
});

test("staff role aliases are recognized without granting organizer access", () => {
  assert.equal(isStaffRole("ADMIN"), true);
  assert.equal(isStaffRole("TEAM"), true);
  assert.equal(isStaffRole("TIM_REKAP"), true);
  assert.equal(isStaffRole("ORGANIZER"), false);
});
