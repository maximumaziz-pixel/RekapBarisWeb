import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getJuriAssignmentKey,
  getJuriAssignmentProgress,
  getJuriAssignmentTierId,
  hasSavedJuriScore,
} from '../app/juri/assignment-utils.js';

test('builds assignment keys using the participant tier with the existing default fallback', () => {
  assert.equal(getJuriAssignmentTierId({ phaseTierId: 'final', tierId: 'regular' }), 'final');
  assert.equal(getJuriAssignmentTierId({ tierId: 'regular' }), 'regular');
  assert.equal(getJuriAssignmentTierId({}), 'default');
  assert.equal(getJuriAssignmentKey('event-1', { id: 'participant-1', tierId: 'final' }), 'event-1:participant-1:final');
});

test('Juri participant is marked scored when this judge has persisted any score', () => {
  assert.equal(hasSavedJuriScore({ scored: false, participant: { savedScoreCount: 1 } }), true);
  assert.equal(hasSavedJuriScore({ scored: false, participant: { savedScoreCount: 0 } }), false);
  assert.equal(hasSavedJuriScore({ scored: true, participant: { savedScoreCount: 0 } }), true);
});

test('shares tier-aware scored and draft progress across Juri assignment pages', () => {
  const events = [
    {
      id: 'event-1',
      participants: [
        { id: 'participant-1', phaseTierId: 'regular', scored: true },
        { id: 'participant-2', phaseTierId: 'final', scored: false },
      ],
    },
    {
      id: 'event-2',
      participants: [{ id: 'participant-1', phaseTierId: 'final', scored: false }],
    },
  ];
  const recent = new Set(['event-1:participant-2:final']);
  const drafts = {
    'event-1:participant-2:final': { scores: [] },
    'event-2:participant-1:final': { scores: [] },
  };
  const progress = getJuriAssignmentProgress(events, recent, drafts);

  assert.equal(progress.totalParticipants, 3);
  assert.equal(progress.scoredParticipants, 2);
  assert.equal(progress.remainingParticipants, 1);
  assert.equal(progress.draftCount, 2);
  assert.deepEqual(progress.perEvent.map(({ scored, total }) => ({ scored, total })), [
    { scored: 2, total: 2 },
    { scored: 0, total: 1 },
  ]);
  assert.equal(progress.perEvent[1].participants[0].hasDraft, true);
});
