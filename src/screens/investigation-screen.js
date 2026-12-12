import { paintPortrait } from '../components/scene-canvas.js';
import { discoveries } from '../core/discoveries.js';
import { confirmRestart } from '../components/restart.js';
import { renderProposalScreen } from './proposal-screen.js';
import { showToast } from '../components/transition.js';

const SOURCE_TYPE_LABELS = {
  observation: '観察事実',
  clientReport: '本人申告',
  familyReport: '家族聞き取り',
  professionalAssessment: '専門家評価',
  inference: '推測',
  resourceCandidate: '資源候補'
};

const EVIDENCE_STATUS_LABELS = {
  recorded: '記録済み',
  unverified: '未確認',
  corroborated: '確認済み',
  disputed: '要再確認',
  outdated: '要更新'
};

/**
 * 第1話 体験モード：
 * - subRoute === 'interactive': ギルドでの初回面談（質問選択）
 * - subRoute === 'investigation': バルドの自宅・資源調査（P0-03 観察・申告・評価・資源の分離）
 * - subRoute === 'proposal': 支援計画の提案と拒否・修正
 */
export async function renderInvestigationScreen(
  container,
  { interactiveData, engine, stateManager, assetManager, audioManager, subRoute = 'interactive', navigate }
) {
  if (!interactiveData) {
    const p = document.createElement('p');
    p.textContent = '体験モードデータを読み込めませんでした。';
    container.appendChild(p);
    return;
  }

  for (const initId of interactiveData.initialInformationIds || []) {
    stateManager.collectInformation(initId, { confirmedByClient: true, evidenceStatus: 'recorded' });
  }

  if (subRoute === 'proposal') {
    await renderProposalScreen(container, {
      interactiveData,
      engine,
      stateManager,
      assetManager,
      audioManager,
      navigate
    });
    return;
  }

  if (subRoute === 'interactive') {
    await renderInterviewStage(container, {
      interactiveData,
      engine,
      stateManager,
      assetManager,
      audioManager,
      navigate
    });
    return;
  }

  await renderHomeInvestigationStage(container, {
    engine,
    interactiveData,
    stateManager,
    assetManager,
    audioManager,
    navigate
  });
}

async function renderInterviewStage(
  container,
  { interactiveData, engine, stateManager, assetManager, audioManager, navigate }
) {
  stateManager.saveInteractivePosition('ep01-int-01', 'ep01-int-01-e001', 'interactive', null);
  const itState = stateManager.getInteractive();
  const readEpisodes = stateManager.getReadEpisodes();
  const recepName = engine.getCharacterDisplayName('receptionist', readEpisodes);
  const infoMap = interactiveData.informationCards;

  const viewport = document.createElement('section');
  viewport.className = 'inv-viewport';
  viewport.setAttribute('aria-labelledby', 'int-heading');

  const frame = document.createElement('div');
  frame.className = 'inv-frame';

  const topBar = document.createElement('div');
  topBar.className = 'novel-top-bar';
  topBar.style.borderRadius = '6px';
  const meta = document.createElement('div');
  meta.className = 'novel-location-meta';
  const b1 = document.createElement('span');
  b1.className = 'novel-ep-badge';
  b1.textContent = '第1話 体験モード';
  const b2 = document.createElement('span');
  b2.className = 'novel-act-label';
  b2.textContent = '依頼受付・対話';
  const b3 = document.createElement('span');
  b3.className = 'novel-place-label';
  b3.textContent = '暮らしのギルド';
  meta.append(b1, b2, b3);

  const navBtns = document.createElement('div');
  navBtns.style.display = 'flex';
  navBtns.style.gap = '0.35rem';
  const btnLedger = document.createElement('button');
  btnLedger.type = 'button';
  btnLedger.className = 'hud-btn';
  btnLedger.textContent = '帳簿を見る';
  btnLedger.addEventListener('click', () => {
    stateManager.setReturnTarget({ route: 'interactive' });
    navigate('ledger', { episodeId: 'ep01', mode: 'interactive' });
  });
  const btnReset = document.createElement('button');
  btnReset.type = 'button';
  btnReset.className = 'hud-btn';
  btnReset.textContent = '最初から';
  btnReset.addEventListener('click', () => {
    confirmRestart(stateManager, navigate);
  });
  const btnHub = document.createElement('button');
  btnHub.type = 'button';
  btnHub.className = 'hud-btn';
  btnHub.textContent = 'ギルド拠点へ';
  btnHub.addEventListener('click', () => navigate('hub'));
  navBtns.append(btnLedger, btnReset, btnHub);
  topBar.append(meta, navBtns);
  frame.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'novel-stage';
  stage.style.minHeight = '300px';
  stage.style.maxHeight = '360px';

  const bgLayer = document.createElement('div');
  bgLayer.className = 'novel-visual-layer';
  const bgPath = await assetManager.resolveImagePath('bg_guild_interior');
  if (bgPath) {
    const img = document.createElement('img');
    img.src = bgPath;
    img.alt = '';
    img.className = 'novel-bg-media';
    bgLayer.appendChild(img);
  } else {
    bgLayer.appendChild(assetManager.createFallbackBackgroundSvg('guild'));
  }
  stage.appendChild(bgLayer);

  const charLayer = document.createElement('div');
  charLayer.className = 'novel-character-slot';
  charLayer.style.bottom = '4%';
  charLayer.style.height = '86%';

  const rFrame = document.createElement('div');
  rFrame.className = 'novel-portrait-frame pos-left is-dimmed';
  const bFrame = document.createElement('div');
  bFrame.className = 'novel-portrait-frame pos-right is-speaking';
  function respond(question) {
    paintPortrait(bFrame, engine.getCharacter('baldo'), assetManager, 'バルド', question?.baldoExpression);
    const listening = { q_purpose: 'smile', q_safety: 'serious', q_family: 'anxious' };
    paintPortrait(rFrame, engine.getCharacter('receptionist'), assetManager, recepName, listening[question?.id]);
  }
  charLayer.append(rFrame, bFrame);
  stage.appendChild(charLayer);
  frame.appendChild(stage);

  const panel = document.createElement('div');
  panel.className = 'parchment-panel';

  const h1 = document.createElement('h1');
  h1.id = 'int-heading';
  h1.className = 'page-title';
  h1.textContent = 'バルドさんとの面談';
  panel.appendChild(h1);

  const dlg = document.createElement('div');
  dlg.className = 'hub-dialogue-box';
  dlg.style.marginBottom = '0.9rem';
  const spk = document.createElement('span');
  spk.className = 'hub-speaker';
  spk.textContent = 'バルド';
  const line = document.createElement('p');
  line.className = 'hub-line';
  const prevQ = itState.lastQuestionId
    ? interactiveData.interviewQuestions.find((q) => q.id === itState.lastQuestionId)
    : null;
  respond(prevQ);
  line.textContent =
    prevQ?.baldoReply ||
    '「四十年以上、魔導車に乗ってきたんだ。もう一度、この青い起動石を使えるようにしてほしい。……あんたに、聞きたいことがあるのか？」';
  dlg.append(spk, line);
  panel.appendChild(dlg);

  line.setAttribute('aria-live','polite');
  const qGrid = document.createElement('div');
  qGrid.style.display = 'grid';
  qGrid.style.gap = '0.5rem';
  qGrid.style.marginBottom = '1rem';

  for (const q of interactiveData.interviewQuestions) {
    const asked = Boolean(itState.flags[q.flag]);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'info-card-btn';
    btn.setAttribute('aria-pressed', asked ? 'true' : 'false');
    const lbl = document.createElement('strong');
    lbl.textContent = asked ? `✓ 質問済み：${q.label}` : q.label;
    btn.appendChild(lbl);
    btn.addEventListener('click', () => {
      audioManager.playSe('se_page');
      stateManager.setInteractiveFlag(q.flag, true);
      stateManager.setLastQuestionId(q.id);
      for (const infoId of q.unlockInfoIds) {
        const card = infoMap[infoId];
        stateManager.collectInformation(infoId, {
          confirmedByClient: true,
          evidenceStatus: card?.evidenceStatus || 'recorded',
          sourceType: card?.sourceType || null,
          clientResponse: q.baldoReply,
          reason: `interview:${q.id}`
        });
      }
      respond(q);
      line.textContent = q.baldoReply;
      if (stage.getBoundingClientRect().bottom < 180) stage.scrollIntoView({block:'start'});
      lbl.textContent = `✓ 質問済み：${q.label}`;
      btn.setAttribute('aria-pressed', 'true');
      showToast('帳簿に本人申告の情報が記録されました');
    });
    qGrid.appendChild(btn);
  }
  panel.appendChild(qGrid);

  const nextRow = document.createElement('div');
  nextRow.style.display = 'flex';
  nextRow.style.gap = '0.55rem';
  nextRow.style.flexWrap = 'wrap';

  const goHomeBtn = document.createElement('button');
  goHomeBtn.type = 'button';
  goHomeBtn.className = 'btn btn-primary';
  goHomeBtn.textContent = '自宅と工房を調べる →';
  goHomeBtn.addEventListener('click', () => {
    audioManager.playSe('se_door');
    navigate('investigation');
  });

  const openLedgerBtn = document.createElement('button');
  openLedgerBtn.type = 'button';
  openLedgerBtn.className = 'btn';
  openLedgerBtn.textContent = '帳簿を開いて整理する';
  openLedgerBtn.addEventListener('click', () => {
    stateManager.setReturnTarget({ route: 'interactive' });
    navigate('ledger', { episodeId: 'ep01', mode: 'interactive' });
  });

  nextRow.append(goHomeBtn, openLedgerBtn);
  panel.appendChild(nextRow);

  frame.classList.add('consultation');
  frame.appendChild(panel);
  viewport.appendChild(frame);
  container.appendChild(viewport);
}

async function renderHomeInvestigationStage(
  container,
  { interactiveData, engine, stateManager, assetManager, audioManager, navigate }
) {
  stateManager.saveInteractivePosition('ep01-int-02', 'ep01-int-02-e001', 'investigation', null);
  const itState = stateManager.getInteractive();
  const objects = interactiveData.investigationObjects;
  const infoMap = interactiveData.informationCards;

  const viewport = document.createElement('section');
  viewport.className = 'inv-viewport';
  viewport.setAttribute('aria-labelledby', 'inv-heading');

  const frame = document.createElement('div');
  frame.className = 'inv-frame';

  const topBar = document.createElement('div');
  topBar.className = 'novel-top-bar';
  topBar.style.borderRadius = '6px';
  const meta = document.createElement('div');
  meta.className = 'novel-location-meta';
  const b1 = document.createElement('span');
  b1.className = 'novel-ep-badge';
  b1.textContent = '第1話 体験モード';
  const b2 = document.createElement('span');
  b2.className = 'novel-act-label';
  b2.textContent = '暮らし・記録の調査';
  const b3 = document.createElement('span');
  b3.className = 'novel-place-label';
  b3.textContent = 'バルドの自宅／工房記録';
  meta.append(b1, b2, b3);

  const topBtns = document.createElement('div');
  topBtns.style.display = 'flex';
  topBtns.style.gap = '0.35rem';
  topBtns.style.flexWrap = 'wrap';

  const btnInterview = document.createElement('button');
  btnInterview.type = 'button';
  btnInterview.className = 'hud-btn';
  btnInterview.textContent = '面談へ戻る';
  btnInterview.addEventListener('click', () => navigate('interactive'));

  const btnLedger = document.createElement('button');
  btnLedger.type = 'button';
  btnLedger.className = 'hud-btn';
  btnLedger.textContent = '帳簿で整理';
  btnLedger.addEventListener('click', () => {
    stateManager.setReturnTarget({ route: 'investigation' });
    navigate('ledger', { episodeId: 'ep01', mode: 'interactive' });
  });

  const btnHub = document.createElement('button');
  btnHub.type = 'button';
  btnHub.className = 'hud-btn';
  btnHub.textContent = 'ギルド拠点へ';
  btnHub.addEventListener('click', () => navigate('hub'));

  topBtns.append(btnInterview, btnLedger, btnHub);
  topBar.append(meta, topBtns);
  frame.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'inv-stage';

  const bgPath = await assetManager.resolveImagePath('bg_baldo_home');
  if (bgPath) {
    const img = document.createElement('img');
    img.src = bgPath;
    img.alt = 'バルドの自宅室内';
    stage.appendChild(img);
  } else {
    stage.appendChild(assetManager.createFallbackBackgroundSvg('residential'));
  }

  let outTitle = null;
  let outNote = null;
  let outSep = null;
  let outCards = null;
  const buttonRefs = new Map();
  const guide = document.createElement('p');
  guide.className = 'visit-guide';
  const portrait = document.createElement('div');
  portrait.className = 'visit-speaker';
  const speakers = {
    obj_mira:['mira','anxious'], obj_noah:['noah','smile'],
    obj_baldo:['baldo','normal'], obj_verify_resources:['fishing_friend','smile']
  };
  function updateGuide() {
    const it = stateManager.getInteractive();
    const clues = discoveries(it.collectedInformation);
    if (!clues.coast) guide.textContent = '気になるものを選び、普段の暮らしを探ってみましょう。';
    else if (!it.flags.confirmedFishingInterest) guide.textContent = '今の気持ちを、バルドさんに聞いてみましょう。';
    else if (!clues.travel) guide.textContent = '庭のメモから、移動や道具の工夫を探れそうです。';
    else if (!it.flags.verifiedAlternativeTransport) guide.textContent = '仲間や魔導技師に、実際にできることを確認できます。';
    else if (!it.flags.confirmedSafetyConcerns) guide.textContent = '運転については、工房に試運転の記録があります。';
    else guide.textContent = '帳簿で考えを整理したら、バルドさんと次の予定を相談できます。';
  }

  function isObjectUnlocked(obj) {
    const clues = discoveries(stateManager.getInteractive().collectedInformation);
    if (obj.id === 'obj_baldo') return clues.coast;
    if (obj.id === 'obj_transport_notes') return clues.fishing;
    if (!Array.isArray(obj.requiresAnyFlags) || obj.requiresAnyFlags.length === 0) return true;
    const flags = stateManager.getInteractive().flags;
    return obj.requiresAnyFlags.some((f) => Boolean(flags[f]));
  }

  function refreshObjectAvailability() {
    for (const obj of objects) {
      const unlocked = isObjectUnlocked(obj);
      const isDone = stateManager.getInteractive().investigatedObjects.includes(obj.id);
      const refs = buttonRefs.get(obj.id) || [];
      refs.forEach((b) => {
        b.disabled = !unlocked;
        if (isDone) b.classList.add('is-done');
        if (b.dataset.listBtn === '1') {
          b.textContent = (objects.indexOf(obj) + 1) + '　' + (isDone ? `✓ ${obj.label}` : unlocked ? obj.label : `🔒 ${obj.label}（先に手がかりを探す）`);
        }
      });
    }
  }

  function inspectObject(obj, { replayOnly = false } = {}) {
    if (!isObjectUnlocked(obj)) {
      if (!replayOnly) showToast('ほかの場所で手がかりを集めましょう。');
      return;
    }
    if (!replayOnly) {
      audioManager.playSe('se_page');
      stateManager.markInvestigated(obj.id);
      if (obj.flag) {
        stateManager.setInteractiveFlag(obj.flag, true);
      }
      for (const infoId of obj.unlockInfoIds) {
        const card = infoMap[infoId];
        stateManager.collectInformation(infoId, {
          confirmedByClient: Boolean(obj.confirmedByClient),
          evidenceStatus: obj.upgradeInfoIds?.includes(infoId) ? 'corroborated' : (card?.evidenceStatus || 'recorded'),
          sourceType: card?.sourceType || null,
          clientResponse: obj.confirmedByClient ? obj.note : null,
          reason: `investigate:${obj.id}`
        });
      }
      for (const upId of obj.upgradeInfoIds || []) {
        stateManager.upgradeInformationStatus(
          upId,
          'corroborated',
          obj.confirmedByClient ? obj.note : null
        );
      }
      for (const [resId, patch] of Object.entries(obj.resourceUpdates || {})) {
        stateManager.updateResourceState(resId, patch, `investigate:${obj.id}`);
      }
    }

    const role = speakers[obj.id];
    portrait.replaceChildren();
    portrait.hidden = !role;
    if (role) {
      const person = engine.getCharacter(role[0]);
      paintPortrait(portrait, person, assetManager, person.displayName, role[1]);
    }
    for (const [id, buttons] of buttonRefs) {
      for (const btn of buttons) btn.setAttribute('aria-pressed', String(id === obj.id));
    }
    updateGuide();
    outTitle.textContent = obj.title;
    outNote.textContent = obj.note;
    outSep.textContent = obj.separationNote;

    outCards.textContent = '';
    const interState = stateManager.getInteractive();
    const metaMap = interState.infoMeta || {};
    const resMap = interState.resources || {};
    const AVAIL_LABELS = {
      available: '利用可能',
      unavailable: '利用不可',
      conditional: '条件付き',
      candidate: '候補',
      evaluated: '評価済み',
      unknown: '未確認'
    };
    for (const infoId of obj.unlockInfoIds) {
      const card = infoMap[infoId];
      if (!card) continue;
      const st = metaMap[infoId]?.evidenceStatus || card.evidenceStatus;
      const pill = document.createElement('span');
      pill.className = st === 'corroborated' ? 'badge badge-moss' : 'badge badge-gold';
      const srcLabel = SOURCE_TYPE_LABELS[card.sourceType] || card.category;
      const stLabel = EVIDENCE_STATUS_LABELS[st] || st;
      let extraAvail = '';
      if (infoId === 'info_alt_transport' && resMap.alternative_transport) {
        const av = resMap.alternative_transport.availability;
        if (av === 'unavailable' || av === 'conditional') {
          extraAvail = ` / ${AVAIL_LABELS[av] || av}`;
        }
      } else if (infoId === 'info_tool_adapt' && resMap.adapted_tools) {
        const av = resMap.adapted_tools.availability;
        if (av === 'unavailable' || av === 'conditional') {
          extraAvail = ` / ${AVAIL_LABELS[av] || av}`;
        }
      }
      pill.textContent = `[${srcLabel} / ${stLabel}${extraAvail}] ${card.title}`;
      outCards.appendChild(pill);
    }

    refreshObjectAvailability();
    if (!replayOnly && (window.innerWidth < 931 || resultPanel.getBoundingClientRect().top < 0)) {
      resultPanel.scrollIntoView({ block:'nearest' });
    }
  }

  for (const obj of objects) {
    const hs = document.createElement('button');
    hs.type = 'button';
    hs.className = 'inv-hotspot';
    hs.style.left = `${obj.hotspotPos.x}%`;
    hs.style.top = `${obj.hotspotPos.y}%`;
    hs.textContent = String(objects.indexOf(obj) + 1);
    hs.title = obj.label;
    hs.setAttribute('aria-label', obj.label);
    hs.addEventListener('click', () => {
      inspectObject(obj);

    });
    stage.appendChild(hs);
    buttonRefs.set(obj.id, [hs]);
  }
  frame.appendChild(stage);

  const grid = document.createElement('div');
  grid.className = 'inv-panel-grid';

  const resultPanel = document.createElement('div');
  resultPanel.className = 'parchment-panel';

  const h1 = document.createElement('h1');
  h1.id = 'inv-heading';
  h1.className = 'page-title';
  h1.style.fontSize = '1.18rem';
  h1.textContent = '調査の記録';
  resultPanel.appendChild(h1);

  outTitle = document.createElement('h2');
  outTitle.style.fontFamily = 'var(--font-serif)';
  outTitle.style.fontSize = '1.05rem';
  outTitle.style.margin = '0.3rem 0';
  outTitle.textContent = '部屋の番号か下の一覧から選べます';

  outNote = document.createElement('p');
  outNote.style.margin = '0 0 0.5rem';
  outNote.style.fontFamily = 'var(--font-serif)';
  outNote.textContent =
    '気になるものを調べたり、ご家族やバルドさんに話を聞いたりしてみましょう。';

  outSep = document.createElement('p');
  outSep.style.margin = '0 0 0.6rem';
  outSep.style.fontSize = '0.84rem';
  outSep.style.color = 'var(--text-secondary)';

  outCards = document.createElement('div');
  outCards.className = 'ledger-cards';

  portrait.hidden = true;
  resultPanel.setAttribute('aria-live', 'polite');
  resultPanel.append(portrait, outTitle, outNote, outSep, outCards);
  grid.appendChild(resultPanel);

  const ctrlPanel = document.createElement('div');
  ctrlPanel.className = 'parchment-panel';

  const objHeading = document.createElement('h2');
  objHeading.style.fontFamily = 'var(--font-serif)';
  objHeading.style.fontSize = '1.02rem';
  objHeading.style.margin = '0 0 0.55rem';
  objHeading.textContent = '調べる・話を聞く';
  ctrlPanel.appendChild(objHeading);

  const objList = document.createElement('div');
  objList.className = 'inv-object-list';
  for (const obj of objects) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-sm';
    b.dataset.listBtn = '1';
    b.addEventListener('click', () => inspectObject(obj));
    objList.appendChild(b);
    buttonRefs.get(obj.id).push(b);
  }
  updateGuide();
  ctrlPanel.append(objList, guide);

  const nextBtns = document.createElement('div');
  nextBtns.style.marginTop = '0.9rem';
  nextBtns.style.display = 'flex';
  nextBtns.style.flexDirection = 'column';
  nextBtns.style.gap = '0.45rem';

  const ledgerBtn = document.createElement('button');
  ledgerBtn.type = 'button';
  ledgerBtn.className = 'btn btn-canal btn-sm';
  ledgerBtn.textContent = '帳簿で手がかりをつなぐ →';
  ledgerBtn.addEventListener('click', () => {
    stateManager.setReturnTarget({ route: 'investigation' });
    navigate('ledger', { episodeId: 'ep01', mode: 'interactive' });
  });

  const proposeBtn = document.createElement('button');
  proposeBtn.type = 'button';
  proposeBtn.className = 'btn btn-primary btn-sm';
  proposeBtn.textContent = 'バルドさんと相談する →';
  proposeBtn.addEventListener('click', () => navigate('proposal'));

  nextBtns.append(ledgerBtn, proposeBtn);
  ctrlPanel.appendChild(nextBtns);
  grid.appendChild(ctrlPanel);

  frame.classList.add('visit');
  frame.appendChild(grid);
  viewport.appendChild(frame);
  container.appendChild(viewport);
  refreshObjectAvailability();

  if (itState.selectedObjectId) {
    const prevObj = objects.find((o) => o.id === itState.selectedObjectId);
    if (prevObj) inspectObject(prevObj, { replayOnly: true });
  }
}
