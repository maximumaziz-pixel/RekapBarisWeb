import test from "node:test";
import assert from "node:assert/strict";
import { startVisiblePolling } from "../src/utils/visible-polling.js";

function createVisibilityHarness() {
  const listeners = new Map();
  const intervals = new Map();
  const clearedIntervals = [];
  let nextIntervalId = 0;
  const documentRef = {
    hidden: false,
    addEventListener(name, callback) {
      listeners.set(name, callback);
    },
    removeEventListener(name, callback) {
      if (listeners.get(name) === callback) listeners.delete(name);
    },
    dispatch(name) {
      listeners.get(name)?.();
    },
  };
  const windowRef = {
    setInterval(callback, delay) {
      const id = ++nextIntervalId;
      intervals.set(id, { callback, delay });
      return id;
    },
    clearInterval(id) {
      clearedIntervals.push(id);
      intervals.delete(id);
    },
    tick(id) {
      intervals.get(id)?.callback();
    },
  };
  return { documentRef, windowRef, listeners, intervals, clearedIntervals };
}

test("visibility polling pauses while hidden and refreshes once when visible", async () => {
  const harness = createVisibilityHarness();
  let calls = 0;
  const stop = startVisiblePolling({
    ...harness,
    intervalMs: 15000,
    task: async () => { calls += 1; },
  });
  const intervalId = [...harness.intervals.keys()][0];

  assert.equal(harness.intervals.get(intervalId).delay, 15000);
  harness.documentRef.hidden = true;
  harness.windowRef.tick(intervalId);
  harness.documentRef.dispatch("visibilitychange");
  assert.equal(calls, 0);

  harness.documentRef.hidden = false;
  harness.documentRef.dispatch("visibilitychange");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  stop();
});

test("visibility restoration queues one refresh behind an in-flight request", async () => {
  const harness = createVisibilityHarness();
  let calls = 0;
  let releaseFirst;
  let resolveSecond;
  const firstRequest = new Promise((resolve) => { releaseFirst = resolve; });
  const secondRequest = new Promise((resolve) => { resolveSecond = resolve; });
  const stop = startVisiblePolling({
    ...harness,
    intervalMs: 15000,
    task: async () => {
      calls += 1;
      if (calls === 1) await firstRequest;
      if (calls === 2) resolveSecond();
    },
  });
  const intervalId = [...harness.intervals.keys()][0];
  harness.windowRef.tick(intervalId);
  harness.documentRef.dispatch("visibilitychange");
  assert.equal(calls, 1);

  releaseFirst();
  await secondRequest;
  assert.equal(calls, 2);
  stop();
});

test("polling cleanup clears its interval and visibility listener", () => {
  const harness = createVisibilityHarness();
  let calls = 0;
  const stop = startVisiblePolling({
    ...harness,
    intervalMs: 15000,
    task: async () => { calls += 1; },
  });
  const intervalId = [...harness.intervals.keys()][0];

  stop();
  harness.documentRef.dispatch("visibilitychange");
  harness.windowRef.tick(intervalId);
  assert.equal(calls, 0);
  assert.deepEqual(harness.clearedIntervals, [intervalId]);
  assert.equal(harness.listeners.has("visibilitychange"), false);
});
