const test = require("node:test");
const assert = require("node:assert/strict");
const {
  registrationRejection,
  registrationRosterWithRejection,
  registrationSnapshotMembers,
  reRegistrationTransitionError,
  registrationRevisionWhatsAppUrl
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

test("approved re-registration can be revoked with a reason and keeps existing data snapshot", () => {
  const members = [{ name: "Personil", photoKey: "member-photo.jpg" }];
  const rejection = reRegistrationTransitionError("APPROVED", "REJECTED", "Dokumen belum lengkap.");
  const roster = registrationRosterWithRejection(members, members, {
    type: "REREGISTRATION",
    reason: "Dokumen belum lengkap."
  });

  assert.equal(rejection, null);
  assert.deepEqual(registrationSnapshotMembers(roster), members);
  assert.deepEqual(registrationRejection(roster), {
    type: "REREGISTRATION",
    reason: "Dokumen belum lengkap."
  });
});

test("revoking approved re-registration without a reason is rejected as bad input", () => {
  assert.deepEqual(
    reRegistrationTransitionError("APPROVED", "REJECTED", " "),
    { status: 400, message: "Alasan penolakan minimal 10 karakter." }
  );
});

test("revision WhatsApp link includes team, event, and reason", () => {
  const url = registrationRevisionWhatsAppUrl("081234567890", {
    teamName: "Garuda",
    eventName: "Kejuaraan",
    reason: "Berkas belum lengkap."
  });
  assert.match(url, /^https:\/\/wa\.me\/6281234567890\?text=/);
  assert.match(decodeURIComponent(url), /Garuda/);
  assert.match(decodeURIComponent(url), /Kejuaraan/);
  assert.match(decodeURIComponent(url), /Berkas belum lengkap/);
});
