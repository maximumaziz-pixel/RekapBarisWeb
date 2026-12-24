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
    category.items.map((item) => category.scoreScales?.[item]?.columnCount || 8)));
}

function configuredInteger(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

export function categoryItemsForPreview(category) {
  const items = Array.isArray(category?.items)
    ? category.items
    : [];
  const groupedItems = Array.isArray(category?.itemGroups)
    ? category.itemGroups.flatMap((group) => Array.isArray(group?.items) ? group.items : [])
    : [];
  return [...new Set([...items, ...groupedItems]
    .filter((item) => typeof item === "string" && item.trim()))];
}

export function buildScoringItemNumbers(categories, firstNumber = 1) {
  let nextNumber = firstNumber;
  return categories.map((category) => (Array.isArray(category?.fields) ? category.fields : [])
    .map(() => nextNumber++));
}

export function buildScoringPreviewAssignments(categories, assignments) {
  const previewCategories = categories.map((category) => ({
    ...category,
    items: categoryItemsForPreview(category)
  }));
  const views = assignments.map((assignment, index) => {
    const assignedValues = new Set(assignment.assignedCategories || []);
    const assignedCategories = previewCategories.map((category) => {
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
      const items = category.items.filter((item) => selectedItems.has(item));
      if (!items.length) return null;
      return {
        ...category,
        items,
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

  if (!views.length) {
    if (!previewCategories.length) return views;
    return [{
      id: "format-preview",
      judgeName: "Pratinjau format",
      categories: previewCategories,
      columnCount: previewColumnCount(previewCategories)
    }];
  }

  const assignedItems = new Set(views.flatMap((view) => view.categories.flatMap((category) => (
    category.items.map((item) => `${category.id}\u0000${item}`)
  ))));
  const unassignedCategories = previewCategories.map((category) => ({
    ...category,
    items: category.items.filter((item) => !assignedItems.has(`${category.id}\u0000${item}`)),
    itemGroups: category.itemGroups.map((group) => ({
      ...group,
      items: group.items.filter((item) => !assignedItems.has(`${category.id}\u0000${item}`))
    })).filter((group) => group.items.length)
  })).filter((category) => category.items.length);

  if (unassignedCategories.length) {
    views.push({
      id: "unassigned-format-preview",
      judgeName: "Item belum ditugaskan",
      isUnassigned: true,
      firstItemNumber: assignedItems.size + 1,
      categories: unassignedCategories,
      columnCount: previewColumnCount(unassignedCategories)
    });
  }

  return views;
}

export function buildScoringPreviewTable(categories, scoreLevels, requestedColumnCount) {
  const expandedLevels = [];
  for (const level of scoreLevels) {
    const count = Math.max(0, Math.min(101 - expandedLevels.length, Number(level.columnCount) || 1));
    for (let index = 0; index < count; index += 1) expandedLevels.push(level);
    if (expandedLevels.length >= 101) break;
  }
  const scoreColumnCount = Math.max(1, Number(requestedColumnCount) || 1);
  const scoreColumnLabels = Array.from({ length: scoreColumnCount }, (_, index) => {
    const level = expandedLevels[index];
    return { name: level?.name || `Nilai ${index + 1}`, color: level?.color || "" };
  });
  const previewCategories = categories.map((category) => ({
    id: category.id,
    name: category.name,
    fields: categoryItemsForPreview(category).map((item) => {
      const source = category.scoreScales?.[item] || {};
      const minScore = configuredInteger(source.minScore) ?? 12;
      const configuredColumnCount = configuredInteger(source.columnCount);
      const columnCount = configuredColumnCount > 0 ? configuredColumnCount : 8;
      const scale = {
        minScore,
        columnCount,
        increment: Number.isInteger(Number(source.increment)) && Number(source.increment) > 0
          ? Number(source.increment)
          : 3
      };
      return {
        id: `${category.id}:${item}`,
        name: item,
        minScore: scale.minScore,
        maxScore: scale.minScore + (scale.columnCount - 1) * scale.increment,
        weight: category.weights?.[item] ?? 1,
        scoreColumns: Array.from({ length: scoreColumnCount }, (_, scoreIndex) => {
          if (scoreIndex >= scale.columnCount) return null;
          const value = scale.minScore + scoreIndex * scale.increment;
          if (value === 0) return null;
          const level = expandedLevels[scoreIndex];
          return {
            value,
            levelName: level?.name || `Nilai ${scoreIndex + 1}`,
            color: level?.color || ""
          };
        })
      };
    })
  }));
  return { scoreColumnCount, scoreColumnLabels, previewCategories };
}
