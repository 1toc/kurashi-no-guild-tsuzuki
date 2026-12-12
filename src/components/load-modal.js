import { openModal, closeModal } from './modal.js';

function formatTime(iso) {
  if (!iso) return '日時不明';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch {
    return iso;
  }
}

/**
 * ロード選択モーダル（最新の記録／オートセーブ／手動セーブ／体験モード）
 */
export function openLoadModal({ engine, stateManager, audioManager, navigate, onClose = null }) {
  const slots = stateManager.getLoadSlots();
  const box = document.createElement('div');
  box.style.display = 'grid';
  box.style.gap = '0.6rem';

  function addSlotRow(label, subText, slotObj, onLoad) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'info-card-btn';
    if (!slotObj) btn.disabled = true;

    const title = document.createElement('strong');
    title.textContent = label;
    const sub = document.createElement('span');
    sub.style.fontSize = '0.82rem';
    sub.style.color = 'var(--text-secondary)';
    sub.textContent = subText;
    btn.append(title, sub);

    if (slotObj) {
      btn.addEventListener('click', () => {
        closeModal(false);
        audioManager?.playSe('se_page');
        onLoad();
      });
    }
    box.appendChild(btn);
  }

  function describeStorySlot(slot) {
    if (!slot) return '保存記録なし';
    const ep = engine.getEpisode(slot.episodeId);
    const sc = engine.getScene(slot.sceneId);
    return `第${ep?.number || '?'}話「${ep?.title || ''}」 ${sc?.roman || ''}（${formatTime(slot.updatedAt)}）`;
  }

  for (const { slot, labels } of storyRows(slots, stateManager.saveData.story.previous)) {
    addSlotRow(labels.join(' ／ '), describeStorySlot(slot), slot, () => navigate('novel', slot));
  }

  const inter = slots.interactive;
  const routeNames = {
    interactive: '面談',
    investigation: '自宅調査',
    ledger: '帳簿整理',
    proposal: '支援計画の提案',
    epilogue: 'エピローグ'
  };
  const interDesc = inter
    ? `第1話 体験モード：${routeNames[inter.currentRoute] || '進行中'} ／ 収集情報 ${inter.collectedInformation.length}件（${formatTime(inter.updatedAt)}）`
    : '体験モードの進行記録なし';

  addSlotRow('第1話 体験モードの記録', interDesc, inter, () => {
    if (inter.currentRoute === 'ledger') {
      navigate('ledger', { episodeId: 'ep01', mode: 'interactive' });
    } else if (inter.currentRoute === 'epilogue' && inter.epilogueId) {
      navigate('epilogue', { epilogueId: inter.epilogueId });
    } else if (inter.currentRoute === 'investigation' || inter.currentRoute === 'proposal') {
      navigate(inter.currentRoute);
    } else {
      navigate('interactive');
    }
  });

  openModal({
    title: '続きから読む（セーブデータ選択）',
    contentNode: box,
    actions: [{ label: '閉じる', onClick: () => {} }],
    onClose
  });
}

export function openFirstChapter(engine, stateManager, navigate) {
  const start = () => navigate('novel', { episodeId: 'ep01', sceneId: 'ep01-s01' });
  const saved = stateManager.getAutosave();
  if (!saved || (saved.sceneId === 'ep01-s01' && saved.eventIndex === 0)) return start();
  const ep = engine.getEpisode(saved.episodeId);
  const scene = engine.getScene(saved.sceneId);
  openModal({
    title: '読書位置を選んでください',
    message: `最初から読むと、第${ep.number}話 ${scene.roman} のオートセーブが上書きされます。手動セーブは残ります。`,
    actions: [
      { label: '続きから読む', variant: 'primary', onClick: () => navigate('novel', saved) },
      { label: '第1話の最初から読む', onClick: start },
      { label: 'キャンセル' }
    ]
  });
}

export function storyRows(slots, previous = []) {
  const positions = new Map();
  function register(slot, label) {
    if (!slot) return;
    const key = JSON.stringify([slot.sceneId, slot.eventId || slot.eventIndex]);
    if (!positions.has(key)) positions.set(key, { slot, labels: [] });
    positions.get(key).labels.push(label);
  }
  register(slots.latest, '最新');
  register(slots.autosave, 'オートセーブ');
  register(slots.manualSave, '手動セーブ');
  for (const [i, slot] of previous.entries()) {
    register(slot, '手動セーブ・' + (i + 1) + '件前');
  }
  return [...positions.values()];
}
