const { z } = require("zod");

const scoreLevelSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(24),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  columnCount: z.number().int().min(1).max(101).optional()
}).passthrough();

const scoringSettingsSchema = z.object({
  maxPerformanceTime: z.string().regex(/^\d{2}:[0-5]\d$/).or(z.literal("")).optional(),
  scoreFormula: z.object({
    categoryIds: z.array(z.string().min(1)).min(1).max(100),
    subtractPenalties: z.boolean()
  }).passthrough().optional(),
  columnNames: z.record(z.string(), z.union([
    z.string().max(80),
    z.array(scoreLevelSchema)
  ])).optional(),
  tieBreakers: z.object({
    overall: z.object({
      type: z.enum(["time", "category", "group"]),
      categoryId: z.string().optional(),
      groupId: z.string().optional()
    }).nullable().optional(),
    categories: z.record(z.string(), z.object({
      type: z.enum(["time", "category", "group"]),
      categoryId: z.string().optional(),
      groupId: z.string().optional()
    }).nullable()).optional(),
    entries: z.array(z.object({
      type: z.string().min(1).max(80),
      selection: z.object({
        type: z.enum(["time", "category", "group"]),
        categoryId: z.string().optional(),
        groupId: z.string().optional()
      }).nullable()
    })).optional()
  }).passthrough().optional(),
  announcement: z.object({
    enabled: z.boolean(),
    title: z.string().max(120),
    message: z.string().max(2000)
  }).optional(),
  kejuaraanApproved: z.boolean().optional()
}).passthrough();

module.exports = { scoringSettingsSchema };
