import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireParticipant } from '@/lib/participant-api';
import { formatDateDdMmYyyy, formatEventCompetitionDates } from '@/utils/eventDates.js';

function jsonObject(value: Prisma.JsonValue | null | undefined): Prisma.JsonObject | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Prisma.JsonObject : null;
}

export async function GET() {
  const { user, response } = await requireParticipant();
  if (response) return response;

  try {
    const [profile, registrations] = await Promise.all([
      prisma.user.findUnique({
        where: { id: user!.id },
        select: { name: true, email: true, phone: true, image: true, institution: true },
      }),
      prisma.eventRegistration.findMany({
        where: { userId: user!.id },
        orderBy: { createdAt: 'desc' },
        include: {
          event: {
            select: {
              id: true, name: true, category: true, institution: true, posterUrl: true,
              startsAt: true, endsAt: true, location: true, status: true,
              scoringConfiguration: true, scoringFormat: { select: { configuration: true } },
            },
          },
          payments: { select: { id: true, status: true, amount: true, settledAt: true, createdAt: true } },
        },
      }),
    ]);

    return NextResponse.json({
      profile,
      registrations: registrations.map(({ event, ...registration }) => {
        const scoring = jsonObject(event.scoringConfiguration) || jsonObject(event.scoringFormat?.configuration);
        const settings = jsonObject(scoring?.settings as Prisma.JsonValue | undefined);
        const announcement = jsonObject(settings?.announcement as Prisma.JsonValue | undefined);
        const tiers = Array.isArray(scoring?.tiers) ? scoring.tiers as Prisma.JsonArray : [];
        const eventDetails = jsonObject(scoring?.eventDetails as Prisma.JsonValue | undefined);
        const registrationTiers = Array.isArray(eventDetails?.registrationTiers)
          ? eventDetails.registrationTiers as Prisma.JsonArray
          : tiers;
        const competitionTiers = registrationTiers.map((item) => {
          const tier = jsonObject(item);
          return tier
            ? { ...tier, competitionDate: formatDateDdMmYyyy(tier.competitionDate as string | undefined) }
            : {};
        });
        const tier = tiers
          .map((item) => jsonObject(item))
          .find((item) => item?.id === registration.scoringTierId);
        const result = {
          ...registration,
          scoringTierName: typeof tier?.name === 'string' ? tier.name : 'Tingkat belum ditentukan',
          event: {
            id: event.id, name: event.name, category: event.category, institution: event.institution,
            posterUrl: event.posterUrl, startsAt: event.startsAt, endsAt: event.endsAt,
            competitionDateRange: formatEventCompetitionDates({ tiers: competitionTiers, startsAt: event.startsAt }),
            tiers: competitionTiers,
            location: event.location, status: event.status,
            announcement: announcement?.enabled && (announcement.title || announcement.message)
              ? {
                title: typeof announcement.title === 'string' && announcement.title ? announcement.title : 'Pengumuman event',
                message: typeof announcement.message === 'string' ? announcement.message : '',
              }
              : null,
          },
        };
        return result;
      }),
    });
  } catch (error) {
    console.error('Failed to load participant dashboard:', error);
    return NextResponse.json({ error: 'Ringkasan peserta tidak dapat dimuat.' }, { status: 500 });
  }
}
