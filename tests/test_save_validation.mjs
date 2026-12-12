import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestHarness } from './helpers.mjs';
import { SaveManager, SAVE_VERSION } from '../src/core/save-manager.js';

function storageWith(payload) {
  const store = new Map([['tsuzuki_game_save_v4', typeof payload === 'string' ? payload : JSON.stringify(payload)]]);
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
}

test('P0-07: rejects string booleans, cross-episode scenes, out-of-range eventIndex, duplicate hypothesis IDs, unknown mode, and unauthorized epilogues', () => {
  const { validIds } = createTestHarness();

  const badSave = {
    version: SAVE_VERSION,
    settings: {
      instantText: 'false', // 文字列 "false" は true と扱わせない！
      allowSkipUnread: 'true',
      animations: 'false'
    },
    story: {
      autosave: {
        episodeId: 'ep01',
        sceneId: 'ep02-s01', // 別話のシーン矛盾
        eventIndex: 1
      },
      manualSave: {
        episodeId: 'ep01',
        sceneId: 'ep01-s01',
        eventId: 'ep01-s01-e001',
        eventIndex: 999 // 範囲外
      }
    },
    interactive: {
      mode: 'hacked_mode',
      episodeId: 'ep02',
      currentRoute: 'epilogue',
      epilogueId: 'epilogue_seaside_c',
      epilogueAuthorization: null, // 未許可なのに epilogue ルート
      flags: {
        confirmedFishingInterest: 'false'
      },
      hypotheses: [
        null,
        { hypothesisId: 'dup_h', hypothesisText: '仮説1', status: 'accepted' },
        { hypothesisId: 'dup_h', hypothesisText: '仮説1重複', status: 'rejected' }
      ]
    }
  };

  const sm = new SaveManager(storageWith(badSave), validIds);
  const res = sm.load();

  assert.equal(res.recovered, true);
  assert.equal(res.data.settings.instantText, false);
  assert.equal(res.data.settings.allowSkipUnread, false);
  assert.equal(res.data.settings.animations, true);

  assert.equal(res.data.story.autosave, null);
  assert.equal(res.data.story.manualSave.episodeId, 'ep01');
  assert.equal(res.data.story.manualSave.eventIndex, 0);

  assert.equal(res.data.interactive.mode, 'interactive');
  assert.equal(res.data.interactive.episodeId, 'ep01');
  assert.equal(res.data.interactive.flags.confirmedFishingInterest, false);
  assert.equal(res.data.interactive.currentRoute, 'proposal');
  assert.equal(res.data.interactive.epilogueId, null);
  assert.equal(res.data.interactive.hypotheses.length, 1);
  assert.equal(res.data.interactive.hypotheses[0].hypothesisId, 'dup_h');
});
