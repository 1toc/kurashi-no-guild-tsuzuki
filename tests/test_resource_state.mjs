import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestHarness } from './helpers.mjs';

test('P0-08: re-inspecting confirmed resource card does not regress corroborated status or contradict flags', () => {
  const { stateManager } = createTestHarness();

  // 1) 未確認の移動候補を調べる
  stateManager.collectInformation('info_alt_transport', {
    evidenceStatus: 'unverified',
    sourceType: 'resourceCandidate'
  });
  stateManager.updateResourceState('alternative_transport', { availability: 'candidate', verificationStatus: 'unverified' });
  assert.equal(stateManager.getInteractive().infoMeta.info_alt_transport.evidenceStatus, 'unverified');

  // 2) 実現性を確認して corroborated へ確定させる
  stateManager.upgradeInformationStatus('info_alt_transport', 'corroborated');
  for (const rid of ['alternative_transport', 'companion_support', 'adapted_tools', 'activity_location']) {
    stateManager.updateResourceState(rid, { availability: 'available', verificationStatus: 'corroborated' });
  }
  assert.equal(stateManager.getInteractive().infoMeta.info_alt_transport.evidenceStatus, 'corroborated');
  assert.equal(stateManager.getInteractive().flags.verifiedAlternativeTransport, true);

  // 3) 再び候補メモを読み返しても（unverified で collectInformation / updateResourceState しても）退行しない！
  stateManager.collectInformation('info_alt_transport', {
    evidenceStatus: 'unverified',
    sourceType: 'resourceCandidate'
  });
  stateManager.updateResourceState('alternative_transport', { availability: 'candidate', verificationStatus: 'unverified' });

  assert.equal(stateManager.getInteractive().infoMeta.info_alt_transport.evidenceStatus, 'corroborated');
  assert.equal(stateManager.getInteractive().resources.alternative_transport.verificationStatus, 'corroborated');
  assert.equal(stateManager.getInteractive().resources.alternative_transport.availability, 'available');
  assert.equal(stateManager.getInteractive().flags.verifiedAlternativeTransport, true);

  // 4) 一方、明示的に利用不可（unavailable / disputed）になった場合は正しく反映される
  stateManager.updateResourceState('alternative_transport', { availability: 'unavailable', verificationStatus: 'disputed' }, 'friend_busy');
  assert.equal(stateManager.getInteractive().resources.alternative_transport.availability, 'unavailable');
  assert.equal(stateManager.getInteractive().infoMeta.info_alt_transport.evidenceStatus, 'disputed');
  assert.equal(stateManager.getInteractive().flags.verifiedAlternativeTransport, false);
});
