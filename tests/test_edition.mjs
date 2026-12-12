import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestHarness, loadJson } from './helpers.mjs';
import { discoveries } from '../src/core/discoveries.js';

test('全88幕の台詞は本文と話者表が一致し、未開示の名前は表示されない', () => {
  const { engine } = createTestHarness();
  const lines = engine.scenes.slice(8).flatMap(s => engine.buildSceneScript(s, [], []).events)
    .filter(e => e.type === 'dialogue');
  assert.equal(lines.length, 2174);
  assert.equal(Object.keys(engine.explicitScripts.cast).length, lines.length);
  for (const e of lines) {
    assert.ok(e.speakerLabel, e.id);
    assert.doesNotMatch(e.speakerLabel, /ミオ|セオ/);
    assert.equal(engine.explicitScripts.cast[e.id][1], e.text);
  }
  assert.equal(lines.find(e => e.text === '「依頼ですよ」').speakerLabel, '受付嬢');
});

test('手動保存の履歴は直近3件を保持し、読み込み後も復元できる', () => {
  const { stateManager: st, engine, saveManager } = createTestHarness();
  const scene = engine.scenes[0];
  const steps = engine.getPlayableSteps(engine.buildSceneScript(scene));
  for (let i = 0; i < 4; i++) assert.ok(st.saveManual('ep01',scene.id,steps[i].event.id,i).ok);
  const story = saveManager.load().data.story;
  assert.deepEqual([story.manualSave,...story.previous].map(s => s.eventIndex), [3,2,1]);
});

test('容量不足のとき初期化に失敗してもメモを失わない', () => {
  const { stateManager: st, storage } = createTestHarness();
  st.addUnknownNote('もう一度聞く');
  assert.ok(st.hasInteractiveProgress());
  storage.setItem = () => { throw new Error('full'); };
  assert.equal(st.resetInteractiveMode().ok, false);
  assert.deepEqual(st.getInteractive().unknownNotes, ['もう一度聞く']);
});

test('初回依頼と岬の話だけでは釣りと送迎は未発見', () => {
  assert.deepEqual(discoveries(['info_wish_drive']), {coast:false, fishing:false, travel:false});
  assert.equal(discoveries(['info_wish_sea_hint']).fishing, false);
  assert.equal(discoveries(['info_rods_fact']).fishing, true);
  assert.equal(discoveries(['info_alt_transport']).travel, true);
});

test('5人のまばたきと表情が登録され、台詞の表情と立ち絵の状態が一致する', () => {
  const { engine } = createTestHarness();
  const registry = loadJson('data/assets.json').assets;
  const actors = engine.characters.filter(c => c.blinkAsset);
  assert.equal(actors.length, 5);
  for (const c of actors) {
    const keys = [...Object.values(c.expressionAssets), c.blinkAsset];
    assert.equal(new Set(keys).size, 9);
    for (const key of keys) assert.ok(registry[key]?.path, key);
  }
  for (const scene of engine.scenes) {
    const script = engine.buildSceneScript(scene);
    script.events.forEach((event, i) => {
      if (event.type !== 'dialogue' || !event.expression) return;
      const actor = actors.find(c => c.id === event.speakerId);
      if (!actor) return;
      const state = engine.computeStageSnapshot(script, i).characters.find(c => c.characterId === actor.id);
      assert.equal(state?.expression, event.expression, event.id);
      assert.ok(actor.expressionAssets[event.expression], event.id);
    });
  }
});
