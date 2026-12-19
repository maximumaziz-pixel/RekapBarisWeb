const assert = require("node:assert/strict");
const test = require("node:test");
const { isAccountActiveForSession } = require("../backend/account-auth-policy.cjs");

test("participant, organizer, and event staff retain their existing account-approval policy", () => {
  for (const role of ["PARTICIPANT", "PESERTA", "ORGANIZER", "PENYELENGGARA", "EVENT_STAFF"]) {
    assert.equal(isAccountActiveForSession({
      role,
      status: "ACTIVE",
      isVerified: false,
      isApproved: false,
      approvalStatus: "PENDING"
    }), true);
  }
});

test("approval-gated roles require active, verified, approved accounts", () => {
  const approvedJudge = {
    role: "DEWAN_JURI",
    status: "ACTIVE",
    isVerified: true,
    isApproved: true,
    approvalStatus: "APPROVED"
  };
  assert.equal(isAccountActiveForSession(approvedJudge), true);

  for (const changes of [
    { status: "PENDING" },
    { isVerified: false },
    { isApproved: false },
    { approvalStatus: "PENDING" },
    { approvalStatus: "REJECTED" }
  ]) {
    assert.equal(isAccountActiveForSession({ ...approvedJudge, ...changes }), false);
  }
});

test("admin roles remain gated and rejected accounts cannot authenticate", () => {
  const activeAdmin = {
    role: "ADMIN",
    status: "ACTIVE",
    isVerified: true,
    isApproved: true,
    approvalStatus: "APPROVED"
  };
  assert.equal(isAccountActiveForSession(activeAdmin), true);
  assert.equal(isAccountActiveForSession({ ...activeAdmin, isApproved: false }), false);
  assert.equal(isAccountActiveForSession({
    role: "PARTICIPANT",
    status: "ACTIVE",
    isVerified: true,
    isApproved: true,
    approvalStatus: "REJECTED"
  }), false);
  assert.equal(isAccountActiveForSession(null), false);
});
