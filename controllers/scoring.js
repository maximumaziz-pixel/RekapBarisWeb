import { Router } from 'express';

function getCriteriaDefinitions(scoringFormat) {
  if (Array.isArray(scoringFormat)) return scoringFormat;
  if (Array.isArray(scoringFormat?.criteria)) return scoringFormat.criteria;
  if (scoringFormat && typeof scoringFormat === 'object') {
    return Object.entries(scoringFormat).map(([name, value]) => (
      typeof value === 'number' ? { name, weight: value } : { name, ...value }
    ));
  }
  throw new TypeError('scoringFormat harus berupa array atau objek kriteria.');
}

function readNumericValue(value, label) {
  if (value === undefined || value === null) return 0;
  const numericValue = typeof value === 'object'
    ? Number(value.score ?? value.value ?? value.amount ?? 0)
    : Number(value);
  if (!Number.isFinite(numericValue)) throw new TypeError(`${label} harus berupa angka yang valid.`);
  return numericValue;
}

function readCriterionValue(criteria, definition, index) {
  const keys = [definition.id, definition.name].filter((key) => typeof key === 'string');
  if (Array.isArray(criteria)) {
    const matched = criteria.find((entry) => (
      entry && typeof entry === 'object'
      && (keys.includes(entry.id) || keys.includes(entry.name))
    ));
    return matched ?? criteria[index];
  }
  if (criteria && typeof criteria === 'object') {
    for (const key of keys) {
      if (Object.hasOwn(criteria, key)) return criteria[key];
    }
  }
  return undefined;
}

function sumPenalties(value) {
  if (value === undefined || value === null) return 0;
  if (Array.isArray(value)) {
    return value.reduce((sum, item) => sum + Math.abs(readNumericValue(item, 'Penalti')), 0);
  }
  if (typeof value === 'object') {
    return Object.values(value).reduce((sum, item) => sum + Math.abs(readNumericValue(item, 'Penalti')), 0);
  }
  return Math.abs(readNumericValue(value, 'Penalti'));
}

function roundScore(value) {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function calculateScoreSummary({ scoringFormat, criteria }) {
  const definitions = getCriteriaDefinitions(scoringFormat);
  let earnedScore = 0;
  let penaltyScore = 0;

  const criterionScores = definitions.map((definition, index) => {
    if (!definition || typeof definition !== 'object' || typeof definition.name !== 'string') {
      throw new TypeError('Setiap kriteria harus memiliki name.');
    }

    const value = readCriterionValue(criteria, definition, index);
    const score = readNumericValue(value, definition.name);
    const additionalPenalty = value && typeof value === 'object'
      ? Math.abs(readNumericValue(value.penalty, `${definition.name} penalty`))
      : 0;
    const isPenalty = definition.type === 'penalty'
      || definition.kind === 'penalty'
      || definition.penalty === true;

    if (isPenalty) {
      const multiplier = Number(definition.penaltyMultiplier ?? 1);
      if (!Number.isFinite(multiplier) || multiplier < 0) {
        throw new TypeError(`${definition.name} penaltyMultiplier tidak valid.`);
      }
      penaltyScore += Math.abs(score) * multiplier;
    } else {
      const weight = definition.weight === undefined ? 1 : Number(definition.weight);
      if (!Number.isFinite(weight) || weight < 0 || weight > 100) {
        throw new TypeError(`${definition.name} weight harus berada pada rentang 0-100.`);
      }
      earnedScore += score * (definition.weight === undefined ? 1 : weight / 100);
    }

    penaltyScore += additionalPenalty;
    return {
      name: definition.name,
      score: roundScore(score),
      weightedScore: isPenalty ? 0 : roundScore(score * (definition.weight === undefined ? 1 : Number(definition.weight) / 100)),
      penalty: roundScore((isPenalty ? Math.abs(score) * Number(definition.penaltyMultiplier ?? 1) : 0) + additionalPenalty),
    };
  });

  if (criteria && typeof criteria === 'object' && !Array.isArray(criteria)) {
    penaltyScore += sumPenalties(criteria.penalties) + sumPenalties(criteria.penalty);
  }

  earnedScore = roundScore(earnedScore);
  penaltyScore = roundScore(penaltyScore);
  return {
    earnedScore,
    penaltyScore,
    totalScore: roundScore(earnedScore - penaltyScore),
    criteria: criterionScores,
  };
}

export function buildLeaderboard({ participants, scores, scoringFormat }) {
  if (!Array.isArray(participants) || !Array.isArray(scores)) {
    throw new TypeError('participants dan scores harus berupa array.');
  }

  const scoresByParticipant = new Map();
  for (const score of scores) {
    if (!score?.participantId) continue;
    const entries = scoresByParticipant.get(score.participantId) ?? [];
    entries.push(score);
    scoresByParticipant.set(score.participantId, entries);
  }

  const categoryGroups = new Map();
  for (const participant of participants) {
    const category = participant.category || 'Tanpa kategori';
    const participantScores = scoresByParticipant.get(participant.id) ?? [];
    const summaries = participantScores.map((score) => calculateScoreSummary({
      scoringFormat,
      criteria: score.criteria,
    }));
    const row = {
      participantId: participant.id,
      teamName: participant.teamName,
      number: participant.number,
      category,
      scoreCount: participantScores.length,
      earnedScore: roundScore(summaries.reduce((sum, summary) => sum + summary.earnedScore, 0)),
      penaltyScore: roundScore(summaries.reduce((sum, summary) => sum + summary.penaltyScore, 0)),
      totalScore: roundScore(summaries.reduce((sum, summary) => sum + summary.totalScore, 0)),
    };
    const rows = categoryGroups.get(category) ?? [];
    rows.push(row);
    categoryGroups.set(category, rows);
  }

  return [...categoryGroups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([category, rows]) => {
      rows.sort((left, right) => (
        right.totalScore - left.totalScore
        || left.number - right.number
        || left.teamName.localeCompare(right.teamName)
      ));

      let previousScore;
      let previousRank = 0;
      const standings = rows.map((row, index) => {
        const rank = previousScore === row.totalScore ? previousRank : index + 1;
        previousScore = row.totalScore;
        previousRank = rank;
        return { ...row, rank };
      });
      return { category, standings };
    });
}

export function createScoringNamespace(io, { prisma }) {
  const scoring = io.of('/scoring');

  async function loadLeaderboard(eventId) {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: { participants: { include: { scores: true } } },
    });
    if (!event || event.status === 'DRAFT') return null;

    const scores = event.participants.flatMap((participant) => participant.scores);
    return buildLeaderboard({ participants: event.participants, scores, scoringFormat: event.scoringFormat });
  }

  scoring.on('connection', (socket) => {
    socket.on('leaderboard:subscribe', async (payload, acknowledge) => {
      const eventId = payload?.eventId;
      if (typeof eventId !== 'string' || !eventId.trim()) {
        if (typeof acknowledge === 'function') acknowledge({ ok: false, code: 'INVALID_EVENT_ID' });
        return;
      }

      try {
        const categories = await loadLeaderboard(eventId);
        if (!categories) {
          if (typeof acknowledge === 'function') acknowledge({ ok: false, code: 'EVENT_NOT_FOUND' });
          return;
        }
        await socket.join(`event:${eventId}`);
        socket.emit('leaderboard:update', { eventId, categories, updatedAt: new Date().toISOString() });
        if (typeof acknowledge === 'function') acknowledge({ ok: true });
      } catch {
        if (typeof acknowledge === 'function') acknowledge({ ok: false, code: 'LEADERBOARD_UNAVAILABLE' });
      }
    });

    socket.on('leaderboard:unsubscribe', async (payload) => {
      if (typeof payload?.eventId === 'string') await socket.leave(`event:${payload.eventId}`);
    });
  });

  return {
    namespace: scoring,
    async broadcastLeaderboard(eventId) {
      const categories = await loadLeaderboard(eventId);
      if (!categories) {
        const error = new Error('Event klasemen tidak ditemukan.');
        error.code = 'EVENT_NOT_FOUND';
        throw error;
      }
      const update = { eventId, categories, updatedAt: new Date().toISOString() };
      scoring.to(`event:${eventId}`).emit('leaderboard:update', update);
      return update;
    },
  };
}

export function createLeaderboardRouter({ prisma }) {
  const router = Router();
  router.get('/:eventId/leaderboard', async (request, response, next) => {
    try {
      const event = await prisma.event.findUnique({
        where: { id: request.params.eventId },
        include: { participants: { include: { scores: true } } },
      });
      if (!event || event.status === 'DRAFT') {
        return response.status(404).json({ error: { code: 'EVENT_NOT_FOUND', message: 'Event tidak ditemukan.' } });
      }
      const scores = event.participants.flatMap((participant) => participant.scores);
      return response.json({
        eventId: event.id,
        categories: buildLeaderboard({ participants: event.participants, scores, scoringFormat: event.scoringFormat }),
      });
    } catch (error) {
      return next(error);
    }
  });
  return router;
}