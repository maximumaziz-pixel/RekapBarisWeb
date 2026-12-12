import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { scoringSettingsSchema } = require("../backend/scoring-settings-schema.cjs");
const { normalizeTieBreakerEntries } = await import("../src/utils/scoring-configuration.js");

test("keeps configured score-level column counts and legacy levels", () => {
  const settings = scoringSettingsSchema.parse({
    columnNames: {
      scoreLevels: [
        { id: "level-ks", name: "KS", color: "#e36b6b", columnCount: 1 },
        { id: "level-k", name: "K", color: "#e6c94b", columnCount: 2 },
        { name: "Cukup", color: "#91a4f5" }
      ]
    }
  });

  assert.deepEqual(settings.columnNames.scoreLevels.map((level) => level.columnCount), [1, 2, undefined]);
  assert.deepEqual(settings.columnNames.scoreLevels.map((level) => level.id), ["level-ks", "level-k", undefined]);
});

test("normalizes legacy tie-break selections before saving settings", () => {
  const legacyEntries = [
    {
      id: "tie-break-pbb",
      type: "PBB Terbaik",
      selection: [
        { type: "category", categoryId: "pbb" },
        { type: "group", categoryId: "pbb", groupId: "formasi" }
      ]
    },
    { type: "Danton Terbaik", selection: [] }
  ];
  const invalidSettings = scoringSettingsSchema.safeParse({ tieBreakers: { entries: legacyEntries } });
  assert.equal(invalidSettings.success, false);
  assert.deepEqual(invalidSettings.error.issues.map((issue) => issue.message), [
    "Expected object, received array",
    "Expected object, received array"
  ]);
  const entries = normalizeTieBreakerEntries(legacyEntries);

  assert.deepEqual(entries, [
    { id: "tie-break-pbb", type: "PBB Terbaik", selection: { type: "category", categoryId: "pbb" } },
    { id: "tie-break-pbb-2", type: "PBB Terbaik", selection: { type: "group", categoryId: "pbb", groupId: "formasi" } },
    { id: "tie-break-2", type: "Danton Terbaik", selection: null }
  ]);
  assert.doesNotThrow(() => scoringSettingsSchema.parse({ tieBreakers: { entries } }));
});
