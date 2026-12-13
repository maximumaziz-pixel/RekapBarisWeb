import { auth } from '../../../../auth';
import { prisma } from '../../../../lib/prisma';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildJudgeScoringForm, ZERO_SCORE_REASONS } from '../scoring-config.js';

export const runtime = 'nodejs';
const scoreRequestSchema = z.object({
  eventId: z.string().trim().min(1).max(128),
  participantId: z.string().trim().min(1).max(128),
  performanceTime: z.string().regex(/^\d{2}:[0-5]\d$/).optional(),
  scores: z.array(z.object({
    criterionId: z.string().trim().min(1).max(128),
    value: z.number().int().safe(),
    zeroReason: z.string().trim().max(100).optional(),
  }).strict()).max(500),
}).strict();

async function getVerifiedJudge() {
  const session = await auth();
  if (!session?.user?.id) {
    return { response: NextResponse.json({ error: 'Silakan masuk untuk melanjutkan.' }, { status: 401 }) };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, username: true, email: true, institution: true, role: true, status: true, isVerified: true, isApproved: true, approvalStatus: true },
  });
  if (!user || user.role !== 'DEWAN_JURI') {
    return { response: NextResponse.json({ error: 'Akses khusus Dewan Juri.' }, { status: 403 }) };
  }
  if (!user.isVerified || !user.isApproved || user.approvalStatus !== 'APPROVED' || user.status !== 'ACTIVE') {
    return { response: NextResponse.json({ error: 'Akun Dewan Juri belum aktif atau belum disetujui.' }, { status: 403 }) };
  }
  return { user };
}

async function loadScoringContext(
  eventId: string,
  participantId: string,
  user: { id: string; name: string | null; username: string | null },
) {
  const registration = await prisma.eventRegistration.findFirst({
    where: { id: participantId, eventId, status: 'APPROVED', event: { status: 'APPROVED' } },
    select: {
      id: true,
      eventId: true,
      participantName: true,
      teamName: true,
      scoringTierId: true,
      scoringTime: true,
      createdAt: true,
      event: {
        select: {
          id: true,
          name: true,
          institution: true,
          startsAt: true,
          scoringConfiguration: true,
          scoringFormat: { select: { configuration: true } },
          judgeAssignments: {
            where: { judgeId: user.id },
            select: { judgeId: true, assignedCategories: true },
          },
          criteria: {
            where: { active: true },
            orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
            select: { id: true, tierId: true, categoryId: true, categoryName: true, name: true, weight: true, minScore: true, maxScore: true, active: true },
          },
        },
      },
    },
  });
  if (!registration) return { error: 'Peserta tidak terdaftar atau event belum aktif.' };

  const form = buildJudgeScoringForm(registration.event, registration, user);
  if ('error' in form) return { error: form.error, status: 409 };
  const rawScoringConfiguration = registration.event.scoringConfiguration
    || registration.event.scoringFormat?.configuration;
  const configuredTiers: unknown[] = rawScoringConfiguration
    && typeof rawScoringConfiguration === 'object'
    && !Array.isArray(rawScoringConfiguration)
    && Array.isArray(rawScoringConfiguration.tiers)
    ? rawScoringConfiguration.tiers
    : [];
  const scoresLocked = configuredTiers.some((tier) => (
    tier !== null
    && typeof tier === 'object'
    && !Array.isArray(tier)
    && 'id' in tier
    && tier.id === form.tierId
    && 'scoresLocked' in tier
    && tier.scoresLocked === true
  ));

  const scores = await prisma.competitionScore.findMany({
    where: {
      eventId,
      registrationId: registration.id,
      judgeId: user.id,
      criterionId: { in: form.fields.map((field) => field.id) },
    },
    select: { criterionId: true, judgeLabel: true, value: true, zeroReason: true },
  });
  const voiceNote = await prisma.judgeVoiceNote.findFirst({
    where: {
      eventId,
      registrationId: registration.id,
      judgeId: user.id,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true, originalName: true, mimeType: true, createdAt: true },
  });

  return { registration, form, scores, scoresLocked, voiceNote };
}

export async function GET(request: Request) {
  try {
    const judgeResult = await getVerifiedJudge();
    if ('response' in judgeResult) return judgeResult.response;

    const url = new URL(request.url);
    const eventId = url.searchParams.get('eventId') || '';
    const participantId = url.searchParams.get('participantId') || '';
    if (!eventId || !participantId) {
      return NextResponse.json({ error: 'eventId dan participantId wajib diisi.' }, { status: 400 });
    }

    const context = await loadScoringContext(eventId, participantId, judgeResult.user);
    if ('error' in context) {
      return NextResponse.json({ error: context.error }, { status: context.status || 404 });
    }

    const { registration, form, scores, scoresLocked, voiceNote } = context;
    return NextResponse.json({
      event: {
        id: registration.event.id,
        name: registration.event.name,
        institution: registration.event.institution,
        startsAt: registration.event.startsAt?.toISOString() || null,
        tierName: form.tierName,
        tierId: form.tierId,
        scoresLocked,
      },
      participant: {
        id: registration.id,
        name: registration.participantName,
        teamName: registration.teamName,
        number: await prisma.eventRegistration.count({
          where: {
            eventId,
            status: 'APPROVED',
            OR: [
              { createdAt: { lt: registration.createdAt } },
              { createdAt: registration.createdAt, participantName: { lt: registration.participantName } },
              {
                createdAt: registration.createdAt,
                participantName: registration.participantName,
                id: { lt: registration.id },
              },
            ],
          },
        }).then((count) => count + 1),
        scoringTime: form.timeAssigned ? registration.scoringTime : null,
      },
      judge: { id: judgeResult.user.id, name: judgeResult.user.name, username: judgeResult.user.username, label: form.judgeLabel },
      sections: form.sections,
      fields: form.fields,
      scoreColumnCount: form.scoreColumnCount,
      scoreColumnLabels: form.scoreColumnLabels,
      timeAssigned: form.timeAssigned,
      maxPerformanceTime: form.maxPerformanceTime,
      savedScores: scores.map(({ criterionId, value, zeroReason }) => ({ criterionId, value, zeroReason })),
      voiceNote: voiceNote ? {
        ...voiceNote,
        audioUrl: `/api/juri/voice-notes/${encodeURIComponent(voiceNote.id)}/audio`,
      } : null,
      zeroScoreReasons: ZERO_SCORE_REASONS,
    });
  } catch (error) {
    console.error('Gagal memuat konfigurasi penilaian Dewan Juri.', error);
    return NextResponse.json({ error: 'Konfigurasi penilaian tidak dapat dimuat saat ini.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const judgeResult = await getVerifiedJudge();
    if ('response' in judgeResult) return judgeResult.response;

    let requestBody: unknown;
    let uploadedVoiceNote: File | null = null;
    try {
      if (request.headers.get('content-type')?.includes('multipart/form-data')) {
        const formData = await request.formData();
        const scores = formData.get('scores');
        const eventId = formData.get('eventId');
        const participantId = formData.get('participantId');
        if (typeof scores !== 'string' || typeof eventId !== 'string' || typeof participantId !== 'string') {
          return NextResponse.json({ error: 'Data penilaian atau voice note tidak lengkap.' }, { status: 400 });
        }
        const voiceNote = formData.get('voiceNote');
        if (!(voiceNote instanceof File)) {
          return NextResponse.json({ error: 'File voice note tidak ditemukan.' }, { status: 400 });
        }
        uploadedVoiceNote = voiceNote;
        requestBody = { eventId, participantId, scores: JSON.parse(scores) };
      } else {
        requestBody = await request.json();
      }
    } catch {
      return NextResponse.json({ error: 'Format data penilaian tidak valid.' }, { status: 400 });
    }
    const parsedRequest = scoreRequestSchema.safeParse(requestBody);
    if (!parsedRequest.success) {
      return NextResponse.json({ error: parsedRequest.error.issues[0]?.message || 'Data nilai tidak valid.' }, { status: 400 });
    }
    const { eventId, participantId, performanceTime, scores: submittedScores } = parsedRequest.data;

    const context = await loadScoringContext(eventId, participantId, judgeResult.user);
    if ('error' in context) {
      return NextResponse.json({ error: context.error }, { status: context.status || 404 });
    }
    const { registration, form, scoresLocked } = context;
    if (scoresLocked) {
      return NextResponse.json({ error: `Nilai tingkat ${form.tierName} sedang terkunci final.` }, { status: 409 });
    }
    if (form.timeAssigned && !performanceTime) {
      return NextResponse.json({ error: 'Waktu tampil hanya dapat diinput manual oleh Admin.' }, { status: 403 });
    }
    if (!form.timeAssigned && performanceTime !== undefined) {
      return NextResponse.json({ error: 'Waktu tampil hanya dapat diinput manual oleh Admin.' }, { status: 403 });
    }
    const maximumMatch = /^(\d{2}):([0-5]\d)$/.exec(form.maxPerformanceTime || '');
    const performanceMatch = /^(\d{2}):([0-5]\d)$/.exec(performanceTime || '');
    if (maximumMatch && performanceMatch) {
      const maximumSeconds = Number(maximumMatch[1]) * 60 + Number(maximumMatch[2]);
      const durationSeconds = Number(performanceMatch[1]) * 60 + Number(performanceMatch[2]);
      if (durationSeconds > maximumSeconds) {
        return NextResponse.json({ error: `Waktu tampil tidak boleh melebihi ${form.maxPerformanceTime}.` }, { status: 400 });
      }
    }

    const expectedFields = new Map(form.fields.map((field) => [field.id, field]));
    const submittedIds = new Set();
    for (const score of submittedScores) {
      if (submittedIds.has(score.criterionId)) {
        return NextResponse.json({ error: 'Daftar nilai mengandung item tidak valid atau ganda.' }, { status: 400 });
      }
      const field = expectedFields.get(score.criterionId);
      if (!field) {
        return NextResponse.json({ error: 'Daftar nilai berisi item yang tidak ditugaskan kepada juri ini.' }, { status: 403 });
      }
      if (!Number.isSafeInteger(score.value) || (score.value !== 0 && score.value < field.minScore) || score.value > field.maxScore) {
        return NextResponse.json({
          error: `Nilai ${field.name} harus 0 (tidak dilaksanakan) atau bilangan bulat antara ${field.minScore} dan ${field.maxScore}.`,
        }, { status: 400 });
      }
      if (field.scoreOptions.length && score.value !== 0
        && !field.scoreOptions.some((option) => option.value === score.value)) {
        return NextResponse.json({ error: `Nilai ${field.name} tidak sesuai pilihan nilai yang dikonfigurasi.` }, { status: 400 });
      }
      if (score.value === 0 && !ZERO_SCORE_REASONS.includes(score.zeroReason || '')) {
        return NextResponse.json({ error: `Pilih alasan nilai 0 untuk ${field.name}.` }, { status: 400 });
      }
      if (score.value !== 0 && score.zeroReason !== undefined) {
        return NextResponse.json({ error: `Alasan nilai 0 hanya boleh diisi ketika nilai ${field.name} adalah 0.` }, { status: 400 });
      }
      submittedIds.add(score.criterionId);
    }
    if (submittedIds.size !== expectedFields.size) {
      return NextResponse.json({ error: 'Semua item penilaian yang ditugaskan wajib diisi.' }, { status: 400 });
    }

    if (uploadedVoiceNote) {
      const backendBase = process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:3000';
      const forwardedForm = new FormData();
      forwardedForm.set('scores', JSON.stringify(submittedScores));
      forwardedForm.set('voiceNote', uploadedVoiceNote, uploadedVoiceNote.name);
      const upstream = await fetch(new URL(
        `/api/juri/scoring/${encodeURIComponent(eventId)}/${encodeURIComponent(participantId)}?tierId=${encodeURIComponent(form.tierId || 'default')}`,
        backendBase,
      ), {
        method: 'POST',
        headers: { cookie: request.headers.get('cookie') || '' },
        body: forwardedForm,
        cache: 'no-store',
      });
      const result = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        return NextResponse.json(
          { error: result.error || 'Penilaian dan voice note tidak berhasil disimpan.' },
          { status: upstream.status },
        );
      }
      revalidatePath('/juri/dashboard');
      return NextResponse.json(result, { status: upstream.status });
    }

    await prisma.$transaction(async (transaction) => {
      const existingScores = await transaction.competitionScore.findMany({
        where: {
          registrationId: registration.id,
          judgeId: judgeResult.user.id,
          criterionId: { in: submittedScores.map((score) => score.criterionId) },
        },
        select: { criterionId: true, value: true, zeroReason: true },
      });
      const existingByCriterion = new Map(existingScores.map((score) => [score.criterionId, score]));
      const savedAt = new Date();
      const auditLogs: Prisma.ScoringAuditLogCreateManyInput[] = [];
      const scoreRows = submittedScores.map((score) => {
        const nextReason = score.zeroReason || null;
        const existing = existingByCriterion.get(score.criterionId);
        if (existing?.value !== score.value || (existing?.zeroReason || null) !== nextReason) {
          auditLogs.push({
            eventId,
            tierId: form.tierId,
            registrationId: registration.id,
            criterionId: score.criterionId,
            actorId: judgeResult.user.id,
            actorName: judgeResult.user.name || judgeResult.user.username || judgeResult.user.id,
            actorRole: 'DEWAN_JURI',
            field: `score:${score.criterionId}`,
            oldValue: { value: existing?.value ?? null, zeroReason: existing?.zeroReason ?? null },
            newValue: { value: score.value, zeroReason: nextReason },
          });
        }
        return { ...score, nextReason };
      });
      if (scoreRows.length) {
        await transaction.$executeRaw(Prisma.sql`
          INSERT INTO "CompetitionScore"
            ("id", "eventId", "registrationId", "criterionId", "judgeId", "judgeLabel", "value", "zeroReason", "createdAt", "updatedAt")
          VALUES ${Prisma.join(scoreRows.map((score) => Prisma.sql`
            (${randomUUID()}, ${eventId}, ${registration.id}, ${score.criterionId},
              ${judgeResult.user.id}, ${form.judgeLabel}, ${score.value}, ${score.nextReason}, ${savedAt}, ${savedAt})
          `))}
          ON CONFLICT ("registrationId", "criterionId", "judgeId")
          DO UPDATE SET
            "value" = EXCLUDED."value",
            "zeroReason" = EXCLUDED."zeroReason",
            "updatedAt" = EXCLUDED."updatedAt"
        `);
      }
      if (auditLogs.length) await transaction.scoringAuditLog.createMany({ data: auditLogs });
      if (form.timeAssigned) {
        await transaction.eventRegistration.update({
          where: { id: registration.id },
          data: { scoringTime: performanceTime },
        });
      }
    });

    revalidatePath('/juri/dashboard');
    let realtimeUpdated = false;
    try {
      const token = process.env.SCORING_INTERNAL_TOKEN || process.env.JWT_SECRET;
      if (!token || token.length < 32) throw new Error('SCORING_INTERNAL_TOKEN atau JWT_SECRET belum dikonfigurasi.');
      const apiUrl = process.env.SCORING_INTERNAL_API_URL || `http://127.0.0.1:${process.env.PORT || 3000}/api/internal/scoring/updated`;
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ eventId }),
        signal: AbortSignal.timeout(3000),
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`Layanan real-time merespons HTTP ${response.status}.`);
      realtimeUpdated = true;
    } catch (error) {
      console.error('Nilai berhasil disimpan, tetapi sinyal real-time gagal dikirim.', error);
    }

    return NextResponse.json({
      message: realtimeUpdated
        ? 'Nilai berhasil disimpan dan rekap Admin diperbarui.'
        : 'Nilai tersimpan, tetapi pembaruan real-time Admin gagal. Muat ulang rekap secara manual.',
      realtimeUpdated,
    }, { status: realtimeUpdated ? 200 : 202 });
  } catch (error) {
    console.error('Gagal menyimpan nilai Dewan Juri.', error);
    return NextResponse.json({ error: 'Nilai tidak dapat disimpan saat ini.' }, { status: 500 });
  }
}
