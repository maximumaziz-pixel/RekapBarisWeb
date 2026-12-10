import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireParticipant } from '@/lib/participant-api';
import scoring from '@/backend/scoring.cjs';

const { scoringSummary, scoringHistoryForParticipant } = scoring;

export async function GET(_request, { params }) {
  const { user, response } = await requireParticipant();
  if (response) return response;
  const { registrationId } = await params;

  try {
    const registration = await prisma.eventRegistration.findFirst({
      where: { id: registrationId, userId: user.id },
      include: {
        event: {
          include: {
            criteria: { orderBy: { createdAt: 'asc' } },
            scoringFormat: { select: { configuration: true } },
            registrations: {
              where: { status: 'APPROVED' },
              orderBy: [{ createdAt: 'asc' }, { participantName: 'asc' }, { id: 'asc' }],
              include: { user: { select: { institution: true, image: true } } },
            },
            judgeAssignments: {
              include: { judge: { select: { id: true, name: true, username: true } } },
              orderBy: { createdAt: 'asc' },
            },
            scores: true,
          },
        },
      },
    });

    if (!registration) return NextResponse.json({ error: 'Pendaftaran tidak ditemukan.' }, { status: 404 });
    if (registration.status !== 'APPROVED') {
      return NextResponse.json({ error: 'Riwayat nilai tersedia setelah pendaftaran disetujui.' }, { status: 409 });
    }

    const event = registration.event;
    const savedConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || null;
    const tiers = Array.isArray(savedConfiguration?.tiers) && savedConfiguration.tiers.length
      ? savedConfiguration.tiers
      : [{ id: 'default', name: 'Tingkat 1', configuration: savedConfiguration }];
    const tier = tiers.find((item) => item.id === registration.scoringTierId) || tiers[0];
    if (!tier) return NextResponse.json({ error: 'Event belum memiliki tingkatan penilaian.' }, { status: 409 });

    const savedTierConfiguration = tier.configuration || savedConfiguration;
    const configuration = savedTierConfiguration ? {
      ...savedTierConfiguration,
      settings: {
        ...(savedTierConfiguration.settings || {}),
        maxPerformanceTime: tier.maxPerformanceTime ?? savedTierConfiguration.settings?.maxPerformanceTime ?? '',
      },
      judges: event.judgeAssignments.map((assignment) => ({
        id: assignment.judgeId,
        label: assignment.judge.name && assignment.judge.username
          ? `${assignment.judge.name} (${assignment.judge.username})`
          : assignment.judge.username || assignment.judge.name || assignment.judgeId,
        categoryIds: assignment.assignedCategories,
      })),
    } : savedTierConfiguration;

    const tierRegistrations = event.registrations.filter((item) =>
      (item.scoringTierId || tiers[0].id) === tier.id);
    const criteria = event.criteria.filter((item) =>
      (item.tierId || tiers[0].id) === tier.id && item.active);
    const scoringEvent = {
      ...event,
      criteria,
      registrations: tierRegistrations,
      scores: event.scores.filter((score) =>
        tierRegistrations.some((item) => item.id === score.registrationId)
        && criteria.some((item) => item.id === score.criterionId)),
      scoringConfiguration: configuration,
    };
    const summary = scoringSummary(scoringEvent);
    const assessment = scoringHistoryForParticipant(summary, registration.id, configuration, tier);

    return NextResponse.json({
      event: { id: event.id, name: event.name, posterUrl: event.posterUrl },
      registration: {
        id: registration.id,
        participantName: registration.participantName,
        teamName: registration.teamName,
      },
      assessment,
    });
  } catch (error) {
    console.error('Failed to load participant assessment history:', error);
    return NextResponse.json({ error: 'Riwayat nilai tidak dapat dimuat.' }, { status: 500 });
  }
}
