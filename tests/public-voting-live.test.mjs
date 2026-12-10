import test from 'node:test';
import assert from 'node:assert/strict';
import { announceVoteSuccess, orderTicketParticipants, orderVotingParticipants } from '../src/utils/publicVotingLive.js';

test('public voting starts in display-number order and switches to standings after votes exist', () => {
  const participants = [
    { id: 'later', number: 12, votes: 0 },
    { id: 'first', number: 2, votes: 0 },
    { id: 'middle', number: 7, votes: 0 },
  ];

  assert.deepEqual(orderVotingParticipants(participants).map(({ id }) => id), ['first', 'middle', 'later']);
  assert.deepEqual(orderVotingParticipants([
    { id: 'later', number: 2, votes: 1 },
    { id: 'leader', number: 12, votes: 4 },
    { id: 'second', number: 7, votes: 2 },
  ]).map(({ id }) => id), ['leader', 'second', 'later']);
  assert.deepEqual(participants.map(({ id }) => id), ['later', 'first', 'middle']);
});

test('public ticket participants start by display number and switch to ticket standings', () => {
  const participants = [
    { id: 'later', number: 12, ticketsSold: 0 },
    { id: 'first', number: 2, ticketsSold: 0 },
    { id: 'middle', number: 7, ticketsSold: 0 },
  ];

  assert.deepEqual(orderTicketParticipants(participants).map(({ id }) => id), ['first', 'middle', 'later']);
  assert.deepEqual(orderTicketParticipants([
    { id: 'later', number: 2, ticketsSold: 1 },
    { id: 'leader', number: 12, ticketsSold: 4 },
    { id: 'second', number: 7, ticketsSold: 2 },
  ]).map(({ id }) => id), ['leader', 'second', 'later']);
});

test('vote announcement plays the public sound and speaks using Indonesian', () => {
  const originalWindow = globalThis.window;
  const playedSounds = [];
  const spoken = [];
  globalThis.window = {
    Audio: class {
      constructor(source) { this.source = source; }
      play() { playedSounds.push(this.source); return Promise.resolve(); }
    },
    SpeechSynthesisUtterance: class {
      constructor(text) { this.text = text; }
    },
    speechSynthesis: {
      getVoices: () => [{ lang: 'id-ID', name: 'Bahasa Indonesia' }],
      cancel() {},
      speak: (utterance) => { spoken.push(utterance); utterance.onend(); },
    },
  };

  try {
    announceVoteSuccess({
      participantName: 'Pasukan A',
      supporterName: 'Budi',
      supportMessage: 'Semangat!',
      quantity: 2,
      own: true
    });
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }

  assert.deepEqual(playedSounds, ['/audio/sadbor.mp3']);
  assert.equal(spoken[0].lang, 'id-ID');
  assert.equal(spoken[0].voice.name, 'Bahasa Indonesia');
  assert.match(spoken[0].text, /Pasukan A/);
  assert.match(spoken[0].text, /Budi/);
  assert.match(spoken[0].text, /Semangat!/);
});
