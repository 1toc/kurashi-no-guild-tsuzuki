import test from 'node:test';
import assert from 'node:assert/strict';
import { SaveManager, SAVE_VERSION, createDefaultSave } from '../src/core/save-manager.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
    _raw: store
  };
}

const VALID_IDS = {
  episodeIds: new Set(['ep01', 'ep02', 'ep11', 'ep12']),
  sceneIds: new Set(['ep01-s01', 'ep01-s02', 'ep01-s08', 'ep11-s08', 'ep12-s08']),
  eventIds: new Set(['ep01-s01-e001', 'ep01-s01-e010'])
};

test('P0-07: handles root array [] safely as corrupted', () => {
  const storage = createMemoryStorage({ tsuzuki_game_save_v4: '[]' });
  const sm = new SaveManager(storage, VALID_IDS);
  const res = sm.load();
  assert.equal(res.ok, false);
  assert.equal(res.recovered, true);
  assert.equal(res.data.version, SAVE_VERSION);
});

test('P0-07: handles literal null JSON safely', () => {
  const storage = createMemoryStorage({ tsuzuki_game_save_v4: 'null' });
  const sm = new SaveManager(storage, VALID_IDS);
  const res = sm.load();
  assert.equal(res.ok, false);
  assert.equal(res.recovered, true);
});

test('P0-07: handles unknown save version safely', () => {
  const storage = createMemoryStorage({
    tsuzuki_game_save_v4: JSON.stringify({ version: 999, story: {} })
  });
  const sm = new SaveManager(storage, VALID_IDS);
  const res = sm.load();
  assert.equal(res.ok, false);
  assert.equal(res.recovered, true);
});

test('P0-07: strips invalid episodeId, sceneId, eventId, reachedScenes, and null hypotheses', () => {
  const badPayload = {
    version: SAVE_VERSION,
    story: {
      autosave: {
        episodeId: 'ep99',
        sceneId: 'ep99-s01',
        eventId: 'bad-event',
        eventIndex: 3
      },
      manualSave: {
        episodeId: 'ep01',
        sceneId: 'ep01-s01',
        eventId: 'ep01-s01-bad',
        eventIndex: 1
      },
      readEpisodes: ['ep01', 'ep99', 123],
      reachedScenes: {
        ep01: ['ep01-s01', 'bad-scene'],
        ep99: ['ep01-s01'],
        ep02: 'not-an-array'
      },
      eventStates: {
        'ep01-s01-e001': { reached: true, fullyDisplayed: true, advanced: true, readCompleted: true, skippedUnread: false },
        'bad-id': { reached: true },
        'ep01-s01-e010': 'bogus_state'
      }
    },
    interactive: {
      hypotheses: [null, { bad: true }, { hypothesisId: 'h1', hypothesisText: '有効な仮説', status: 'rejected' }]
    }
  };
  const storage = createMemoryStorage({ tsuzuki_game_save_v4: JSON.stringify(badPayload) });
  const sm = new SaveManager(storage, VALID_IDS);
  const res = sm.load();
  assert.equal(res.recovered, true);
  assert.equal(res.data.story.autosave, null);
  assert.equal(res.data.story.manualSave.episodeId, 'ep01');
  assert.equal(res.data.story.manualSave.eventId, null);
  assert.deepEqual(res.data.story.readEpisodes, ['ep01']);
  assert.deepEqual(res.data.story.reachedScenes, { ep01: ['ep01-s01'] });
  assert.deepEqual(res.data.story.eventStates['ep01-s01-e001'], {
    reached: true,
    fullyDisplayed: true,
    advanced: true,
    readCompleted: true,
    skippedUnread: false
  });
  assert.equal(res.data.interactive.hypotheses.length, 1);
  assert.equal(res.data.interactive.hypotheses[0].hypothesisId, 'h1');
  assert.equal(res.data.interactive.hypotheses[0].status, 'rejected');
});

test('P0-07: reports QuotaExceededError accurately and preserves legacy saves on failed migration', () => {
  const storage = {
    _data: new Map([
      ['tsuzuki_game_save_v3', JSON.stringify({ version: 3, story: { readEpisodes: ['ep01'], autosave: { episodeId: 'ep01', sceneId: 'ep01-s01' } } })]
    ]),
    getItem(k) {
      return this._data.has(k) ? this._data.get(k) : null;
    },
    setItem() {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    },
    removeItem(k) {
      this._data.delete(k);
    }
  };
  const sm = new SaveManager(storage, VALID_IDS);
  const loadRes = sm.load();
  assert.equal(loadRes.ok, false);
  assert.equal(loadRes.migratedFrom, null);
  assert.ok(storage.getItem('tsuzuki_game_save_v3') !== null);

  const saveRes = sm.save(createDefaultSave());
  assert.equal(saveRes.ok, false);
  assert.match(saveRes.error, /QuotaExceededError/);
});

test('P0-07: handles localStorage SecurityError (access denied) gracefully', () => {
  const storage = {
    getItem() {
      const err = new Error('Access denied');
      err.name = 'SecurityError';
      throw err;
    },
    setItem() {
      const err = new Error('Access denied');
      err.name = 'SecurityError';
      throw err;
    },
    removeItem() {
      throw new Error('Access denied');
    }
  };
  const sm = new SaveManager(storage, VALID_IDS);
  const res = sm.load();
  assert.equal(res.ok, false);
  assert.ok(res.error);
  const saveRes = sm.save(createDefaultSave());
  assert.equal(saveRes.ok, false);
});
