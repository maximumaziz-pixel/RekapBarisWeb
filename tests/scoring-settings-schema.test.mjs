import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { scoringSettingsSchema } = require("../backend/scoring-settings-schema.cjs");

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
