function parseDateOnly(value) {
  if (!value) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).formatToParts(value);
    const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
    return new Date(Date.UTC(values.year, values.month - 1, values.day));
  }

  const text = String(value).trim();
  const localized = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (iso && text.includes("T")) {
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? null : parseDateOnly(date);
  }
  const parts = localized
    ? [Number(localized[3]), Number(localized[2]), Number(localized[1])]
    : iso
      ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
      : null;

  if (!parts) {
    const parsed = new Date(text);
    return Number.isNaN(parsed.getTime())
      ? null
      : new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
  }

  const [year, month, day] = parts;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date
    : null;
}

export function isEventCompleted(event, now = Date.now()) {
  if (event?.isCompleted === true || event?.status === "COMPLETED") return true;

  const endTime = event?.endsAt ? new Date(event.endsAt).getTime() : Number.NaN;
  const startTime = event?.startsAt ? new Date(event.startsAt).getTime() : Number.NaN;
  const completionTime = Number.isFinite(endTime) ? endTime : startTime;
  return Number.isFinite(completionTime) && completionTime <= now;
}

export function formatDateDdMmYyyy(value) {
  const date = parseDateOnly(value);
  if (!date) return "";
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}-${month}-${date.getUTCFullYear()}`;
}

export function isValidDateDdMmYyyy(value) {
  return /^\d{2}-\d{2}-\d{4}$/.test(String(value || "")) && Boolean(parseDateOnly(value));
}

export function formatEventCompetitionDates(event) {
  if (event?.competitionDateRange) return event.competitionDateRange;

  const tiers = Array.isArray(event?.tiers)
    ? event.tiers
    : Array.isArray(event?.scoringConfiguration?.eventDetails?.registrationTiers)
        ? event.scoringConfiguration.eventDetails.registrationTiers
        : Array.isArray(event?.scoringConfiguration?.tiers)
          ? event.scoringConfiguration.tiers
          : [];
  const dates = [...new Set(tiers.map((tier) => formatDateDdMmYyyy(tier.competitionDate)).filter(Boolean))]
    .sort((left, right) => parseDateOnly(left) - parseDateOnly(right));

  if (dates.length) {
    return dates.length === 1 ? dates[0] : `${dates[0]} - ${dates.at(-1)}`;
  }

  const legacyDate = event?.startsAt || event?.date;
  return formatDateDdMmYyyy(legacyDate) || "Tanggal belum ditentukan";
}

export function mergeEventTierDetails(scoringTiers = [], registrationTiers = []) {
  const savedTiers = Array.isArray(registrationTiers) ? registrationTiers : [];
  const configuredTiers = Array.isArray(scoringTiers) ? scoringTiers : [];
  const savedById = new Map(savedTiers.map((tier) => [tier.id, tier]));
  const savedByNameAndSystem = new Map(savedTiers.map((tier) => [
    `${String(tier.name || "").trim().toLocaleLowerCase("id-ID")}|${tier.system || tier.systemType || "REGULAR"}`,
    tier
  ]));

  if (!configuredTiers.length) return savedTiers;
  return configuredTiers.map((tier) => {
    const key = `${String(tier.name || "").trim().toLocaleLowerCase("id-ID")}|${tier.system || tier.systemType || "REGULAR"}`;
    const savedTier = savedById.get(tier.id) || savedByNameAndSystem.get(key);
    if (!savedTier) return tier;
    return {
      ...tier,
      competitionDate: savedTier.competitionDate || tier.competitionDate,
      registrationFee: savedTier.registrationFee ?? tier.registrationFee,
      maxPerformanceTime: savedTier.maxPerformanceTime ?? tier.maxPerformanceTime
    };
  });
}

export function formatWibDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.day}-${values.month}-${values.year} ${values.hour}:${values.minute} WIB`;
}

export function formatWibDateTimeInput(value) {
  return formatWibDateTime(value).replace(/ WIB$/, "");
}

export function parseWibDateTimeInput(value) {
  const match = String(value || "").trim().match(/^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2})$/);
  if (!match) return null;

  const [, dayText, monthText, yearText, hourText, minuteText] = match;
  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const localDate = new Date(Date.UTC(year, month - 1, day));
  if (localDate.getUTCFullYear() !== year || localDate.getUTCMonth() !== month - 1 || localDate.getUTCDate() !== day
    || hour > 23 || minute > 59) return null;

  return new Date(Date.UTC(year, month - 1, day, hour - 7, minute)).toISOString();
}
