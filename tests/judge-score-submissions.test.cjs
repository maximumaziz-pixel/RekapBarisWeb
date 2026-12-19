const test = require("node:test");
const assert = require("node:assert/strict");
const {
  assertApprovedJudge,
  isAdminUnlockRole,
  assertNoUnattributedScoreConflict,
  submitJudgeScore,
  unlockJudgeScoreSubmission
} = require("../backend/judge-score-submissions.cjs");

function identity(judgeId = "judge-a", registrationId = "registration-a") {
  return { eventId: "event-a", registrationId, judgeId, tierId: "tier-a" };
}

function fakePrisma(initialSubmissions = []) {
  const state = {
    submissions: initialSubmissions.map((submission) => ({ ...submission })),
    audits: []
  };
  return {
    state,
    async $transaction(callback) {
      const pending = {
        submissions: state.submissions.map((submission) => ({ ...submission })),
        audits: [...state.audits]
      };
      const tx = {
        judgeScoreSubmission: {
          async findUnique({ where }) {
            const key = where.eventId_registrationId_judgeId_tierId;
            return pending.submissions.find((submission) => (
              submission.eventId === key.eventId
              && submission.registrationId === key.registrationId
              && submission.judgeId === key.judgeId
              && submission.tierId === key.tierId
            )) || null;
          },
          async create({ data }) {
            if (pending.submissions.some((submission) => (
              submission.eventId === data.eventId
              && submission.registrationId === data.registrationId
              && submission.judgeId === data.judgeId
              && submission.tierId === data.tierId
            ))) {
              const error = new Error("unique constraint");
              error.code = "P2002";
              throw error;
            }
            const submission = { id: `submission-${pending.submissions.length + 1}`, ...data };
            pending.submissions.push(submission);
            return submission;
          },
          async updateMany({ where, data }) {
            const submission = pending.submissions.find((item) => (
              item.id === where.id && item.locked === where.locked
            ));
            if (!submission) return { count: 0 };
            Object.assign(submission, data);
            return { count: 1 };
          }
        },
        scoringAuditLog: {
          async create({ data }) {
            pending.audits.push(data);
            return data;
          }
        }
      };
      const result = await callback(tx);
      state.submissions = pending.submissions;
      state.audits = pending.audits;
      return result;
    }
  };
}

const actor = { id: "judge-a", name: "Juri A", role: "DEWAN_JURI" };
const admin = { id: "admin-a", name: "Admin A", role: "ADMIN" };

test("Juri scoring requires an active, verified, approved account", () => {
  assert.doesNotThrow(() => assertApprovedJudge({
    ...actor, status: "ACTIVE", isVerified: true, isApproved: true, approvalStatus: "APPROVED"
  }));
  for (const changes of [
    { status: "PENDING" },
    { isVerified: false },
    { isApproved: false },
    { approvalStatus: "PENDING" },
    { role: "ADMIN" }
  ]) {
    assert.throws(() => assertApprovedJudge({
      ...actor, status: "ACTIVE", isVerified: true, isApproved: true, approvalStatus: "APPROVED", ...changes
    }), { status: 403 });
  }
});

test("legacy scores without judgeId are never attributed through matching labels", () => {
  assert.throws(() => assertNoUnattributedScoreConflict(
    [{ criterionId: "criterion-a" }],
    [{ criterionId: "criterion-a" }]
  ), { status: 409 });
  assert.doesNotThrow(() => assertNoUnattributedScoreConflict(
    [{ criterionId: "criterion-b" }],
    [{ criterionId: "criterion-a" }]
  ));
});

test("first successful Juri submission creates its own locked record and audit entry", async () => {
  const prisma = fakePrisma();
  await submitJudgeScore(prisma, {
    identity: identity(),
    actor,
    saveScores: async () => ({ saved: true })
  });

  assert.equal(prisma.state.submissions.length, 1);
  assert.equal(prisma.state.submissions[0].locked, true);
  assert.equal(prisma.state.audits[0].field, "judge-submission:submitted");
  assert.equal(prisma.state.audits[0].newValue.status, "LOCKED");
});

test("locked submission rejects a Juri write without changing audit or score state", async () => {
  const prisma = fakePrisma([{ id: "s-a", ...identity(), locked: true }]);
  let saved = false;

  await assert.rejects(submitJudgeScore(prisma, {
    identity: identity(),
    actor,
    saveScores: async () => { saved = true; }
  }), { status: 423 });
  assert.equal(saved, false);
  assert.equal(prisma.state.audits.length, 0);
});

test("only exact ADMIN role may unlock; legacy staff, Organizer, Juri, and SUPER_ADMIN are denied", async () => {
  assert.equal(isAdminUnlockRole("ADMIN"), true);
  for (const role of ["TEAM", "TIM_REKAP", "ORGANIZER", "PENYELENGGARA", "EVENT_STAFF", "DEWAN_JURI", "SUPER_ADMIN"]) {
    assert.equal(isAdminUnlockRole(role), false);
    const prisma = fakePrisma([{ id: "s-a", ...identity(), locked: true }]);
    await assert.rejects(unlockJudgeScoreSubmission(prisma, {
      identity: identity(),
      actor: { id: "actor", role },
      reason: "Koreksi"
    }), { status: 403 });
    assert.equal(prisma.state.submissions[0].locked, true);
  }
});

test("Admin unlocks only the targeted Juri submission and records reason and actor", async () => {
  const prisma = fakePrisma([
    { id: "s-a", ...identity("judge-a"), locked: true },
    { id: "s-b", ...identity("judge-b"), locked: true }
  ]);
  const opened = await unlockJudgeScoreSubmission(prisma, {
    identity: identity("judge-a"),
    actor: admin,
    reason: "Perlu koreksi nilai item 2"
  });

  assert.equal(opened.locked, false);
  assert.equal(prisma.state.submissions.find((item) => item.id === "s-a").locked, false);
  assert.equal(prisma.state.submissions.find((item) => item.id === "s-b").locked, true);
  assert.equal(prisma.state.audits[0].actorId, admin.id);
  assert.equal(prisma.state.audits[0].actorRole, "ADMIN");
  assert.equal(prisma.state.audits[0].newValue.reason, "Perlu koreksi nilai item 2");
  assert.equal(prisma.state.audits[0].oldValue.status, "LOCKED");
});

test("Juri may resubmit only after unlock; resubmission locks and appends history", async () => {
  const prisma = fakePrisma([{ id: "s-a", ...identity(), locked: true }]);
  await unlockJudgeScoreSubmission(prisma, {
    identity: identity(),
    actor: admin,
    reason: "Perlu koreksi"
  });
  await submitJudgeScore(prisma, {
    identity: identity(),
    actor,
    saveScores: async (tx) => {
      await tx.scoringAuditLog.create({
        data: {
          eventId: "event-a",
          registrationId: "registration-a",
          actorId: actor.id,
          field: "score:criterion-a",
          oldValue: { value: 10 },
          newValue: { value: 15 }
        }
      });
    }
  });

  assert.equal(prisma.state.submissions[0].locked, true);
  assert.deepEqual(prisma.state.audits.map((entry) => entry.field), [
    "judge-submission:unlocked",
    "score:criterion-a",
    "judge-submission:resubmitted"
  ]);
  assert.deepEqual(prisma.state.audits[1].oldValue, { value: 10 });
  assert.deepEqual(prisma.state.audits[1].newValue, { value: 15 });
  assert.equal(prisma.state.audits[2].oldValue.status, "UNLOCKED");
  assert.equal(prisma.state.audits[2].newValue.status, "LOCKED");
});

test("failed score persistence rolls back the new submission and audit together", async () => {
  const prisma = fakePrisma();
  await assert.rejects(submitJudgeScore(prisma, {
    identity: identity(),
    actor,
    saveScores: async () => { throw new Error("score storage failed"); }
  }), /score storage failed/);

  assert.equal(prisma.state.submissions.length, 0);
  assert.equal(prisma.state.audits.length, 0);
});

test("failed resubmission cannot leave the unlocked state changed", async () => {
  const prisma = fakePrisma([{ id: "s-a", ...identity(), locked: false }]);
  await assert.rejects(submitJudgeScore(prisma, {
    identity: identity(),
    actor,
    saveScores: async () => { throw new Error("score storage failed"); }
  }), /score storage failed/);

  assert.equal(prisma.state.submissions[0].locked, false);
  assert.equal(prisma.state.audits.length, 0);
});
