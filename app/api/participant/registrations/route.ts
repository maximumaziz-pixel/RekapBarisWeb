import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireParticipant } from '@/lib/participant-api';
import { formatDateDdMmYyyy, formatEventCompetitionDates } from '@/utils/eventDates.js';

export async function GET() {
  const { user, response } = await requireParticipant();
  if (response) return response;
  try {
    const registrations = await prisma.eventRegistration.findMany({
      where: { userId: user!.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        participantName: true,
        teamName: true,
        status: true,
        scoringTierId: true,
        registrationFee: true,
        receiptNumber: true,
        receiptIssuedAt: true,
        teamLogoKey: true,
        supportingDocumentKey: true,
        reregisteredAt: true,
        reRegistrationQrToken: true,
        createdAt: true,
        user: { select: { institution: true } },
        event: {
          select: {
            id: true, name: true, category: true, institution: true, posterUrl: true, startsAt: true, location: true,
            scoringConfiguration: true, scoringFormat: { select: { configuration: true } },
          },
        },
        payments: { select: { id: true, status: true, amount: true, settledAt: true, createdAt: true, orderId: true } },
        rosterMembers: {
          select: { id: true, name: true, nisn: true, gender: true, position: true, createdAt: true, updatedAt: true },
          orderBy: { createdAt: 'asc' },
        },
        reRegistrationRequest: {
          select: { status: true, updatedAt: true },
        },
      },
    });
    const result = registrations.map(({ event, ...registration }) => {
      const configuration = event.scoringConfiguration || event.scoringFormat?.configuration;
      const configObject = configuration && typeof configuration === 'object' && !Array.isArray(configuration)
        ? configuration as Prisma.JsonObject : null;
      const eventDetails = configObject?.eventDetails && typeof configObject.eventDetails === 'object'
        ? configObject.eventDetails as Prisma.JsonObject
        : null;
      const tiers = Array.isArray(eventDetails?.registrationTiers)
        ? eventDetails.registrationTiers as Prisma.JsonArray
        : Array.isArray(configObject?.tiers) ? configObject.tiers as Prisma.JsonArray : [];
      const tier = tiers.find((item) => item !== null && typeof item === 'object'
        && !Array.isArray(item) && item.id === registration.scoringTierId);
      const normalizedTiers = tiers.map((item) => {
        const value = item !== null && typeof item === 'object' && !Array.isArray(item)
          ? item as Prisma.JsonObject
          : null;
        return value
          ? { ...value, competitionDate: formatDateDdMmYyyy(value.competitionDate as string | undefined) }
          : {};
      });
      return {
        ...registration,
        reRegistrationStatus: registration.reregisteredAt
          ? 'APPROVED'
          : registration.reRegistrationRequest?.status || null,
        event: {
          id: event.id, name: event.name, category: event.category, institution: event.institution,
          posterUrl: event.posterUrl, startsAt: event.startsAt, location: event.location,
          competitionDateRange: formatEventCompetitionDates({ tiers: normalizedTiers, startsAt: event.startsAt }),
          tiers: normalizedTiers,
        },
        scoringTierName: tier && typeof tier === 'object' && 'name' in tier && typeof tier.name === 'string'
          ? tier.name : 'Tingkat belum ditentukan',
      };
    });
    return NextResponse.json({ registrations: result });
  } catch (error) {
    console.error('Failed to load participant registrations:', error);
    return NextResponse.json({ error: 'Riwayat pendaftaran tidak dapat dimuat.' }, { status: 500 });
  }
}
