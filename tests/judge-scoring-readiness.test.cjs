const assert = require("node:assert/strict");
const test = require("node:test");
const { isCriterionAssignedToCategories } = require("../backend/scoring-assignment.cjs");

test("dashboard readiness recognizes assigned scoring item groups", () => {
  const categories = [{
    id: "scoring-assignment-group:cat-pbb:gerakan",
    selectionType: "group",
    parentCategoryId: "cat-pbb",
    items: ["Langkah Tegap"],
  }];
  const assignedCategoryIds = new Set(["SCORING-ASSIGNMENT-GROUP:CAT-PBB:GERAKAN"]);

  assert.equal(isCriterionAssignedToCategories({
    categoryId: "cat-pbb",
    name: "Langkah Tegap",
  }, assignedCategoryIds, categories), true);
  assert.equal(isCriterionAssignedToCategories({
    categoryId: "cat-pbb",
    name: "Hormat",
  }, assignedCategoryIds, categories), false);
});

test("dashboard readiness still recognizes whole-category assignments", () => {
  const assignedCategoryIds = new Set(["CAT-PBB"]);

  assert.equal(isCriterionAssignedToCategories({
    categoryId: "cat-pbb",
    name: "Hormat",
  }, assignedCategoryIds, []), true);
});
