import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestHarness } from './helpers.mjs';
import { SaveManager } from '../src/core/save-manager.js';
import { StateManager } from '../src/core/state-manager.js';
import { evaluateHypothesisAgainstBaldo } from '../src/screens/ledger-screen.js';
import { evaluateProposalChoice } from '../src/screens/proposal-screen.js';

test('P0-06: full interactive state (interview, investigation object, ledger selections, saved proposal, epilogue progress) restores across reload without recalculating', () => {
  const { stateManager, storage, validIds } = createTestHarness();

  // 面談・調査選択・帳簿仮説・提案結果・エピローグ途中を保存
  stateManager.setLastQuestionId('q_purpose');
  stateManager.markInvestigated('obj_baldo');
  stateManager.setSelectedEvidenceIds(['info_wish_drive', 'info_fishing_confirmed']);
  stateManager.updateResourceState('client_preference', {
    availability: 'available',
    verificationStatus: 'corroborated',
    clientPreference: 'positive'
  });

  stateManager.createHypothesis({
    hypothesisId: 'hyp_custom_check',
    claim: { subjectId: 'baldo', occupation: 'fishing', value: 'family_and_friends', interpretation: 'sea_core_meaning' },
    evidenceIds: ['info_wish_drive', 'info_fishing_confirmed'],
    hypothesisText: '海で過ごす時間が大切'
  });
  const evalHyp = evaluateHypothesisAgainstBaldo(
    stateManager.getInteractive().hypotheses[0],
    stateManager.getInteractive()
  );
  stateManager.recordHypothesisClientCheck('hyp_custom_check', evalHyp);

  const propEval = evaluateProposalChoice('proposal_d', stateManager.getInteractive());
  stateManager.recordProposal({
    proposalId: 'proposal_d',
    status: propEval.status,
    responseSummary: propEval.line,
    result: propEval
  });

  // 一度得られた保存済みレスポンス文字列を、後のフラグ変更と関係なくロードで保持する検証
  stateManager.updateEpilogueProgress({ epilogueId: 'epilogue_pause_d', eventId: 'epilogue_pause_d-e003', stepIndex: 2 });

  // リロードを模擬
  const reloadedSaveMgr = new SaveManager(storage, validIds);
  const reloadedStateMgr = new StateManager(reloadedSaveMgr, null);
  const loadedInter = reloadedStateMgr.getInteractive();

  assert.equal(loadedInter.lastQuestionId, 'q_purpose');
  assert.equal(loadedInter.selectedObjectId, 'obj_baldo');
  assert.deepEqual(loadedInter.selectedEvidenceIds, ['info_wish_drive', 'info_fishing_confirmed']);
  assert.equal(loadedInter.activeHypothesisId, 'hyp_custom_check');
  assert.equal(loadedInter.hypotheses[0].status, 'accepted');
  assert.equal(loadedInter.lastProposalResult.line, propEval.line);
  assert.equal(loadedInter.epilogueAuthorization.epilogueId, 'epilogue_pause_d');
  assert.equal(loadedInter.epilogueProgress.epilogueId, 'epilogue_pause_d');
  assert.equal(loadedInter.epilogueProgress.stepIndex, 2);

  // エピローグ完了の重複防止
  const firstComplete = reloadedStateMgr.markEpilogueCompleted('epilogue_pause_d');
  assert.equal(firstComplete.alreadyCompleted, false);
  const secondComplete = reloadedStateMgr.markEpilogueCompleted('epilogue_pause_d');
  assert.equal(secondComplete.alreadyCompleted, true);
});
