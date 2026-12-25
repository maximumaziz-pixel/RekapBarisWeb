import test from "node:test";
import assert from "node:assert/strict";
import {
  buildScoringItemNumbers,
  buildScoringPreviewAssignments,
  buildScoringPreviewTable,
  categoryItemsForPreview,
  groupScoringFieldsBySection,
  normalizeScoringItemGroups
} from "../src/utils/scoring-preview.js";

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

test("scoring format preview keeps items from unassigned groups visible after assigned items", () => {
  const firstGroupItems = Array.from({ length: 21 }, (_, index) => `Item ${index + 1}`);
  const remainingItems = [
    "Penggunaan Unsur PBB",
    "Sinergitas komandan dan pasukan",
    "Ending celebration"
  ];
  const category = {
    id: "cat-varfor",
    name: "VARFOR",
    items: [...firstGroupItems, ...remainingItems],
    itemGroups: [
      { id: "assigned-group", name: "Bagian Penugasan", items: firstGroupItems },
      { id: "all-performance", name: "ALL PERFOMANCE VAFOR", items: remainingItems }
    ]
  };
  const previews = buildScoringPreviewAssignments([category], [{
    id: "assignment-1",
    judge: { name: "Juri Satu" },
    assignedCategories: ["scoring-assignment-group:cat-varfor:assigned-group"]
  }]);

  assert.deepEqual(previews[0].categories[0].items, firstGroupItems);
  assert.equal(previews[1].isUnassigned, true);
  assert.deepEqual(previews[1].categories[0].items, remainingItems);
  assert.equal(previews[1].firstItemNumber, 22);
});

test("scoring item numbers continue across categories and page continuations", () => {
  const categories = [
    { fields: Array.from({ length: 21 }, (_, index) => ({ id: `field-${index + 1}` })) },
    { fields: Array.from({ length: 3 }, (_, index) => ({ id: `continued-${index + 1}` })) }
  ];

  assert.deepEqual(buildScoringItemNumbers(categories), [
    Array.from({ length: 21 }, (_, index) => index + 1),
    [22, 23, 24]
  ]);
  assert.deepEqual(buildScoringItemNumbers([{ fields: categories[1].fields }], 22), [[22, 23, 24]]);
});

test("scoring format preview falls back to the full format when assignments no longer match draft categories", () => {
  const [preview] = buildScoringPreviewAssignments(categories, [{
    id: "assignment-1",
    assignedCategories: ["removed-category-id"],
  }]);

  assert.equal(preview.judgeName, "Pratinjau format");
  assert.deepEqual(preview.categories[0].items, ["Langkah Tegap", "Hormat"]);
});

test("scoring preview recovers item names from legacy groups when category.items is absent", () => {
  const legacyCategory = { ...categories[0], items: undefined };
  const [preview] = buildScoringPreviewAssignments([legacyCategory], []);

  assert.deepEqual(categoryItemsForPreview(legacyCategory), ["Langkah Tegap", "Hormat"]);
  assert.deepEqual(preview.categories[0].items, ["Langkah Tegap", "Hormat"]);
});

test("scoring preview merges unique items from categories and item groups", () => {
  const mixedCategory = {
    items: ["Langkah Tegap", "Hormat"],
    itemGroups: [{ items: ["Hormat", "Buka Barisan"] }]
  };

  assert.deepEqual(categoryItemsForPreview(mixedCategory), [
    "Langkah Tegap",
    "Hormat",
    "Buka Barisan"
  ]);
});

test("scoring preview defaults invalid scales without coercing empty values to zero", () => {
  const [category] = buildScoringPreviewTable([{
    id: "cat-pbb",
    name: "PBB",
    items: ["Default", "Null scale", "Blank scale", "Whitespace scale", "Zero columns"],
    scoreScales: {
      "Null scale": { minScore: null, columnCount: null },
      "Blank scale": { minScore: "", columnCount: "" },
      "Whitespace scale": { minScore: "  ", columnCount: " " },
      "Zero columns": { minScore: 0, columnCount: 0 }
    }
  }], [], 8).previewCategories;

  assert.deepEqual(category.fields.map(({ name, minScore, maxScore }) => ({ name, minScore, maxScore })), [
    { name: "Default", minScore: 12, maxScore: 33 },
    { name: "Null scale", minScore: 12, maxScore: 33 },
    { name: "Blank scale", minScore: 12, maxScore: 33 },
    { name: "Whitespace scale", minScore: 12, maxScore: 33 },
    { name: "Zero columns", minScore: 0, maxScore: 21 }
  ]);
  assert.equal(category.fields[0].scoreColumns[0].value, 12);
});

test("fallback and assigned previews both provide complete table headings and score cells", () => {
  const levels = [
    { name: "KS", color: "#e36b6b", columnCount: 1 },
    { name: "K", color: "#e6c94b", columnCount: 2 },
  ];
  const previews = [
    buildScoringPreviewAssignments(categories, [])[0],
    buildScoringPreviewAssignments(categories, [{
      id: "assignment-1",
      assignedCategories: ["scoring-assignment-group:cat-pbb:gerakan"],
    }])[0],
  ];

  for (const assignment of previews) {
    const table = buildScoringPreviewTable(assignment.categories, levels, assignment.columnCount);
    const field = table.previewCategories[0].fields[0];
    assert.equal(table.scoreColumnCount, assignment.columnCount);
    assert.equal(table.scoreColumnLabels[0].name, "KS");
    assert.equal(table.scoreColumnLabels[0].color, "#e36b6b");
    assert.equal(table.scoreColumnLabels.length, table.scoreColumnCount);
    assert.equal(field.name, "Langkah Tegap");
    assert.equal(field.scoreColumns.length, table.scoreColumnCount);
    assert.ok(field.scoreColumns.some((score) => score?.value === 15));
  }
});

test("legacy section-only scoring configurations keep every item under the main section", () => {
  const legacy = {
    id: "legacy",
    name: "PBB",
    items: ["Langkah", "Hormat"],
    itemGroups: [{ id: "utama", name: "Gerakan", items: ["Langkah", "Hormat"] }]
  };
  const [preview] = buildScoringPreviewAssignments([legacy], []);
  const [category] = buildScoringPreviewTable(preview.categories, [], 2).previewCategories;
  const grouped = groupScoringFieldsBySection(category.fields);

  assert.deepEqual(category.fields.map((field) => field.name), ["Langkah", "Hormat"]);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].name, "Gerakan");
  assert.deepEqual(grouped[0].fields.map((field) => field.name), ["Langkah", "Hormat"]);
  assert.deepEqual(grouped[0].subSections, []);
});

test("mixed direct and subsection items remain grouped without losing items", () => {
  const mixed = {
    id: "mixed",
    name: "VARFOR",
    items: ["Utama", "Gerak", "Kostum", "Lainnya"],
    itemGroups: [
      {
        id: "utama",
        name: "Bagian Utama",
        items: ["Utama"],
        subSections: [{ id: "gerakan", name: "Gerakan", items: ["Gerak", "Kostum"] }]
      },
      { id: "lain", name: "Bagian Lain", items: ["Lainnya"] }
    ]
  };
  const [preview] = buildScoringPreviewAssignments([mixed], []);
  const [category] = buildScoringPreviewTable(preview.categories, [], 2).previewCategories;
  const grouped = groupScoringFieldsBySection(category.fields);

  assert.deepEqual(category.fields.map((field) => field.name), mixed.items);
  assert.deepEqual(grouped.map((section) => section.name), ["Bagian Utama", "Bagian Lain"]);
  assert.deepEqual(grouped[0].fields.map((field) => field.name), ["Utama"]);
  assert.equal(grouped[0].subSections[0].name, "Gerakan");
  assert.deepEqual(grouped[0].subSections[0].fields.map((field) => field.name), ["Gerak", "Kostum"]);
  assert.deepEqual(grouped[1].fields.map((field) => field.name), ["Lainnya"]);
  assert.equal(grouped.flatMap((section) => [
    ...section.fields,
    ...section.subSections.flatMap((subSection) => subSection.fields)
  ]).length, mixed.items.length);
});

test("legacy section configuration normalizes without subsection fields", () => {
  const legacy = {
    id: "legacy-category",
    items: ["Gerakan 1", "Gerakan 2"],
    itemGroups: [{ id: "gerakan", name: "Gerakan", items: ["Gerakan 1"] }]
  };
  const groups = normalizeScoringItemGroups(legacy);

  assert.deepEqual(groups, [{
    id: "gerakan",
    name: "Gerakan",
    items: ["Gerakan 1", "Gerakan 2"],
    subSections: []
  }]);
});
