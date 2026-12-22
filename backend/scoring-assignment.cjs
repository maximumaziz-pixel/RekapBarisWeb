function normalizeScoringTierKey(value) {
  return String(value || "").trim().toLocaleUpperCase("id-ID");
}

function hasTimeAssignment(assignedCategories) {
  const timeCategoryIds = new Set(["WAKTU", "WAKTU_TAMPIL", "TIME", "PERFORMANCE_TIME"]);
  return assignedCategories.some((value) => timeCategoryIds.has(normalizeScoringTierKey(value)));
}

function isCriterionAssignedToCategories(criterion, assignedCategoryIds, categories) {
  if (assignedCategoryIds.has(normalizeScoringTierKey(criterion.categoryId))) return true;
  return categories.some((category) => category.selectionType === "group"
    && assignedCategoryIds.has(normalizeScoringTierKey(category.id))
    && normalizeScoringTierKey(category.parentCategoryId) === normalizeScoringTierKey(criterion.categoryId)
    && category.items.some((name) => normalizeScoringTierKey(name) === normalizeScoringTierKey(criterion.name)));
}

function getAssignedScoringCriteria(criteria, assignedCategoryIds, categories) {
  return criteria.filter((criterion) =>
    isCriterionAssignedToCategories(criterion, assignedCategoryIds, categories));
}

function getJudgeScoringReadiness(criteria, assignedCategoryIds, categories, tierName) {
  const allowedCriteria = getAssignedScoringCriteria(criteria, assignedCategoryIds, categories);
  const scoringReady = allowedCriteria.length > 0;
  return {
    allowedCriteria,
    scoringReady,
    scoringReadinessIssue: scoringReady
      ? ""
      : criteria.length
        ? "Kategori penilaian aktif belum cocok dengan penugasan juri."
        : `Belum ada item penilaian aktif untuk ${tierName}.`
  };
}

function normalizeCategoryLabel(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .trim().replace(/\s+/g, " ").toLocaleUpperCase("id-ID");
}

function scoringCategoryGroup(value) {
  const normalized = normalizeCategoryLabel(value);
  if (normalized.includes("DANTON")) return "DANTON";
  if (normalized.includes("KOSTUM")) return "KOSTUM";
  if (normalized.includes("VARFOR") || normalized.includes("VARIASI") || normalized.includes("FORMASI")) return "VARFOR";
  if (normalized.includes("PBB")) return "PBB";
  return normalized;
}

function getAssignedCategoryLabels(categories, assignedCategoryIds) {
  const selected = new Map();
  for (const value of assignedCategoryIds) {
    const normalizedValue = normalizeCategoryLabel(value);
    if (["WAKTU", "WAKTU_TAMPIL", "TIME", "PERFORMANCE_TIME"].includes(normalizedValue)) {
      selected.set("waktu tampil", { name: "Waktu Tampil", parentCategoryName: "" });
      continue;
    }

    const exactMatches = categories.filter((category) =>
      [category.id, category.name].some((candidate) => normalizeCategoryLabel(candidate) === normalizedValue));
    const groupMatches = ["PBB", "VARFOR", "DANTON", "KOSTUM"].includes(normalizedValue)
      ? categories.filter((category) => [
        category.id,
        category.name,
        category.rankingGroup
      ].some((candidate) => scoringCategoryGroup(candidate) === normalizedValue))
      : [];
    for (const category of exactMatches.length ? exactMatches : groupMatches) {
      const name = String(category.name || category.id).trim().replace(/\s+/g, " ");
      const parentCategoryName = String(category.parentCategoryName || "").trim().replace(/\s+/g, " ");
      const key = `${normalizeCategoryLabel(name)}:${normalizeCategoryLabel(parentCategoryName)}`;
      if (!selected.has(key)) selected.set(key, { name, parentCategoryName });
    }
  }

  const labels = [...selected.values()];
  const parentsByName = new Map();
  for (const { name, parentCategoryName } of labels) {
    if (!parentCategoryName) continue;
    const key = normalizeCategoryLabel(name);
    const parents = parentsByName.get(key) || new Set();
    parents.add(normalizeCategoryLabel(parentCategoryName));
    parentsByName.set(key, parents);
  }

  const uniqueLabels = new Map();
  for (const { name, parentCategoryName } of labels) {
    const duplicateAcrossParents = (parentsByName.get(normalizeCategoryLabel(name))?.size || 0) > 1;
    const label = duplicateAcrossParents && parentCategoryName
      ? `${name} (${parentCategoryName})`
      : name;
    const key = normalizeCategoryLabel(label);
    if (!uniqueLabels.has(key)) uniqueLabels.set(key, label);
  }
  return [...uniqueLabels.values()];
}

module.exports = {
  getAssignedCategoryLabels,
  getAssignedScoringCriteria,
  getJudgeScoringReadiness,
  hasTimeAssignment,
  isCriterionAssignedToCategories,
  normalizeScoringTierKey
};
