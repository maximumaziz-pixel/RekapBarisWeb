const test = require("node:test");
const assert = require("node:assert/strict");
const {
  registrationRejection,
  registrationRosterWithRejection,
  registrationSnapshotMembers,
  registrationReRegistrationCheckpoint,
  registrationCheckpointMembers,
  registrationReRegistrationRevisionError,
  registrationReRegistrationSubmission,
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

test("a rejected re-registration reloads its server checkpoint, including autosaved revisions", () => {
  const members = [
    { id: "old-id", name: "Personil", nisn: "123", gender: "LAKI_LAKI", position: "DANTON", photoKey: "person.jpg" }
  ];
  const request = {
    status: "REJECTED",
    roster: registrationRosterWithRejection(members, [], {
      type: "REREGISTRATION",
      reason: "Dokumen pendukung belum lengkap."
    })
  };
  const checkpoint = registrationReRegistrationCheckpoint("APPROVED", null, request);
  const mappedMembers = registrationCheckpointMembers(request.roster, [
    { ...members[0], id: "current-id" }
  ]);

  assert.deepEqual(checkpoint, { status: "REJECTED", usesRequestRoster: true });
  assert.deepEqual(mappedMembers, [{ ...members[0], id: "current-id" }]);
  assert.deepEqual(registrationRejection(request.roster), {
    type: "REREGISTRATION",
    reason: "Dokumen pendukung belum lengkap."
  });
});

test("a rejected request takes precedence over stale approval timestamps and remains editable", async () => {
  const { getParticipantRegistrationState } = await import("../src/utils/participant-registration-state.js");
  const members = [{ id: "member-1", name: "Personil", position: "PASUKAN", photoKey: "photo.jpg" }];
  const request = {
    status: "REJECTED",
    roster: registrationRosterWithRejection(members, [], {
      type: "REREGISTRATION",
      reason: "Dokumen pendukung belum lengkap."
    })
  };
  const checkpoint = registrationReRegistrationCheckpoint("APPROVED", new Date(), request);
  const revisionError = registrationReRegistrationRevisionError("APPROVED", request, new Date());
  const state = getParticipantRegistrationState({
    status: "APPROVED",
    reRegistrationStatus: checkpoint.status,
    reregisteredAt: new Date(),
    reRegistrationRejectionReason: registrationRejection(request.roster).reason
  });

  assert.deepEqual(checkpoint, { status: "REJECTED", usesRequestRoster: true });
  assert.equal(revisionError, null);
  assert.equal(state.readOnly, false);
  assert.equal(state.needsRevision, true);
  assert.equal(state.reRegistrationRejected, true);
  assert.match(state.statusLabel, /Perlu Revisi/);
  assert.notEqual(state.statusLabel, "Menunggu persetujuan");
  assert.equal(state.rejectionReason, "Dokumen pendukung belum lengkap.");
  assert.deepEqual(registrationCheckpointMembers(request.roster, members), members);
});

test("a pending request stays pending even when an old approval timestamp remains", () => {
  assert.deepEqual(
    registrationReRegistrationCheckpoint("APPROVED", new Date(), {
      status: "PENDING",
      roster: { members: [{ name: "Personil" }] }
    }),
    { status: "PENDING", usesRequestRoster: true }
  );
});

test("resubmitting a rejected checkpoint after replacing one document preserves logo and roster", () => {
  const members = [
    { id: "member-1", draftId: "member-row", name: "Personil", gender: "LAKI_LAKI", position: "PASUKAN", photoKey: "photo.jpg" }
  ];
  const priorRequest = {
    status: "REJECTED",
    roster: registrationRosterWithRejection(members, [], {
      type: "REREGISTRATION",
      reason: "Dokumen pendukung belum lengkap."
    }),
    teamLogoKey: "logo-existing.jpg",
    supportingDocumentKey: "document-old.pdf"
  };
  const checkpoint = registrationReRegistrationCheckpoint("APPROVED", null, priorRequest);
  const revisionError = registrationReRegistrationRevisionError("APPROVED", priorRequest);
  const submission = registrationReRegistrationSubmission(
    "APPROVED",
    priorRequest,
    registrationSnapshotMembers(priorRequest.roster),
    priorRequest.teamLogoKey,
    "document-replaced.pdf"
  );

  assert.equal(checkpoint.usesRequestRoster, true);
  assert.equal(revisionError, null);
  assert.equal(submission.status, "PENDING");
  assert.equal(submission.teamLogoKey, "logo-existing.jpg");
  assert.equal(submission.supportingDocumentKey, "document-replaced.pdf");
  assert.deepEqual(registrationSnapshotMembers(submission.roster), members);
  assert.deepEqual(registrationRejection(submission.roster), registrationRejection(priorRequest.roster));
});

test("an approved re-registration without valid revision state cannot be resubmitted", () => {
  assert.equal(
    registrationReRegistrationRevisionError("APPROVED", {
      status: "REJECTED",
      roster: [{ name: "Member" }]
    })?.status,
    409
  );
  assert.equal(
    registrationReRegistrationRevisionError("APPROVED", {
      status: "APPROVED",
      roster: [{ name: "Member" }]
    })?.status,
    409
  );
  assert.equal(registrationReRegistrationRevisionError("APPROVED", null, new Date())?.status, 409);
  assert.equal(registrationReRegistrationRevisionError("APPROVED", {
    status: "PENDING",
    roster: { members: [], draftOnly: true }
  })?.status, 409);
  assert.equal(registrationReRegistrationRevisionError("APPROVED", {
    status: "APPROVED",
    roster: { members: [], draftOnly: true }
  }), null);
});
