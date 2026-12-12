import test from 'node:test';
import assert from 'node:assert/strict';
import { PlaybackController } from '../src/core/playback-controller.js';

function createFakeTimers() {
  let nextId = 1;
  const intervals = new Map();
  const timeouts = new Map();
  return {
    setInterval(fn) {
      const id = nextId++;
      intervals.set(id, fn);
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
    setTimeout(fn) {
      const id = nextId++;
      timeouts.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      timeouts.delete(id);
    },
    tickInterval() {
      for (const fn of [...intervals.values()]) fn();
    },
    tickTimeout() {
      for (const [id, fn] of [...timeouts.entries()]) {
        timeouts.delete(id);
        fn();
      }
    },
    activeCounts() {
      return { intervals: intervals.size, timeouts: timeouts.size };
    }
  };
}

test('P0-05: pausing mid-typing for nested modals preserves partial progress and completes full text without truncation', () => {
  const timers = createFakeTimers();
  const ctrl = new PlaybackController({ timers });
  let latestShown = '';
  let completedText = null;
  let advances = 0;

  ctrl.setMode('auto');
  ctrl.startTyping({
    eventId: 'ev1',
    fullText: 'あいうえおかきくけこ',
    stepMs: 20,
    onProgress: (partial) => {
      latestShown = partial;
    },
    onComplete: (full) => {
      completedText = full;
      ctrl.scheduleAdvance(() => {
        advances += 1;
      }, 1500);
    }
  });

  // 文字送りを2ティックだけ進めて（4文字表示）二重モーダルを開く
  timers.tickInterval();
  timers.tickInterval();
  assert.equal(latestShown, 'あいうえ');
  assert.equal(completedText, null);

  ctrl.pauseForModal();
  ctrl.pauseForModal();
  assert.equal(ctrl.getMode(), 'paused');
  assert.deepEqual(timers.activeCounts(), { intervals: 0, timeouts: 0 });

  // 内側モーダルだけ閉じてもまだ paused のまま
  ctrl.resumeFromModal();
  assert.equal(ctrl.getMode(), 'paused');

  // 外側モーダルを閉じると表示途中（4文字）から安全に再開し、全文完了後に1回だけ自動進行する
  ctrl.resumeFromModal();
  assert.equal(ctrl.getMode(), 'auto');
  assert.equal(timers.activeCounts().intervals, 1);

  for (let i = 0; i < 6; i += 1) timers.tickInterval();
  assert.equal(completedText, 'あいうえおかきくけこ');
  assert.equal(timers.activeCounts().timeouts, 1);

  timers.tickTimeout();
  assert.equal(advances, 1);
});

test('P0-05: switching modes and disposing cleans all timers cleanly without duplicate progression', () => {
  const timers = createFakeTimers();
  const ctrl = new PlaybackController({ timers });
  let count = 0;

  ctrl.setMode('auto');
  ctrl.scheduleAdvance(() => { count += 1; }, 1000);
  ctrl.setMode('skipAll');
  ctrl.scheduleAdvance(() => { count += 1; }, 80);
  ctrl.setMode('manual');
  assert.deepEqual(timers.activeCounts(), { intervals: 0, timeouts: 0 });

  timers.tickTimeout();
  assert.equal(count, 0);

  ctrl.setMode('auto');
  ctrl.scheduleAdvance(() => { count += 1; }, 1000);
  ctrl.dispose();
  assert.deepEqual(timers.activeCounts(), { intervals: 0, timeouts: 0 });
});
