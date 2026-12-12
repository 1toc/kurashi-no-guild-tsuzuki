import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestHarness } from './helpers.mjs';
import { evaluateProposalChoice } from '../src/screens/proposal-screen.js';
import { evaluateHypothesisAgainstBaldo } from '../src/screens/ledger-screen.js';

test('P0-02: ledger hypotheses and client check alter proposal wording and exclude rejected/withdrawn hypotheses', () => {
  const { stateManager, interactiveData } = createTestHarness();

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
    stateManager.updateResourceState(rid, { availability: 'available', verificationStatus: 'corroborated' });
  }
  stateManager.upgradeInformationStatus('info_alt_transport', 'corroborated');

  // 1) 帳簿を使っていない場合の提案C反応
  const noLedgerC = evaluateProposalChoice('proposal_c', stateManager.getInteractive());
  assert.equal(noLedgerC.epilogueId, 'epilogue_seaside_c');
  assert.equal(noLedgerC.usedLedgerHypotheses, false);
  assert.ok(noLedgerC.line.includes('ゆっくり帳簿にも付き合ってくれ'));

  // 2) 否定された仮説を合意済み根拠として使わない
  stateManager.createHypothesis({
    hypothesisId: 'hyp_rejected_case',
    claim: { ...interactiveData.claimCatalog.give_up_driving.claim },
    evidenceIds: ['info_safety_attention'],
    hypothesisText: interactiveData.claimCatalog.give_up_driving.title
  });
  const rejEval = evaluateHypothesisAgainstBaldo(
    stateManager.getInteractive().hypotheses[0],
    stateManager.getInteractive()
  );
  assert.equal(rejEval.status, 'rejected');
  stateManager.recordHypothesisClientCheck('hyp_rejected_case', rejEval);
  const withOnlyRejected = evaluateProposalChoice('proposal_c', stateManager.getInteractive());
  assert.equal(withOnlyRejected.usedLedgerHypotheses, false);

  // 3) 帳簿で合意を得た仮説があると、提案Cの対話内容が明確に変化する
  const seaTmpl = interactiveData.hypothesisTemplates[1];
  stateManager.createHypothesis({
    hypothesisId: seaTmpl.id,
    templateId: seaTmpl.id,
    claim: { ...seaTmpl.claim },
    evidenceIds: ['info_fishing_confirmed', 'info_grandson_time'],
    hypothesisText: seaTmpl.title,
    questionToClient: seaTmpl.questionToClient
  });
  const accEval = evaluateHypothesisAgainstBaldo(
    stateManager.getInteractive().hypotheses.find((h) => h.hypothesisId === seaTmpl.id),
    stateManager.getInteractive()
  );
  stateManager.recordHypothesisClientCheck(seaTmpl.id, accEval);

  const withLedgerC = evaluateProposalChoice('proposal_c', stateManager.getInteractive());
  assert.equal(withLedgerC.usedLedgerHypotheses, true);
  assert.ok(withLedgerC.line.includes('帳簿'));
  assert.notEqual(withLedgerC.line, noLedgerC.line);
});

test('P0-02 & P0-08: pause (proposal_d) requires no investigation, and proposal_b works without driving evaluation', () => {
  const { stateManager } = createTestHarness();

  // 初期状態（調査0・仮説0）でも判断保留 D は成立する
  const dFresh = evaluateProposalChoice('proposal_d', stateManager.getInteractive());
  assert.equal(dFresh.epilogueId, 'epilogue_pause_d');
  assert.equal(dFresh.needsReinvestigation, false);

  // 本人希望＋同乗資源のみ確認（安全評価未実施）でも proposal_b は成立する
  stateManager.updateResourceState('client_preference', {
    availability: 'available',
    verificationStatus: 'corroborated',
    clientPreference: 'positive'
  });
  for (const rid of ['alternative_transport', 'companion_support', 'adapted_tools', 'activity_location']) {
    stateManager.updateResourceState(rid, { availability: 'available', verificationStatus: 'corroborated' });
  }
  stateManager.upgradeInformationStatus('info_alt_transport', 'corroborated');

  const bNoSafety = evaluateProposalChoice('proposal_b', stateManager.getInteractive());
  assert.equal(bNoSafety.epilogueId, 'epilogue_seaside_b');
  assert.equal(bNoSafety.needsReinvestigation, false);

  // 一方、proposal_c（運転相談も並行）は安全評価未確認だと再確認を求める
  const cNoSafety = evaluateProposalChoice('proposal_c', stateManager.getInteractive());
  assert.equal(cNoSafety.epilogueId, null);
  assert.equal(cNoSafety.needsReinvestigation, true);
});
