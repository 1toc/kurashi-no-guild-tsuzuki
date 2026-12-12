import { paintPortrait } from '../components/scene-canvas.js';
import { openModal } from '../components/modal.js';
import { showToast } from '../components/transition.js';

/**
 * 設定画面（セクション14・26 アクセシビリティ＋スキップ設定＋セーブデータ管理）
 */
export function renderSettingsScreen(container, { stateManager, navigate, engine, assetManager }) {
  const settings = stateManager.getSettings();
  const returnTarget = stateManager.getReturnTarget();

  const frame = document.createElement('section');
  frame.className = 'screen-frame';
  frame.setAttribute('aria-labelledby', 'settings-heading');

  const topBar = document.createElement('div');
  topBar.className = 'utility-top-bar';
  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'btn btn-sm';
  backBtn.textContent = returnTarget ? '← 前の画面へ戻る' : '← ギルド拠点へ';
  backBtn.addEventListener('click', () => {
    if (returnTarget) {
      navigate(returnTarget.route, returnTarget.params || {});
    } else {
      navigate('hub');
    }
  });
  topBar.appendChild(backBtn);
  frame.appendChild(topBar);

  const panel = document.createElement('div');
  panel.className = 'parchment-panel';

  const h1 = document.createElement('h1');
  h1.id = 'settings-heading';
  h1.className = 'page-title';
  h1.textContent = '設定';
  panel.appendChild(h1);

  const lead = document.createElement('p');
  lead.className = 'page-lead';
  lead.textContent = '読みやすさ・操作環境・音量を設定できます。設定はお使いの端末内に保存されます。';
  panel.appendChild(lead);

  function addOptionGroup(label, options, current, onChange) {
    const sec = document.createElement('div');
    sec.className = 'settings-section';
    const lbl = document.createElement('span');
    lbl.className = 'settings-label';
    lbl.textContent = label;
    sec.appendChild(lbl);

    const row = document.createElement('div');
    row.className = 'option-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);

    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn';
      btn.textContent = opt.label;
      btn.setAttribute('aria-pressed', current === opt.value ? 'true' : 'false');
      btn.addEventListener('click', () => {
        onChange(opt.value);
        navigate('settings');
      });
      row.appendChild(btn);
    }
    sec.appendChild(row);
    panel.appendChild(sec);
  }

  function addVolumeSlider(label, id, current, onChange) {
    const sec = document.createElement('div');
    sec.className = 'settings-section';
    const lbl = document.createElement('label');
    lbl.className = 'settings-label';
    lbl.setAttribute('for', id);
    lbl.textContent = `${label}（${current}%）`;
    sec.appendChild(lbl);

    const row = document.createElement('div');
    row.className = 'range-row';
    const input = document.createElement('input');
    input.type = 'range';
    input.id = id;
    input.min = '0';
    input.max = '100';
    input.step = '5';
    input.value = String(current);
    input.addEventListener('input', () => {
      const val = Number(input.value);
      lbl.textContent = `${label}（${val}%）`;
      onChange(val);
    });
    row.appendChild(input);
    sec.appendChild(row);
    panel.appendChild(sec);
  }

  addOptionGroup(
    '文字サイズ',
    [
      { label: '小', value: 'small' },
      { label: '中（標準）', value: 'medium' },
      { label: '大', value: 'large' },
      { label: '特大', value: 'xlarge' }
    ],
    settings.fontSize,
    (v) => stateManager.updateSettings({ fontSize: v })
  );

  addOptionGroup(
    '行間',
    [
      { label: 'やや狭い', value: 'compact' },
      { label: '標準', value: 'normal' },
      { label: 'ゆったり', value: 'relaxed' }
    ],
    settings.lineHeight,
    (v) => stateManager.updateSettings({ lineHeight: v })
  );

  addOptionGroup(
    '文字表示速度',
    [
      { label: 'ゆっくり', value: 'slow' },
      { label: '標準', value: 'normal' },
      { label: 'はやい', value: 'fast' }
    ],
    settings.textSpeed,
    (v) => stateManager.updateSettings({ textSpeed: v })
  );

  addOptionGroup(
    '一括文字表示',
    [
      { label: 'オフ（一文字ずつ表示）', value: false },
      { label: 'オン（全文をすぐ表示）', value: true }
    ],
    settings.instantText,
    (v) => stateManager.updateSettings({ instantText: v })
  );

  addOptionGroup(
    '表情ラベル表示（人物名横）',
    [
      { label: '非表示（標準）', value: false },
      { label: '表示する', value: true }
    ],
    Boolean(settings.showExpressionLabel),
    (v) => stateManager.updateSettings({ showExpressionLabel: v })
  );

  addOptionGroup(
    'スキップ対象',
    [
      { label: '既読文章のみ（推奨）', value: false },
      { label: '全文章スキップを許可', value: true }
    ],
    settings.allowSkipUnread,
    (v) => stateManager.updateSettings({ allowSkipUnread: v })
  );

  addOptionGroup(
    '配色テーマ',
    [
      { label: 'パーチメント（ライト）', value: 'light' },
      { label: '夜の帳簿（ダーク）', value: 'dark' },
      { label: '高コントラスト', value: 'high-contrast' }
    ],
    settings.theme,
    (v) => stateManager.updateSettings({ theme: v })
  );

  addOptionGroup(
    'アニメーション',
    [
      { label: 'あり', value: true },
      { label: 'なし（動きを抑える）', value: false }
    ],
    settings.animations,
    (v) => stateManager.updateSettings({ animations: v })
  );

  const preview = document.createElement('details');
  preview.className = 'settings-section portrait-preview';
  const summary = document.createElement('summary');
  summary.textContent = '立ち絵と表情を試す';
  const scene = document.createElement('div');
  scene.className = 'portrait-preview-stage';
  function dropdown(label, entries) {
    const select = document.createElement('select');
    select.setAttribute('aria-label', label);
    for (const [id, text] of entries) select.add(new Option(text, id));
    return select;
  }
  const people = engine.characters.filter(c => c.blinkAsset || c.id === 'fishing_friend');
  const actor = dropdown('登場人物', people.map(c => [c.id, c.displayName]));
  const mood = dropdown('表情', Object.entries({
    normal:'通常', smile:'笑顔', serious:'真剣', sad:'悲しみ',
    anxious:'不安', surprised:'驚き', confused:'困惑', angry:'怒り'
  }));
  function updatePreview() {
    if (!preview.open) return;
    if (scene.dataset.actor !== actor.value) scene.replaceChildren();
    scene.dataset.actor = actor.value;
    const person = engine.getCharacter(actor.value);
    for (const option of mood.options) option.disabled = !person.expressionAssets[option.value];
    if (!person.expressionAssets[mood.value]) mood.value = 'normal';
    paintPortrait(scene, person, assetManager, person.displayName, mood.value);
  }
  preview.ontoggle = () => preview.open ? updatePreview() : scene.replaceChildren();
  actor.onchange = mood.onchange = updatePreview;
  preview.append(summary, scene, actor, mood);
  panel.appendChild(preview);

  addOptionGroup(
    'ノベル表示形式',
    [
      { label: '会話ウィンドウ表示（ADV）', value: 'adv' },
      { label: 'サウンドノベル表示（NVL）', value: 'sound_novel' }
    ],
    settings.readingDisplayMode,
    (v) => stateManager.updateSettings({ readingDisplayMode: v })
  );

  addVolumeSlider('BGM音量', 'bgm-vol', settings.bgmVolume, (v) =>
    stateManager.updateSettings({ bgmVolume: v })
  );
  addVolumeSlider('効果音音量', 'se-vol', settings.seVolume, (v) =>
    stateManager.updateSettings({ seVolume: v })
  );

  // セーブデータ削除
  const resetSec = document.createElement('div');
  resetSec.className = 'settings-section';
  const resetLbl = document.createElement('span');
  resetLbl.className = 'settings-label';
  resetLbl.textContent = 'セーブデータの管理';
  resetSec.appendChild(resetLbl);

  const backup = document.createElement('div');
  backup.className = 'backup-row';
  const download = document.createElement('button');
  download.className = 'btn btn-canal btn-sm';
  download.textContent = '記録を書き出す';
  download.onclick = () => {
    const data = stateManager.saveManager.normalize(stateManager.saveData);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.download = 'tsuzuki-' + Date.now() + '.json';
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.json';
  file.hidden = true;
  const restore = document.createElement('button');
  restore.className = 'btn btn-sm';
  restore.textContent = '記録を読み込む';
  restore.onclick = () => file.click();
  file.onchange = async () => {
    const input = file.files[0];
    if (!input) return;
    file.value = '';
    try {
      if (input.size > 12000000) throw Error();
      const raw = JSON.parse(await input.text());
      const manager = stateManager.saveManager;
      if (raw.version !== stateManager.saveData.version || !raw.story || !raw.interactive || !raw.settings) throw Error();
      const checked = manager.validateAndNormalize(raw);
      if (checked.hadInvalidFields) throw Error();
      if (!backup.isConnected) return;
      openModal({
        title: 'この記録に入れ替えますか？',
        message: '現在の読書位置、相談記録、メモ、設定が上書きされます。残す場合は先に書き出してください。',
        actions: [{ label: '戻る' }, { label: '入れ替える', variant: 'danger', onClick() {
          if (manager.save(checked.data).ok) location.replace(location.pathname + '?restored=' + Date.now() + '#title');
        } }]
      });
    } catch { showToast('読み込めません。書き出したセーブデータをご確認ください。'); }
  };
  backup.append(download, restore, file);
  resetSec.appendChild(backup);
  const resetHelp = document.createElement('p');
  resetHelp.style.fontSize = '0.88rem';
  resetHelp.style.color = 'var(--text-secondary)';
  resetHelp.style.margin = '0 0 0.75rem';
  resetHelp.textContent =
    '手動セーブは直近3件を保存します。書き出した記録には自由記述メモも含みます。';
  resetSec.appendChild(resetHelp);

  const btnRow = document.createElement('div');
  btnRow.style.display = 'flex';
  btnRow.style.gap = '0.55rem';
  btnRow.style.flexWrap = 'wrap';

  const delProgressBtn = document.createElement('button');
  delProgressBtn.type = 'button';
  delProgressBtn.className = 'btn btn-danger btn-sm';
  delProgressBtn.textContent = 'セーブデータを削除する';
  delProgressBtn.addEventListener('click', () => {
    openModal({
      title: 'セーブデータを削除しますか？',
      message:
        '物語モードおよび体験モードの進行状況、読了済みエピソード、解放されたギルドの品々の記録をすべて削除します。この操作は元に戻せません。',
      actions: [
        { label: 'キャンセル', onClick: () => {} },
        {
          label: '削除する',
          variant: 'danger',
          onClick: () => {
            const res = stateManager.resetProgressKeepSettings();
            showToast(res.ok ? 'セーブデータを削除しました' : `削除に失敗しました: ${res.error || ''}`);
            navigate('settings');
          }
        }
      ]
    });
  });

  const delAllBtn = document.createElement('button');
  delAllBtn.type = 'button';
  delAllBtn.className = 'btn btn-sm';
  delAllBtn.textContent = '設定も含めて初期化する';
  delAllBtn.addEventListener('click', () => {
    openModal({
      title: 'すべての記録と設定を初期化しますか？',
      message: '進行状況と表示設定のすべてを初期状態に戻します。',
      actions: [
        { label: 'キャンセル', onClick: () => {} },
        {
          label: '初期化する',
          variant: 'danger',
          onClick: () => {
            const res = stateManager.resetAllSaveData();
            showToast(res.ok ? 'すべてのデータを初期化しました' : `初期化に失敗しました: ${res.error || ''}`);
            navigate('settings');
          }
        }
      ]
    });
  });

  btnRow.append(delProgressBtn, delAllBtn);
  resetSec.appendChild(btnRow);
  panel.appendChild(resetSec);

  frame.appendChild(panel);
  container.appendChild(frame);
}
