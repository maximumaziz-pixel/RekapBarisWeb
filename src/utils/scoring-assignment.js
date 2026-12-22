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

export function findJudgeScore(scores, judge) {
  const judgeId = judge?.judgeId || judge?.id;
  return (Array.isArray(scores) ? scores : []).find((score) => {
    if (score?.judgeId != null) return Boolean(judgeId && score.judgeId === judgeId);
    const judgeLabel = judge?.label || judge?.name;
    return Boolean(judgeLabel && (score?.label || score?.judgeLabel) === judgeLabel);
  });
}

export function judgeScoreMatchesJudge(score, judge) {
  return Boolean(findJudgeScore([score], judge));
}

export function isCriterionForJudge(criterion, judge, categories, scoreEntries = []) {
  const assignedCategories = judge?.assignedCategories || judge?.categoryIds || [];
  if (isCriterionAssignedToCategories(criterion, new Set(assignedCategories), categories || [])) return true;

  const criterionId = criterion?.id || criterion?.criterionId;
  if (!criterionId) return false;
  if (judge?.scores && Object.prototype.hasOwnProperty.call(judge.scores, criterionId)) return true;
  if (findJudgeScore(criterion?.judgeScores, judge)) return true;
  return scoreEntries.some((score) => (
    score.criterionId === criterionId && judgeScoreMatchesJudge(score, judge)
  ));
}

export function filterCriteriaForJudge(criteria, judge, categories, scoreEntries = []) {
  return (Array.isArray(criteria) ? criteria : []).filter((criterion) => (
    isCriterionForJudge(criterion, judge, categories, scoreEntries)
  ));
}
