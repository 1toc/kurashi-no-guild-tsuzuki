import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestHarness } from './helpers.mjs';

test('P0-03: blocks direct entry to epilogue without authorization, blocks cross-route access, and handles bad IDs safely', () => {
  const { stateManager, interactiveData } = createTestHarness();

  // 新規状態から直接海辺エピローグや既定値なし（null）に入れない
  assert.equal(stateManager.canEnterEpilogue('epilogue_seaside_c', interactiveData).allowed, false);
  assert.equal(stateManager.canEnterEpilogue(null, interactiveData).allowed, false);
  assert.equal(stateManager.canEnterEpilogue('epilogue_nonexistent', interactiveData).allowed, false);

  // 提案Aの認可で海辺Cルートを開けない
  stateManager.recordProposal({
    proposalId: 'proposal_a',
    status: '合意（専門家との相談継続）',
    responseSummary: '相談継続',
    result: { epilogueId: 'epilogue_workshop_a', status: '合意（専門家との相談継続）', needsReinvestigation: false }
  });
  assert.equal(stateManager.canEnterEpilogue('epilogue_workshop_a', interactiveData).allowed, true);
  assert.equal(stateManager.canEnterEpilogue('epilogue_seaside_c', interactiveData).allowed, false);

  // エピローグ途中進行と再開が可能
  stateManager.updateEpilogueProgress({ epilogueId: 'epilogue_workshop_a', eventId: 'epilogue_workshop_a-e002', stepIndex: 1 });
  assert.equal(stateManager.getInteractive().epilogueProgress.stepIndex, 1);

  // 未完了中に別の要再調査の提案へ変わったら認可は無効化される
  stateManager.recordProposal({
    proposalId: 'unilateral_give_up',
    status: '拒否',
    responseSummary: '拒否',
    result: { epilogueId: null, status: '拒否', needsReinvestigation: true }
  });
  assert.equal(stateManager.canEnterEpilogue('epilogue_workshop_a', interactiveData).allowed, false);
});
