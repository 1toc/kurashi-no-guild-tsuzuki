import { paintPortrait } from '../components/scene-canvas.js';
import { openModal } from '../components/modal.js';
import { openLoadModal } from '../components/load-modal.js';

const TIME_LABELS = {
  morning: '朝（柔らかな光）',
  afternoon: '午後（穏やかな日差し）',
  dusk: '夕暮れ（運河の灯り）'
};

/**
 * SCREEN 02: ギルド拠点画面（Coffee Talk風 固定視点室内）
 * 室内の道具そのもの（帳簿・棚・扉・受付嬢・窓／地図・時計）を操作対象とする。
 */
export async function renderGuildHubScreen(container, { engine, stateManager, assetManager, audioManager, navigate }) {
  const readEpisodes = stateManager.getReadEpisodes();
  const unlockedSecrets = stateManager.getUnlockedSecrets();
  const episodes = engine.getEpisodes();
  const items = engine.getItems();
  const receptionistName = engine.getCharacterDisplayName('receptionist', readEpisodes, unlockedSecrets);
  const nextUnreadEp = episodes.find((ep) => !readEpisodes.includes(ep.id)) || episodes[0];
  const latestSave = stateManager.getLatestStorySave();

  let currentTime = stateManager.getHubTimeOfDay();

  const viewport = document.createElement('section');
  viewport.className = 'hub-viewport';
  viewport.setAttribute('aria-labelledby', 'hub-title');

  const frame = document.createElement('div');
  frame.className = 'hub-frame';

  const stage = document.createElement('div');
  stage.className = 'hub-stage';
  stage.setAttribute('data-time', currentTime);

  // 上部控えめオーバーレイ
  const topOverlay = document.createElement('div');
  topOverlay.className = 'hub-top-overlay';

  const titleWrap = document.createElement('div');
  titleWrap.style.display = 'flex';
  titleWrap.style.alignItems = 'baseline';
  titleWrap.style.gap = '0.55rem';
  titleWrap.style.flexWrap = 'wrap';

  const h1 = document.createElement('h1');
  h1.id = 'hub-title';
  h1.style.fontFamily = 'var(--font-serif)';
  h1.style.fontSize = '1.05rem';
  h1.style.margin = '0';
  h1.textContent = '暮らしのギルド「つづき」';
  titleWrap.appendChild(h1);

  const timeBadge = document.createElement('span');
  timeBadge.className = 'novel-place-label';
  timeBadge.textContent = TIME_LABELS[currentTime];
  titleWrap.appendChild(timeBadge);

  const topBtns = document.createElement('div');
  topBtns.style.display = 'flex';
  topBtns.style.gap = '0.35rem';

  const btnSettings = document.createElement('button');
  btnSettings.type = 'button';
  btnSettings.className = 'hud-btn';
  btnSettings.textContent = '設定';
  btnSettings.addEventListener('click', () => {
    stateManager.setReturnTarget({ route: 'hub' });
    navigate('settings');
  });

  const btnTitle = document.createElement('button');
  btnTitle.type = 'button';
  btnTitle.className = 'hud-btn';
  btnTitle.textContent = 'タイトルへ';
  btnTitle.addEventListener('click', () => navigate('title'));

  topBtns.append(btnSettings, btnTitle);
  topOverlay.append(titleWrap, topBtns);
  stage.appendChild(topOverlay);

  // 背景
  const bgPath = await assetManager.resolveImagePath('bg_guild_interior');
  if (bgPath) {
    const img = document.createElement('img');
    img.src = bgPath;
    img.alt = '暮らしのギルド「つづき」の室内';
    img.className = 'hub-bg-img';
    stage.appendChild(img);
  } else {
    stage.appendChild(assetManager.createFallbackBackgroundSvg('guild'));
  }

  // 環境アニメーション
  const ambient = document.createElement('div');
  ambient.className = 'ambient-layer';
  const steam = document.createElement('div');
  steam.className = 'ambient-steam';
  const lamp = document.createElement('div');
  lamp.className = 'ambient-lamp';
  const canal = document.createElement('div');
  canal.className = 'ambient-canal';
  ambient.append(steam, lamp, canal);
  stage.appendChild(ambient);

  // 受付嬢立ち絵
  const recepWrap = document.createElement('div');
  recepWrap.className = 'hub-receptionist-wrap';
  const greet = expression => paintPortrait(recepWrap, engine.getCharacter('receptionist'), assetManager, receptionistName, expression);
  greet('normal');
  stage.appendChild(recepWrap);

  let dialogueLineEl = null;
  function setDialogue(text) {
    if (dialogueLineEl) dialogueLineEl.textContent = text;
  }

  function handleTalkReceptionist() {
    greet('smile');
    audioManager.playSe('se_tea');
    const lines = [
      '「温かいお茶が入りましたよ。無理のないところから、お話を聞きましょうか」',
      '「ここには奇跡の魔法はありません。でも、誰かと一緒に考える時間はありますから」',
      '「第1話の『体験モード』では、バルドさんのお宅を訪ねて、帳簿を一緒に使えますよ」'
    ];
    setDialogue(
      readEpisodes.length === 0
        ? '「お待ちしていました。最初の依頼人をお迎えしましょうか。温かいお茶も用意してありますよ」'
        : lines[readEpisodes.length % lines.length]
    );
  }

  function handleCycleClock() {
    greet('normal');
    audioManager.playSe('se_page');
    currentTime = stateManager.cycleHubTimeOfDay();
    stage.setAttribute('data-time', currentTime);
    timeBadge.textContent = TIME_LABELS[currentTime];
    const msg =
      currentTime === 'morning'
        ? '「朝の光が差し込んでいますね。今日も一日が始まります」'
        : currentTime === 'afternoon'
          ? '「午後の運河は静かですね。お茶でも淹れ直しましょうか」'
          : '「夕暮れになりました。窓の外に魔導灯が灯り始めています」';
    setDialogue(msg);
  }

  function openDoorAction() {
    audioManager.playSe('se_door');
    if (stateManager.hasSavedGame()) {
      openLoadModal({ engine, stateManager, audioManager, navigate });
      return;
    }
    const firstScene = engine.getEpisodeScenes(nextUnreadEp.id)[0];
    if (firstScene) {
      navigate('novel', { episodeId: nextUnreadEp.id, sceneId: firstScene.id, eventIndex: 0 });
    }
  }

  function showItemModal(item) {
    const ep = engine.getEpisode(item.episodeId);
    const body = document.createElement('div');
    body.style.display = 'grid';
    body.style.gap = '0.55rem';

    const meta = document.createElement('p');
    meta.style.margin = '0';
    meta.textContent = `関連する物語：第${ep.number}話「${ep.title}」（${item.ledgerProfile.clientName}）`;
    body.appendChild(meta);

    const quote = document.createElement('blockquote');
    quote.style.margin = '0.2rem 0';
    quote.style.padding = '0.5rem 0.8rem';
    quote.style.borderLeft = '3px solid var(--border-gold)';
    quote.style.backgroundColor = 'var(--bg-surface-alt)';
    quote.style.fontFamily = 'var(--font-serif)';
    quote.textContent = item.quote;
    body.appendChild(quote);

    const plan = document.createElement('p');
    plan.style.margin = '0';
    const plans = item.ledgerProfile.nextPlans || [];
    plan.textContent = plans.length > 0 ? `次の予定：${plans.join(' ／ ')}` : '次の予定：（空欄）';
    body.appendChild(plan);
    if (item.episodeId === 'ep01') {
      const letter = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = 'バルドからの便りを読む（おまけ）';
      const note = document.createElement('p');
      note.textContent = 'この前、孫に釣りの仕掛けを教えてやった。あいつ、俺より先に釣り上げやがった。……次は負けん。';
      letter.append(title, note);
      letter.ontoggle = () => { if (letter.open) audioManager.playSe('se_page'); };
      body.appendChild(letter);
    }

    openModal({
      title: item.name,
      contentNode: body,
      actions: [
        { label: '閉じる', onClick: () => {} },
        {
          label: 'この話を読み返す',
          variant: 'primary',
          onClick: () => {
            const firstScene = engine.getEpisodeScenes(ep.id)[0];
            if (firstScene) {
              navigate('novel', { episodeId: ep.id, sceneId: firstScene.id, eventIndex: 0 });
            }
          }
        }
      ]
    });
  }

  // 室内の道具そのものを操作するホットスポット
  const hotspots = [
    { label: receptionistName, x: 18, y: 38, onClick: handleTalkReceptionist },
    { label: '帳簿（机の上）', x: 42, y: 74, onClick: () => { stateManager.setReturnTarget({ route: 'hub' }); navigate('ledger'); } },
    { label: '棚（物語の品）', x: 52, y: 31, onClick: () => { stateManager.setReturnTarget({ route: 'hub' }); navigate('shelf'); } },
    { label: '本棚（物語一覧）', x: 14, y: 26, onClick: () => { stateManager.setReturnTarget({ route: 'hub' }); navigate('episodes'); } },
    { label: '窓の外（地図）', x: 84, y: 34, onClick: () => { stateManager.setReturnTarget({ route: 'hub' }); navigate('map'); } },
    { label: '時計（時間帯）', x: 64, y: 24, onClick: handleCycleClock },
    { label: '扉（物語へ）', x: 91, y: 66, onClick: openDoorAction }
  ];

  for (const hs of hotspots) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hub-hotspot';
    btn.style.left = `${hs.x}%`;
    btn.style.top = `${hs.y}%`;
    btn.textContent = hs.label;
    btn.addEventListener('click', hs.onClick);
    stage.appendChild(btn);
  }

  // 読了済み話数に応じて室内へ増える品々
  for (const item of items) {
    if (!readEpisodes.includes(item.episodeId)) continue;
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'hub-item-pin';
    pin.style.left = `${item.hotspotPos.x}%`;
    pin.style.top = `${item.hotspotPos.y}%`;
    pin.title = `${item.name}（第${engine.getEpisode(item.episodeId)?.number}話）`;
    pin.setAttribute('aria-label', `${item.name}を見る`);

    const iconPath = await assetManager.resolveImagePath(item.assetId);
    if (iconPath) {
      const img = document.createElement('img');
      img.src = iconPath;
      img.alt = '';
      pin.appendChild(img);
    } else {
      pin.appendChild(assetManager.createFallbackItemSvg(item.iconSvgKey));
    }
    pin.addEventListener('click', () => showItemModal(item));
    stage.appendChild(pin);
  }

  frame.appendChild(stage);

  // 下部：会話表示とタッチ／キーボード共通の操作アクセス
  const bottomBar = document.createElement('div');
  bottomBar.className = 'hub-bottom-bar';

  const dlgBox = document.createElement('div');
  dlgBox.className = 'hub-dialogue-box';

  const spk = document.createElement('span');
  spk.className = 'hub-speaker';
  spk.textContent = receptionistName;
  dlgBox.appendChild(spk);

  dialogueLineEl = document.createElement('p');
  dialogueLineEl.className = 'hub-line';
  dialogueLineEl.textContent =
    readEpisodes.length === 0
      ? '「いらっしゃいませ。暮らしのギルド『つづき』へようこそ。温かいお茶を淹れてあります。最初の依頼をお迎えしましょうか」'
      : `「おかえりなさい。次は第${nextUnreadEp.number}話『${nextUnreadEp.title}』を開きますか？　第1話の体験モードも試せますよ」`;
  dlgBox.appendChild(dialogueLineEl);
  bottomBar.appendChild(dlgBox);

  const cmdPanel = document.createElement('div');
  cmdPanel.className = 'hub-commands';

  const doorBtn = document.createElement('button');
  doorBtn.type = 'button';
  doorBtn.className = 'btn btn-primary btn-sm hub-cmd-wide';
  if (latestSave) {
    const savedEp = engine.getEpisode(latestSave.episodeId);
    doorBtn.textContent = `扉を開ける・物語の続きへ（第${savedEp?.number || 1}話）`;
  } else {
    doorBtn.textContent = `扉を開ける・第${nextUnreadEp.number}話「${nextUnreadEp.title}」`;
  }
  doorBtn.addEventListener('click', openDoorAction);
  cmdPanel.appendChild(doorBtn);

  const intBtn = document.createElement('button');
  intBtn.type = 'button';
  intBtn.className = 'btn btn-canal btn-sm hub-cmd-wide';
  intBtn.textContent = '第1話 体験モード（調査・帳簿・計画提案）';
  intBtn.addEventListener('click', () => {
    const inter = stateManager.getInteractive();
    if (stateManager.hasInteractiveProgress() && inter.currentRoute === 'ledger') {
      navigate('ledger', { episodeId: 'ep01', mode: 'interactive' });
    } else if (stateManager.hasInteractiveProgress() && (inter.currentRoute === 'investigation' || inter.currentRoute === 'proposal')) {
      navigate(inter.currentRoute);
    } else if (stateManager.hasInteractiveProgress() && inter.currentRoute === 'epilogue' && inter.epilogueAuthorization?.epilogueId) {
      navigate('epilogue', { epilogueId: inter.epilogueAuthorization.epilogueId });
    } else {
      navigate('interactive');
    }
  });
  cmdPanel.appendChild(intBtn);

  const actions = [
    { label: '帳簿', onClick: () => { stateManager.setReturnTarget({ route: 'hub' }); navigate('ledger'); } },
    { label: '物語一覧', onClick: () => { stateManager.setReturnTarget({ route: 'hub' }); navigate('episodes'); } },
    { label: '棚', onClick: () => { stateManager.setReturnTarget({ route: 'hub' }); navigate('shelf'); } },
    { label: '地図', onClick: () => { stateManager.setReturnTarget({ route: 'hub' }); navigate('map'); } },
    { label: '時計', onClick: handleCycleClock },
    { label: `${receptionistName}と話す`, onClick: handleTalkReceptionist }
  ];
  for (const act of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-sm';
    b.textContent = act.label;
    b.addEventListener('click', act.onClick);
    cmdPanel.appendChild(b);
  }
  bottomBar.appendChild(cmdPanel);
  frame.appendChild(bottomBar);

  // 贈られた品（読了話＋ep12は木船開示後のみ）
  const unlockedItems = items.filter(
    (it) => readEpisodes.includes(it.episodeId) && (it.episodeId !== 'ep12' || unlockedSecrets.includes('secret_wooden_boat'))
  );
  if (unlockedItems.length > 0) {
    const unlockedBar = document.createElement('div');
    unlockedBar.className = 'hub-unlocked-bar';
    const lbl = document.createElement('span');
    lbl.style.fontSize = '0.82rem';
    lbl.textContent = 'ギルドの品：';
    unlockedBar.appendChild(lbl);

    for (const item of unlockedItems) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'item-chip';
      const iconWrap = document.createElement('span');
      iconWrap.className = 'item-chip-icon';
      const iconPath = await assetManager.resolveImagePath(item.assetId);
      if (iconPath) {
        const img = document.createElement('img');
        img.src = iconPath;
        img.alt = '';
        iconWrap.appendChild(img);
      } else {
        iconWrap.appendChild(assetManager.createFallbackItemSvg(item.iconSvgKey));
      }
      chip.append(iconWrap, document.createTextNode(item.name + (item.episodeId === 'ep01' ? '・手紙' : '')));
      chip.addEventListener('click', () => showItemModal(item));
      unlockedBar.appendChild(chip);
    }
    frame.appendChild(unlockedBar);
  }

  viewport.appendChild(frame);
  container.appendChild(viewport);
}
