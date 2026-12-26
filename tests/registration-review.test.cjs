const test = require("node:test");
const assert = require("node:assert/strict");
const {
  registrationRejection,
  registrationRosterWithRejection,
  registrationSnapshotMembers
} = require("../backend/registration-review.cjs");

test("registration review metadata remains compatible with existing roster arrays", () => {
  const members = [{ name: "Peserta", photoKey: "member.jpg" }];

  assert.deepEqual(registrationSnapshotMembers(members), members);
  assert.equal(registrationRejection(members), null);
});

test("registration review metadata preserves roster and the latest rejection reason", () => {
  const members = [{ name: "Peserta", photoKey: "member.jpg" }];
  const snapshot = registrationRosterWithRejection(members, [], {
    type: "REREGISTRATION",
    reason: "Foto anggota belum terlihat jelas."
  });

  assert.deepEqual(registrationSnapshotMembers(snapshot), members);
  assert.deepEqual(registrationRejection(snapshot), {
    type: "REREGISTRATION",
    reason: "Foto anggota belum terlihat jelas."
  });
});

test("a new rejection replaces old review metadata without losing roster members", () => {
  const original = registrationRosterWithRejection([{ name: "A" }], [], {
    type: "REGISTRATION",
    reason: "Bukti pembayaran belum terbaca."
  });
  const next = registrationRosterWithRejection([{ name: "B" }], original, {
    type: "REREGISTRATION",
    reason: "Dokumen pendukung belum lengkap."
  });

  assert.deepEqual(registrationSnapshotMembers(next), [{ name: "B" }]);
  assert.deepEqual(registrationRejection(next), {
    type: "REREGISTRATION",
    reason: "Dokumen pendukung belum lengkap."
  });
});
