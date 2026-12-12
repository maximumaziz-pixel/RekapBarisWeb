import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireParticipant } from '@/lib/participant-api';
import { formatDateDdMmYyyy, formatEventCompetitionDates } from '@/utils/eventDates.js';

export async function GET() {
  const { user, response } = await requireParticipant();
  if (response) return response;

  try {
    const [events, registrations] = await Promise.all([
      prisma.event.findMany({
        where: { status: { in: ['APPROVED', 'COMPLETED'] } },
        orderBy: [{ startsAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
        select: {
          id: true, name: true, category: true, institution: true, description: true,
          posterUrl: true, startsAt: true, endsAt: true, location: true, status: true, isCompleted: true,
          ticketPrice: true, scoringConfiguration: true,
          _count: { select: { registrations: { where: { status: { in: ['PENDING', 'APPROVED'] } } } } },
        },
      }),
      prisma.eventRegistration.findMany({
        where: { userId: user!.id },
        select: { eventId: true, status: true },
      }),
    ]);
    const registrationMap = new Map(registrations.map((item) => [item.eventId, item]));
    return NextResponse.json({
      events: events.map(({ _count, scoringConfiguration, ticketPrice, ...event }) => {
        const configuration = scoringConfiguration && typeof scoringConfiguration === 'object' && !Array.isArray(scoringConfiguration)
          ? scoringConfiguration as Record<string, unknown>
          : {};
        const eventDetails = configuration.eventDetails && typeof configuration.eventDetails === 'object'
          ? configuration.eventDetails as Record<string, unknown>
          : {};
        const eventTiers = Array.isArray(eventDetails.registrationTiers) && eventDetails.registrationTiers.length
          ? eventDetails.registrationTiers
          : Array.isArray(configuration.tiers) && configuration.tiers.length
            ? configuration.tiers
          : [{ id: 'default', name: 'Tingkat 1', registrationFee: ticketPrice || 0 }];
        const tiers = eventTiers.map((item) => {
          const tier = item && typeof item === 'object' && !Array.isArray(item)
            ? item as Record<string, unknown>
            : {};
          return { ...tier, competitionDate: formatDateDdMmYyyy(tier.competitionDate || event.startsAt) };
        });
        const quota = typeof eventDetails.quota === 'number' ? eventDetails.quota : null;
        const participantCount = _count.registrations;
        return {
          ...event,
          tiers,
          competitionDateRange: formatEventCompetitionDates({ tiers, startsAt: event.startsAt }),
          registrationDetails: {
            quota,
            availableQuota: quota === null ? null : Math.max(0, quota - participantCount),
            rulesUrl: typeof eventDetails.rulesUrl === 'string' ? eventDetails.rulesUrl : '',
            contactPersonName: typeof eventDetails.contactPersonName === 'string' ? eventDetails.contactPersonName : '',
            contactPersonPhone: typeof eventDetails.contactPersonPhone === 'string' ? eventDetails.contactPersonPhone : '',
            bankName: typeof eventDetails.bankName === 'string' ? eventDetails.bankName : '',
            bankAccountNumber: typeof eventDetails.bankAccountNumber === 'string' ? eventDetails.bankAccountNumber : '',
          },
          participantCount,
          registration: registrationMap.get(event.id) || null,
        };
      }),
    });
  } catch (error) {
    console.error('Failed to load participant events:', error);
    return NextResponse.json({ error: 'Katalog event tidak dapat dimuat.' }, { status: 500 });
  }
}
