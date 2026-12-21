import test from "node:test";
import assert from "node:assert/strict";
import { buildScoringPreviewAssignments } from "../src/utils/scoring-preview.js";

const categories = [{
  id: "cat-pbb",
  name: "PBB",
  rankingGroup: "pbb",
  items: ["Langkah Tegap", "Hormat"],
  itemGroups: [
    { id: "gerakan", name: "Gerakan", items: ["Langkah Tegap"] },
    { id: "penghormatan", name: "Penghormatan", items: ["Hormat"] },
  ],
  scoreScales: {
    "Langkah Tegap": { columnCount: 6 },
    Hormat: { columnCount: 4 },
  },
}];

test("scoring format preview renders the configured categories without judge assignments", () => {
  const [preview] = buildScoringPreviewAssignments(categories, []);

  assert.equal(preview.judgeName, "Pratinjau format");
  assert.equal(preview.columnCount, 6);
  assert.deepEqual(preview.categories[0].items, ["Langkah Tegap", "Hormat"]);
});

test("scoring format preview respects an assigned item group", () => {
  const [preview] = buildScoringPreviewAssignments(categories, [{
    id: "assignment-1",
    judge: { name: "Juri Satu" },
    assignedCategories: ["scoring-assignment-group:cat-pbb:gerakan"],
  }]);

  assert.equal(preview.judgeName, "Juri Satu");
  assert.deepEqual(preview.categories[0].items, ["Langkah Tegap"]);
});

test("scoring format preview falls back to the full format when assignments no longer match draft categories", () => {
  const [preview] = buildScoringPreviewAssignments(categories, [{
    id: "assignment-1",
    assignedCategories: ["removed-category-id"],
  }]);

  assert.equal(preview.judgeName, "Pratinjau format");
  assert.deepEqual(preview.categories[0].items, ["Langkah Tegap", "Hormat"]);
});
