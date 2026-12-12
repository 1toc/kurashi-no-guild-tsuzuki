import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createTestHarness, createMemoryStorage, loadJson } from './helpers.mjs';
import { SaveManager, SAVE_VERSION } from '../src/core/save-manager.js';
import { StateManager } from '../src/core/state-manager.js';
import { PlaybackController } from '../src/core/playback-controller.js';
import { evaluateHypothesisAgainstBaldo } from '../src/screens/ledger-screen.js';
import { evaluateProposalChoice } from '../src/screens/proposal-screen.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function setupPositiveSeasideReady(stateManager) {
  stateManager.collectInformation('info_fishing_confirmed', {
    confirmedByClient: true,
    evidenceStatus: 'corroborated',
    sourceType: 'clientReport',
    clientResponse: '「そりゃあ、行きたいさ」'
  });
  stateManager.collectInformation('info_safety_attention', {
    evidenceStatus: 'corroborated',
    sourceType: 'professionalAssessment'
  });
  stateManager.collectInformation('info_alt_transport', {
    evidenceStatus: 'corroborated',
    sourceType: 'resourceCandidate'
  });
  stateManager.updateResourceState('client_preference', {
    availability: 'available',
    verificationStatus: 'corroborated',
    clientPreference: 'positive'
  });
  stateManager.updateResourceState('safety_considerations', {
    availability: 'evaluated',
    verificationStatus: 'corroborated'
  });
  for (const rid of ['alternative_transport', 'companion_support', 'adapted_tools', 'activity_location']) {
    stateManager.updateResourceState(rid, {
      availability: 'available',
      verificationStatus: 'corroborated'
    });
  }
}

test('T01: negative preference persists after prior positive info and survives save/load', () => {
  const { stateManager, storage, validIds } = createTestHarness();
  setupPositiveSeasideReady(stateManager);

  stateManager.updateResourceState(
    'client_preference',
    {
      clientPreference: 'negative',
      verificationStatus: 'corroborated'
    },
    'changed mind'
  );

  const inter = stateManager.getInteractive();
  assert.equal(inter.resources.client_preference.clientPreference, 'negative');
  assert.equal(inter.currentPreference?.value, 'negative');
  assert.equal(inter.flags.confirmedFishingInterest, false);
  assert.ok(inter.preferenceHistory.some((h) => h.value === 'positive'));

  // 他の情報更新で syncDerivedFlags() が動いても過去の info_fishing_confirmed で上書きされない
  stateManager.collectInformation('info_photos_fact', { evidenceStatus: 'recorded' });
  assert.equal(stateManager.getInteractive().resources.client_preference.clientPreference, 'negative');
  assert.equal(stateManager.getInteractive().flags.confirmedFishingInterest, false);

  const propB = evaluateProposalChoice('proposal_b', stateManager.getInteractive());
  const propC = evaluateProposalChoice('proposal_c', stateManager.getInteractive());
  assert.equal(propB.epilogueId, null);
  assert.equal(propC.epilogueId, null);

  // リロードしても negative が維持される
  const reloaded = new StateManager(new SaveManager(storage, validIds), null);
  assert.equal(reloaded.getInteractive().resources.client_preference.clientPreference, 'negative');
  assert.equal(reloaded.getInteractive().currentPreference?.value, 'negative');
  assert.equal(reloaded.getInteractive().flags.confirmedFishingInterest, false);
});

test('T02: deferred preference is not overwritten by prior positive info', () => {
  const { stateManager } = createTestHarness();
  setupPositiveSeasideReady(stateManager);

  stateManager.updateResourceState(
    'client_preference',
    {
      clientPreference: 'deferred',
      verificationStatus: 'corroborated'
    },
    'wants time to think'
  );
  stateManager.collectInformation('info_family_worry', { evidenceStatus: 'recorded' });

  const inter = stateManager.getInteractive();
  assert.equal(inter.resources.client_preference.clientPreference, 'deferred');
  assert.equal(inter.currentPreference?.value, 'deferred');
  assert.equal(inter.flags.confirmedFishingInterest, false);
  assert.equal(evaluateProposalChoice('proposal_b', inter).epilogueId, null);
  assert.equal(evaluateProposalChoice('proposal_c', inter).epilogueId, null);
});

test('T03: corroborated but unavailable companion blocks proposal_b and proposal_c', () => {
  const { stateManager } = createTestHarness();
  setupPositiveSeasideReady(stateManager);

  stateManager.updateResourceState(
    'companion_support',
    {
      verificationStatus: 'corroborated',
      availability: 'unavailable'
    },
    'companion unavailable'
  );

  const inter = stateManager.getInteractive();
  assert.equal(inter.resources.companion_support.verificationStatus, 'corroborated');
  assert.equal(inter.resources.companion_support.availability, 'unavailable');
  assert.equal(inter.flags.verifiedAlternativeTransport, false);
  assert.equal(evaluateProposalChoice('proposal_b', inter).epilogueId, null);
  assert.equal(evaluateProposalChoice('proposal_c', inter).epilogueId, null);
});

test('T04: conditional resource requires conditionMet=true before becoming available', () => {
  const { stateManager } = createTestHarness();
  setupPositiveSeasideReady(stateManager);

  stateManager.updateResourceState(
    'adapted_tools',
    {
      verificationStatus: 'corroborated',
      availability: 'conditional',
      conditionMet: false,
      conditionNote: '練習場で試すことが条件'
    },
    'conditional tool fit'
  );

  assert.equal(stateManager.getInteractive().flags.verifiedAlternativeTransport, false);
  assert.equal(evaluateProposalChoice('proposal_b', stateManager.getInteractive()).epilogueId, null);

  stateManager.updateResourceState(
    'adapted_tools',
    {
      verificationStatus: 'corroborated',
      availability: 'conditional',
      conditionMet: true,
      conditionNote: '練習場で適合確認済み'
    },
    'condition satisfied'
  );

  assert.equal(stateManager.getInteractive().flags.verifiedAlternativeTransport, true);
  assert.equal(evaluateProposalChoice('proposal_b', stateManager.getInteractive()).epilogueId, 'epilogue_seaside_b');
});

test('T05: cancelling transport revokes unexecuted seaside authorization', () => {
  const { stateManager, interactiveData } = createTestHarness();
  setupPositiveSeasideReady(stateManager);

  const resC = evaluateProposalChoice('proposal_c', stateManager.getInteractive());
  assert.equal(resC.epilogueId, 'epilogue_seaside_c');
  stateManager.recordProposal({
    proposalId: 'proposal_c',
    status: resC.status,
    responseSummary: resC.line,
    result: resC
  });
  assert.equal(stateManager.canEnterEpilogue('epilogue_seaside_c', interactiveData).allowed, true);

  stateManager.updateResourceState(
    'alternative_transport',
    { verificationStatus: 'corroborated', availability: 'unavailable' },
    'transport cancelled'
  );

  assert.equal(stateManager.getInteractive().epilogueAuthorization, null);
  assert.equal(stateManager.canEnterEpilogue('epilogue_seaside_c', interactiveData).allowed, false);
});

test('T06: changing client preference revokes unexecuted seaside authorization', () => {
  const { stateManager, interactiveData } = createTestHarness();
  setupPositiveSeasideReady(stateManager);

  const resB = evaluateProposalChoice('proposal_b', stateManager.getInteractive());
  stateManager.recordProposal({
    proposalId: 'proposal_b',
    status: resB.status,
    responseSummary: resB.line,
    result: resB
  });
  assert.equal(stateManager.canEnterEpilogue('epilogue_seaside_b', interactiveData).allowed, true);

  stateManager.updateResourceState(
    'client_preference',
    { verificationStatus: 'corroborated', clientPreference: 'negative' },
    'client changed mind'
  );

  assert.equal(stateManager.getInteractive().epilogueAuthorization, null);
  assert.equal(stateManager.canEnterEpilogue('epilogue_seaside_b', interactiveData).allowed, false);
});

test('T07: completed epilogue record is preserved even if resources later become unavailable', () => {
  const { stateManager, interactiveData } = createTestHarness();
  setupPositiveSeasideReady(stateManager);

  const resC = evaluateProposalChoice('proposal_c', stateManager.getInteractive());
  stateManager.recordProposal({
    proposalId: 'proposal_c',
    status: resC.status,
    responseSummary: resC.line,
    result: resC
  });
  stateManager.updateEpilogueProgress({ epilogueId: 'epilogue_seaside_c', eventId: 'epilogue_seaside_c-e002', stepIndex: 1 });
  stateManager.markEpilogueCompleted('epilogue_seaside_c');

  // 後日、送迎手段が利用不可になる
  stateManager.updateResourceState(
    'alternative_transport',
    { verificationStatus: 'corroborated', availability: 'unavailable' },
    'later unavailable'
  );

  const inter = stateManager.getInteractive();
  assert.ok(inter.viewedEpilogues.includes('epilogue_seaside_c'));
  assert.ok(inter.completedExperiences.some((c) => c.epilogueId === 'epilogue_seaside_c'));
  assert.equal(stateManager.canEnterEpilogue('epilogue_seaside_c', interactiveData, { allowReplay: true }).allowed, true);
  // 新しい未実行の海辺提案は不可
  assert.equal(evaluateProposalChoice('proposal_c', inter).epilogueId, null);
});

test('T08: rejects proposal_d paired with epilogue_seaside_c in save and runtime check', () => {
  const { validIds, interactiveData } = createTestHarness();
  const badSave = {
    version: SAVE_VERSION,
    interactive: {
      mode: 'interactive',
      episodeId: 'ep01',
      currentRoute: 'epilogue',
      epilogueId: 'epilogue_seaside_c',
      epilogueAuthorization: {
        epilogueId: 'epilogue_seaside_c',
        proposalId: 'proposal_d',
        responseStatus: '保留'
      }
    }
  };
  const sm = new SaveManager(createMemoryStorage({ tsuzuki_game_save_v4: JSON.stringify(badSave) }), validIds);
  const loaded = sm.load();
  assert.equal(loaded.recovered, true);
  assert.equal(loaded.data.interactive.epilogueAuthorization, null);
  assert.equal(loaded.data.interactive.currentRoute, 'proposal');

  const stMgr = new StateManager(sm, null);
  assert.equal(stMgr.canEnterEpilogue('epilogue_seaside_c', interactiveData).allowed, false);
});

test('T09: null or invalid responseStatus is never coerced to accepted', () => {
  const { validIds } = createTestHarness();
  for (const badResp of [null, undefined, '', 'unknown_status', '拒否']) {
    const payload = {
      version: SAVE_VERSION,
      interactive: {
        mode: 'interactive',
        episodeId: 'ep01',
        currentRoute: 'epilogue',
        epilogueId: 'epilogue_seaside_c',
        epilogueAuthorization: {
          epilogueId: 'epilogue_seaside_c',
          proposalId: 'proposal_c',
          responseStatus: badResp
        }
      }
    };
    const sm = new SaveManager(createMemoryStorage({ tsuzuki_game_save_v4: JSON.stringify(payload) }), validIds);
    const loaded = sm.load();
    assert.equal(loaded.data.interactive.epilogueAuthorization, null);
    assert.equal(loaded.data.interactive.currentRoute, 'proposal');
  }
});

test('T10: detects out-of-range epilogue stepIndex and invalid epilogue eventId', () => {
  const { validIds } = createTestHarness();
  const payload = {
    version: SAVE_VERSION,
    interactive: {
      mode: 'interactive',
      episodeId: 'ep01',
      currentRoute: 'epilogue',
      epilogueId: 'epilogue_seaside_c',
      proposals: [{ proposalId: 'proposal_c', revision: 1, status: '合意・条件付き承認' }],
      proposalRevision: 1,
      resources: {
        client_preference: { availability: 'available', verificationStatus: 'corroborated', clientPreference: 'positive' },
        safety_considerations: { availability: 'evaluated', verificationStatus: 'corroborated' },
        alternative_transport: { availability: 'available', verificationStatus: 'corroborated' },
        companion_support: { availability: 'available', verificationStatus: 'corroborated' },
        adapted_tools: { availability: 'available', verificationStatus: 'corroborated' },
        activity_location: { availability: 'available', verificationStatus: 'corroborated' }
      },
      epilogueAuthorization: {
        epilogueId: 'epilogue_seaside_c',
        proposalId: 'proposal_c',
        proposalRevision: 1,
        responseStatus: '合意・条件付き承認'
      },
      epilogueProgress: {
        epilogueId: 'epilogue_seaside_c',
        eventId: 'epilogue_seaside_c-e999',
        stepIndex: 999,
        completed: false
      }
    }
  };
  const sm = new SaveManager(createMemoryStorage({ tsuzuki_game_save_v4: JSON.stringify(payload) }), validIds);
  const loaded = sm.load();
  assert.equal(loaded.recovered, true);
  assert.ok(loaded.data.interactive.epilogueAuthorization !== null);
  assert.equal(loaded.data.interactive.epilogueProgress.stepIndex, 0);
  assert.equal(loaded.data.interactive.epilogueProgress.eventId, null);
});

test('T11: preserves past client responses after authorization invalidation and marks active agreement invalid', () => {
  const { stateManager, storage, validIds, interactiveData } = createTestHarness();
  setupPositiveSeasideReady(stateManager);

  const resB = evaluateProposalChoice('proposal_b', stateManager.getInteractive());
  stateManager.recordProposal({
    proposalId: 'proposal_b',
    status: resB.status,
    responseSummary: resB.line,
    result: resB
  });
  const savedLine = resB.line;

  stateManager.updateResourceState(
    'companion_support',
    { verificationStatus: 'corroborated', availability: 'unavailable' },
    '釣り仲間が送迎できなくなった'
  );

  const inter = stateManager.getInteractive();
  assert.equal(inter.planStatus, 'invalidated');
  assert.equal(inter.epilogueAuthorization, null);
  assert.equal(inter.lastProposalResult.line, savedLine);
  assert.equal(inter.lastProposalResult.agreementValid, false);
  assert.ok(inter.clientResponses.some((r) => r.summary === savedLine));
  assert.equal(stateManager.canEnterEpilogue('epilogue_seaside_b', interactiveData, { allowReplay: false }).allowed, false);

  const reloaded = new StateManager(new SaveManager(storage, validIds), null);
  assert.equal(reloaded.getInteractive().lastProposalResult.agreementValid, false);
  assert.equal(reloaded.getInteractive().lastProposalResult.line, savedLine);
});

test('T12: viewing 321 of 458 ep01 prose events is not eligible for full episode completion; reading all 458 is', () => {
  const { stateManager, engine } = createTestHarness();
  const proseIds = [];
  for (const sc of engine.getEpisodeScenes('ep01')) {
    stateManager.markSceneReached('ep01', sc.id);
    const script = engine.buildSceneScript(sc, [], []);
    for (const ev of script.events) {
      if (ev.type === 'narration' || ev.type === 'dialogue') {
        proseIds.push(ev.id);
      }
    }
  }
  assert.equal(proseIds.length, 458);

  for (let i = 0; i < 321; i += 1) {
    stateManager.markEventDisplayed(proseIds[i]);
    stateManager.markEventAdvanced(proseIds[i], { skippedUnread: false });
  }
  const partialEval = stateManager.evaluateEpisodeCompletion('ep01', engine, { endingReached: true });
  assert.equal(partialEval.readProseEvents, 321);
  assert.equal(partialEval.eligible, false);
  assert.equal(partialEval.fullyRead, false);

  for (let i = 321; i < proseIds.length; i += 1) {
    stateManager.markEventDisplayed(proseIds[i]);
    stateManager.markEventAdvanced(proseIds[i], { skippedUnread: false });
  }
  const fullEval = stateManager.evaluateEpisodeCompletion('ep01', engine, { endingReached: true });
  assert.equal(fullEval.readProseEvents, 458);
  assert.equal(fullEval.eligible, true);
  assert.equal(fullEval.fullyRead, true);
});

test('T13: unread events skipped via skipAll stay unread and do not unlock Mio secret', () => {
  const { stateManager, engine } = createTestHarness();
  const sc = engine.getScene('ep11-s01');
  const script = engine.buildSceneScript(sc, [], []);
  const mioEv = script.events.find((e) => e.id === 'ep11-s01-e030');
  assert.equal(mioEv.secretReveal, 'secret_mio_name');

  stateManager.markEventReached(mioEv.id);
  stateManager.markEventSkippedUnread(mioEv.id);
  stateManager.markEventAdvanced(mioEv.id, { skippedUnread: true });

  assert.equal(stateManager.isEventReadForSkip(mioEv.id), false);
  assert.equal(stateManager.hasSecret('secret_mio_name'), false);
  assert.equal(engine.getCharacterDisplayName('receptionist', [], stateManager.getUnlockedSecrets()), '受付嬢');
});

test('T14: free-text modified question does not trigger automatic acceptance or rejection', () => {
  const { stateManager, interactiveData } = createTestHarness();
  setupPositiveSeasideReady(stateManager);

  const tmpl = interactiveData.hypothesisTemplates[1];
  stateManager.createHypothesis({
    hypothesisId: 'hyp_free_q',
    templateId: tmpl.id,
    claim: { ...tmpl.claim },
    evidenceIds: ['info_fishing_confirmed', 'info_photos_fact'],
    hypothesisText: tmpl.title,
    questionToClient: '海に行きたくないのですね？' // 自由記述で書き換えた質問
  });

  const hyp = stateManager.getInteractive().hypotheses[0];
  const check = evaluateHypothesisAgainstBaldo(hyp, stateManager.getInteractive());
  assert.equal(check.status, 'deferred');
  stateManager.recordHypothesisClientCheck('hyp_free_q', check);
  assert.equal(stateManager.getInteractive().hypotheses[0].status, 'deferred');
  assert.equal(stateManager.hasAcceptedHypothesis(), false);
});

test('T15: PlaybackController prevents text truncation and duplicate advance across rapid transitions', () => {
  let nextId = 1;
  const intervals = new Map();
  const timeouts = new Map();
  const timers = {
    setInterval: (fn) => { const id = nextId++; intervals.set(id, fn); return id; },
    clearInterval: (id) => intervals.delete(id),
    setTimeout: (fn) => { const id = nextId++; timeouts.set(id, fn); return id; },
    clearTimeout: (id) => timeouts.delete(id)
  };
  const ctrl = new PlaybackController({ timers });
  let shown = '';
  let completeCount = 0;
  let lastFull = '';

  ctrl.setMode('manual');
  ctrl.startTyping({
    eventId: 'e1',
    fullText: 'あいうえおかきくけこさしすせそ',
    onProgress: (p) => { shown = p; },
    onComplete: (full) => {
      completeCount += 1;
      lastFull = full;
    }
  });

  // 1ティック後にモーダル開閉 -> skipAllへ切替
  for (const fn of [...intervals.values()]) fn();
  assert.equal(shown, 'あい');
  ctrl.pauseForModal();
  ctrl.resumeFromModal();
  assert.equal(ctrl.typingState.isTyping, true);

  ctrl.setMode('skipAll');
  ctrl.finishTypingImmediately();
  ctrl.finishTypingImmediately();
  assert.equal(completeCount, 1);
  assert.equal(lastFull, 'あいうえおかきくけこさしすせそ');
  assert.equal(intervals.size, 0);
});

test('T16: canonical 12-episode manuscripts and ep01 scripts remain intact with expected schema', () => {
  const series = loadJson('data/series.json');
  const scenes = loadJson('data/scenes.json');
  const ep01Script = loadJson('data/scripts/ep01.json');
  const interactive = loadJson('data/scripts/ep01_interactive.json');

  assert.equal(series.episodes.length, 12);
  assert.equal(series.source_status, 'author_review_pending');
  assert.equal(scenes.scenes.length, 96);
  assert.equal(ep01Script.episodeId, 'ep01');
  assert.equal(Object.keys(ep01Script.scenes).length, 8);
  assert.equal(interactive.supervisionStatus, 'author_review_pending');

  const propIds = interactive.proposals.map((p) => p.id);
  for (const reqId of ['proposal_a', 'proposal_b', 'proposal_c', 'proposal_d', 'unilateral_give_up']) {
    assert.ok(propIds.includes(reqId));
  }

  for (let i = 1; i <= 12; i += 1) {
    const mdPath = path.join(ROOT, 'episodes', `ep${String(i).padStart(2, '0')}.md`);
    assert.ok(fs.existsSync(mdPath));
    assert.ok(fs.statSync(mdPath).size > 500);
  }
});
