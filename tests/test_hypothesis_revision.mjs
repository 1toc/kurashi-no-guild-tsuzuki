import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestHarness } from './helpers.mjs';
import { evaluateHypothesisAgainstBaldo } from '../src/screens/ledger-screen.js';

test('P0-01: changing claim to opposite meaning does not preserve prior acceptance and evaluates honestly', () => {
  const { stateManager, interactiveData } = createTestHarness();
  const seaClaim = interactiveData.claimCatalog.sea_core_meaning;
  const noSeaClaim = interactiveData.claimCatalog.no_sea_interest;

  stateManager.updateResourceState('client_preference', {
    availability: 'available',
    verificationStatus: 'corroborated',
    clientPreference: 'positive'
  });

  stateManager.createHypothesis({
    hypothesisId: 'hyp_purpose_sea',
    templateId: 'hyp_purpose_sea',
    claim: { ...seaClaim.claim },
    evidenceIds: ['info_rods_fact', 'info_fishing_confirmed'],
    hypothesisText: seaClaim.title,
    questionId: seaClaim.questionId,
    questionToClient: seaClaim.questionToClient
  });

  const check1 = evaluateHypothesisAgainstBaldo(
    stateManager.getInteractive().hypotheses[0],
    stateManager.getInteractive()
  );
  assert.equal(check1.status, 'accepted');
  stateManager.recordHypothesisClientCheck('hyp_purpose_sea', check1);
  assert.equal(stateManager.hasAcceptedHypothesis(), true);

  // 反対の意味（海へ絶対に行きたくない／行く気はない）へ変更 -> 以前の同意は失効し revised に戻る
  stateManager.reviseHypothesis('hyp_purpose_sea', {
    hypothesisText: 'バルドさんは海へ絶対に行きたくない。',
    claim: { ...noSeaClaim.claim },
    evidenceIds: ['info_rods_fact', 'info_fishing_confirmed'],
    note: '反対の解釈を試す'
  });

  const revised = stateManager.getInteractive().hypotheses[0];
  assert.equal(revised.status, 'revised');
  assert.equal(revised.revision, 2);
  assert.equal(revised.clientResponse, null);
  assert.equal(stateManager.hasAcceptedHypothesis(), false);

  // 再確認すると、本人の発言と矛盾するため rejected になる（accepted にならない）
  const check2 = evaluateHypothesisAgainstBaldo(revised, stateManager.getInteractive());
  assert.equal(check2.status, 'rejected');
  stateManager.recordHypothesisClientCheck('hyp_purpose_sea', check2);
  assert.equal(stateManager.getInteractive().hypotheses[0].status, 'rejected');
  assert.equal(stateManager.hasAcceptedHypothesis(), false);
  // 過去の本人回答が履歴から読み返せる
  assert.ok(stateManager.getInteractive().hypotheses[0].revisionHistory.some((r) => r.status === 'accepted'));
});

test('P0-01: changing evidence invalidates prior acceptance, while playerNote-only edit preserves it', () => {
  const { stateManager, interactiveData } = createTestHarness();
  const tmpl = interactiveData.hypothesisTemplates[1];

  stateManager.updateResourceState('client_preference', {
    availability: 'available',
    verificationStatus: 'corroborated',
    clientPreference: 'positive'
  });

  stateManager.createHypothesis({
    hypothesisId: 'h_ev',
    claim: { ...tmpl.claim },
    evidenceIds: ['info_rods_fact', 'info_fishing_confirmed'],
    hypothesisText: tmpl.title,
    questionToClient: tmpl.questionToClient
  });
  const res = evaluateHypothesisAgainstBaldo(stateManager.getInteractive().hypotheses[0], stateManager.getInteractive());
  stateManager.recordHypothesisClientCheck('h_ev', res);
  assert.equal(stateManager.getInteractive().hypotheses[0].status, 'accepted');

  // 自由記述メモ（playerNote）のみの変更では同意は維持される
  stateManager.updateHypothesisPlayerNote('h_ev', 'バルドさんの話し方が少し照れくさそうだった');
  assert.equal(stateManager.getInteractive().hypotheses[0].status, 'accepted');

  // 根拠カードを変更すると再確認状態（revised）に戻り、現在同意も失効する
  stateManager.updateHypothesisEvidence('h_ev', ['info_wish_drive']);
  assert.equal(stateManager.getInteractive().hypotheses[0].status, 'revised');
  assert.equal(stateManager.getInteractive().hypotheses[0].clientResponse, null);
  assert.equal(stateManager.hasAcceptedHypothesis(), false);
});

test('P0-01: free-text-only hypothesis never triggers automatic client acceptance or rejection', () => {
  const { stateManager } = createTestHarness();
  stateManager.updateResourceState('client_preference', {
    availability: 'available',
    verificationStatus: 'corroborated',
    clientPreference: 'positive'
  });

  stateManager.createHypothesis({
    hypothesisId: 'hyp_free_1',
    claim: null,
    evidenceIds: ['info_fishing_confirmed', 'info_photos_fact'],
    hypothesisText: '自由に書いたメモ仮説：実は海に行きたくないはずだ',
    playerNote: '自分の考えをメモ'
  });

  const evalRes = evaluateHypothesisAgainstBaldo(
    stateManager.getInteractive().hypotheses[0],
    stateManager.getInteractive()
  );
  assert.equal(evalRes.status, 'deferred');
  assert.equal(evalRes.isFreeNote, true);

  stateManager.recordHypothesisClientCheck('hyp_free_1', {
    status: 'accepted', // 仮に呼び出し側が accepted を渡しても free note なら deferred を強制する
    clientResponse: 'テスト'
  });
  assert.equal(stateManager.getInteractive().hypotheses[0].status, 'deferred');
  assert.equal(stateManager.hasAcceptedHypothesis(), false);
});
