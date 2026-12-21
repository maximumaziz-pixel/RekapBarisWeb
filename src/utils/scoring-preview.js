function normalizedCategory(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleUpperCase("id-ID");
}

function assignmentCategoryGroup(value = "") {
  const normalized = normalizedCategory(value);
  if (normalized.includes("DANTON")) return "DANTON";
  if (normalized.includes("KOSTUM")) return "KOSTUM";
  if (normalized.includes("VARFOR") || normalized.includes("VARIASI") || normalized.includes("FORMASI")) return "VARFOR";
  if (normalized.includes("PBB")) return "PBB";
  return normalized;
}

function isLegacyCategoryGroup(value) {
  return ["PBB", "VARFOR", "DANTON", "KOSTUM"].includes(normalizedCategory(value));
}

function previewColumnCount(categories) {
  return Math.max(1, ...categories.flatMap((category) =>
    category.items.map((item) => category.scoreScales[item]?.columnCount || 8)));
}

export function buildScoringPreviewAssignments(categories, assignments) {
  const views = assignments.map((assignment, index) => {
    const assignedValues = new Set(assignment.assignedCategories || []);
    const assignedCategories = categories.map((category) => {
      const selectedGroups = category.itemGroups.filter((group) => (
        assignedValues.has(`scoring-assignment-group:${category.id}:${group.id}`)
        || assignedValues.has(category.id)
        || assignedValues.has(category.name)
        || [...assignedValues].some((value) => isLegacyCategoryGroup(value)
          && [category.id, category.name, category.rankingGroup]
            .some((candidate) => candidate && assignmentCategoryGroup(candidate) === normalizedCategory(value)))
      ));
      if (!selectedGroups.length) return null;
      const selectedItems = new Set(selectedGroups.flatMap((group) => group.items));
      return {
        ...category,
        items: category.items.filter((item) => selectedItems.has(item)),
        itemGroups: selectedGroups
      };
    }).filter(Boolean);
    if (!assignedCategories.length) return null;
    return {
      id: assignment.id || assignment.judgeId || `judge-${index + 1}`,
      judgeName: assignment.judge?.name || assignment.judge?.username || `Juri ${index + 1}`,
      categories: assignedCategories,
      columnCount: previewColumnCount(assignedCategories)
    };
  }).filter(Boolean);

  if (views.length || !categories.length) return views;
  return [{
    id: "format-preview",
    judgeName: "Pratinjau format",
    categories,
    columnCount: previewColumnCount(categories)
  }];
}
