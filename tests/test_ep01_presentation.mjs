import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { loadJson } from './helpers.mjs';
import { composeShot } from '../src/components/ep01-art.js';
import { hasEvidencePair } from '../src/screens/ledger-screen.js';

const media = { classList: { toggle(name, value) { this.plate = value; } } };
const data = loadJson('data/scripts/ep01_interactive.json');
const { assets } = loadJson('data/assets.json');
function checkImage(key) {
  assert.ok(existsSync(new URL('../' + assets[key].path, import.meta.url)), key);
}
test('Chapter one illustrations and workshop are scoped to their events', () => {
  const shots = new Set();
  for (const scene of Object.values(loadJson('data/scripts/ep01.json').scenes)) {
    for (const event of scene.events) {
      const key = composeShot(media,event.id,event.assetId);
      if (key?.startsWith('ep01_')) {
        checkImage(key);
        shots.add(key);
      }
    }
  }
  assert.deepEqual(shots,new Set(['ep01_workshop','ep01_stone','ep01_craft','ep01_sea','ep01_trial','ep01_fish','ep01_shell']));
  assert.equal(composeShot(media,'ep02-s01-e001','bg_workshop'),'bg_workshop');
  assert.equal(media.classList.plate,false);
  for (const mood of ['', '_smile','_confused']) checkImage('char_fishing_friend'+mood);
});
test('All four epilogues have artwork and leave it on the closing page', () => {
  assert.equal(Object.keys(data.epilogues).length,4);
  for (const ending of Object.values(data.epilogues)) {
    const keys = ending.steps.map((step,index) => composeShot(media, ending.id+'-e'+String(index+1).padStart(3,'0'),step.backgroundAssetId || ending.backgroundAssetId));
    assert.ok(keys.some(key => ['ep01_craft','ep01_sea','ep01_pause'].includes(key)));
    keys.filter(key => key.startsWith('ep01_')).forEach(checkImage);
    assert.equal(composeShot(media,'end','bg_guild_interior'),'bg_guild_interior');
    assert.equal(media.classList.plate,false);
  }
});
test('A single observation cannot count as two pieces of supporting evidence', () => {
  const rule = data.hypothesisTemplates.find(t => t.id === 'hyp_purpose_sea');
  assert.equal(hasEvidencePair(rule,['info_fishing_confirmed','unrelated']),false);
  assert.equal(hasEvidencePair(rule,['info_rods_fact','info_grandson_time']),true);
});

import { storyRows } from '../src/components/load-modal.js';
import { splitSpeech } from '../src/screens/epilogue-screen.js';

test('Group identical saves without losing a distinct earlier position', () => {
  const autosave = {sceneId:'ep01-s07',eventId:'ep01-s07-e054'};
  const previous = {...autosave,eventId:'ep01-s07-e053'};
  const rows = storyRows({latest:autosave,autosave,manualSave:{...autosave}},[previous]);
  assert.equal(rows.length,2);
  assert.equal(rows[0].labels.length,3);
  assert.equal(rows[1].slot,previous);
  assert.deepEqual(storyRows({}),[]);
});
test('Separate narration without changing any ending text or save index', () => {
  for (const ending of Object.values(data.epilogues)) {
    for (const step of ending.steps) {
      const { lead, line } = splitSpeech(step);
      assert.equal(lead+line,step.text);
      if (step.speakerId) assert.ok(line.startsWith('「'));
      else assert.equal(lead,'');
    }
  }
  assert.match(splitSpeech(data.epilogues.epilogue_seaside_c.steps[5]).lead,/白い貝殻/);
});

test('First chapter cues and the two shell endings stay on their intended pages', () => {
  const shots = {
    'ep01-s01-e017':'stone', 'ep01-s02-e041':'trial', 'ep01-s07-e069':'fish',
    'ep01-s08-e010':'shell', 'epilogue_seaside_c-e006':'shell', 'epilogue_seaside_b-e005':'shell'
  };
  for (const [id, key] of Object.entries(shots)) {
    assert.equal(composeShot(media, id, 'original'), 'ep01_' + key);
    assert.equal(media.classList.plate, true);
  }
  assert.equal(composeShot(media, 'ep01-s08-e013', 'original'), 'original');
  assert.equal(media.classList.plate, false);
  assert.ok(existsSync(new URL('../' + assets.ep01_coda.path, import.meta.url)));
});
