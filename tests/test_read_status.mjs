import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestHarness } from './helpers.mjs';
import { SaveManager } from '../src/core/save-manager.js';

test('P0-04: skipAll on reached event preserves skippedUnread=true & readCompleted=false, and skipRead stops on unread', () => {
  const { stateManager, engine } = createTestHarness();

  const evId = 'ep01-s01-e001';
  stateManager.markEventReached(evId);
  stateManager.markEventSkippedUnread(evId);
  stateManager.markEventAdvanced(evId, { skippedUnread: true });

  const st = stateManager.getEventState(evId);
  assert.equal(st.reached, true);
  assert.equal(st.skippedUnread, true);
  assert.equal(st.readCompleted, false);
  assert.equal(stateManager.isEventReadForSkip(evId), false);

  // 全8幕すべて skipAll で飛ばしても完全読了にならない
  for (const sc of engine.getEpisodeScenes('ep01')) {
    stateManager.markSceneReached('ep01', sc.id);
    const script = engine.buildSceneScript(sc, [], []);
    for (const ev of script.events) {
      if (ev.type === 'narration' || ev.type === 'dialogue') {
        stateManager.markEventSkippedUnread(ev.id);
        stateManager.markEventAdvanced(ev.id, { skippedUnread: true });
      }
    }
  }
  const skipEval = stateManager.evaluateEpisodeCompletion('ep01', engine, { endingReached: true });
  assert.equal(skipEval.readProseEvents, 0);
  assert.equal(skipEval.eligible, false);

  // 一度通常閲覧で既読になったイベントは再スキップしても未読に降格しない
  stateManager.markEventDisplayed(evId);
  stateManager.markEventAdvanced(evId, { skippedUnread: false });
  assert.equal(stateManager.isEventReadForSkip(evId), true);
  stateManager.markEventSkippedUnread(evId);
  assert.equal(stateManager.isEventReadForSkip(evId), true);
});

test('P0-04: secretReveal tags stay gated until revealed and v3 legitimate saves migrate cleanly', () => {
  const { engine, stateManager } = createTestHarness();
  const ep11Script = engine.buildSceneScript(engine.getScene('ep11-s01'), [], []);
  const revealMio = ep11Script.events.find((e) => e.id === 'ep11-s01-e030');
  assert.equal(revealMio.secretReveal, 'secret_mio_name');

  const ep12s01 = engine.buildSceneScript(engine.getScene('ep12-s01'), [], []);
  assert.equal(ep12s01.events.find((e) => e.id === 'ep12-s01-e052').secretReveal, 'secret_theo_name');

  const ep12s08 = engine.buildSceneScript(engine.getScene('ep12-s08'), [], []);
  assert.equal(ep12s08.events.find((e) => e.id === 'ep12-s08-e054').secretReveal, 'secret_wooden_boat');

  // ep12読了マークがあっても secret_wooden_boat が未開示なら item_ep12 は解放されない
  stateManager.markEpisodeRead('ep12');
  assert.equal(stateManager.saveData.story.unlockedItems.includes('item_ep12'), false);
  stateManager.unlockSecret('secret_wooden_boat');
  assert.equal(stateManager.saveData.story.unlockedItems.includes('item_ep12'), true);

  // 旧 v3 セーブの正当な読了記録は v4 移行で失われない
  const store = new Map([
    [
      'tsuzuki_game_save_v3',
      JSON.stringify({
        version: 3,
        story: {
          readEpisodes: ['ep01', 'ep11', 'ep12'],
          reachedScenes: { ep01: ['ep01-s01'] },
          eventStates: { 'ep01-s01-e001': 'advanced' }
        }
      })
    ]
  ]);
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  const sm = new SaveManager(storage, engine.buildValidationManifest());
  const mig = sm.load();
  assert.equal(mig.migratedFrom, 3);
  assert.deepEqual(mig.data.story.readEpisodes, ['ep01', 'ep11', 'ep12']);
  assert.ok(mig.data.story.unlockedSecrets.includes('secret_mio_name'));
  assert.ok(mig.data.story.unlockedSecrets.includes('secret_wooden_boat'));
  assert.equal(mig.data.story.eventStates['ep01-s01-e001'].readCompleted, true);
});
