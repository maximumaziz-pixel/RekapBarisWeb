import { auth } from '../../../auth';
import { prisma } from '../../../lib/prisma';
import { buildJudgeScoringForm, getAssignedCategoryLabels } from '../../api/juri/scoring-config.js';
import JuriDashboard from './JuriDashboard';
import { formatDateDdMmYyyy, formatEventCompetitionDates } from '@/utils/eventDates.js';

export default async function JuriDashboardPage() {
  const session = await auth();
  const judge = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, username: true, email: true, institution: true, image: true },
  });
  if (!judge) return <p className="participant-alert">Akun juri tidak ditemukan.</p>;

  const events = await prisma.event.findMany({
    where: { status: 'APPROVED', judgeAssignments: { some: { judgeId: judge.id } } },
    orderBy: [{ startsAt: 'asc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      name: true,
      institution: true,
      date: true,
      startsAt: true,
      scoringConfiguration: true,
      scoringFormat: { select: { configuration: true } },
      judgeAssignments: {
        where: { judgeId: judge.id },
        select: { judgeId: true, assignedCategories: true },
      },
      criteria: {
        where: { active: true },
        orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
        select: { id: true, tierId: true, categoryId: true, categoryName: true, name: true, minScore: true, maxScore: true, weight: true, active: true },
      },
      registrations: {
        where: { status: 'APPROVED' },
        orderBy: [{ createdAt: 'asc' }, { participantName: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          participantName: true,
          teamName: true,
          scoringTierId: true,
          scoringTime: true,
          createdAt: true,
          user: { select: { institution: true, image: true } },
        },
      },
    },
  });

  const eventAssignments = events.map((event) => ({
    event,
    registrations: event.registrations.map((registration) => ({
      registration,
      form: buildJudgeScoringForm(event, registration, judge),
    })),
  }));
  const eventIds = eventAssignments.map(({ event }) => event.id);
  const registrationIds = eventAssignments.flatMap(({ registrations }) => registrations.map(({ registration }) => registration.id));

  const scores = eventIds.length && registrationIds.length
    ? await prisma.competitionScore.findMany({
      where: { eventId: { in: eventIds }, registrationId: { in: registrationIds }, judgeId: judge.id },
      select: { eventId: true, registrationId: true, criterionId: true, value: true },
    })
    : [];

  const serializableEvents = eventAssignments.map(({ event, registrations }) => {
    return {
      id: event.id,
      name: event.name,
      institution: event.institution,
      date: event.date?.toISOString() || null,
      startsAt: event.startsAt?.toISOString() || null,
      competitionDateRange: formatEventCompetitionDates({
        scoringConfiguration: event.scoringConfiguration,
        startsAt: event.startsAt,
      }),
      tiers: (event.scoringConfiguration?.eventDetails?.registrationTiers || event.scoringConfiguration?.tiers || [])
        .map((tier) => ({ ...tier, competitionDate: formatDateDdMmYyyy(tier.competitionDate) })),
      assignedCategories: getAssignedCategoryLabels(event, judge),
      scoringReady: registrations.some(({ form }) => form.fields?.length || form.timeAssigned),
      participants: registrations.map(({ registration, form }, index) => {
        const allowedCriteria = new Set((form.fields || []).map((field) => field.id));
        const participantScores = scores.filter((score) => (
          score.eventId === event.id
          && score.registrationId === registration.id
          && allowedCriteria.has(score.criterionId)
        ));
        return {
          id: registration.id,
          teamName: registration.teamName || registration.participantName,
          schoolOrigin: registration.user?.institution || '',
          logoUrl: registration.user?.image || '',
          number: index + 1,
          totalScore: participantScores.reduce((total, score) => total + score.value, 0),
          scored: (allowedCriteria.size > 0 || form.timeAssigned)
            && participantScores.length >= allowedCriteria.size
            && (!form.timeAssigned || Boolean(registration.scoringTime)),
          scoringReady: allowedCriteria.size > 0 || form.timeAssigned,
        };
      }).filter((participant) => participant.scoringReady),
    };
  });

  return <JuriDashboard judgeName={judge.name || 'Dewan Juri'} judgeImage={judge.image} events={serializableEvents} />;
}
