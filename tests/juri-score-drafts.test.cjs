const assert = require('node:assert/strict');
const test = require('node:test');

const helpersPromise = import('../app/juri/score-drafts.js');

test('Juri drafts are scoped independently by event, participant, and tier', async () => {
  const { getJuriScoreDraftKey } = await helpersPromise;
  const regular = getJuriScoreDraftKey('event-a', 'participant-a', 'regular');
  const grandFinal = getJuriScoreDraftKey('event-a', 'participant-a', 'grand-final');

  assert.notEqual(regular, grandFinal);
  assert.notEqual(regular, getJuriScoreDraftKey('event-b', 'participant-a', 'regular'));
  assert.notEqual(regular, getJuriScoreDraftKey('event-a', 'participant-b', 'regular'));
});

test('a submitted tier suppresses legacy drafts without deleting their storage entry', async () => {
  const {
    getJuriScoreSubmissionKey,
    hasLegacyJuriScoreDraft,
    shouldKeepLegacyJuriDraft,
  } = await helpersPromise;
  const values = new Map([
    ['rekapbaris:juri-score-draft:event-a:participant-a', JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      scores: [{ criterionId: 'criterion-a', value: 20 }],
    })],
  ]);
  const storage = {
    getItem(key) {
      return values.get(key) || null;
    },
  };

  assert.equal(hasLegacyJuriScoreDraft(storage, 'event-a', 'participant-a'), true);
  assert.equal(shouldKeepLegacyJuriDraft(storage, 'event-a', 'participant-a', 'regular'), true);
  values.set(getJuriScoreSubmissionKey('event-a', 'participant-a', 'regular'), new Date().toISOString());
  assert.equal(shouldKeepLegacyJuriDraft(storage, 'event-a', 'participant-a', 'regular'), false);
  assert.equal(shouldKeepLegacyJuriDraft(storage, 'event-a', 'participant-a', 'grand-final'), true);
  assert.equal(values.has('rekapbaris:juri-score-draft:event-a:participant-a'), true);
  values.set('rekapbaris:juri-score-draft:event-a:participant-a', JSON.stringify({
    eventId: 'event-a',
    participantId: 'participant-a',
    tierId: 'regular',
    scores: [],
  }));
  assert.equal(hasLegacyJuriScoreDraft(storage, 'event-a', 'participant-a'), false);
});

test('Vite drafts remain visible in Next with their tier context and original storage key', async () => {
  const {
    getJuriScoreDraftContext,
    hasLegacyJuriScoreDraft,
  } = await helpersPromise;
  const key = 'juri-score-draft:event-a:participant-a:grand-final';
  const draft = {
    eventId: 'event-a',
    participantId: 'participant-a',
    tierId: 'grand-final',
    scores: [{ criterionId: 'criterion-a', value: 20 }],
  };
  const values = new Map([[key, JSON.stringify(draft)]]);
  const storage = {
    getItem(storageKey) {
      return values.get(storageKey) || null;
    },
  };

  assert.deepEqual(getJuriScoreDraftContext(key, draft, 'regular'), {
    tierId: 'grand-final',
    hasExplicitTierId: true,
    isLegacyKey: true,
  });
  assert.equal(hasLegacyJuriScoreDraft(storage, 'event-a', 'participant-a'), false);
  assert.equal(values.has(key), true);
});

test('untiered Vite drafts use the regular tier and remain stored until successful submission', async () => {
  const {
    getJuriScoreDraftContext,
    getJuriScoreSubmissionKey,
    hasLegacyJuriScoreDraft,
    shouldKeepLegacyJuriDraft,
  } = await helpersPromise;
  const key = 'juri-score-draft:event-a:participant-a';
  const draft = {
    eventId: 'event-a',
    participantId: 'participant-a',
    scores: [{ criterionId: 'criterion-a', value: 20 }],
  };
  const values = new Map([[key, JSON.stringify(draft)]]);
  const storage = {
    getItem(storageKey) {
      return values.get(storageKey) || null;
    },
  };

  assert.deepEqual(getJuriScoreDraftContext(key, draft, 'regular'), {
    tierId: 'regular',
    hasExplicitTierId: false,
    isLegacyKey: true,
  });
  assert.equal(hasLegacyJuriScoreDraft(storage, 'event-a', 'participant-a'), true);
  assert.equal(shouldKeepLegacyJuriDraft(storage, 'event-a', 'participant-a', 'regular'), true);
  values.set(getJuriScoreSubmissionKey('event-a', 'participant-a', 'regular'), new Date().toISOString());
  assert.equal(shouldKeepLegacyJuriDraft(storage, 'event-a', 'participant-a', 'regular'), false);
  assert.equal(values.has(key), true);
});

test('a tier-explicit draft wins over a legacy draft regardless of enumeration order', async () => {
  const { shouldReplaceJuriDraft } = await helpersPromise;
  const legacy = { hasExplicitTierId: false };
  const explicit = { hasExplicitTierId: true };

  assert.equal(shouldReplaceJuriDraft(legacy, explicit), true);
  assert.equal(shouldReplaceJuriDraft(explicit, legacy), false);
});

test('a current Next draft takes precedence over a same-tier Vite draft', async () => {
  const { shouldReplaceJuriDraft } = await helpersPromise;
  const viteDraft = { hasExplicitTierId: true, isLegacyKey: true };
  const nextDraft = { hasExplicitTierId: true, isLegacyKey: false };

  assert.equal(shouldReplaceJuriDraft(viteDraft, nextDraft), true);
  assert.equal(shouldReplaceJuriDraft(nextDraft, viteDraft), false);
});
