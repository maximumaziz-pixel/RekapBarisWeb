const assert = require('node:assert/strict');
const test = require('node:test');

const helpersPromise = import('../app/juri/score-drafts.js');

function createStorage(entries) {
  const values = new Map(entries);
  return {
    values,
    get length() {
      return values.size;
    },
    getItem(key) {
      return values.get(key) || null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
    key(index) {
      return [...values.keys()][index] || null;
    },
  };
}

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
  const storage = createStorage([
    ['rekapbaris:juri-score-draft:event-a:participant-a', JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      scores: [{ criterionId: 'criterion-a', value: 20 }],
    })],
  ]);

  assert.equal(hasLegacyJuriScoreDraft(storage, 'event-a', 'participant-a'), true);
  assert.equal(shouldKeepLegacyJuriDraft(storage, 'event-a', 'participant-a', 'regular'), true);
  storage.values.set(getJuriScoreSubmissionKey('event-a', 'participant-a', 'regular'), new Date().toISOString());
  assert.equal(shouldKeepLegacyJuriDraft(storage, 'event-a', 'participant-a', 'regular'), false);
  assert.equal(shouldKeepLegacyJuriDraft(storage, 'event-a', 'participant-a', 'grand-final'), true);
  assert.equal(storage.values.has('rekapbaris:juri-score-draft:event-a:participant-a'), true);
  storage.values.set('rekapbaris:juri-score-draft:event-a:participant-a', JSON.stringify({
    eventId: 'event-a',
    participantId: 'participant-a',
    tierId: 'regular',
    scores: [],
  }));
  assert.equal(hasLegacyJuriScoreDraft(storage, 'event-a', 'participant-a'), true);
});

test('Vite drafts remain visible in Next with their tier context and original storage key', async () => {
  const {
    getJuriScoreDraft,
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
  const storage = createStorage([[key, JSON.stringify(draft)]]);

  assert.deepEqual(getJuriScoreDraftContext(key, draft, 'regular'), {
    tierId: 'grand-final',
    hasExplicitTierId: true,
    isLegacyKey: true,
  });
  assert.equal(hasLegacyJuriScoreDraft(storage, 'event-a', 'participant-a'), true);
  assert.deepEqual(getJuriScoreDraft(storage, 'event-a', 'participant-a', 'grand-final'), {
    ...draft,
    hasExplicitTierId: true,
    isLegacyKey: true,
    legacyKey: key,
    legacyKeys: [key],
  });
  assert.equal(getJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular'), null);
  assert.equal(storage.getItem(key), JSON.stringify(draft));
});

test('dashboard reads Next and Vite drafts without losing tier metadata', async () => {
  const { getJuriScoreDraftKey, readJuriScoreDrafts } = await helpersPromise;
  const event = {
    id: 'event-a',
    tiers: [{ id: 'regular', system: 'REGULAR' }, { id: 'grand-final', system: 'GRAND_FINAL' }],
    participants: [{ id: 'participant-a', phaseTierId: 'regular' }],
  };
  const viteDraft = {
    eventId: 'event-a',
    participantId: 'participant-a',
    tierId: 'grand-final',
    scores: [{ criterionId: 'final-score', value: 20 }],
  };
  const nextDraft = {
    eventId: 'event-a',
    participantId: 'participant-a',
    tierId: 'regular',
    scores: [{ criterionId: 'regular-score', value: 10 }],
  };
  const storage = createStorage([
    ['juri-score-draft:event-a:participant-a:grand-final', JSON.stringify(viteDraft)],
    [getJuriScoreDraftKey('event-a', 'participant-a', 'regular'), JSON.stringify(nextDraft)],
  ]);

  const drafts = readJuriScoreDrafts(storage, [event]);

  assert.equal(drafts[getJuriScoreDraftKey('event-a', 'participant-a', 'regular')].hasExplicitTierId, true);
  assert.equal(drafts[getJuriScoreDraftKey('event-a', 'participant-a', 'grand-final')].scores[0].criterionId, 'final-score');
  assert.equal(drafts[getJuriScoreDraftKey('event-a', 'participant-a', 'grand-final')].isLegacyKey, true);
  assert.equal(storage.getItem('juri-score-draft:event-a:participant-a:grand-final'), JSON.stringify(viteDraft));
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
  const storage = createStorage([[key, JSON.stringify(draft)]]);

  assert.deepEqual(getJuriScoreDraftContext(key, draft, 'regular'), {
    tierId: 'regular',
    hasExplicitTierId: false,
    isLegacyKey: true,
  });
  assert.equal(hasLegacyJuriScoreDraft(storage, 'event-a', 'participant-a'), true);
  assert.equal(shouldKeepLegacyJuriDraft(storage, 'event-a', 'participant-a', 'regular'), true);
  storage.values.set(getJuriScoreSubmissionKey('event-a', 'participant-a', 'regular'), new Date().toISOString());
  assert.equal(shouldKeepLegacyJuriDraft(storage, 'event-a', 'participant-a', 'regular'), false);
  assert.equal(storage.getItem(key), JSON.stringify(draft));
});

test('submission markers suppress only same-tier legacy drafts', async () => {
  const {
    getJuriScoreDraft,
    getJuriScoreDraftKey,
    getJuriScoreSubmissionKey,
    hasLegacyJuriScoreDraft,
    markJuriScoreSubmitted,
    removeJuriScoreDraft,
  } = await helpersPromise;
  const regularNextKey = getJuriScoreDraftKey('event-a', 'participant-a', 'regular');
  const grandFinalNextKey = getJuriScoreDraftKey('event-a', 'participant-a', 'grand-final');
  const regularKey = 'juri-score-draft:event-a:participant-a';
  const grandFinalKey = 'juri-score-draft:event-a:participant-a:grand-final';
  const storage = createStorage([
    [regularKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      tierId: 'regular',
      scores: [{ criterionId: 'regular-criterion', value: 10 }],
    })],
    [grandFinalKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      tierId: 'grand-final',
      scores: [{ criterionId: 'final-criterion', value: 20 }],
    })],
    [regularNextKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      tierId: 'regular',
      scores: [{ criterionId: 'next-regular-criterion', value: 15 }],
    })],
    [grandFinalNextKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      tierId: 'grand-final',
      scores: [{ criterionId: 'next-final-criterion', value: 25 }],
    })],
  ]);
  const regularDraft = getJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular');
  markJuriScoreSubmitted(storage, 'event-a', 'participant-a', 'regular');

  assert.equal(hasLegacyJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular'), true);
  assert.equal(hasLegacyJuriScoreDraft(storage, 'event-a', 'participant-a', 'grand-final'), true);
  assert.equal(regularDraft.scores[0].value, 15);
  assert.equal(regularDraft.legacyKey, regularKey);
  assert.equal(getJuriScoreDraft(storage, 'event-a', 'participant-a', 'grand-final').scores[0].value, 25);
  assert.ok(storage.getItem(getJuriScoreSubmissionKey('event-a', 'participant-a', 'regular')));
  assert.equal(storage.getItem(getJuriScoreSubmissionKey('event-a', 'participant-a', 'grand-final')), null);
  removeJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular', regularDraft.legacyKey);
  assert.equal(getJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular'), null);
  assert.equal(getJuriScoreDraft(storage, 'event-a', 'participant-a', 'grand-final').scores[0].value, 25);
  assert.equal(storage.getItem(regularNextKey), null);
  assert.notEqual(storage.getItem(grandFinalNextKey), null);
  assert.equal(storage.getItem(regularKey), null);
  assert.notEqual(storage.getItem(grandFinalKey), null);
});

test('legacy drafts remain intact unless a successful matching-tier submission is cleaned up', async () => {
  const {
    getJuriScoreDraft,
    getJuriScoreSubmissionKey,
    removeJuriScoreDraft,
  } = await helpersPromise;
  const regularKey = 'juri-score-draft:event-a:participant-a:regular';
  const otherTierKey = 'juri-score-draft:event-a:participant-a:grand-final';
  const storage = createStorage([
    [regularKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      tierId: 'regular',
      scores: [{ criterionId: 'regular-score', value: 12 }],
    })],
    [otherTierKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      tierId: 'grand-final',
      scores: [{ criterionId: 'final-score', value: 18 }],
    })],
  ]);
  const regularDraft = getJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular');

  assert.equal(regularDraft.legacyKey, regularKey);
  assert.equal(storage.getItem(regularKey) !== null, true);
  assert.equal(storage.getItem(otherTierKey) !== null, true);

  const failedResponse = { ok: false };
  if (failedResponse.ok) {
    removeJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular', regularDraft.legacyKey);
  }
  assert.equal(storage.getItem(regularKey) !== null, true);

  const successfulResponse = { ok: true };
  if (successfulResponse.ok) {
    storage.setItem(getJuriScoreSubmissionKey('event-a', 'participant-a', 'regular'), 'submitted');
    removeJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular', regularDraft.legacyKey);
  }
  assert.equal(storage.getItem(regularKey), null);
  assert.equal(storage.getItem(getJuriScoreSubmissionKey('event-a', 'participant-a', 'regular')), 'submitted');
  assert.equal(storage.getItem(otherTierKey) !== null, true);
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

test('multiple same-tier legacy drafts pick the winning legacyKey regardless of order', async () => {
  const { getJuriScoreDraft } = await helpersPromise;
  const untieredKey = 'juri-score-draft:event-a:participant-a';
  const explicitKey = 'juri-score-draft:event-a:participant-a:regular';
  const storage = createStorage([
    [explicitKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      tierId: 'regular',
      savedAt: '2026-12-20T10:00:00.000Z',
      scores: [{ criterionId: 'explicit', value: 18 }],
    })],
    [untieredKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      savedAt: '2026-12-20T11:00:00.000Z',
      scores: [{ criterionId: 'untiered', value: 12 }],
    })],
  ]);

  const draft = getJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular');
  assert.equal(draft.scores[0].criterionId, 'explicit');
  assert.equal(draft.legacyKey, explicitKey);
  assert.deepEqual(new Set(draft.legacyKeys), new Set([explicitKey, untieredKey]));
});

test('Next draft with multiple same-tier legacy drafts preserves winning legacyKey and all legacyKeys', async () => {
  const { getJuriScoreDraft, getJuriScoreDraftKey } = await helpersPromise;
  const nextKey = getJuriScoreDraftKey('event-a', 'participant-a', 'regular');
  const olderLegacyKey = 'juri-score-draft:event-a:participant-a';
  const newerLegacyKey = 'juri-score-draft:event-a:participant-a:regular';
  const storage = createStorage([
    [nextKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      tierId: 'regular',
      savedAt: '2026-12-20T12:00:00.000Z',
      scores: [{ criterionId: 'next', value: 25 }],
    })],
    [newerLegacyKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      tierId: 'regular',
      savedAt: '2026-12-20T11:00:00.000Z',
      scores: [{ criterionId: 'legacy-explicit', value: 20 }],
    })],
    [olderLegacyKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      savedAt: '2026-12-20T09:00:00.000Z',
      scores: [{ criterionId: 'legacy-untiered', value: 10 }],
    })],
  ]);

  const draft = getJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular');
  assert.equal(draft.scores[0].criterionId, 'next');
  assert.equal(draft.legacyKey, newerLegacyKey);
  assert.deepEqual(new Set(draft.legacyKeys), new Set([newerLegacyKey, olderLegacyKey]));
});

test('removeJuriScoreDraft ignores missing legacy keys and still removes the Next draft', async () => {
  const { getJuriScoreDraftKey, removeJuriScoreDraft } = await helpersPromise;
  const nextKey = getJuriScoreDraftKey('event-a', 'participant-a', 'regular');
  const missingLegacyKey = 'juri-score-draft:event-a:participant-a:regular';
  const storage = createStorage([
    [nextKey, JSON.stringify({
      eventId: 'event-a',
      participantId: 'participant-a',
      tierId: 'regular',
      scores: [{ criterionId: 'next', value: 25 }],
    })],
  ]);

  assert.doesNotThrow(() => {
    removeJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular', missingLegacyKey);
  });
  assert.equal(storage.getItem(nextKey), null);
});

test('removeJuriScoreDraft accepts legacyKeys array without touching other tiers', async () => {
  const { getJuriScoreDraftKey, removeJuriScoreDraft } = await helpersPromise;
  const regularNextKey = getJuriScoreDraftKey('event-a', 'participant-a', 'regular');
  const grandFinalNextKey = getJuriScoreDraftKey('event-a', 'participant-a', 'grand-final');
  const legacyKeyA = 'juri-score-draft:event-a:participant-a';
  const legacyKeyB = 'juri-score-draft:event-a:participant-a:regular';
  const otherTierLegacyKey = 'juri-score-draft:event-a:participant-a:grand-final';
  const storage = createStorage([
    [regularNextKey, JSON.stringify({ eventId: 'event-a', participantId: 'participant-a', tierId: 'regular', scores: [] })],
    [grandFinalNextKey, JSON.stringify({ eventId: 'event-a', participantId: 'participant-a', tierId: 'grand-final', scores: [] })],
    [legacyKeyA, JSON.stringify({ eventId: 'event-a', participantId: 'participant-a', scores: [] })],
    [legacyKeyB, JSON.stringify({ eventId: 'event-a', participantId: 'participant-a', tierId: 'regular', scores: [] })],
    [otherTierLegacyKey, JSON.stringify({ eventId: 'event-a', participantId: 'participant-a', tierId: 'grand-final', scores: [] })],
  ]);

  removeJuriScoreDraft(storage, 'event-a', 'participant-a', 'regular', [legacyKeyA, legacyKeyB]);

  assert.equal(storage.getItem(regularNextKey), null);
  assert.equal(storage.getItem(legacyKeyA), null);
  assert.equal(storage.getItem(legacyKeyB), null);
  assert.notEqual(storage.getItem(grandFinalNextKey), null);
  assert.notEqual(storage.getItem(otherTierLegacyKey), null);
});
