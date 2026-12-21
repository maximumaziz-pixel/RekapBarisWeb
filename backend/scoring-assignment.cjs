function normalizeScoringTierKey(value) {
  return String(value || "").trim().toLocaleUpperCase("id-ID");
}

function isCriterionAssignedToCategories(criterion, assignedCategoryIds, categories) {
  if (assignedCategoryIds.has(normalizeScoringTierKey(criterion.categoryId))) return true;
  return categories.some((category) => category.selectionType === "group"
    && assignedCategoryIds.has(normalizeScoringTierKey(category.id))
    && normalizeScoringTierKey(category.parentCategoryId) === normalizeScoringTierKey(criterion.categoryId)
    && category.items.some((name) => normalizeScoringTierKey(name) === normalizeScoringTierKey(criterion.name)));
}

module.exports = { isCriterionAssignedToCategories };
