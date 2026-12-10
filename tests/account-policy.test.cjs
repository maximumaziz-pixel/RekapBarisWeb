const test = require("node:test");
const assert = require("node:assert/strict");
const {
  accountDeletionBlockers,
  canDeleteAccountRole,
  registrationAccountStatus
} = require("../backend/account-policy.cjs");

test("participants and organizers become active while jurors await approval", () => {
  assert.equal(registrationAccountStatus("PARTICIPANT"), "ACTIVE");
  assert.equal(registrationAccountStatus("ORGANIZER"), "ACTIVE");
  assert.equal(registrationAccountStatus("DEWAN_JURI"), "PENDING");
});

test("only participant, organizer, and juror accounts are deletable", () => {
  assert.equal(canDeleteAccountRole("PARTICIPANT"), true);
  assert.equal(canDeleteAccountRole("ORGANIZER"), true);
  assert.equal(canDeleteAccountRole("DEWAN_JURI"), true);
  assert.equal(canDeleteAccountRole("ADMIN"), false);
  assert.equal(canDeleteAccountRole("TEAM"), false);
});

test("business relations that cascade or restrict account deletion are reported", () => {
  assert.deepEqual(accountDeletionBlockers({
    judgeAssignments: 2,
    judgedScores: 1,
    createdScoringFormats: 0,
    merchOrders: 3
  }), ["2 penugasan juri", "1 nilai juri", "3 pesanan merchandise"]);
});
