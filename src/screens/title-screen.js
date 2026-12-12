import { openFirstChapter } from '../components/load-modal.js';
import { openLoadModal } from '../components/load-modal.js';

/**
 * SCREEN 01: タイトル画面（フルスクリーン・夕暮れの暮らしのギルド）
 * 「続きから」から、最新・オートセーブ・手動セーブ・体験モードを選択してロード可能。
 */
export async function renderTitleScreen(container, { engine, stateManager, assetManager, audioManager, navigate }) {
  const { series } = engine;
  const hasAnySave = stateManager.hasSavedGame();
  const latestStorySave = stateManager.getLatestStorySave();
  const savedEp = latestStorySave ? engine.getEpisode(latestStorySave.episodeId) : null;
  const savedSc = latestStorySave ? engine.getScene(latestStorySave.sceneId) : null;
  const hasInteractiveSave = stateManager.hasInteractiveProgress();

  const wrapper = document.createElement('section');
  wrapper.className = 'title-screen';
  wrapper.setAttribute('aria-labelledby', 'title-main-heading');

  const backdrop = document.createElement('div');
  backdrop.className = 'title-backdrop';
  const bgPath = await assetManager.resolveImagePath('bg_guild_exterior');
  if (bgPath) {
    const img = document.createElement('img');
    img.src = bgPath;
    img.alt = '';
    backdrop.appendChild(img);
  } else {
    backdrop.appendChild(assetManager.createFallbackBackgroundSvg('guild'));
  }
  const ambient = document.createElement('div');
  ambient.className = 'ambient-layer';
  const steam = document.createElement('div');
  steam.className = 'ambient-steam';
  const lamp = document.createElement('div');
  lamp.className = 'ambient-lamp';
  const canal = document.createElement('div');
  canal.className = 'ambient-canal';
  ambient.append(steam, lamp, canal);
  backdrop.appendChild(ambient);
  wrapper.appendChild(backdrop);

  const comp = document.createElement('div');
  comp.className = 'title-composition';

  const genre = document.createElement('span');
  genre.className = 'title-genre';
  genre.textContent = '生活再構築アドベンチャー　／　全十二話';
  comp.appendChild(genre);

  const catchcopy = document.createElement('p');
  catchcopy.className = 'title-catchcopy';
  const lines = [
    '折れた剣は、鍛冶師が直す。壊れた魔導具は、魔導技師が直す。傷ついた身体は、治癒術師が癒やす。',
    'では、失われた暮らしは、誰が取り戻すのだろう。'
  ];
  lines.forEach((line, idx) => {
    if (idx > 0) catchcopy.appendChild(document.createElement('br'));
    catchcopy.appendChild(document.createTextNode(line));
  });
  

  const h1 = document.createElement('h1');
  h1.id = 'title-main-heading';
  h1.className = 'title-heading';
  const [first, last] = series.title.split('、');
  h1.append(first + '、', document.createElement('br'), last);
  comp.appendChild(h1);

  const sub = document.createElement('p');
  sub.className = 'title-sub';
  sub.textContent = series.subtitle;
  comp.append(sub, catchcopy);

  const menu = document.createElement('nav');
  menu.className = 'title-menu';
  menu.setAttribute('aria-label', 'タイトルメニュー');

  const btnStart = document.createElement('button');
  btnStart.type = 'button';
  btnStart.className = 'title-menu-btn';
  const lblStart = document.createElement('span');
  lblStart.textContent = 'ギルドに入る';
  const subStart = document.createElement('span');
  subStart.className = 'title-menu-sub';
  subStart.textContent = '物語を読む';
  btnStart.append(lblStart, subStart);
  btnStart.addEventListener('click', () => {
    audioManager.playSe('se_door');
    navigate('hub');
  });
  const read = document.createElement('button');
  read.type = 'button';
  read.className = 'title-menu-btn';
  const readLabel = document.createElement('span');
  readLabel.textContent = '第1話を読む';
  const readSub = document.createElement('span');
  readSub.className = 'title-menu-sub';
  readSub.textContent = 'もう一度、海へ。';
  read.append(readLabel, readSub);
  read.onclick = () => {
    audioManager.playSe('se_page');
    openFirstChapter(engine, stateManager, navigate);
  };
  menu.appendChild(read);

  const btnInteractive = document.createElement('button');
  btnInteractive.type = 'button';
  btnInteractive.className = 'title-menu-btn is-accent';
  const lblInt = document.createElement('span');
  lblInt.textContent = '第1話 体験モード';
  const subInt = document.createElement('span');
  subInt.className = 'title-menu-sub';
  subInt.textContent = hasInteractiveSave ? '相談の続きから' : 'バルドさんの相談を受ける';
  btnInteractive.append(lblInt, subInt);
  btnInteractive.addEventListener('click', () => {
    audioManager.playSe('se_page');
    const inter = stateManager.getInteractive();
    if (hasInteractiveSave && inter.currentRoute === 'ledger') {
      navigate('ledger', { episodeId: 'ep01', mode: 'interactive' });
    } else if (hasInteractiveSave && inter.currentRoute === 'epilogue' && inter.epilogueId) {
      navigate('epilogue', { epilogueId: inter.epilogueId });
    } else if (hasInteractiveSave && (inter.currentRoute === 'investigation' || inter.currentRoute === 'proposal')) {
      navigate(inter.currentRoute);
    } else {
      navigate('interactive');
    }
  });
  menu.appendChild(btnInteractive);

  const btnContinue = document.createElement('button');
  btnContinue.type = 'button';
  btnContinue.className = 'title-menu-btn';
  const lblCont = document.createElement('span');
  lblCont.textContent = '続きから';
  const subCont = document.createElement('span');
  subCont.className = 'title-menu-sub';
  if (hasAnySave) {
    subCont.textContent = savedEp && savedSc ? `第${savedEp.number}話 ${savedSc.roman}` : '体験モード記録あり';
    btnContinue.addEventListener('click', () => {
      openLoadModal({ engine, stateManager, audioManager, navigate });
    });
  } else {
    btnContinue.disabled = true;
    subCont.textContent = '記録なし';
  }
  btnContinue.append(lblCont, subCont);
  menu.append(btnContinue, btnStart);

  const otherItems = [
    { label: '物語一覧', sub: '全12話の目次', route: 'episodes' },
    { label: 'ギルドの帳簿', sub: '相談記録と整理', route: 'ledger' },
    { label: '設定', sub: '文字・操作・音量', route: 'settings' },
    { label: 'クレジット', sub: '原作・制作情報', route: 'credits' }
  ];

  for (const item of otherItems) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'title-menu-btn';
    const l = document.createElement('span');
    l.textContent = item.label;
    const s = document.createElement('span');
    s.className = 'title-menu-sub';
    s.textContent = item.sub;
    b.append(l, s);
    b.addEventListener('click', () => {
      audioManager.playSe('se_page');
      stateManager.setReturnTarget({ route: 'title' });
      navigate(item.route);
    });
    menu.appendChild(b);
  }

  comp.appendChild(menu);

  const credits = document.createElement('p');
  credits.className = 'title-credits-inline';
  credits.textContent = `v1.9　／　原作：${series.credits.original} ／ 監修：${series.credits.supervision} ／ 構成・執筆協力：${series.credits.writing_assistance}`;
  comp.appendChild(credits);

  wrapper.appendChild(comp);
  container.appendChild(wrapper);
}
