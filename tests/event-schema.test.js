const test = require("node:test");
const assert = require("node:assert/strict");
const { eventSchema, eventPatchSchema } = require("../backend/event-schema.cjs");

const validEvent = {
  name: "Kejuaraan Baris",
  institution: "Sekolah Rekap Baris",
  tiers: [{ id: "elementary", name: "Sekolah Dasar", competitionDate: "24-12-2026" }]
};

test("event creation requires its title and organizer institution", () => {
  assert.equal(eventSchema.safeParse(validEvent).success, true);
  assert.equal(eventSchema.safeParse({ name: "Event tanpa instansi" }).success, false);
});

test("event patch accepts partial updates", () => {
  assert.deepEqual(eventPatchSchema.parse({ category: "PBB" }), { category: "PBB" });
});

test("event patch ignores removed global event date fields", () => {
  const result = eventPatchSchema.safeParse({
    startsAt: "2026-11-12T10:00:00.000Z",
    endsAt: "2026-11-11T10:00:00.000Z"
  });
  assert.deepEqual(result.data, {});
});

test("event schedule dates are supplied per tier, not as global dates", () => {
  const globalSchedules = [{ startsAt: "2026-11-12T10:00:00.000Z" }];
  assert.deepEqual(eventSchema.parse({ ...validEvent, schedules: globalSchedules }).schedules, undefined);
  assert.deepEqual(eventPatchSchema.parse({ schedules: globalSchedules }), {});
});

test("event schema accepts HTTPS and managed local poster URLs but rejects other URLs", () => {
  assert.equal(eventSchema.safeParse({ ...validEvent, posterUrl: "https://example.com/poster.jpg" }).success, true);
  assert.equal(eventSchema.safeParse({ ...validEvent, posterUrl: "/uploads/poster-123.webp" }).success, true);
  assert.equal(eventSchema.safeParse({ ...validEvent, posterUrl: "http://example.com/poster.jpg" }).success, false);
  assert.equal(eventSchema.safeParse({ ...validEvent, posterUrl: "/uploads/../private.txt" }).success, false);
});

test("event tiers accept custom names and paired regular and Grand Final names", () => {
  const tiers = [
    { id: "elementary", name: "Sekolah Dasar", registrationFee: 25000, competitionDate: "24-12-2026" },
    { id: "open", name: "Terbuka", registrationFee: 50000, competitionDate: "25-12-2026" },
    { id: "cadet", name: "Taruna", competitionDate: "26-12-2026" },
    { id: "adult", name: "Dewasa", competitionDate: "27-12-2026" }
  ];
  const parsed = eventSchema.safeParse({ ...validEvent, tiers });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.tiers[0].registrationFee, 25000);
  assert.equal(eventSchema.safeParse({
    ...validEvent,
    tiers: [
      { ...tiers[0], system: "REGULAR" },
      { ...tiers[1], name: " sekolah dasar ", system: "GRAND_FINAL" }
    ]
  }).success, true);
  assert.equal(eventSchema.safeParse({
    ...validEvent,
    tiers: [tiers[0], { ...tiers[1], name: " sekolah dasar ", system: "REGULAR" }]
  }).success, false);
  assert.equal(eventSchema.safeParse({ ...validEvent, tiers: [tiers[0], { ...tiers[1], id: tiers[0].id }] }).success, false);
  assert.equal(eventSchema.safeParse({ ...validEvent, tiers: [{ ...tiers[0], registrationFee: -1 }] }).success, false);
});

test("event tiers default to regular system and preserve Grand Final selection", () => {
  const parsed = eventSchema.parse({
    ...validEvent,
    tiers: [
      { id: "junior", name: "Junior", competitionDate: "24-12-2026" },
      { id: "final", name: "Final", system: "GRAND_FINAL", competitionDate: "25-12-2026" }
    ]
  });
  assert.equal(parsed.tiers[0].system, "REGULAR");
  assert.equal(parsed.tiers[0].systemType, "REGULAR");
  assert.equal(parsed.tiers[1].system, "GRAND_FINAL");
  assert.equal(parsed.tiers[1].systemType, "GRAND_FINAL");
  const systemTypeOnly = eventSchema.parse({
    ...validEvent,
    tiers: [{ id: "final", name: "Final", systemType: "GRAND_FINAL", competitionDate: "25-12-2026" }]
  });
  assert.equal(systemTypeOnly.tiers[0].system, "GRAND_FINAL");
  assert.equal(systemTypeOnly.tiers[0].systemType, "GRAND_FINAL");
  assert.equal(eventSchema.safeParse({
    ...validEvent,
    tiers: [{ id: "tier", name: "Tingkat", system: "UNKNOWN", competitionDate: "24-12-2026" }]
  }).success, false);
});

test("event tiers require valid dd-mm-yyyy competition dates", () => {
  assert.equal(eventSchema.safeParse({
    ...validEvent,
    tiers: [{ id: "tier", name: "Tingkat", competitionDate: "31-02-2026" }]
  }).success, false);
  assert.equal(eventPatchSchema.safeParse({
    tiers: [{ id: "tier", name: "Tingkat", competitionDate: "2026-12-24" }]
  }).success, false);
});

test("event form history fields accept validated values for persistence", () => {
  const result = eventSchema.safeParse({
    ...validEvent,
    quota: 150,
    rulesUrl: "https://drive.google.com/file/d/example/view",
    registrationFee: 25000
  });
  assert.equal(result.success, true);
  assert.equal(eventSchema.safeParse({ ...validEvent, quota: -1 }).success, false);
  assert.equal(eventSchema.safeParse({ ...validEvent, rulesUrl: "javascript:alert(1)" }).success, false);
});

test("event schema accepts organizer contact and bank account fields", () => {
  const result = eventSchema.safeParse({
    ...validEvent,
    contactPersonName: "Panitia Rekap",
    contactPersonPhone: "+62 812-3456-7890",
    bankName: "Bank Contoh",
    bankAccountNumber: "0012 3456-789"
  });
  assert.equal(result.success, true);
  assert.equal(eventSchema.safeParse({ ...validEvent, contactPersonPhone: "0812abc" }).success, false);
  assert.equal(eventSchema.safeParse({ ...validEvent, bankAccountNumber: "123abc" }).success, false);
});
