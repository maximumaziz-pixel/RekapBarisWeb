import { auth } from '../../../../auth';
import { prisma } from '../../../../lib/prisma';
import { NextResponse } from 'next/server';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function categoryGroup(value: string) {
  const normalized = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleUpperCase('id-ID');
  if (normalized.includes('DANTON')) return 'DANTON';
  if (normalized.includes('KOSTUM')) return 'KOSTUM';
  if (normalized.includes('VARFOR') || normalized.includes('VARIASI') || normalized.includes('FORMASI')) return 'VARFOR';
  if (normalized.includes('PBB')) return 'PBB';
  return normalized;
}

function criterionIsAssigned(assignedCategories: Set<string>, categoryId: string, categoryName: string) {
  const normalize = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleUpperCase('id-ID');
  if (assignedCategories.has(normalize(categoryId)) || assignedCategories.has(normalize(categoryName))) return true;
  const legacyGroups = new Set([...assignedCategories].filter((value) =>
    ['PBB', 'VARFOR', 'DANTON', 'KOSTUM'].includes(value)));
  return [categoryId, categoryName]
    .map(categoryGroup)
    .some((group) => legacyGroups.has(group));
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { participantId, judgeId, pbbScore, varforScore, dantonScore } = body;
    const timeScore = body.timeScore ?? 0;
    const kostumScore = body.kostumScore ?? 0;
    const criteriaScores = body.criteria ?? {};
    const scores = { pbbScore, varforScore, dantonScore, kostumScore, timeScore };

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: { code: 'UNAUTHENTICATED', message: 'Silakan masuk untuk mengirim nilai.' } }, { status: 401 });
    }

    if (typeof participantId !== 'string' || !UUID_PATTERN.test(participantId)) {
      return NextResponse.json({ error: { code: 'INVALID_PARTICIPANT_ID', message: 'participantId harus berupa UUID.' } }, { status: 400 });
    }
    if (judgeId !== undefined && judgeId !== session.user.id) {
      return NextResponse.json({ error: { code: 'JUDGE_ID_MISMATCH', message: 'Nilai hanya dapat dikirim oleh akun juri yang sedang masuk.' } }, { status: 403 });
    }
    const invalidFields = Object.entries(scores).filter(([, value]) => !Number.isSafeInteger(value)).map(([key]) => key);
    if (invalidFields.length) {
      return NextResponse.json({
        error: { code: 'INTEGER_REQUIRED', message: 'Seluruh nilai score harus bilangan bulat.', details: invalidFields },
      }, { status: 422 });
    }

    const judge = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, role: true, status: true, isVerified: true, isApproved: true, approvalStatus: true },
    });
    if (!judge || judge.role !== 'DEWAN_JURI') {
      return NextResponse.json({ error: { code: 'JUDGE_ROLE_REQUIRED', message: 'Akses khusus Dewan Juri.' } }, { status: 403 });
    }
    if (!judge.isVerified || !judge.isApproved || judge.approvalStatus !== 'APPROVED' || judge.status !== 'ACTIVE') {
      return NextResponse.json({ error: { code: 'JUDGE_NOT_APPROVED', message: 'Akun Dewan Juri belum aktif atau belum disetujui.' } }, { status: 403 });
    }
    if (timeScore !== 0) {
      return NextResponse.json({
        error: { code: 'TIME_ENTRY_ADMIN_ONLY', message: 'Waktu tampil hanya dapat diinput manual oleh Admin.' },
      }, { status: 403 });
    }

    const participant = await prisma.participant.findUnique({
      where: { id: participantId },
      select: { id: true, eventId: true },
    });
    if (!participant) {
      return NextResponse.json({ error: { code: 'PARTICIPANT_NOT_FOUND', message: 'Peserta tidak ditemukan.' } }, { status: 404 });
    }

    const assignment = await prisma.judgeAssignment.findUnique({
      where: { eventId_judgeId: { eventId: participant.eventId, judgeId: judge.id } },
      select: { assignedCategories: true },
    });
    if (!assignment) {
      return NextResponse.json({ error: { code: 'JUDGE_NOT_ASSIGNED', message: 'Akun juri belum ditugaskan pada event ini.' } }, { status: 403 });
    }
    const assignedCategoryValues = new Set(assignment.assignedCategories.map((value) =>
      value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleUpperCase('id-ID')));
    const assignedGroups = new Set([...assignedCategoryValues]
      .filter((value) => ['PBB', 'VARFOR', 'DANTON', 'KOSTUM'].includes(value)));
    if (!criteriaScores || typeof criteriaScores !== 'object' || Array.isArray(criteriaScores)
      || Object.keys(criteriaScores).length > 500
      || Object.values(criteriaScores).some((value) => typeof value !== 'number' || !Number.isSafeInteger(value))) {
      return NextResponse.json({ error: { code: 'INVALID_CRITERIA', message: 'Nilai tiap kriteria harus berupa objek berisi bilangan bulat.' } }, { status: 400 });
    }
    const criterionIds = Object.keys(criteriaScores);
    if (criterionIds.length) {
      const criteria = await prisma.scoringCriterion.findMany({
        where: { eventId: participant.eventId, active: true, id: { in: criterionIds } },
        select: { id: true, categoryId: true, categoryName: true, minScore: true, maxScore: true },
      });
      const criteriaById = new Map(criteria.map((criterion) => [criterion.id, criterion]));
      for (const [criterionId, value] of Object.entries(criteriaScores)) {
        if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
          return NextResponse.json({ error: { code: 'INVALID_CRITERIA', message: 'Nilai tiap kriteria harus berupa bilangan bulat.' } }, { status: 400 });
        }
        const criterion = criteriaById.get(criterionId);
        if (!criterion) {
          return NextResponse.json({ error: { code: 'CRITERION_NOT_FOUND', message: 'Daftar nilai memuat kriteria yang tidak aktif pada event ini.' } }, { status: 400 });
        }
        if (!criterionIsAssigned(assignedCategoryValues, criterion.categoryId, criterion.categoryName)) {
          return NextResponse.json({ error: { code: 'UNASSIGNED_CRITERION', message: 'Juri tidak ditugaskan pada kategori kriteria ini.' } }, { status: 403 });
        }
        if (value !== 0 && (value < criterion.minScore || value > criterion.maxScore)) {
          return NextResponse.json({ error: { code: 'SCORE_OUT_OF_RANGE', message: `Nilai kriteria harus berada pada rentang ${criterion.minScore} sampai ${criterion.maxScore}.` } }, { status: 400 });
        }
      }
    }
    const requestedCategoryScores = [
      ['pbbScore', 'PBB'],
      ['varforScore', 'VARFOR'],
      ['dantonScore', 'DANTON'],
      ['kostumScore', 'KOSTUM'],
    ] as const;
    const unauthorizedScoreFields = requestedCategoryScores
      .filter(([field, category]) => scores[field] !== 0 && !assignedGroups.has(category))
      .map(([field]) => field);
    if (unauthorizedScoreFields.length) {
      return NextResponse.json({
        error: { code: 'UNASSIGNED_CATEGORY', message: 'Nilai mencakup kategori yang tidak ditugaskan kepada juri ini.', details: unauthorizedScoreFields },
      }, { status: 403 });
    }

    const data = await prisma.score.upsert({
      where: { participantId_judgeId: { participantId, judgeId: judge.id } },
      create: {
        eventId: participant.eventId,
        participantId,
        judgeId: judge.id,
        pbbScore,
        variationScore: varforScore,
        dantonScore,
        kostumScore,
        timeScore,
        criteria: criteriaScores,
        totalScore: pbbScore + varforScore + dantonScore + kostumScore,
      },
      update: {
        pbbScore,
        variationScore: varforScore,
        dantonScore,
        kostumScore,
        timeScore,
        criteria: criteriaScores,
        totalScore: pbbScore + varforScore + dantonScore + kostumScore,
      },
    });

    return NextResponse.json({ message: 'Nilai juri berhasil disimpan.', data }, { status: 201 });
  } catch (error) {
    console.error('Gagal menyimpan nilai juri.', error);
    return NextResponse.json({
      error: { code: 'INTERNAL_SERVER_ERROR', message: 'Nilai tidak dapat disimpan.' },
    }, { status: 500 });
  }
}
