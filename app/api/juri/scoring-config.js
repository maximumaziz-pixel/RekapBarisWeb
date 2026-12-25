export const ZERO_SCORE_REASONS = [
  'Gerakan tidak dilakukan',
  'Gerakan salah',
  'Danton salah aba-aba',
];

export function getEventScoringConfiguration(event, registration) {
  const savedConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || null;
  const tiers = Array.isArray(savedConfiguration?.tiers) && savedConfiguration.tiers.length
    ? savedConfiguration.tiers
    : [{ id: 'default', configuration: savedConfiguration }];
  const tierKey = normalizedCategory(registration.scoringTierId);
  const tier = tiers.find((item) => normalizedCategory(item.id) === tierKey)
    || tiers.find((item) => normalizedCategory(item.name) === tierKey)
    || tiers.find((item) => item.system !== 'GRAND_FINAL')
    || tiers[0];
  return {
    configuration: tier?.configuration || savedConfiguration,
    tierId: tier?.id || 'default',
    tierName: tier?.name || 'Tingkatan belum ditentukan',
    defaultTierId: tiers.find((item) => item.system !== 'GRAND_FINAL')?.id || tiers[0]?.id || 'default',
  };
}

export function getAssignedJudge(configuration, user) {
  const assignments = Array.isArray(configuration?.judgeAssignments) ? configuration.judgeAssignments : [];
  return assignments.find((assignment) => assignment.judgeId === user.id) || null;
}

function categoryList(configuration, criteria) {
  const configuredCategories = Array.isArray(configuration?.categories) ? configuration.categories : [];
  if (configuredCategories.length) return configuredCategories;
  return [...new Map(criteria.map((criterion) => [
    normalizedCategory(criterion.categoryId),
    { id: criterion.categoryId, name: criterion.categoryName || criterion.categoryId },
  ])).values()];
}

function isDantonCategory(category) {
  return category.rankingGroup === 'danton'
    || `${category.name || ''} ${category.id || ''}`.toLocaleLowerCase('id-ID').includes('danton');
}

function normalizedCategory(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleUpperCase('id-ID');
}

function categoryGroup(value) {
  const normalized = normalizedCategory(value);
  if (normalized.includes('DANTON')) return 'DANTON';
  if (normalized.includes('KOSTUM')) return 'KOSTUM';
  if (normalized.includes('VARFOR') || normalized.includes('VARIASI') || normalized.includes('FORMASI')) return 'VARFOR';
  if (normalized.includes('PBB')) return 'PBB';
  if (['WAKTU', 'WAKTU_TAMPIL', 'TIME', 'PERFORMANCE_TIME'].includes(normalized)) return 'WAKTU';
  return normalized;
}

function isCategoryAssigned(assignment, category) {
  const values = assignment.assignedCategories || [];
  const assignedCategories = new Set(values.map(normalizedCategory));
  if ([category.id, category.name].filter(Boolean).some((value) => assignedCategories.has(normalizedCategory(value)))) {
    return true;
  }
  const legacyGroups = new Set(values.map(normalizedCategory)
    .filter((value) => ['PBB', 'VARFOR', 'DANTON', 'KOSTUM'].includes(value)));
  const categoryGroups = [category.rankingGroup, isDantonCategory(category) ? 'DANTON' : '']
    .filter(Boolean).map(categoryGroup);
  return categoryGroups.some((group) => legacyGroups.has(group));
}

function assignedGroupItemNames(assignment, category) {
  const assignedCategories = new Set((assignment.assignedCategories || []).map(normalizedCategory));
  const groups = Array.isArray(category.itemGroups) ? category.itemGroups : [];
  return new Set(groups
    .filter((group) => [
      group.id,
      group.name,
      `scoring-assignment-group:${category.id}:${group.id}`,
    ].some((value) => value && assignedCategories.has(normalizedCategory(value))))
    .flatMap((group) => [
      ...(group.items || []),
      ...(group.subSections || []).flatMap((subSection) => subSection.items || [])
    ])
    .map(normalizedCategory));
}

function scoreOptions(configuration, category, criterion) {
  const scale = category.scoreScales?.[criterion.name];
  const hasScale = Boolean(scale && Number.isInteger(scale.columnCount) && scale.columnCount >= 1
    && Number.isInteger(scale.increment) && scale.increment >= 1
    && Number.isInteger(scale.minScore));
  const configuredScale = hasScale ? scale : {
    minScore: 12,
    increment: 3,
    columnCount: 8,
  };
  const scoreLevels = configuration.settings?.columnNames?.scoreLevels || [];
  const levels = [];
  for (const level of scoreLevels) {
    const count = Math.max(0, Math.min(101 - levels.length, Number(level.columnCount) || 1));
    for (let index = 0; index < count; index += 1) levels.push(level);
    if (levels.length >= 101) break;
  }
  const expandedLevels = levels.length ? levels : scoreLevels;
  return Array.from({ length: Math.min(configuredScale.columnCount, 101) }, (_, index) => {
    const value = configuredScale.minScore + index * configuredScale.increment;
    const level = expandedLevels[index] || null;
    return {
      value,
      color: typeof level?.color === 'string' ? level.color : '',
      levelName: typeof level?.name === 'string' ? level.name : 'Nilai',
    };
  }).filter(({ value }) => (
    value >= criterion.minScore && value <= criterion.maxScore
  ));
}

function configuredCategories(event) {
  const savedConfiguration = event.scoringConfiguration || event.scoringFormat?.configuration || {};
  const configurations = Array.isArray(savedConfiguration.tiers)
    ? savedConfiguration.tiers.map((tier) => tier.configuration || {})
    : [savedConfiguration];
  const categories = new Map();
  for (const criterion of event.criteria || []) {
    if (criterion.categoryId) categories.set(criterion.categoryId, {
      id: criterion.categoryId,
      name: criterion.categoryName || criterion.categoryId,
    });
  }
  for (const configuration of configurations) {
    for (const category of configuration.categories || []) {
      if (category?.id) categories.set(category.id, {
        ...categories.get(category.id),
        ...category,
        id: category.id,
        name: category.name || category.id,
      });
    }
  }
  return [...categories.values()];
}

export function getAssignedCategoryLabels(event, user) {
  const assignment = getAssignedJudge(event, user);
  if (!assignment) return [];
  const categories = configuredCategories(event);
  const labels = new Set();
  for (const value of assignment.assignedCategories || []) {
    const group = categoryGroup(value);
    if (group === 'WAKTU') continue;
    let matches = categories.filter((category) => (
      [category.id, category.name].some((candidate) => normalizedCategory(candidate) === normalizedCategory(value))
    ));
    if (!matches.length && ['PBB', 'VARFOR', 'DANTON', 'KOSTUM'].includes(normalizedCategory(value))) {
      matches = categories.filter((category) => (
        [category.id, category.name, category.rankingGroup]
          .some((candidate) => candidate && categoryGroup(candidate) === group)
      ));
    }
    if (matches.length) matches.forEach((category) => labels.add(category.name));
    else labels.add(({ PBB: 'PBB', VARFOR: 'Variasi & Formasi', DANTON: 'Danton', KOSTUM: 'Kostum' })[group] || value);
  }
  return [...labels];
}

export function buildJudgeScoringForm(event, registration, user) {
  const { configuration, tierId, tierName, defaultTierId } = getEventScoringConfiguration(event, registration);
  if (!configuration) return { error: 'Event belum memiliki konfigurasi penilaian dari Admin.' };

  const assignment = getAssignedJudge(event, user);
  if (!assignment) {
    return {
      error: 'Akun Dewan Juri ini belum menerima penugasan untuk event. Minta Admin mengatur kategori penilaian event.',
    };
  }
  const judgeLabel = user.name && user.username
    ? `${user.name} (${user.username})`
    : user.username || user.name || user.id;

  const activeCriteria = event.criteria.filter((criterion) => (
    criterion.active && (
      normalizedCategory(criterion.tierId || defaultTierId) === normalizedCategory(tierId)
      || normalizedCategory(criterion.tierId) === normalizedCategory(tierName)
    )
  ));
  const categories = categoryList(configuration, activeCriteria);
  const sections = categories.map((category) => {
    const criteria = activeCriteria.filter((criterion) => (
      normalizedCategory(criterion.categoryId) === normalizedCategory(category.id)
    ));
    const groupItemNames = assignedGroupItemNames(assignment, category);
    const categoryAssigned = isCategoryAssigned(assignment, category);
    const assignedCriteria = criteria.filter((criterion) => (
      categoryAssigned || groupItemNames.has(normalizedCategory(criterion.name))
    ));
    const groups = Array.isArray(category.itemGroups) ? category.itemGroups : [];
    const assignedNames = new Set();
    const categoryItemOrder = new Map(
      (Array.isArray(category.items) ? category.items : groups.flatMap((group) => [
        ...(group.items || []),
        ...(group.subSections || []).flatMap((subSection) => subSection.items || [])
      ]))
        .map((itemName, index) => [itemName, index])
    );
    const itemGroups = groups.map((group) => {
      const groupedFields = [
        ...(group.items || []).map((itemName) => ({ itemName, subSection: null, subSectionOrder: -1 })),
        ...(group.subSections || []).flatMap((subSection, subSectionOrder) =>
          (subSection.items || []).map((itemName) => ({ itemName, subSection, subSectionOrder })))
      ].map(({ itemName, subSection, subSectionOrder }) => {
        const criterion = assignedCriteria.find((item) => normalizedCategory(item.name) === normalizedCategory(itemName));
        if (!criterion || assignedNames.has(criterion.name)) return null;
        assignedNames.add(criterion.name);
        return {
          criterion,
          metadata: {
            sectionId: group.id,
            sectionName: group.name || category.name,
            sectionOrder: groups.indexOf(group),
            subSectionId: subSection?.id || "",
            subSectionName: subSection?.name || "",
            subSectionOrder
          }
        };
      }).filter(Boolean).sort((left, right) => (
        categoryItemOrder.get(left.criterion.name) - categoryItemOrder.get(right.criterion.name)
      ));
      return {
        id: group.id,
        name: group.name || category.name,
        fields: groupedFields.map(({ criterion, metadata }) => ({
          id: criterion.id,
          categoryId: criterion.categoryId,
          name: criterion.name,
          ...metadata,
          minScore: criterion.minScore,
          maxScore: criterion.maxScore,
          weight: criterion.weight,
          scoreOptions: scoreOptions(configuration, category, criterion),
          judgeLabel,
        })),
      };
    }).filter((group) => group.fields.length);

    const configuredItemOrder = Array.isArray(category.items)
      ? category.items
      : groups.flatMap((group) => [
        ...(group.items || []),
        ...(group.subSections || []).flatMap((subSection) => subSection.items || [])
      ]);
    const ungrouped = configuredItemOrder
      .map((itemName) => assignedCriteria.find((criterion) => normalizedCategory(criterion.name) === normalizedCategory(itemName)))
      .filter((criterion) => criterion && !assignedNames.has(criterion.name));
    if (ungrouped.length) {
      itemGroups.push({
        id: `other-${category.id}`,
        name: 'Lainnya',
        fields: ungrouped.map((criterion) => ({
          id: criterion.id,
          categoryId: criterion.categoryId,
          name: criterion.name,
          minScore: criterion.minScore,
          maxScore: criterion.maxScore,
          weight: criterion.weight,
          scoreOptions: scoreOptions(configuration, category, criterion),
          judgeLabel,
        })),
      });
    }

    return {
      id: category.id,
      name: category.name || category.id,
      rankingGroup: category.rankingGroup || (isDantonCategory(category) ? 'danton' : ''),
      itemGroups,
    };
  }).filter((category) => category.itemGroups.length);

  const fields = sections.flatMap((section) => section.itemGroups.flatMap((group) => group.fields));
  if (!fields.length) {
    return { error: `Juri "${judgeLabel}" tidak memiliki item penilaian aktif pada tingkatan peserta ini.` };
  }
  const categoryOrder = new Map(categories.map((category, index) => [category.id, index]));
  const itemOrder = new Map();
  categories.forEach((category) => {
    const items = Array.isArray(category.items) && category.items.length
      ? category.items
      : (category.itemGroups || []).flatMap((group) => [
        ...(group.items || []),
        ...(group.subSections || []).flatMap((subSection) => subSection.items || [])
      ]);
    items.forEach((name, index) => itemOrder.set(`${category.id}\u0000${name}`, index));
  });
  fields.sort((left, right) => (
    (categoryOrder.get(left.categoryId) ?? Number.MAX_SAFE_INTEGER)
      - (categoryOrder.get(right.categoryId) ?? Number.MAX_SAFE_INTEGER)
    || (itemOrder.get(`${left.categoryId}\u0000${left.name}`) ?? Number.MAX_SAFE_INTEGER)
      - (itemOrder.get(`${right.categoryId}\u0000${right.name}`) ?? Number.MAX_SAFE_INTEGER)
  ));
  const scoreColumnCount = Math.max(1, ...fields.map((field) => {
    const category = categories.find((item) => item.id === event.criteria.find((criterion) => criterion.id === field.id)?.categoryId);
    const scale = category?.scoreScales?.[field.name];
    return Number.isInteger(scale?.columnCount) && scale.columnCount > 0
      ? Math.min(scale.columnCount, 101)
      : 8;
  }));
  const configuredLevels = configuration.settings?.columnNames?.scoreLevels || [];
  const expandedLevels = configuredLevels.flatMap((level) => Array.from(
    { length: Math.max(0, Math.min(101, Number(level.columnCount) || 1)) },
    () => level
  )).slice(0, scoreColumnCount);
  const scoreColumnLabels = Array.from({ length: scoreColumnCount }, (_, index) => {
    const level = expandedLevels[index] || configuredLevels[index];
    return {
      name: typeof level?.name === 'string' && level.name ? level.name : `Nilai ${index + 1}`,
      color: typeof level?.color === 'string' ? level.color : '',
    };
  });

  return {
    judgeLabel,
    assignedCategories: getAssignedCategoryLabels(event, user),
    timeAssigned: false,
    sections,
    fields,
    scoreColumnCount,
    scoreColumnLabels,
    maxPerformanceTime: configuration.settings?.maxPerformanceTime || '',
    configuration,
    tierId,
    tierName,
  };
}
