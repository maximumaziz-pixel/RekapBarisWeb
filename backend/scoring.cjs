const {
  isCriterionAssignedToCategories,
  normalizeScoringTierKey
} = require("./scoring-assignment.cjs");

function parsePerformanceTime(value) {
  const match = /^(\d{2}):([0-5]\d)$/.exec(value || "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function isValidPerformanceTime(value) {
  return value === "" || parsePerformanceTime(value) !== null;
}

function scoringSummary(event) {
  const criteria = event.criteria.filter((criterion) => criterion.active);
  const configuration = event.scoringConfiguration || event.scoringFormat?.configuration;
  const configuredJudges = configuration?.judges || [];
  const configuredPenalties = configuration?.penalties || [];
  const configuredCategories = Array.isArray(configuration?.categories) ? configuration.categories : [];
  const assignmentCategories = configuredCategories.flatMap((category) => {
    const groups = Array.isArray(category.itemGroups) ? category.itemGroups : [];
    return groups.length
      ? groups.map((group) => ({
        id: `scoring-assignment-group:${category.id}:${group.id}`,
        name: group.name,
        selectionType: "group",
        parentCategoryId: category.id,
        items: [
          ...(Array.isArray(group.items) ? group.items : []),
          ...(Array.isArray(group.subSections) ? group.subSections.flatMap((subSection) => subSection.items || []) : [])
        ]
      }))
      : [{ ...category, selectionType: "category" }];
  });
  const rankGroups = [
    { id: "pbb", name: "PBB", setting: "klasemenPbb" },
    { id: "danton", name: "DANTON", setting: "klasemenDanton" },
    { id: "varfor", name: "VARFOR", setting: "klasemenVarfor" },
    { id: "kostum", name: "KOSTUM", setting: "klasemenKostum" }
  ];
  const groupForCategory = (category) => {
    const name = `${category.name || ""} ${category.id || ""}`.toLocaleLowerCase("id-ID");
    if (name.includes("danton")) return "danton";
    if (rankGroups.some((group) => group.id === category.rankingGroup)) return category.rankingGroup;
    if (name.includes("kostum") || name.includes("make up")) return "kostum";
    if (name.includes("varfor")) return "varfor";
    if (name.includes("pbb")) return "pbb";
    return null;
  };
  const itemLocation = (category, itemName) => {
    for (const [sectionOrder, group] of (category?.itemGroups || []).entries()) {
      if (group.items?.includes(itemName)) {
        return { sectionId: group.id, sectionName: group.name, sectionOrder, subSectionId: "", subSectionName: "", subSectionOrder: -1 };
      }
      for (const [subSectionOrder, subSection] of (group.subSections || []).entries()) {
        if (subSection.items?.includes(itemName)) {
          return {
            sectionId: group.id, sectionName: group.name, sectionOrder,
            subSectionId: subSection.id, subSectionName: subSection.name, subSectionOrder
          };
        }
      }
    }
    return {};
  };
  const configuredCategoryIds = new Set(configuredCategories.map((category) => category.id));
  const derivedCategories = [...new Map(criteria
    .filter((criterion) => !configuredCategoryIds.has(criterion.categoryId))
    .map((criterion) => [criterion.categoryId, { id: criterion.categoryId, name: criterion.categoryName || criterion.categoryId }])).values()];
  const categoryGroups = [...configuredCategories, ...derivedCategories].map((category) => ({
    id: category.id,
    name: category.name,
    rankingGroup: groupForCategory(category),
    itemGroups: Array.isArray(category.itemGroups) ? category.itemGroups : []
  }));
  const formulas = configuration?.settings?.scoreFormula?.formulas;
  const finalFormula = Array.isArray(formulas)
    ? formulas.find((entry) => entry.type === "Nilai Akhir")
    : null;
  const participants = event.registrations.map((registration) => {
    const criterionScores = criteria.map((criterion) => {
      const eligibleJudges = configuredJudges.filter((judge) => {
        const assignedCategoryIds = new Set((judge.categoryIds || []).map(normalizeScoringTierKey));
        return isCriterionAssignedToCategories(criterion, assignedCategoryIds, assignmentCategories);
      });
      const criterionScoresForParticipant = event.scores.filter((item) => item.registrationId === registration.id
        && item.criterionId === criterion.id);
      const matchedScoreIds = new Set();
      const judgeScores = eligibleJudges.map((judge) => {
        const label = judge.label || judge.name || judge.id || "";
        const score = (judge.id
          ? criterionScoresForParticipant.find((item) => item.judgeId === judge.id)
          : null) || criterionScoresForParticipant.find((item) => (
          item.judgeId == null && item.judgeLabel === label
        ));
        if (score) matchedScoreIds.add(score);
        return {
          judgeId: judge.id || score?.judgeId || null,
          label,
          value: score?.value ?? null,
          zeroReason: score?.zeroReason ?? null
        };
      });
      for (const score of criterionScoresForParticipant) {
        if (matchedScoreIds.has(score) || !score.judgeId) continue;
        const configuredJudge = configuredJudges.find((judge) => judge.id && judge.id === score.judgeId);
        const label = configuredJudge?.label || configuredJudge?.name || score.judgeLabel || score.judgeId || "";
        judgeScores.push({
          judgeId: score.judgeId || null,
          label,
          value: score.value ?? null,
          zeroReason: score.zeroReason ?? null
        });
        matchedScoreIds.add(score);
      }
      const values = judgeScores.map((score) => score.value).filter((value) => value !== null);
      const category = categoryGroups.find((item) => item.id === criterion.categoryId);
      return {
        criterionId: criterion.id,
        name: criterion.name,
        categoryId: criterion.categoryId,
        categoryName: criterion.categoryName,
        ...itemLocation(category, criterion.name),
        weight: criterion.weight,
        minScore: criterion.minScore,
        maxScore: criterion.maxScore,
        average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
        judgeScores,
        total: values.reduce((sum, value) => sum + value, 0),
        expected: eligibleJudges.length,
        submitted: values.length
      };
    });
    const complete = criterionScores.length > 0 && criterionScores.every((item) => item.expected > 0 && item.submitted >= item.expected);
    const categoryTotals = categoryGroups.map((category) => {
      const categoryCriteria = criterionScores.filter((item) => item.categoryId === category.id);
      const categoryComplete = categoryCriteria.length > 0
        && categoryCriteria.every((item) => item.expected > 0 && item.submitted >= item.expected);
      return {
        ...category,
        total: categoryCriteria.reduce((sum, item) => sum + item.total * item.weight, 0),
        complete: categoryComplete
      };
    });
    const selectedPenalties = registration.scoringPenalties && typeof registration.scoringPenalties === "object"
      ? registration.scoringPenalties
      : {};
    const penalties = configuredPenalties.map((penalty) => ({
      ...penalty,
      quantity: Math.max(0, Number(selectedPenalties[penalty.id]) || 0),
      total: Math.max(0, Number(selectedPenalties[penalty.id]) || 0) * penalty.value
    })).filter((penalty) => penalty.quantity > 0);
    const penaltyTotal = penalties.reduce((sum, penalty) => sum + penalty.total, 0);
    const formula = configuration?.settings?.scoreFormula;
    const selectedCategoryIds = Array.isArray(formula?.categoryIds)
      ? new Set(formula.categoryIds)
      : null;
    const scoreTotal = complete && Array.isArray(finalFormula?.terms) && finalFormula.terms.length
      ? finalFormula.terms.reduce((sum, term) => {
        const value = term.kind === "penalty" && term.value === "total"
          ? penaltyTotal
          : term.kind === "category"
            ? categoryTotals.find((category) => category.id === term.value)?.total || 0
            : 0;
        return sum + (term.kind === "penalty" ? -value : value);
      }, 0)
      : complete
        ? criterionScores.reduce((sum, item) => (
          selectedCategoryIds && !selectedCategoryIds.has(item.categoryId)
            ? sum
            : sum + item.total * item.weight
        ), 0)
        : null;
    const total = complete
      ? (Array.isArray(finalFormula?.terms) && finalFormula.terms.length
        ? scoreTotal
        : scoreTotal - (formula?.subtractPenalties === false ? 0 : penaltyTotal))
      : null;
    return {
      registrationId: registration.id,
      participantName: registration.participantName,
      teamName: registration.teamName,
      institution: registration.user?.institution || "",
      number: registration.scoringNumber,
      hasTeamLogo: Boolean(registration.teamLogoKey),
      isManual: !registration.userId,
      scores: criterionScores,
      categoryTotals,
      penalties,
      penaltyTotal,
      performanceTime: registration.scoringTime || "",
      total,
      complete
    };
  });
  const maxPerformanceTime = configuration?.settings?.maxPerformanceTime;
  const comparisonForSingle = (participant, selection) => {
    if (!selection || typeof selection !== "object") return null;
    if (selection.type === "time") {
      const seconds = parsePerformanceTime(participant.performanceTime);
      const maximum = parsePerformanceTime(maxPerformanceTime);
      return seconds === null || (maximum !== null && seconds > maximum) ? null : seconds;
    }
    if (selection.type === "category" && selection.categoryId === "danton") {
      const dantonCategories = participant.categoryTotals.filter((item) => item.rankingGroup === "danton");
      if (!dantonCategories.length || dantonCategories.some((item) => !item.complete)) return null;
      return dantonCategories.reduce((sum, item) => sum + item.total, 0);
    }
    const category = participant.categoryTotals.find((item) => item.id === selection.categoryId);
    if (!category?.complete) return null;
    if (selection.type === "category") return category.total;
    if (selection.type === "group") {
      const categoryDefinition = categoryGroups.find((item) => item.id === selection.categoryId);
      const group = categoryDefinition?.itemGroups.find((item) => item.id === selection.groupId);
      if (!group) return null;
      const itemNames = new Set([
        ...(group.items || []),
        ...(group.subSections || []).flatMap((subSection) => subSection.items || [])
      ]);
      const scores = participant.scores.filter((score) => score.categoryId === selection.categoryId && itemNames.has(score.name));
      if (!scores.length || scores.some((score) => score.expected === 0 || score.submitted < score.expected)) return null;
      return scores.reduce((sum, score) => sum + score.total * score.weight, 0);
    }
    return null;
  };
  const comparisonFor = (participant, selection) => Array.isArray(selection)
    ? selection.map((item) => comparisonForSingle(participant, item))
    : comparisonForSingle(participant, selection);
  const comparisonLabelFor = (selection) => {
    if (Array.isArray(selection)) return selection.map((item) => comparisonLabelFor(item)).filter(Boolean).join(" / ");
    if (!selection || typeof selection !== "object") return "";
    if (selection.type === "time") return "Waktu tampil";
    if (selection.type === "category" && selection.categoryId === "danton") return "Total Danton";
    const category = categoryGroups.find((item) => item.id === selection.categoryId);
    if (!category) return "";
    if (selection.type === "category") return category.name;
    const group = category.itemGroups.find((item) => item.id === selection.groupId);
    return group ? `${category.name} / ${group.name}` : "";
  };
  const compareComparisonValues = (a, b) => {
    const aValues = Array.isArray(a) ? a : [a];
    const bValues = Array.isArray(b) ? b : [b];
    for (let index = 0; index < Math.max(aValues.length, bValues.length); index += 1) {
      const aValue = aValues[index] ?? null;
      const bValue = bValues[index] ?? null;
      if (aValue === null || bValue === null) {
        if (aValue !== bValue) return aValue === null ? 1 : -1;
      } else if (aValue !== bValue) {
        return bValue - aValue;
      }
    }
    return 0;
  };
  const rankByValue = (items, getScore, isComplete, tieBreaker) => {
    const ranked = [...items].sort((a, b) => {
      const aComplete = isComplete(a);
      const bComplete = isComplete(b);
      if (aComplete !== bComplete) return aComplete ? -1 : 1;
      const scoreDifference = (getScore(b) ?? -Infinity) - (getScore(a) ?? -Infinity);
      if (scoreDifference) return scoreDifference;
      return compareComparisonValues(comparisonFor(a, tieBreaker), comparisonFor(b, tieBreaker));
    });
    let rank = 0;
    let previous;
    let previousComparison;
    return ranked.map((participant) => {
      const completeForRank = isComplete(participant);
      const score = completeForRank ? getScore(participant) : null;
      const comparisonValue = completeForRank ? comparisonFor(participant, tieBreaker) : null;
      if (!completeForRank) return { ...participant, rank: null, rankingTotal: null, comparisonValue: null };
      if (previous === undefined || score !== previous || JSON.stringify(comparisonValue) !== JSON.stringify(previousComparison)) rank += 1;
      previous = score;
      previousComparison = comparisonValue;
      return { ...participant, rank, rankingTotal: score, comparisonValue };
    });
  };
  const masterParticipants = participants.map((participant) => ({ ...participant }));
  const tieBreakers = configuration?.settings?.tieBreakers || {};
  const rankedParticipants = rankByValue(participants, (participant) => participant.total, (participant) => participant.complete, tieBreakers.overall);
  const rankingTieBreaker = (groupId) => {
    const categories = categoryGroups.filter((category) => category.rankingGroup === groupId);
    const categorySettings = tieBreakers.categories || {};
    if (Object.hasOwn(categorySettings, groupId)) return categorySettings[groupId] || undefined;
    const hasCategorySelection = categories.some((category) => Object.hasOwn(categorySettings, category.id));
    if (hasCategorySelection) return categories.map((category) => categorySettings[category.id]).filter(Boolean);
    return categorySettings[groupId] || undefined;
  };
  const configuredTieBreaker = (type, fallback) => {
    const entries = (Array.isArray(tieBreakers.entries) ? tieBreakers.entries : [])
      .filter((entry) => entry.type === type && entry.selection)
      .map((entry) => entry.selection);
    if (entries.length) return entries.length === 1 ? entries[0] : entries;
    return fallback;
  };
  const categoryRankings = categoryGroups.map((category) => {
    const categorySetting = tieBreakers.categories || {};
    const hasCategoryTieBreaker = Object.hasOwn(categorySetting, category.id);
    const categoryTieBreaker = configuredTieBreaker(
      category.name,
      hasCategoryTieBreaker ? categorySetting[category.id] : categorySetting[category.rankingGroup]
    );
    return {
      id: `category:${category.id}`,
      name: category.name,
      categoryId: category.id,
      categoryIds: [category.id],
      enabled: true,
      comparisonLabel: comparisonLabelFor(categoryTieBreaker),
      comparisonTypes: (Array.isArray(categoryTieBreaker) ? categoryTieBreaker : [categoryTieBreaker]).map((item) => item?.type || "score"),
      participants: rankByValue(
        participants,
        (participant) => participant.categoryTotals.find((item) => item.id === category.id)?.total ?? null,
        (participant) => participant.categoryTotals.find((item) => item.id === category.id)?.complete === true,
        categoryTieBreaker
      )
    };
  });
  const configuredFormulas = (Array.isArray(configuration?.settings?.scoreFormula?.formulas)
    ? configuration.settings.scoreFormula.formulas
    : [])
    .filter((formula) => typeof formula.type === "string" && formula.type.trim())
    .sort((left, right) => Number(right.type === finalFormula?.type) - Number(left.type === finalFormula?.type));
  const formulaRankings = configuredFormulas
    .map((formula) => {
      const categoryIds = [...new Set((Array.isArray(formula.terms) ? formula.terms : [])
        .filter((term) => term.kind === "category" && typeof term.value === "string")
        .map((term) => term.value))];
      const isFinalFormula = formula.type === finalFormula?.type;
      const scoreForFormula = (participant) => (Array.isArray(formula.terms) ? formula.terms : []).reduce((sum, term) => {
        const value = term.kind === "penalty" && term.value === "total"
          ? participant.penaltyTotal
          : term.kind === "category"
            ? participant.categoryTotals.find((category) => category.id === term.value)?.total || 0
            : 0;
        return sum + (term.operator === "-" || term.kind === "penalty" ? -value : value);
      }, 0);
      const formulaTieBreaker = configuredTieBreaker(
        formula.type,
        isFinalFormula ? tieBreakers.overall : undefined
      );
      return {
        id: isFinalFormula ? "overall" : `formula:${formula.type}`,
        name: formula.type,
        formulaType: formula.type,
        categoryIds,
        enabled: true,
        comparisonLabel: comparisonLabelFor(formulaTieBreaker),
        comparisonTypes: (Array.isArray(formulaTieBreaker) ? formulaTieBreaker : [formulaTieBreaker]).map((item) => item?.type || "score"),
        participants: isFinalFormula
          ? rankedParticipants
          : rankByValue(
            participants,
            scoreForFormula,
            (participant) => participant.complete,
            formulaTieBreaker
          )
      };
    });
  const rankings = [...rankGroups.map((group) => {
    const tieBreaker = rankingTieBreaker(group.id);
    return {
    ...group,
    categoryIds: categoryGroups
      .filter((category) => category.rankingGroup === group.id)
      .map((category) => category.id),
    enabled: true,
    comparisonLabel: comparisonLabelFor(tieBreaker),
    comparisonTypes: (Array.isArray(tieBreaker) ? tieBreaker : [tieBreaker]).map((item) => item?.type || "score"),
    participants: rankByValue(
      participants,
      (participant) => participant.categoryTotals
        .filter((category) => category.rankingGroup === group.id)
        .reduce((sum, category) => sum + category.total, 0),
      (participant) => {
        const categories = participant.categoryTotals.filter((category) => category.rankingGroup === group.id);
        return categories.length > 0 && categories.every((category) => category.complete);
      },
      tieBreaker
    )
  }; }), ...categoryRankings, ...formulaRankings, ...(finalFormula ? [] : [{
    id: "overall",
    name: "NILAI AKHIR KESELURUHAN",
    categoryIds: Array.isArray(finalFormula?.terms)
      ? [...new Set(finalFormula.terms.filter((term) => term.kind === "category").map((term) => term.value))]
      : [...categoryGroups.map((category) => category.id)],
    enabled: true,
    comparisonLabel: comparisonLabelFor(tieBreakers.overall),
    comparisonTypes: [tieBreakers.overall?.type || "score"],
    participants: rankedParticipants
  }])];
  return {
    participants: rankedParticipants,
    masterParticipants,
    rankings,
    settings: {
      kejuaraanApproved: Boolean(configuration?.settings?.kejuaraanApproved)
    }
  };
}

function scoringHistoryForParticipant(summary, registrationId, configuration, tier) {
  const participant = summary.masterParticipants.find((item) => item.registrationId === registrationId);
  if (!participant) return null;
  const categories = Array.isArray(configuration?.categories) ? configuration.categories : [];
  const settings = configuration?.settings || {};
  const configuredLevels = Array.isArray(settings.columnNames?.scoreLevels)
    ? settings.columnNames.scoreLevels
    : [];
  const expandedLevels = configuredLevels.flatMap((level) => Array.from(
    { length: Math.max(0, Math.min(101, Number(level.columnCount) || 1)) },
    () => level
  )).slice(0, 101);
  const fields = participant.scores.map((score) => {
    const category = categories.find((item) => item.id === score.categoryId);
    const scale = category?.scoreScales?.[score.name];
    const scaleMinScore = Number.isInteger(scale?.minScore) ? scale.minScore : 12;
    const increment = Number.isInteger(scale?.increment) && scale.increment > 0 ? scale.increment : 3;
    const columnCount = Number.isInteger(scale?.columnCount) && scale.columnCount > 0
      ? Math.min(scale.columnCount, 101)
      : 8;
    return { ...score, scaleMinScore, increment, columnCount };
  });
  const scoreColumnCount = Math.max(1, ...fields.map((field) => field.columnCount));
  const scoringFields = fields.map((field) => {
    const scoreColumns = Array.from({ length: scoreColumnCount }, (_, index) => {
      if (index >= field.columnCount) return null;
      const value = field.scaleMinScore + index * field.increment;
      const level = expandedLevels[index] || null;
      if (value < field.minScore || value > field.maxScore || value === 0) return null;
      return {
        value,
        levelName: typeof level?.name === "string" && level.name ? level.name : `Nilai ${index + 1}`,
        color: typeof level?.color === "string" ? level.color : ""
      };
    });
    return {
      id: field.criterionId,
      name: field.name,
      categoryId: field.categoryId,
      categoryName: field.categoryName || categories.find((category) => category.id === field.categoryId)?.name || "Penilaian",
      minScore: field.minScore,
      maxScore: field.maxScore,
      weight: field.weight,
      scoreColumns,
      scoreOptions: scoreColumns.filter(Boolean)
    };
  });
  const categoryOrder = new Map(categories.map((category, index) => [category.id, index]));
  const itemOrder = new Map();
  categories.forEach((category) => {
    const configuredItems = Array.isArray(category.items) && category.items.length
      ? category.items
      : Array.isArray(category.itemGroups)
        ? category.itemGroups.flatMap((group) => [
          ...(group.items || []),
          ...(group.subSections || []).flatMap((subSection) => subSection.items || [])
        ])
        : [];
    configuredItems.forEach((name, index) => itemOrder.set(`${category.id}\u0000${name}`, index));
  });
  scoringFields.sort((left, right) => (
    (categoryOrder.get(left.categoryId) ?? Number.MAX_SAFE_INTEGER)
      - (categoryOrder.get(right.categoryId) ?? Number.MAX_SAFE_INTEGER)
    || (itemOrder.get(`${left.categoryId}\u0000${left.name}`) ?? Number.MAX_SAFE_INTEGER)
      - (itemOrder.get(`${right.categoryId}\u0000${right.name}`) ?? Number.MAX_SAFE_INTEGER)
  ));
  const configuredJudges = Array.isArray(configuration?.judges) ? configuration.judges : [];
  const scoreJudges = new Map();
  configuredJudges.forEach((judge) => {
    const label = judge.label || judge.name || judge.id || "";
    const key = judge.id || label;
    scoreJudges.set(key, {
      judgeId: judge.id || null,
      label,
      assignedCategories: judge.categoryIds || [],
      scores: {},
      zeroReasons: {}
    });
  });
  participant.scores.forEach((score) => {
    for (const judgeScore of score.judgeScores || []) {
      const key = judgeScore.judgeId || judgeScore.label;
      const configuredJudge = configuredJudges.find((item) => (
        (judgeScore.judgeId && item.id === judgeScore.judgeId)
        || (!judgeScore.judgeId && (item.label || item.name) === judgeScore.label)
      ));
      const configuredKey = configuredJudge?.id || configuredJudge?.label || configuredJudge?.name || key;
      const judge = scoreJudges.get(configuredKey) || {
        judgeId: judgeScore.judgeId || null,
        label: judgeScore.label || judgeScore.judgeId || "Juri",
        assignedCategories: configuredJudge?.categoryIds || [],
        scores: {},
        zeroReasons: {}
      };
      if (judgeScore.value !== null && judgeScore.value !== undefined) {
        judge.scores[score.criterionId] = judgeScore.value;
      }
      if (judgeScore.zeroReason) judge.zeroReasons[score.criterionId] = judgeScore.zeroReason;
      scoreJudges.set(configuredKey, judge);
    }
  });
  const fieldCategories = [...categories];
  for (const field of scoringFields) {
    if (fieldCategories.some((category) => category.id === field.categoryId)) continue;
    fieldCategories.push({
      id: field.categoryId,
      name: field.categoryName || field.categoryId,
      items: []
    });
  }
  const categoriesWithFields = fieldCategories.map((category) => ({
    id: category.id,
    name: category.name || category.id,
    fields: scoringFields.filter((field) => field.categoryId === category.id)
  })).filter((category) => category.fields.length);
  const participantRankingPublished = tier.participantRankingPublished === true;
  const overallParticipant = summary.participants.find((item) => item.registrationId === registrationId) || null;
  const participantRankings = summary.rankings.map((ranking) => {
    const rankedParticipant = ranking.participants.find((item) => item.registrationId === registrationId) || null;
    if (!rankedParticipant) return null;
    const kind = ranking.id === "overall"
      ? "overall"
      : ranking.id.startsWith("formula:")
        ? "award"
        : ranking.id.startsWith("category:")
          ? "category"
          : "category";
    return {
      id: ranking.id,
      name: ranking.name,
      kind,
      categoryIds: ranking.categoryIds || (ranking.categoryId ? [ranking.categoryId] : []),
      comparisonLabel: ranking.comparisonLabel,
      comparisonTypes: ranking.comparisonTypes,
      participant: {
        registrationId: rankedParticipant.registrationId,
        rank: rankedParticipant.rank ?? null,
        rankingTotal: rankedParticipant.rankingTotal ?? null,
        comparisonValue: rankedParticipant.comparisonValue ?? null
      }
    };
  }).filter(Boolean);
  const normalizedRankingName = (value) => String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("id-ID");
  const uniqueRankings = [...new Map(participantRankings.map((ranking) => {
    const categoryIds = [...ranking.categoryIds].sort();
    const key = [
      ranking.kind,
      normalizedRankingName(ranking.name),
      categoryIds.join(","),
      ranking.participant.rank,
      ranking.participant.rankingTotal
    ].join("|");
    return [key, ranking];
  })).values()];
  const overall = overallParticipant
    ? participantRankingPublished
      ? {
        registrationId: overallParticipant.registrationId,
        total: overallParticipant.total,
        complete: overallParticipant.complete,
        rank: overallParticipant.rank ?? null,
        rankingTotal: overallParticipant.rankingTotal ?? null,
        comparisonValue: overallParticipant.comparisonValue ?? null
      }
      : {
        registrationId: overallParticipant.registrationId,
        total: overallParticipant.total,
        complete: overallParticipant.complete
      }
    : null;
  return {
    tier: {
      id: tier.id,
      name: tier.name,
      participantRankingPublished
    },
    participantRankingPublished,
    rankingPublished: participantRankingPublished,
    configuration: configuration || {},
    participant,
    scoreColumnCount,
    scoreColumnLabels: Array.from({ length: scoreColumnCount }, (_, index) => {
      const level = expandedLevels[index] || null;
      return {
        name: typeof level?.name === "string" && level.name ? level.name : `Nilai ${index + 1}`,
        color: typeof level?.color === "string" ? level.color : ""
      };
    }),
    sections: categoriesWithFields.map(({ id, name }) => ({ id, name })),
    categories: categoriesWithFields,
    fields: scoringFields,
    judges: [...scoreJudges.values()],
    overall,
    rankings: participantRankingPublished ? uniqueRankings : []
  };
}

module.exports = {
  isValidPerformanceTime,
  parsePerformanceTime,
  scoringSummary,
  scoringHistoryForParticipant
};
