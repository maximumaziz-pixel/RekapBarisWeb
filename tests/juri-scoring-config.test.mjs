import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJudgeScoringForm, getAssignedCategoryLabels } from '../app/api/juri/scoring-config.js';

const user = {
  id: 'judge-1',
  name: 'Dewan Juri Satu',
  username: 'judge_one',
  email: 'judge_one@rekapbaris.com',
  institution: 'Asosiasi Lomba',
};

function eventFixture() {
  return {
    scoringConfiguration: {
      tiers: [{
        id: 'reguler',
        configuration: {
          categories: [{
            id: 'pbb',
            name: 'PBB',
            rankingGroup: 'pbb',
            scoreScales: {
              'Sikap Sempurna': { minScore: 0, increment: 5, columnCount: 3 },
            },
            itemGroups: [{ id: 'gerakan', name: 'Gerakan', items: ['Sikap Sempurna', 'Langkah Tegap'] }],
          }],
          settings: {
            maxPerformanceTime: '03:30',
            columnNames: { scoreLevels: [
              { name: 'Kurang', color: '#fee2e2' },
              { name: 'Cukup', color: '#fef3c7' },
              { name: 'Baik', color: '#dcfce7' },
            ] },
          },
        },
      }],
    },
    criteria: [
      { id: 'criterion-1', tierId: '', categoryId: 'pbb', categoryName: 'PBB', name: 'Sikap Sempurna', active: true, minScore: 0, maxScore: 100, weight: 1 },
      { id: 'criterion-2', tierId: '', categoryId: 'pbb', categoryName: 'PBB', name: 'Langkah Tegap', active: true, minScore: 0, maxScore: 100, weight: 2 },
      { id: 'other-tier', tierId: 'vip', categoryId: 'pbb', categoryName: 'PBB', name: 'Item Tier Lain', active: true, minScore: 0, maxScore: 100, weight: 1 },
    ],
    judgeAssignments: [{ judgeId: 'judge-1', assignedCategories: ['PBB'] }],
  };
}

test('builds scoring fields from the event tier assigned to the exact judge account', () => {
  const form = buildJudgeScoringForm(eventFixture(), { scoringTierId: null }, user);
  assert.equal(form.judgeLabel, 'Dewan Juri Satu (judge_one)');
  assert.equal(form.maxPerformanceTime, '03:30');
  assert.deepEqual(form.assignedCategories, ['PBB']);
  assert.equal(form.timeAssigned, false);
  assert.deepEqual(form.fields.map(({ id }) => id), ['criterion-1', 'criterion-2']);
  assert.equal(form.sections[0].itemGroups[0].fields[1].weight, 2);
  assert.equal(form.scoreColumnCount, 8);
  assert.deepEqual(form.scoreColumnLabels.slice(0, 3).map(({ name }) => name), ['Kurang', 'Cukup', 'Baik']);
  assert.deepEqual(form.sections[0].itemGroups[0].fields[0].scoreOptions, [
    { value: 0, color: '#fee2e2', levelName: 'Kurang' },
    { value: 5, color: '#fef3c7', levelName: 'Cukup' },
    { value: 10, color: '#dcfce7', levelName: 'Baik' },
  ]);
  assert.equal(form.sections[0].itemGroups[0].fields[1].scoreOptions.length, 8);
  assert.deepEqual(form.sections[0].itemGroups[0].fields[1].scoreOptions.slice(0, 2).map(({ value }) => value), [12, 15]);
});

test('preserves the configured item order even when database criteria have a different order', () => {
  const event = eventFixture();
  event.scoringConfiguration.tiers[0].configuration.categories[0].items = ['Langkah Tegap', 'Sikap Sempurna'];
  event.criteria.reverse();

  const form = buildJudgeScoringForm(event, { scoringTierId: null }, user);
  assert.deepEqual(form.fields.map(({ id }) => id), ['criterion-2', 'criterion-1']);
});

test('does not match judge accounts by names or profile text', () => {
  const unknownJudge = { ...user, id: 'unassigned-user', name: 'Dewan Juri Lain', username: 'judge_other', institution: '' };
  const form = buildJudgeScoringForm(eventFixture(), { scoringTierId: null }, unknownJudge);
  assert.match(form.error, /belum menerima penugasan/);
});

test('excludes active criteria from categories not assigned to the account', () => {
  const event = eventFixture();
  event.scoringConfiguration.tiers[0].configuration.categories.push({
    id: 'kostum',
    name: 'Kostum',
    rankingGroup: 'kostum',
    itemGroups: [{ id: 'atribut', name: 'Atribut', items: ['Kerapian Kostum'] }],
  });
  event.criteria.push({
    id: 'kostum-criterion',
    tierId: '',
    categoryId: 'kostum',
    categoryName: 'Kostum',
    name: 'Kerapian Kostum',
    active: true,
    minScore: 0,
    maxScore: 100,
    weight: 1,
  });
  const form = buildJudgeScoringForm(event, { scoringTierId: null }, user);
  assert.deepEqual(form.fields.map(({ id }) => id), ['criterion-1', 'criterion-2']);
});

test('refuses to create a form when the matched judge has no assigned active criteria', () => {
  const event = eventFixture();
  event.judgeAssignments[0].assignedCategories = ['KOSTUM'];
  const form = buildJudgeScoringForm(event, { scoringTierId: null }, user);
  assert.match(form.error, /tidak memiliki item penilaian aktif/);
});

test('keeps a specific Danton assignment from granting the other Danton category', () => {
  const event = eventFixture();
  event.scoringConfiguration.tiers[0].configuration.categories = [
    { id: 'danton-pbb', name: 'Danton PBB', rankingGroup: 'danton', itemGroups: [{ id: 'pbb', items: ['Sikap'] }] },
    { id: 'danton-varfor', name: 'Danton Varfor', rankingGroup: 'danton', itemGroups: [{ id: 'varfor', items: ['Intonasi'] }] },
  ];
  event.criteria = [
    { id: 'danton-pbb-criterion', tierId: '', categoryId: 'danton-pbb', categoryName: 'Danton PBB', name: 'Sikap', active: true, minScore: 0, maxScore: 100, weight: 1 },
    { id: 'danton-varfor-criterion', tierId: '', categoryId: 'danton-varfor', categoryName: 'Danton Varfor', name: 'Intonasi', active: true, minScore: 0, maxScore: 100, weight: 1 },
  ];
  event.judgeAssignments[0].assignedCategories = ['danton-pbb'];

  const form = buildJudgeScoringForm(event, { scoringTierId: null }, user);
  assert.deepEqual(form.fields.map(({ id }) => id), ['danton-pbb-criterion']);
});

test('never assigns performance-time recording to judges', () => {
  const event = eventFixture();
  event.judgeAssignments[0].assignedCategories = ['PBB', 'WAKTU'];
  const form = buildJudgeScoringForm(event, { scoringTierId: null }, user);

  assert.equal(form.timeAssigned, false);
  assert.deepEqual(form.assignedCategories, ['PBB']);
  assert.deepEqual(getAssignedCategoryLabels(event, user), ['PBB']);
});

test('does not accept legacy time-only judge assignments', () => {
  const event = eventFixture();
  event.judgeAssignments[0].assignedCategories = ['WAKTU'];
  const form = buildJudgeScoringForm(event, { scoringTierId: null }, user);

  assert.match(form.error, /tidak memiliki item penilaian aktif/);
});

test('uses exact configured category IDs without grouping custom categories together', () => {
  const event = eventFixture();
  event.scoringConfiguration.tiers[0].configuration.categories = [
    { id: 'pbb-formation', name: 'Formasi PBB', rankingGroup: 'pbb', itemGroups: [{ id: 'formation', items: ['Sikap Sempurna'] }] },
    { id: 'pbb-march', name: 'Langkah PBB', rankingGroup: 'pbb', itemGroups: [{ id: 'march', items: ['Langkah Tegap'] }] },
  ];
  event.criteria[0].categoryId = 'pbb-formation';
  event.criteria[0].categoryName = 'Formasi PBB';
  event.criteria[1].categoryId = 'pbb-march';
  event.criteria[1].categoryName = 'Langkah PBB';
  event.judgeAssignments[0].assignedCategories = ['pbb-formation'];

  const form = buildJudgeScoringForm(event, { scoringTierId: null }, user);
  assert.deepEqual(form.fields.map(({ id }) => id), ['criterion-1']);
});

test('expands editable score-column rules onto the configured judge score options', () => {
  const event = eventFixture();
  event.scoringConfiguration.tiers[0].configuration.categories[0].scoreScales = {
    'Sikap Sempurna': { minScore: 0, increment: 5, columnCount: 3 },
  };
  event.scoringConfiguration.tiers[0].configuration.settings.columnNames.scoreLevels = [
    { name: 'KS', color: '#e36b6b', columnCount: 1 },
    { name: 'K', color: '#e6c94b', columnCount: 2 },
  ];

  const form = buildJudgeScoringForm(event, { scoringTierId: null }, user);
  assert.deepEqual(form.fields[0].scoreOptions, [
    { value: 0, color: '#e36b6b', levelName: 'KS' },
    { value: 5, color: '#e6c94b', levelName: 'K' },
    { value: 10, color: '#e6c94b', levelName: 'K' },
  ]);
});

test('preserves configured score-column order and color counts without cycling levels', () => {
  const event = eventFixture();
  event.scoringConfiguration.tiers[0].configuration.categories[0].scoreScales = {
    'Sikap Sempurna': { minScore: 1, increment: 1, columnCount: 9 },
  };
  event.scoringConfiguration.tiers[0].configuration.settings.columnNames.scoreLevels = [
    { name: 'KS', color: '#e36b6b', columnCount: 1 },
    { name: 'K', color: '#e6c94b', columnCount: 2 },
    { name: 'C', color: '#91a4f5', columnCount: 2 },
    { name: 'B', color: '#7cdb91', columnCount: 2 },
    { name: 'BS', color: '#66c957', columnCount: 1 },
  ];

  const form = buildJudgeScoringForm(event, { scoringTierId: null }, user);
  assert.deepEqual(form.fields[0].scoreOptions.map(({ levelName, color }) => [levelName, color]), [
    ['KS', '#e36b6b'],
    ['K', '#e6c94b'],
    ['K', '#e6c94b'],
    ['C', '#91a4f5'],
    ['C', '#91a4f5'],
    ['B', '#7cdb91'],
    ['B', '#7cdb91'],
    ['BS', '#66c957'],
    ['Nilai', ''],
  ]);
});
