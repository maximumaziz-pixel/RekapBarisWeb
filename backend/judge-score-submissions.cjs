function submissionError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function assertApprovedJudge(user) {
  if (user?.role !== "DEWAN_JURI"
    || user.status !== "ACTIVE"
    || user.isVerified !== true
    || user.isApproved !== true
    || user.approvalStatus !== "APPROVED") {
    throw submissionError(403, "Akun Dewan Juri belum disetujui untuk melakukan penilaian.");
  }
}

function assertNoUnattributedScoreConflict(scores, legacyScores) {
  const legacyCriterionIds = new Set(legacyScores.map((score) => score.criterionId));
  if (scores.some((score) => legacyCriterionIds.has(score.criterionId))) {
    throw submissionError(409, "Nilai historis tanpa identitas Juri ditemukan pada item ini. Minta Admin merekonsiliasi data sebelum mengirim penilaian.");
  }
}

function isAdminUnlockRole(role) {
  return role === "ADMIN";
}

function assertAdminUnlockRole(role) {
  if (!isAdminUnlockRole(role)) {
    throw submissionError(403, "Hanya Admin yang dapat membuka kembali penilaian Juri.");
  }
}

function identityWhere(identity) {
  return {
    eventId_registrationId_judgeId_tierId: {
      eventId: identity.eventId,
      registrationId: identity.registrationId,
      judgeId: identity.judgeId,
      tierId: identity.tierId
    }
  };
}

async function submitJudgeScore(prisma, { identity, actor, saveScores }) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.judgeScoreSubmission.findUnique({
      where: identityWhere(identity)
    });
    if (existing?.locked) {
      throw submissionError(423, "Penilaian ini sudah dikirim dan terkunci. Minta Admin membuka submission untuk koreksi.");
    }

    const submittedAt = new Date();
    let submission;
    const isResubmission = Boolean(existing);
    if (existing) {
      const claimed = await tx.judgeScoreSubmission.updateMany({
        where: { id: existing.id, locked: false },
        data: { locked: true, submittedAt }
      });
      if (claimed.count !== 1) {
        throw submissionError(423, "Penilaian ini sudah dikirim dan terkunci. Muat ulang sebelum mencoba kembali.");
      }
      submission = { ...existing, locked: true, submittedAt };
    } else {
      try {
        submission = await tx.judgeScoreSubmission.create({
          data: { ...identity, locked: true, submittedAt }
        });
      } catch (error) {
        if (error.code === "P2002") {
          throw submissionError(423, "Penilaian ini baru saja dikirim dan terkunci. Muat ulang sebelum mencoba kembali.");
        }
        throw error;
      }
    }

    const result = await saveScores(tx, submission);
    await tx.scoringAuditLog.create({
      data: {
        eventId: identity.eventId,
        tierId: identity.tierId,
        registrationId: identity.registrationId,
        actorId: actor.id,
        actorName: actor.name || actor.username || actor.id,
        actorRole: actor.role,
        field: isResubmission ? "judge-submission:resubmitted" : "judge-submission:submitted",
        oldValue: {
          submissionId: submission.id,
          status: isResubmission ? "UNLOCKED" : "NOT_SUBMITTED"
        },
        newValue: {
          submissionId: submission.id,
          judgeId: identity.judgeId,
          status: "LOCKED",
          submittedAt: submittedAt.toISOString()
        }
      }
    });
    return { submission, result };
  });
}

async function unlockJudgeScoreSubmission(prisma, { identity, actor, reason }) {
  assertAdminUnlockRole(actor.role);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.judgeScoreSubmission.findUnique({
      where: identityWhere(identity)
    });
    if (!existing) throw submissionError(404, "Submission Juri tidak ditemukan.");
    if (!existing.locked) throw submissionError(409, "Submission Juri sudah terbuka untuk koreksi.");

    const unlocked = await tx.judgeScoreSubmission.updateMany({
      where: { id: existing.id, locked: true },
      data: { locked: false }
    });
    if (unlocked.count !== 1) {
      throw submissionError(409, "Status submission berubah. Muat ulang sebelum mencoba kembali.");
    }
    await tx.scoringAuditLog.create({
      data: {
        eventId: identity.eventId,
        tierId: identity.tierId,
        registrationId: identity.registrationId,
        actorId: actor.id,
        actorName: actor.name || actor.username || actor.id,
        actorRole: actor.role,
        field: "judge-submission:unlocked",
        oldValue: {
          submissionId: existing.id,
          judgeId: identity.judgeId,
          status: "LOCKED"
        },
        newValue: {
          submissionId: existing.id,
          judgeId: identity.judgeId,
          status: "UNLOCKED",
          reason
        }
      }
    });
    return { ...existing, locked: false };
  });
}

module.exports = {
  assertApprovedJudge,
  assertAdminUnlockRole,
  assertNoUnattributedScoreConflict,
  identityWhere,
  isAdminUnlockRole,
  submitJudgeScore,
  unlockJudgeScoreSubmission
};
