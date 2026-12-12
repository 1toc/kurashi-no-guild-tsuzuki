import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestHarness } from './helpers.mjs';
import { evaluateHypothesisAgainstBaldo } from '../src/screens/ledger-screen.js';
import { evaluateProposalChoice } from '../src/screens/proposal-screen.js';

test('P0-01 & P0-04: rejected hypothesis never becomes accepted, persists clientResponse & evidenceIds, and preserves withdrawn history', () => {
  const { stateManager, interactiveData } = createTestHarness();
  const seaTmpl = interactiveData.hypothesisTemplates[1];

  stateManager.createHypothesis({
    hypothesisId: 'hyp_purpose_sea',
    templateId: 'hyp_purpose_sea',
    claim: { ...seaTmpl.claim },
    evidenceIds: ['info_rods_fact', 'info_photos_fact'],
    counterEvidenceIds: ['info_wish_drive'],
    hypothesisText: seaTmpl.title,
    questionToClient: seaTmpl.questionToClient
  });

  const check1 = evaluateHypothesisAgainstBaldo(
    stateManager.getInteractive().hypotheses[0],
    stateManager.getInteractive()
  );
  assert.equal(check1.status, 'rejected');
  stateManager.recordHypothesisClientCheck('hyp_purpose_sea', check1);

  const hAfterReject = stateManager.getInteractive().hypotheses[0];
  assert.equal(hAfterReject.status, 'rejected');
  assert.ok(hAfterReject.clientResponse.text.includes('決めつけるな'));
  assert.deepEqual(hAfterReject.evidenceIds, ['info_rods_fact', 'info_photos_fact']);
  assert.equal(stateManager.hasAcceptedHypothesis(), false);
  assert.ok(hAfterReject.revisionHistory.some((r) => r.status === 'asked'));
  assert.ok(hAfterReject.revisionHistory.some((r) => r.status === 'rejected'));

  // 修正（revise）と撤回（withdraw：履歴保持）
  stateManager.reviseHypothesis('hyp_purpose_sea', {
    hypothesisText: '修正後の仮説',
    claim: { ...seaTmpl.claim },
    evidenceIds: ['info_rods_fact', 'info_photos_fact', 'info_fishing_confirmed']
  });
  assert.equal(stateManager.getInteractive().hypotheses[0].status, 'revised');
  assert.equal(stateManager.getInteractive().hypotheses[0].evidenceIds.length, 3);

  stateManager.withdrawHypothesis('hyp_purpose_sea');
  assert.equal(stateManager.getInteractive().hypotheses.length, 1);
  assert.equal(stateManager.getInteractive().hypotheses[0].withdrawn, true);
  assert.equal(stateManager.getInteractive().hypotheses[0].status, 'withdrawn');
});

test('P0-03 & P0-02: unverified resource candidates cannot unlock seaside epilogue; multiple proposals have meaningful epilogues', () => {
  const { stateManager, interactiveData } = createTestHarness();

  const qSafety = interactiveData.interviewQuestions.find((q) => q.id === 'q_safety');
  assert.ok(!qSafety.unlockInfoIds.includes('info_safety_attention'));

  stateManager.updateResourceState('client_preference', { availability: 'available', verificationStatus: 'corroborated', clientPreference: 'positive' });
  stateManager.updateResourceState('safety_considerations', { availability: 'evaluated', verificationStatus: 'corroborated' });
  stateManager.collectInformation('info_alt_transport', { evidenceStatus: 'unverified' });
  stateManager.updateResourceState('alternative_transport', { availability: 'candidate', verificationStatus: 'unverified' });

  const resUnverified = evaluateProposalChoice('proposal_c', stateManager.getInteractive());
  assert.equal(resUnverified.epilogueId, null);
  assert.equal(resUnverified.needsReinvestigation, true);

  const resUnilateral = evaluateProposalChoice('unilateral_give_up', stateManager.getInteractive());
  assert.equal(resUnilateral.status, '拒否');
  assert.equal(resUnilateral.epilogueId, null);

  const resA = evaluateProposalChoice('proposal_a', stateManager.getInteractive());
  assert.equal(resA.epilogueId, 'epilogue_workshop_a');
  const resD = evaluateProposalChoice('proposal_d', stateManager.getInteractive());
  assert.equal(resD.epilogueId, 'epilogue_pause_d');

  // 資源4項目をすべて確認済みにした後に提案B/Cの双方が海辺エピローグへ進める
  for (const rid of ['alternative_transport', 'companion_support', 'adapted_tools', 'activity_location']) {
    stateManager.updateResourceState(rid, { availability: 'available', verificationStatus: 'corroborated' });
  }
  stateManager.upgradeInformationStatus('info_alt_transport', 'corroborated');

  const resB = evaluateProposalChoice('proposal_b', stateManager.getInteractive());
  assert.equal(resB.epilogueId, 'epilogue_seaside_b');
  const resC = evaluateProposalChoice('proposal_c', stateManager.getInteractive());
  assert.equal(resC.epilogueId, 'epilogue_seaside_c');
});

test('P0-06 & Spoiler Guard: jumping to s08 does not complete episode; reading all scenes does; ep11/ep12 secrets stay hidden until revealed', () => {
  const { stateManager, engine } = createTestHarness();

  assert.equal(engine.getCharacterDisplayName('receptionist', stateManager.getReadEpisodes(), stateManager.getUnlockedSecrets()), '受付嬢');
  assert.equal(engine.getCharacterDisplayName('protagonist', stateManager.getReadEpisodes(), stateManager.getUnlockedSecrets()), '僕');

  stateManager.markSceneReached('ep01', 'ep01-s08');
  const jumpEval = stateManager.evaluateEpisodeCompletion('ep01', engine, { endingReached: true });
  assert.equal(jumpEval.eligible, false);
  assert.equal(stateManager.isEpisodeRead('ep01'), false);

  for (const sc of engine.getEpisodeScenes('ep01')) {
    stateManager.markSceneReached('ep01', sc.id);
    const script = engine.buildSceneScript(sc, stateManager.getReadEpisodes(), stateManager.getUnlockedSecrets());
    for (const ev of script.events) {
      if (ev.type === 'narration' || ev.type === 'dialogue') {
        stateManager.markEventDisplayed(ev.id);
        stateManager.markEventAdvanced(ev.id, { skippedUnread: false });
      }
    }
  }
  const fullEval = stateManager.evaluateEpisodeCompletion('ep01', engine, { endingReached: true });
  assert.equal(fullEval.eligible, true);
  stateManager.markEpisodeRead('ep01');
  assert.equal(stateManager.isEpisodeRead('ep01'), true);

  stateManager.unlockSecret('secret_mio_name');
  assert.equal(engine.getCharacterDisplayName('receptionist', stateManager.getReadEpisodes(), stateManager.getUnlockedSecrets()), 'ミオ');
  assert.equal(engine.getCharacterDisplayName('protagonist', stateManager.getReadEpisodes(), stateManager.getUnlockedSecrets()), '僕');
  stateManager.unlockSecret('secret_theo_name');
  assert.equal(engine.getCharacterDisplayName('protagonist', stateManager.getReadEpisodes(), stateManager.getUnlockedSecrets()), 'セオ（僕）');
});

test('P0-07: manualSave and autosave remain independent slots', () => {
  const { stateManager } = createTestHarness();
  stateManager.saveAutosave('ep01', 'ep01-s01', 'ep01-s01-e005', 2);
  stateManager.saveManual('ep01', 'ep01-s03', 'ep01-s03-e012', 8);
  stateManager.saveAutosave('ep01', 'ep01-s04', 'ep01-s04-e003', 1);

  assert.equal(stateManager.getManualSave().sceneId, 'ep01-s03');
  assert.equal(stateManager.getAutosave().sceneId, 'ep01-s04');
});
