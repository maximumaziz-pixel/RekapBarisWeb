const { z } = require("zod");
const { parseDateDdMmYyyy } = require("./event-dates.cjs");

function isAcceptedPosterUrl(value) {
  if (!value) return true;
  if (/^\/uploads\/[A-Za-z0-9._-]+$/.test(value)) return true;
  try {
    return value.startsWith("https://") && new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

const eventFieldsSchema = z.object({
  name: z.string().trim().min(3).max(150),
  category: z.string().trim().max(80).optional(),
  tiers: z.array(z.object({
    id: z.string().trim().min(1).max(80).optional(),
    name: z.string().trim().min(1).max(80),
    registrationFee: z.number().int().min(0).max(100000000).default(0),
    competitionDate: z.string().trim().refine((value) => Boolean(parseDateDdMmYyyy(value)), "Tanggal perlombaan wajib menggunakan format dd-mm-yyyy yang valid."),
    maxPerformanceTime: z.string().trim().max(5).optional(),
    system: z.enum(["REGULAR", "GRAND_FINAL"]).optional(),
    systemType: z.enum(["REGULAR", "GRAND_FINAL"]).optional()
  }).transform((tier) => ({
    id: tier.id || `tier-${tier.name.toLowerCase().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "baru"}`,
    name: tier.name,
    registrationFee: tier.registrationFee,
    competitionDate: tier.competitionDate,
    maxPerformanceTime: tier.maxPerformanceTime || "",
    system: tier.systemType || tier.system || "REGULAR",
    systemType: tier.systemType || tier.system || "REGULAR"
  }))).min(1).max(10),
  institution: z.string().trim().min(2).max(120),
  contactPersonName: z.string().trim().max(120).optional().or(z.literal("")),
  contactPersonPhone: z.string().trim().max(30).regex(/^[+\d\s()-]*$/).optional().or(z.literal("")),
  bankName: z.string().trim().max(100).optional().or(z.literal("")),
  bankAccountNumber: z.string().trim().max(40).regex(/^[\d\s-]*$/).optional().or(z.literal("")),
  description: z.string().trim().max(3000).optional(),
  posterUrl: z.string().trim().max(1000).refine(isAcceptedPosterUrl, "Poster harus menggunakan HTTPS atau poster lokal yang diunggah.").optional().or(z.literal("")),
  quota: z.number().int().min(0).max(100000).nullable().optional(),
  rulesUrl: z.string().trim().max(1000).url().refine((value) => /^https?:\/\//i.test(value), "Link juknis harus menggunakan HTTP atau HTTPS.").or(z.literal("")).optional(),
  registrationFee: z.number().int().min(0).max(100000000).nullable().optional(),
  location: z.string().trim().max(200).optional(),
  ticketPrice: z.number().int().min(0).max(100000000).default(0),
  votePrice: z.number().int().min(1000).max(10000000).default(1000)
});

function withEventRules(schema) {
  return schema.superRefine((event, context) => {
    if (event.tiers) {
      const tierIds = event.tiers.map((tier) => tier.id);
      const tierNameSystems = event.tiers.map((tier) =>
        `${tier.name.toLocaleLowerCase("id-ID")}|${tier.system}`
      );
      if (new Set(tierIds).size !== tierIds.length || new Set(tierNameSystems).size !== tierNameSystems.length) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["tiers"],
          message: "ID tingkatan dan nama tingkatan dalam sistem yang sama tidak boleh duplikat."
        });
      }
    }
  });
}

const eventSchema = withEventRules(eventFieldsSchema);
const eventPatchSchema = withEventRules(eventFieldsSchema.partial());

module.exports = { eventSchema, eventPatchSchema };
