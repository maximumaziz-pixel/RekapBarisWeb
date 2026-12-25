const test = require("node:test");
const assert = require("node:assert/strict");
const {
  competitionDateRange,
  eventCompetitionTiers,
  formatDateDdMmYyyy,
  parseDateDdMmYyyy,
  parseWibDateTime,
  scheduledDatesFromTiers
} = require("../backend/event-dates.cjs");

test("competition dates parse and format in dd-mm-yyyy", () => {
  assert.equal(parseDateDdMmYyyy("24-12-2026").isoDate, "2026-12-24");
  assert.equal(parseDateDdMmYyyy("31-02-2026"), null);
  assert.equal(formatDateDdMmYyyy(new Date("2026-12-24T00:00:00.000Z")), "24-12-2026");
  assert.equal(formatDateDdMmYyyy(new Date("2026-12-23T17:00:00.000Z")), "24-12-2026");
});

test("competition date range is calculated from tier dates chronologically", () => {
  assert.equal(competitionDateRange([
    { competitionDate: "25-12-2026" },
    { competitionDate: "24-12-2026" },
    { competitionDate: "25-12-2026" }
  ]), "24-12-2026 - 25-12-2026");
  assert.equal(competitionDateRange([{ competitionDate: "24-12-2026" }]), "24-12-2026");
});

test("event date tiers include saved regular and Grand Final dates", () => {
  const tiers = eventCompetitionTiers({
    tiers: [{ id: "final", competitionDate: "25-12-2026", configuration: { criteria: [] } }],
    eventDetails: {
      registrationTiers: [
        { id: "regular", name: "SMP", competitionDate: "24-12-2026" },
        { id: "final", name: "SMP", systemType: "GRAND_FINAL", system: "GRAND_FINAL" }
      ]
    }
  });
  assert.equal(competitionDateRange(tiers), "24-12-2026 - 25-12-2026");
  assert.deepEqual(tiers[1].configuration, { criteria: [] });
});

test("event edit preserves tier dates and fees when scoring configuration omits them", async () => {
  const { mergeEventTierDetails } = await import("../src/utils/eventDates.js");
  const merged = mergeEventTierDetails([
    { id: "smp", name: "SMP/MTs", system: "REGULAR", configuration: { criteria: [] } },
    { id: "smp-final", name: "SMP/MTs", system: "GRAND_FINAL", configuration: { criteria: [] } }
  ], [
    { id: "smp", name: "SMP/MTs", system: "REGULAR", competitionDate: "24-12-2026", registrationFee: 25000 },
    { id: "smp-final", name: "SMP/MTs", system: "GRAND_FINAL", competitionDate: "25-12-2026", registrationFee: 0 }
  ]);
  assert.deepEqual(merged.map(({ competitionDate, registrationFee }) => ({ competitionDate, registrationFee })), [
    { competitionDate: "24-12-2026", registrationFee: 25000 },
    { competitionDate: "25-12-2026", registrationFee: 0 }
  ]);
  assert.deepEqual(merged[0].configuration, { criteria: [] });
});

test("WIB close time is parsed as UTC with the seven-hour offset", () => {
  assert.equal(parseWibDateTime("24-12-2026 21:00").toISOString(), "2026-12-24T14:00:00.000Z");
  assert.equal(parseWibDateTime("24-12-2026 25:00"), null);
});

test("ticket schedules are derived from unique tier dates", () => {
  const schedules = scheduledDatesFromTiers([
    { competitionDate: "25-12-2026" },
    { competitionDate: "24-12-2026" },
    { competitionDate: "25-12-2026" }
  ]);
  assert.equal(schedules.length, 2);
  assert.equal(schedules[0].startsAt.toISOString(), "2026-12-23T17:00:00.000Z");
  assert.equal(schedules[0].endsAt.toISOString(), "2026-12-24T16:59:59.999Z");
});

test("public event completion uses explicit status and end date before start date", async () => {
  const { isEventCompleted } = await import("../src/utils/eventDates.js");
  const now = Date.parse("2026-12-25T10:00:00.000Z");

  assert.equal(isEventCompleted({ isCompleted: true }, now), true);
  assert.equal(isEventCompleted({ status: "COMPLETED" }, now), true);
  assert.equal(isEventCompleted({ startsAt: "2026-12-24T10:00:00.000Z", endsAt: "2026-12-26T10:00:00.000Z" }, now), false);
  assert.equal(isEventCompleted({ startsAt: "2026-12-24T10:00:00.000Z", endsAt: "2026-12-24T12:00:00.000Z" }, now), true);
  assert.equal(isEventCompleted({ startsAt: "2026-12-24T10:00:00.000Z" }, now), true);
});
