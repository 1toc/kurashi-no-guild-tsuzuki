import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { SaveManager } from '../src/core/save-manager.js';
import { StateManager } from '../src/core/state-manager.js';
import { ScenarioEngine } from '../src/core/scenario-engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf-8'));
}

export function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
}

export function createTestHarness(initialStorage = null) {
  const seriesData = loadJson('data/series.json');
  const scenesData = loadJson('data/scenes.json');
  const charactersData = loadJson('data/characters.json');
  const locationsData = loadJson('data/locations.json');
  const itemsData = loadJson('data/items.json');
  const ep01Script = loadJson('data/scripts/ep01.json');
  const interactiveData = loadJson('data/scripts/ep01_interactive.json');

  const engine = new ScenarioEngine({
    seriesData,
    scenesData,
    charactersData,
    locationsData,
    itemsData,
    explicitScripts: { ep01: ep01Script, cast: Object.assign({}, ...seriesData.episodes.slice(1)
      .map(ep => loadJson('data/scripts/' + ep.id + '_speakers.json'))) }
  });
  const validIds = engine.buildValidationManifest(interactiveData);

  const storage = initialStorage || createMemoryStorage();
  const saveManager = new SaveManager(storage, validIds);
  const stateManager = new StateManager(saveManager, null);

  return { stateManager, saveManager, engine, interactiveData, storage, validIds };
}
