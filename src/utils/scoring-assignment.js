export function normalizeScoringTierKey(value) {
  return String(value || "").trim().toLocaleUpperCase("id-ID");
}

export function isCriterionAssignedToCategories(criterion, assignedCategoryIds, categories) {
  const normalizedAssignedCategoryIds = new Set(
    [...assignedCategoryIds].map(normalizeScoringTierKey)
  );
  if (normalizedAssignedCategoryIds.has(normalizeScoringTierKey(criterion.categoryId))) return true;
  return categories.some((category) => (category.itemGroups || []).some((group) => (
    normalizedAssignedCategoryIds.has(normalizeScoringTierKey(`scoring-assignment-group:${category.id}:${group.id}`))
    && normalizeScoringTierKey(category.id) === normalizeScoringTierKey(criterion.categoryId)
    && (group.items || []).some((name) => normalizeScoringTierKey(name) === normalizeScoringTierKey(criterion.name))
  )));
}
