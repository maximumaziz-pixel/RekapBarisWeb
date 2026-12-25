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
    ? category.itemGroups.flatMap((group) => [
      ...(Array.isArray(group?.items) ? group.items : []),
      ...(Array.isArray(group?.subSections)
        ? group.subSections.flatMap((subSection) => Array.isArray(subSection?.items) ? subSection.items : [])
        : [])
    ])
    : [];
  return [...new Set([...items, ...groupedItems]
    .filter((item) => typeof item === "string" && item.trim()))];
}

export function itemsInScoringGroup(group) {
  return [
    ...(Array.isArray(group?.items) ? group.items : []),
    ...(Array.isArray(group?.subSections)
      ? group.subSections.flatMap((subSection) => Array.isArray(subSection?.items) ? subSection.items : [])
      : [])
  ];
}

export function normalizeScoringItemGroups(category) {
  const items = categoryItemsForPreview(category);
  const groups = (Array.isArray(category?.itemGroups) ? category.itemGroups : [])
    .filter((group) => group && typeof group === "object")
    .map((group, groupIndex) => ({
      id: typeof group.id === "string" && group.id ? group.id : `group-${category?.id || "category"}-${groupIndex + 1}`,
      name: typeof group.name === "string" && group.name.trim() ? group.name : `Bagian ${groupIndex + 1}`,
      items: Array.isArray(group.items) ? group.items.filter((item) => items.includes(item)) : [],
      subSections: (Array.isArray(group.subSections) ? group.subSections : [])
        .filter((subSection) => subSection && typeof subSection === "object")
        .map((subSection, subSectionIndex) => ({
          id: typeof subSection.id === "string" && subSection.id
            ? subSection.id
            : `subsection-${category?.id || "category"}-${groupIndex + 1}-${subSectionIndex + 1}`,
          name: typeof subSection.name === "string" && subSection.name.trim()
            ? subSection.name
            : `Sub Bagian ${subSectionIndex + 1}`,
          items: Array.isArray(subSection.items) ? subSection.items.filter((item) => items.includes(item)) : []
        }))
    }));
  if (!groups.length) {
    groups.push({
      id: `group-${category?.id || "category"}-1`,
      name: "Bagian 1",
      items: [...items],
      subSections: []
    });
  }
  const assignedItems = new Set(groups.flatMap(itemsInScoringGroup));
  groups[0].items.push(...items.filter((item) => !assignedItems.has(item)));
  return groups;
}

export function scoringItemLocation(category, itemName) {
  for (const [sectionOrder, group] of (category?.itemGroups || []).entries()) {
    if (group.items?.includes(itemName)) {
      return { sectionId: group.id, sectionName: group.name, sectionOrder, subSectionId: "", subSectionName: "", subSectionOrder: -1 };
    }
    for (const [subSectionOrder, subSection] of (group.subSections || []).entries()) {
      if (subSection.items?.includes(itemName)) {
        return {
          sectionId: group.id,
          sectionName: group.name,
          sectionOrder,
          subSectionId: subSection.id,
          subSectionName: subSection.name,
          subSectionOrder
        };
      }
    }
  }
  return null;
}

export function groupScoringFieldsBySection(fields = []) {
  const sections = [];
  const sectionByKey = new Map();
  for (const field of fields) {
    if (!field.sectionName) {
      const key = "__unsectioned__";
      if (!sectionByKey.has(key)) {
        const section = { id: key, name: "", order: Number.MAX_SAFE_INTEGER, fields: [], subSections: [] };
        sectionByKey.set(key, section);
        sections.push(section);
      }
      sectionByKey.get(key).fields.push(field);
      continue;
    }
    const sectionKey = field.sectionId || field.sectionName;
    if (!sectionByKey.has(sectionKey)) {
      const section = {
        id: sectionKey,
        name: field.sectionName,
        order: Number.isInteger(field.sectionOrder) ? field.sectionOrder : sections.length,
        fields: [],
        subSections: [],
        subSectionByKey: new Map()
      };
      sectionByKey.set(sectionKey, section);
      sections.push(section);
    }
    const section = sectionByKey.get(sectionKey);
    if (!field.subSectionName) {
      section.fields.push(field);
      continue;
    }
    const subSectionKey = field.subSectionId || field.subSectionName;
    if (!section.subSectionByKey.has(subSectionKey)) {
      const subSection = {
        id: subSectionKey,
        name: field.subSectionName,
        order: Number.isInteger(field.subSectionOrder) ? field.subSectionOrder : section.subSections.length,
        fields: []
      };
      section.subSectionByKey.set(subSectionKey, subSection);
      section.subSections.push(subSection);
    }
    section.subSectionByKey.get(subSectionKey).fields.push(field);
  }
  return sections
    .sort((left, right) => left.order - right.order)
    .map(({ subSectionByKey, ...section }) => ({
      ...section,
      subSections: section.subSections.sort((left, right) => left.order - right.order)
    }));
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
      const selectedItems = new Set(selectedGroups.flatMap(itemsInScoringGroup));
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
      items: group.items.filter((item) => !assignedItems.has(`${category.id}\u0000${item}`)),
      subSections: (group.subSections || []).map((subSection) => ({
        ...subSection,
        items: (subSection.items || []).filter((item) => !assignedItems.has(`${category.id}\u0000${item}`))
      })).filter((subSection) => subSection.items.length)
    })).filter((group) => itemsInScoringGroup(group).length)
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
      const location = scoringItemLocation(category, item) || {};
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
        ...location,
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
