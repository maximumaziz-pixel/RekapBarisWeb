import { randomUUID } from 'node:crypto';
import { Router } from 'express';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value) {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function isInteger(value) {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function categoryGroup(value) {
  const normalized = String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleUpperCase('id-ID');
  if (normalized.includes('DANTON')) return 'DANTON';
  if (normalized.includes('KOSTUM')) return 'KOSTUM';
  if (normalized.includes('VARFOR') || normalized.includes('VARIASI') || normalized.includes('FORMASI')) return 'VARFOR';
  if (normalized.includes('PBB')) return 'PBB';
  return normalized;
}

function error(response, status, code, message, details) {
  return response.status(status).json({
    error: { code, message, ...(details ? { details } : {}) },
  });
}

export function createScoringRouter({ prisma }) {
  const router = Router();

  router.post('/submit', async (request, response, next) => {
    const {
      participantId,
      judgeId,
      pbbScore,
      varforScore,
      dantonScore,
      kostumScore = 0,
      criteria = {},
    } = request.body || {};
    const timeScore = request.body?.timeScore ?? 0;

    if (!isUuid(participantId)) {
      return error(response, 400, 'INVALID_PARTICIPANT_ID', 'participantId harus berupa UUID yang valid.');
    }
    if (!isUuid(judgeId)) {
      return error(response, 400, 'INVALID_JUDGE_ID', 'judgeId harus berupa UUID yang valid.');
    }

    const scoreFields = { pbbScore, varforScore, dantonScore, kostumScore, timeScore };
    const invalidFields = Object.entries(scoreFields)
      .filter(([, value]) => !isInteger(value))
      .map(([field]) => field);
    if (invalidFields.length > 0) {
      return error(
        response,
        422,
        'INTEGER_REQUIRED',
        'Seluruh nilai score harus berupa bilangan bulat.',
        invalidFields,
      );
    }

    try {
      const participant = await prisma.participant.findUnique({
        where: { id: participantId },
        select: { id: true, eventId: true },
      });
      if (!participant) {
        return error(response, 404, 'PARTICIPANT_NOT_FOUND', 'Peserta tidak ditemukan.');
      }

      const judge = await prisma.user.findUnique({
        where: { id: judgeId },
        select: { id: true, role: true, status: true, isVerified: true, isApproved: true, approvalStatus: true },
      });
      if (!judge) {
        return error(response, 404, 'JUDGE_NOT_FOUND', 'Akun juri tidak ditemukan.');
      }
      if (judge.role !== 'DEWAN_JURI' || !judge.isVerified || !judge.isApproved
        || judge.approvalStatus !== 'APPROVED' || judge.status !== 'ACTIVE') {
        return error(response, 403, 'JUDGE_ROLE_REQUIRED', 'Hanya akun Dewan Juri aktif dan terverifikasi yang dapat mengirim nilai.');
      }
      if (timeScore !== 0) {
        return error(response, 403, 'TIME_ENTRY_ADMIN_ONLY', 'Waktu tampil hanya dapat diinput manual oleh Admin.');
      }

      const assignment = await prisma.judgeAssignment.findUnique({
        where: { eventId_judgeId: { eventId: participant.eventId, judgeId: judge.id } },
        select: { assignedCategories: true },
      });
      if (!assignment) {
        return error(response, 403, 'JUDGE_NOT_ASSIGNED', 'Akun juri belum ditugaskan pada event ini.');
      }

      const normalize = (value) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleUpperCase('id-ID');
      const assignedCategoryValues = new Set(assignment.assignedCategories.map(normalize));
      const assignedGroups = new Set([...assignedCategoryValues]
        .filter((value) => ['PBB', 'VARFOR', 'DANTON', 'KOSTUM'].includes(value)));
      const categoryScores = [
        ['pbbScore', pbbScore, 'PBB'],
        ['varforScore', varforScore, 'VARFOR'],
        ['dantonScore', dantonScore, 'DANTON'],
        ['kostumScore', kostumScore, 'KOSTUM'],
      ];
      const unauthorizedFields = categoryScores
        .filter(([, value, category]) => value !== 0 && !assignedGroups.has(category))
        .map(([field]) => field);
      if (unauthorizedFields.length) {
        return error(response, 403, 'UNASSIGNED_CATEGORY', 'Nilai mencakup kategori yang tidak ditugaskan kepada juri ini.', unauthorizedFields);
      }
      if (!criteria || typeof criteria !== 'object' || Array.isArray(criteria)
        || Object.values(criteria).some((value) => !isInteger(value))) {
        return error(response, 400, 'INVALID_CRITERIA', 'Nilai tiap kriteria harus berupa objek berisi bilangan bulat.');
      }
      const criterionIds = Object.keys(criteria);
      if (criterionIds.length) {
        const eventCriteria = await prisma.scoringCriterion.findMany({
          where: { eventId: participant.eventId, active: true, id: { in: criterionIds } },
          select: { id: true, categoryId: true, minScore: true, maxScore: true },
        });
        const byId = new Map(eventCriteria.map((criterion) => [criterion.id, criterion]));
        for (const [criterionId, value] of Object.entries(criteria)) {
          const criterion = byId.get(criterionId);
          if (!criterion) return error(response, 400, 'CRITERION_NOT_FOUND', 'Daftar nilai memuat kriteria yang tidak aktif pada event ini.');
          if (!assignedCategoryValues.has(normalize(criterion.categoryId))
            && !assignedGroups.has(categoryGroup(criterion.categoryId))) {
            return error(response, 403, 'UNASSIGNED_CRITERION', 'Juri tidak ditugaskan pada kategori kriteria ini.');
          }
          if (value < criterion.minScore || value > criterion.maxScore) {
            return error(response, 400, 'SCORE_OUT_OF_RANGE', `Nilai kriteria harus berada pada rentang ${criterion.minScore} sampai ${criterion.maxScore}.`);
          }
        }
      }

      const totalScore = pbbScore + varforScore + dantonScore + kostumScore;
      const saved = await prisma.score.upsert({
        where: { participantId_judgeId: { participantId, judgeId } },
        create: {
          id: randomUUID(),
          eventId: participant.eventId,
          participantId,
          judgeId,
          pbbScore,
          variationScore: varforScore,
          dantonScore,
          kostumScore,
          timeScore,
          criteria,
          totalScore,
        },
        update: {
          pbbScore,
          variationScore: varforScore,
          dantonScore,
          kostumScore,
          timeScore,
          criteria,
          totalScore,
        },
      });

      if (typeof response.app.locals.broadcastLeaderboard === 'function') {
        response.app.locals.broadcastLeaderboard(participant.eventId).catch(() => {});
      }

      return response.status(201).json({
        message: 'Nilai juri berhasil disimpan.',
        data: saved,
      });
    } catch (databaseError) {
      return next(databaseError);
    }
  });

  return router;
}
