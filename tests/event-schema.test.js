const test = require("node:test");
const assert = require("node:assert/strict");
const { eventSchema, eventPatchSchema } = require("../backend/event-schema.cjs");

const validEvent = {
  name: "Kejuaraan Baris",
  institution: "Sekolah Rekap Baris"
};

test("event creation requires its title and organizer institution", () => {
  assert.equal(eventSchema.safeParse(validEvent).success, true);
  assert.equal(eventSchema.safeParse({ name: "Event tanpa instansi" }).success, false);
});

test("event patch accepts partial updates", () => {
  assert.deepEqual(eventPatchSchema.parse({ category: "PBB" }), { category: "PBB" });
});

test("event patch preserves event date validation", () => {
  const result = eventPatchSchema.safeParse({
    startsAt: "2026-11-12T10:00:00.000Z",
    endsAt: "2026-11-11T10:00:00.000Z"
  });
  assert.equal(result.success, false);
  assert.match(result.error.issues[0].message, /Waktu selesai event/);
});

test("event create and patch reject duplicate schedule dates", () => {
  const schedules = [
    { startsAt: "2026-11-12T10:00:00.000Z" },
    { startsAt: "2026-11-12T10:00:00.000Z" }
  ];
  assert.equal(eventSchema.safeParse({ ...validEvent, schedules }).success, false);
  const patchResult = eventPatchSchema.safeParse({ schedules });
  assert.equal(patchResult.success, false);
  assert.match(patchResult.error.issues[0].message, /Tanggal pelaksanaan tidak boleh duplikat/);
});

test("event schema accepts HTTPS and managed local poster URLs but rejects other URLs", () => {
  assert.equal(eventSchema.safeParse({ ...validEvent, posterUrl: "https://example.com/poster.jpg" }).success, true);
  assert.equal(eventSchema.safeParse({ ...validEvent, posterUrl: "/uploads/poster-123.webp" }).success, true);
  assert.equal(eventSchema.safeParse({ ...validEvent, posterUrl: "http://example.com/poster.jpg" }).success, false);
  assert.equal(eventSchema.safeParse({ ...validEvent, posterUrl: "/uploads/../private.txt" }).success, false);
});

test("event tiers accept custom names and reject duplicate names or IDs", () => {
  const tiers = [
    { id: "elementary", name: "Sekolah Dasar", registrationFee: 25000 },
    { id: "open", name: "Terbuka", registrationFee: 50000 },
    { id: "cadet", name: "Taruna" },
    { id: "adult", name: "Dewasa" }
  ];
  const parsed = eventSchema.safeParse({ ...validEvent, tiers });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.tiers[0].registrationFee, 25000);
  assert.equal(eventSchema.safeParse({ ...validEvent, tiers: [tiers[0], { ...tiers[1], name: " sekolah dasar " }] }).success, false);
  assert.equal(eventSchema.safeParse({ ...validEvent, tiers: [tiers[0], { ...tiers[1], id: tiers[0].id }] }).success, false);
  assert.equal(eventSchema.safeParse({ ...validEvent, tiers: [{ ...tiers[0], registrationFee: -1 }] }).success, false);
});

test("event tiers default to regular system and preserve Grand Final selection", () => {
  const parsed = eventSchema.parse({
    ...validEvent,
    tiers: [
      { id: "junior", name: "Junior" },
      { id: "final", name: "Final", system: "GRAND_FINAL" }
    ]
  });
  assert.equal(parsed.tiers[0].system, "REGULAR");
  assert.equal(parsed.tiers[1].system, "GRAND_FINAL");
  assert.equal(eventSchema.safeParse({
    ...validEvent,
    tiers: [{ id: "tier", name: "Tingkat", system: "UNKNOWN" }]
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
