function parseDateDdMmYyyy(value) {
  const match = String(value || "").trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { date, isoDate: `${year}-${match[2]}-${match[1]}` };
}

function parseWibDateTime(value) {
  const match = String(value || "").trim().match(/^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2})$/);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const localDate = new Date(Date.UTC(year, month - 1, day));
  if (localDate.getUTCFullYear() !== year || localDate.getUTCMonth() !== month - 1 || localDate.getUTCDate() !== day
    || hour > 23 || minute > 59) return null;
  return new Date(Date.UTC(year, month - 1, day, hour - 7, minute));
}

function formatDateDdMmYyyy(value) {
  if (!value) return "";
  const date = parseDateDdMmYyyy(value)?.date || new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.day}-${values.month}-${values.year}`;
}

function competitionDateRange(tiers = [], fallbackDate = null) {
  const dates = [...new Set(tiers.map((tier) => formatDateDdMmYyyy(tier.competitionDate)).filter(Boolean))]
    .sort((left, right) => {
      const leftDate = parseDateDdMmYyyy(left)?.date || new Date(left);
      const rightDate = parseDateDdMmYyyy(right)?.date || new Date(right);
      return leftDate - rightDate;
    });

  if (dates.length) return dates.length === 1 ? dates[0] : `${dates[0]} - ${dates.at(-1)}`;
  return formatDateDdMmYyyy(fallbackDate);
}

function eventCompetitionTiers(configuration = {}) {
  const savedTiers = Array.isArray(configuration?.eventDetails?.registrationTiers)
    ? configuration.eventDetails.registrationTiers
    : [];
  const scoringTiers = Array.isArray(configuration?.tiers) ? configuration.tiers : [];
  if (!savedTiers.length) return scoringTiers;

  const scoringById = new Map(scoringTiers.map((tier) => [tier.id, tier]));
  return savedTiers.map((tier) => ({ ...scoringById.get(tier.id), ...tier }));
}

function scheduledDatesFromTiers(tiers = []) {
  const uniqueDates = [...new Set(tiers.map((tier) => {
    const parsed = parseDateDdMmYyyy(tier.competitionDate);
    return parsed ? parsed.isoDate : null;
  }).filter(Boolean))];
  return uniqueDates.map((isoDate) => {
    const [year, month, day] = isoDate.split("-").map(Number);
    const start = new Date(Date.UTC(year, month - 1, day, -7, 0, 0, 0));
    const end = new Date(Date.UTC(year, month - 1, day, 16, 59, 59, 999));
    return { startsAt: start, endsAt: end };
  }).sort((left, right) => left.startsAt - right.startsAt);
}

function eventDateBounds(schedules = []) {
  if (!schedules.length) return { startsAt: null, endsAt: null };
  return {
    startsAt: schedules[0].startsAt,
    endsAt: schedules.at(-1).endsAt || schedules.at(-1).startsAt
  };
}

module.exports = {
  competitionDateRange,
  eventDateBounds,
  eventCompetitionTiers,
  formatDateDdMmYyyy,
  parseDateDdMmYyyy,
  parseWibDateTime,
  scheduledDatesFromTiers
};
