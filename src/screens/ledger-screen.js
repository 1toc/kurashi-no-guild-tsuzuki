import { openFirstChapter } from '../components/load-modal.js';
import { discoveries } from '../core/discoveries.js';
import { showToast } from '../components/transition.js';
import { openModal } from '../components/modal.js';
import { CANONICAL_CLAIM_QUESTIONS, evaluateSeasideReadiness } from '../core/state-manager.js';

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

// 一枚の手がかりが両方の条件に合う場合も、別の根拠が必要。
export function hasEvidencePair(rule, ids) {
  return rule.requiredAny.some(first => ids.includes(first) &&
    rule.pairedWithAny.some(second => second !== first && ids.includes(second)));
}

const HYP_STATUS_LABELS = {
  draft: '検討中',
  asked: '確認中',
  accepted: '本人の同意あり',
  partiallyAccepted: '一部同意',
  rejected: '本人による否定',
  deferred: '判断保留',
  revised: '再確認待ち',
  withdrawn: '撤回済み'
};

const SOURCE_GROUPS = [
  { key: 'clientReport', label: '本人の言葉' },
  { key: 'familyReport', label: '家族・周囲の言葉' },
  { key: 'observation', label: '観察した事実' },
  { key: 'professionalAssessment', label: '評価記録' },
  { key: 'resourceCandidate', label: '利用可能な資源・候補' }
];

function normalizeInteractiveContext(stateOrFlags) {
  if (stateOrFlags && ('flags' in stateOrFlags || 'resources' in stateOrFlags)) {
    return {
      flags: stateOrFlags.flags || {},
      resources: stateOrFlags.resources || {},
      infoMeta: stateOrFlags.infoMeta || {}
    };
  }
  return { flags: stateOrFlags || {}, resources: {}, infoMeta: {} };
}

/**
 * P0-01 & P0-A/B & P1-B: 構造化仮説 claim に基づく本人確認評価
 * - 自由記述メモ（claim === null）または自由記述質問（hasCustomQuestion / 質問文変更）には自動同意・否定を返さない
 * - 資源確認状態だけでなく利用可能性（unavailable / conditional）および最新の本人の希望を反映する
 */
export function evaluateHypothesisAgainstBaldo(hyp, interactiveStateOrFlags) {
  const ctx = normalizeInteractiveContext(interactiveStateOrFlags);
  const { flags, resources } = ctx;

  if (!hyp || !hyp.claim || !hyp.claim.interpretation) {
    return {
      status: 'deferred',
      isFreeNote: true,
      addedCondition: null,
      alternativeWish: null,
      clientResponse:
        '（自由記述の仮説は自動判定を行いません。構造化された解釈を選んで確認するか、質問・面談からバルドさんの言葉を確かめましょう）'
    };
  }

  const interp = hyp.claim.interpretation;
  const canonicalQ = CANONICAL_CLAIM_QUESTIONS[interp]?.questionToClient || '';
  const hasEditedQuestion = Boolean(
    hyp.hasCustomQuestion ||
      (typeof hyp.questionToClient === 'string' &&
        hyp.questionToClient.trim().length > 0 &&
        canonicalQ &&
        hyp.questionToClient.trim() !== canonicalQ)
  );
  if (hasEditedQuestion) {
    return {
      status: 'deferred',
      isFreeNote: true,
      isFreeQuestion: true,
      addedCondition: '構造化された質問を選ぶか、下の選択肢から本人の反応を確かめてください',
      alternativeWish: null,
      clientResponse:
        '（自由記述の質問文には自動回答を生成しません。構造化された質問に戻すか、プレイヤー自身の確認メモとして記録します）'
    };
  }

  const hasResourcesObj = Object.keys(resources).length > 0;
  const readiness = evaluateSeasideReadiness(ctx);
  const prefValue = hasResourcesObj ? readiness.preference : flags.confirmedFishingInterest ? 'positive' : 'unknown';
  const knowsSeaWish = hasResourcesObj ? readiness.preferencePositive : Boolean(flags.confirmedFishingInterest);
  const knowsSafety = hasResourcesObj ? readiness.safetyChecked : Boolean(flags.confirmedSafetyConcerns);
  const altVerified = hasResourcesObj ? readiness.allSeasideResourcesReady : Boolean(flags.verifiedAlternativeTransport);

  if (interp === 'no_sea_interest') {
    if (prefValue === 'negative') {
      return {
        status: 'accepted',
        addedCondition: '今は海へ行かない選択を尊重し、無理に勧めないこと',
        alternativeWish: null,
        clientResponse: '「ああ……今は海へ行く気にはなれねえって話した通りだ。そこをわかってくれて助かるよ」'
      };
    }
    if (knowsSeaWish) {
      return {
        status: 'rejected',
        addedCondition: null,
        alternativeWish: '孫や仲間と海へ行きたいという本音がある',
        clientResponse:
          '「ちょっと待ってくれ。俺はさっき、ノアやあいつらと海へ行きてえって話したばかりだろう？　勝手に『行きたくない』って決めつけないでくれ」'
      };
    }
    return {
      status: 'deferred',
      addedCondition: '本人に直接「今も海を望んでいるか」を確かめる必要がある',
      alternativeWish: null,
      clientResponse:
        '「壁の釣り竿だけ見てそんなふうに決めつけるのは早えだろ。気になっているなら、まず俺に直接聞いてくれよ」'
    };
  }

  if (interp === 'give_up_driving') {
    return {
      status: 'rejected',
      addedCondition: '本人の意思を尊重したうえで安全配慮と選択肢を話し合う',
      alternativeWish: '運転への思いと今後の暮らしを自分で選びたい',
      clientResponse:
        '「危ねえのは俺だってわかってる。だがな、『諦めろ』って結論を先に決められたら、もう何も話せねえよ」'
    };
  }

  if (interp === 'sea_core_meaning') {
    if (!knowsSeaWish) {
      return {
        status: 'rejected',
        addedCondition: '壁の竿や写真から推測した段階であり、本人の口から確かめること',
        alternativeWish: null,
        clientResponse:
          '「ちょっと待て。壁の釣り竿や古い写真を見ただけで、『お前の目的は海だ』と勝手に決めつけるな。俺に確かめてもいないだろう？」'
      };
    }
    return {
      status: 'accepted',
      addedCondition: '魔導車の運転再開の相談も切り捨てずに続けること',
      alternativeWish: null,
      clientResponse:
        '「……そうだな。車を直したいってのも本音だが、その先でまたノアやあいつらと海へ行きてえってのも、嘘じゃねえんだ」'
    };
  }

  if (interp === 'drive_safety_consult') {
    if (!knowsSafety) {
      return {
        status: 'partiallyAccepted',
        addedCondition: '魔導技師・練習場の記録石を確認すること',
        alternativeWish: null,
        clientResponse:
          '「相談を続けてくれるって気持ちはありがてえ。……ただ、俺の身体のことや練習場の記録を、あんた自身はまだよく見てねえんじゃないか？」'
      };
    }
    return {
      status: 'accepted',
      addedCondition: '専門家の評価を共有し、単独での見切り発車はしないこと',
      alternativeWish: null,
      clientResponse:
        '「ああ。あの試運転の記録は悔しいが、事実だ。魔導技師や治癒術師と相談を続けるってことなら、俺も向き合うよ」'
    };
  }

  if (interp === 'alternative_participation') {
    if (!knowsSeaWish) {
      return {
        status: 'rejected',
        addedCondition: '本人が今も海を望んでいるか直接確認すること',
        alternativeWish: null,
        clientResponse:
          '「俺が今も海に行きたいかなんて確かめもせずに、別の乗り物を探すのか？　順番が違うだろう」'
      };
    }
    if (!altVerified) {
      return {
        status: 'deferred',
        addedCondition: '仲間の送迎・道具固定具・休憩場所の実現性を確認すること',
        alternativeWish: null,
        clientResponse:
          '「理屈はわかるが……仲間の車に乗れるのか、道具をどう直せるのか、まだ確かめられてねえんだろう？　絵に描いた餅じゃ返事できねえな」'
      };
    }
    return {
      status: 'partiallyAccepted',
      addedCondition: '車そのものの相談も残し、人に頼る気兼ねにも配慮すること',
      alternativeWish: null,
      clientResponse:
        '「あいつも誘ってくれてるのは知ってる。道具の工夫もありがてえ。……ただな、人に頼るのが簡単じゃねえってことも、わかっておいてくれよ」'
    };
  }

  if (interp === 'pause_decision') {
    return {
      status: 'accepted',
      addedCondition: '無理に急がず、本人が納得できるタイミングで次を決めること',
      alternativeWish: '今は保留にして家族と話したい',
      clientResponse:
        '「……そう言ってくれるんなら助かるよ。すぐ決めねえで考える時間をくれるってんなら、俺も慌てずに済む」'
    };
  }

  return {
    status: 'deferred',
    addedCondition: null,
    alternativeWish: null,
    clientResponse: '「なるほどな。もう少し話を聞きながら一緒に整理しよう」'
  };
}

/**
 * SCREEN 06: 暮らしの帳簿（P0-01/02/04/08 ＋ P1 仮説履歴・操作性・モバイル最適化）
 */
export function renderLedgerScreen(container, { engine, audioManager, stateManager, interactiveData, params, navigate }) {
  const episodes = engine.getEpisodes();
  const readEpisodes = stateManager.getReadEpisodes();
  const unlockedSecrets = stateManager.getUnlockedSecrets();
  const returnTarget = stateManager.getReturnTarget();

  let activeMode = params.mode === 'interactive' ? 'interactive' : 'archive';
  let selectedEpId = params.episodeId || readEpisodes[readEpisodes.length - 1] || episodes[0]?.id;
  let mobileInteractiveTab = 'left';

  const frame = document.createElement('section');
  frame.className = 'screen-frame';
  frame.setAttribute('aria-labelledby', 'ledger-heading');

  if (returnTarget) {
    const topBar = document.createElement('div');
    topBar.className = 'utility-top-bar';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-sm';
    backBtn.textContent = '← 前の画面へ戻る';
    backBtn.addEventListener('click', () => navigate(returnTarget.route, returnTarget.params || {}));
    topBar.appendChild(backBtn);
    frame.appendChild(topBar);
  }

  const h1 = document.createElement('h1');
  h1.id = 'ledger-heading';
  h1.className = 'page-title';
  h1.textContent = '暮らしの帳簿';
  frame.appendChild(h1);

  const lead = document.createElement('p');
  lead.className = 'page-lead';
  lead.textContent =
    '手がかりを二つ選んで、気づいたことを本人に尋ねてみましょう。';
  frame.appendChild(lead);

  const modeBar = document.createElement('div');
  modeBar.className = 'option-row';
  modeBar.style.marginBottom = '0.85rem';

  const btnArchive = document.createElement('button');
  btnArchive.type = 'button';
  btnArchive.className = 'option-btn';
  btnArchive.textContent = '物語の記録';

  const btnInteractive = document.createElement('button');
  btnInteractive.type = 'button';
  btnInteractive.className = 'option-btn';
  btnInteractive.textContent = '第1話の相談';

  modeBar.append(btnArchive, btnInteractive);
  frame.appendChild(modeBar);

  const cover = document.createElement('div');
  cover.className = 'ledger-cover';

  const tabs = document.createElement('div');
  tabs.className = 'ledger-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', '帳簿の話数選択');
  cover.appendChild(tabs);

  const mobileSpreadTabs = document.createElement('div');
  mobileSpreadTabs.className = 'ledger-mobile-tabs';
  cover.appendChild(mobileSpreadTabs);

  const spread = document.createElement('div');
  spread.className = 'ledger-spread';
  cover.appendChild(spread);
  frame.appendChild(cover);

  function addField(dl, label, valueNodeOrText) {
    const wrap = document.createElement('div');
    wrap.className = 'ledger-field';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    if (typeof valueNodeOrText === 'string') {
      dd.textContent = valueNodeOrText;
    } else {
      dd.appendChild(valueNodeOrText);
    }
    wrap.append(dt, dd);
    dl.appendChild(wrap);
  }

  function createTagsNode(list) {
    const wrap = document.createElement('div');
    wrap.className = 'ledger-cards';
    for (const item of list) {
      const span = document.createElement('span');
      span.className = 'ledger-card-tag';
      span.textContent = item;
      wrap.appendChild(span);
    }
    return wrap;
  }

  function renderInteractiveSpread() {
    tabs.hidden = true;
    mobileSpreadTabs.hidden = false;
    stateManager.saveInteractivePosition(null, undefined, 'ledger', null);

    mobileSpreadTabs.textContent = '';
    const mLeftBtn = document.createElement('button');
    mLeftBtn.type = 'button';
    mLeftBtn.className = 'ledger-tab';
    mLeftBtn.setAttribute('aria-selected', mobileInteractiveTab === 'left' ? 'true' : 'false');
    mLeftBtn.textContent = '左頁：集めた手がかり';
    mLeftBtn.addEventListener('click', () => {
      mobileInteractiveTab = 'left';
      renderInteractiveSpread();
    });

    const mRightBtn = document.createElement('button');
    mRightBtn.type = 'button';
    mRightBtn.className = 'ledger-tab';
    mRightBtn.setAttribute('aria-selected', mobileInteractiveTab === 'right' ? 'true' : 'false');
    mRightBtn.textContent = '右頁：考えと対話';
    mRightBtn.addEventListener('click', () => {
      mobileInteractiveTab = 'right';
      renderInteractiveSpread();
    });
    mobileSpreadTabs.append(mLeftBtn, mRightBtn);

    spread.textContent = '';

    const itState = stateManager.getInteractive();
    const collectedIds = itState.collectedInformation || [];
    const infoMeta = itState.infoMeta || {};
    const infoMap = interactiveData?.informationCards || {};
    const templates = interactiveData?.hypothesisTemplates || [];
    const { fishing: knowsSea, travel: knowsTravel, coast } = discoveries(collectedIds);
    const claimCatalog = Object.fromEntries(Object.entries(interactiveData?.claimCatalog || {}).filter(([key]) => {
      if (key === 'alternative_participation') return knowsSea && knowsTravel;
      if (key === 'sea_core_meaning' || key === 'no_sea_interest') return knowsSea;
      return true;
    }));
    const followUpQuestions = interactiveData?.followUpQuestions || [];

    // ==========================
    // 左頁：集めた手がかり（出所別整理）＋まだ確認していないこと
    // ==========================
    const leftPage = document.createElement('div');
    leftPage.className = mobileInteractiveTab === 'left' ? 'ledger-page' : 'ledger-page is-mobile-hidden';

    const leftH = document.createElement('h2');
    leftH.className = 'ledger-page-heading';
    leftH.textContent = 'バルドさんの相談';
    leftPage.appendChild(leftH);

    const readiness = evaluateSeasideReadiness(itState);
    const dlLeft = document.createElement('dl');
    dlLeft.className = 'ledger-dl';
    addField(dlLeft, '依頼人', 'バルド（68歳・元運転手）／ 最初の相談：魔導車の運転再開');
    const prefDesc =
      readiness.preferencePositive
        ? '魔導車への思いに加え、今も海へ行き孫や仲間と釣りをしたい（本人確認済み）'
        : readiness.preference === 'negative'
          ? '現在は海への外出を望んでいない（本人の最新意思）'
          : readiness.preference === 'deferred'
            ? '海へ行くかどうかは判断保留中（本人の最新意思）'
            : '魔導車の運転を再開したい';
    addField(dlLeft, '確認できた本人の希望', prefDesc);
    leftPage.appendChild(dlLeft);

    const quickNavBar = document.createElement('div');
    quickNavBar.style.display = 'flex';
    quickNavBar.style.gap = '0.35rem';
    quickNavBar.style.flexWrap = 'wrap';
    quickNavBar.style.marginTop = '0.55rem';
    const backStoryBtn = document.createElement('button');
    backStoryBtn.type = 'button';
    backStoryBtn.className = 'btn btn-sm';
    backStoryBtn.textContent = '第1話 物語へ';
    backStoryBtn.addEventListener('click', () => openFirstChapter(engine, stateManager, navigate));
    const hubMenuBtn = document.createElement('button');
    hubMenuBtn.type = 'button';
    hubMenuBtn.className = 'btn btn-sm';
    hubMenuBtn.textContent = 'ギルド拠点メニュー';
    hubMenuBtn.addEventListener('click', () => navigate('hub'));
    quickNavBar.append(backStoryBtn, hubMenuBtn);
    leftPage.appendChild(quickNavBar);

    const unconfirmedBox = document.createElement('div');
    unconfirmedBox.className = 'phase-notice';
    const unconfirmedItems = [];
    if (!['positive', 'negative', 'deferred'].includes(readiness.preference)) unconfirmedItems.push(knowsSea ? '今も海や釣りを望んでいるか' : coast ? '岬にどんな思い出があるか' : '運転を再開したら何をしたいか');
    if (!itState.flags.confirmedSafetyConcerns) unconfirmedItems.push('練習場の試運転記録（専門家評価未確認）');
    if (!itState.flags.heardFamilyConcerns) unconfirmedItems.push('ご家族が気にかけていること');
    if (knowsSea && !knowsTravel) unconfirmedItems.push('どんな方法なら外出できそうか');
    if (knowsTravel && !itState.flags.verifiedAlternativeTransport) unconfirmedItems.push('送迎や道具調整の実現性・安全配慮');
    unconfirmedBox.textContent =
      unconfirmedItems.length > 0
        ? `まだ確認していないこと：${unconfirmedItems.join(' ／ ')}`
        : '主要な確認事項は一通り確かめられました。';
    leftPage.appendChild(unconfirmedBox);

    // 不明事項自由メモ
    const unknownSec = document.createElement('div');
    unknownSec.style.margin = '0.7rem 0';
    const unkRow = document.createElement('div');
    unkRow.style.display = 'flex';
    unkRow.style.gap = '0.4rem';
    unkRow.style.flexWrap = 'wrap';
    const unkInput = document.createElement('input');
    unkInput.type = 'text';
    unkInput.placeholder = 'わからないこと・確かめたいメモ…';
    unkInput.setAttribute('aria-label', '不明事項メモ');
    unkInput.style.flex = '1 1 12rem';
    unkInput.style.padding = '0.4rem 0.6rem';
    unkInput.style.borderRadius = '4px';
    unkInput.style.border = '1px solid var(--border-strong)';
    unkInput.style.backgroundColor = 'var(--bg-surface-alt)';
    unkInput.style.color = 'var(--text-primary)';

    const unkAddBtn = document.createElement('button');
    unkAddBtn.type = 'button';
    unkAddBtn.className = 'btn btn-sm';
    unkAddBtn.textContent = 'メモを残す';
    unkAddBtn.addEventListener('click', () => {
      if (!unkInput.value.trim()) return;
      if (!stateManager.addUnknownNote(unkInput.value).ok) return;
      renderInteractiveSpread();
    });
    unkRow.append(unkInput, unkAddBtn);
    unknownSec.appendChild(unkRow);

    if (itState.unknownNotes.length > 0) {
      const ul = document.createElement('ul');
      ul.style.margin = '0.4rem 0 0';
      ul.style.paddingLeft = '1.1rem';
      itState.unknownNotes.forEach((n, idx) => {
        const li = document.createElement('li');
        li.style.fontSize = '0.84rem';
        li.textContent = `${n} `;
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn-sm';
        del.style.minHeight = '26px';
        del.style.padding = '0.1rem 0.4rem';
        del.style.fontSize = '0.72rem';
        del.textContent = '消す';
        del.addEventListener('click', () => {
          stateManager.removeUnknownNote(idx);
          renderInteractiveSpread();
        });
        li.appendChild(del);
        ul.appendChild(li);
      });
      unknownSec.appendChild(ul);
    }
    leftPage.appendChild(unknownSec);

    const cardHeading = document.createElement('h3');
    cardHeading.style.fontFamily = 'var(--font-serif)';
    cardHeading.style.fontSize = '0.98rem';
    cardHeading.style.margin = '0.6rem 0 0.4rem';
    cardHeading.textContent = `手がかりカード（${collectedIds.length}件・複数選択して考えを組み立てる）`;
    leftPage.appendChild(cardHeading);

    const selectedCards = new Set((itState.selectedEvidenceIds || []).filter((id) => collectedIds.includes(id)));
    const cardList = document.createElement('div');
    cardList.style.display = 'grid';
    cardList.style.gap = '0.5rem';
    cardList.style.maxHeight = '25rem';
    cardList.style.overflowY = 'auto';
    cardList.style.paddingRight = '0.2rem';

    const buildCandBtn = document.createElement('button');
    buildCandBtn.type = 'button';
    buildCandBtn.className = 'btn btn-canal btn-sm';
    buildCandBtn.style.marginTop = '0.6rem';
    const selectedNames = document.createElement('p');
    selectedNames.className = 'selection-note';
    selectedNames.setAttribute('aria-live','polite');
    function updateSelection() {
      selectedNames.textContent = selectedCards.size
        ? [...selectedCards].map(id => infoMap[id].title).join('　＋　')
        : '関連がありそうな手がかりを2枚以上選びます。';
      buildCandBtn.textContent = selectedCards.size < 2
        ? 'あと' + (2 - selectedCards.size) + '枚選んでください'
        : '選んだ' + selectedCards.size + '枚をつなげて考える →';
    }
    updateSelection();
    buildCandBtn.disabled = selectedCards.size < 2;

    for (const grp of SOURCE_GROUPS) {
      const grpCards = collectedIds.map((id) => infoMap[id]).filter((c) => c && c.sourceType === grp.key);
      if (grpCards.length === 0) continue;

      const grpTitle = document.createElement('p');
      grpTitle.style.margin = '0.3rem 0 0.1rem';
      grpTitle.style.fontSize = '0.78rem';
      grpTitle.style.fontWeight = '700';
      grpTitle.style.color = 'var(--text-secondary)';
      grpTitle.textContent = `▼ ${grp.label}`;
      cardList.appendChild(grpTitle);

      for (const card of grpCards) {
        const meta = infoMeta[card.id] || {};
        const st = meta.evidenceStatus || card.evidenceStatus || 'recorded';
        const isSel = selectedCards.has(card.id);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'info-card-btn';
        btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');

        const top = document.createElement('div');
        top.style.display = 'flex';
        top.style.alignItems = 'center';
        top.style.gap = '0.35rem';
        top.style.flexWrap = 'wrap';

        const cat = document.createElement('span');
        cat.className = 'badge badge-gold';
        cat.textContent = SOURCE_TYPE_LABELS[card.sourceType] || card.category;

        const statusBadge = document.createElement('span');
        statusBadge.className = st === 'corroborated' ? 'badge badge-moss' : 'badge';
        statusBadge.textContent = EVIDENCE_STATUS_LABELS[st] || st;

        const title = document.createElement('strong');
        title.textContent = card.title;
        top.append(cat, statusBadge, title);

        const srcDesc = document.createElement('span');
        srcDesc.style.fontSize = '0.76rem';
        srcDesc.style.color = 'var(--text-muted)';
        srcDesc.textContent = `出典：${card.sourceDescription}`;

        const det = document.createElement('span');
        det.style.fontSize = '0.82rem';
        det.style.color = 'var(--text-secondary)';
        det.textContent = card.id === 'info_rods_fact'
          ? '壁には釣り竿が何本も並んでいる。しばらく使われていないようだ。' +
            (collectedIds.includes('info_fishing_confirmed')
              ? ' 海への思いは、「本人の言葉」に記録した。'
              : ' 今も釣りに行きたいのか、本人に聞いてみたい。')
          : card.detail;

        btn.append(top, srcDesc, det);
        btn.addEventListener('click', () => {
          if (selectedCards.has(card.id)) {
            selectedCards.delete(card.id);
            btn.setAttribute('aria-pressed', 'false');
          } else {
            selectedCards.add(card.id);
            btn.setAttribute('aria-pressed', 'true');
          }
          stateManager.setSelectedEvidenceIds([...selectedCards]);
          updateSelection();
          candidateBox.replaceChildren();
          buildCandBtn.disabled = selectedCards.size < 2;
        });
        cardList.appendChild(btn);
      }
    }
    leftPage.append(cardList, selectedNames, buildCandBtn);

    const leftNavRow = document.createElement('div');
    leftNavRow.style.marginTop = '0.8rem';
    leftNavRow.style.display = 'flex';
    leftNavRow.style.gap = '0.45rem';
    leftNavRow.style.flexWrap = 'wrap';
    const goInv = document.createElement('button');
    goInv.type = 'button';
    goInv.className = 'btn btn-sm';
    goInv.textContent = '調査へ戻る';
    goInv.addEventListener('click', () => navigate('investigation'));
    leftNavRow.appendChild(goInv);
    leftPage.appendChild(leftNavRow);

    // ==========================
    // 右頁：考えを組み立てる・深掘り質問・仮説履歴・本人確認
    // ==========================
    const rightPage = document.createElement('div');
    rightPage.className = mobileInteractiveTab === 'right' ? 'ledger-page' : 'ledger-page is-mobile-hidden';

    const rightH = document.createElement('h2');
    rightH.className = 'ledger-page-heading';
    rightH.textContent = '考えと質問';
    rightPage.appendChild(rightH);

    // P0-02: 情報同士の組み合わせで解放される新しい質問
    const unlockedFollowUps = followUpQuestions.filter(
      (fq) =>
        hasEvidencePair(fq, collectedIds)
    );
    if (unlockedFollowUps.length > 0) {
      const fqBox = document.createElement('div');
      fqBox.style.padding = '0.6rem 0.7rem';
      fqBox.style.marginBottom = '0.8rem';
      fqBox.style.borderRadius = '5px';
      fqBox.style.border = '1px solid var(--accent-canal)';
      fqBox.style.backgroundColor = 'rgba(101, 148, 170, 0.09)';

      const fqH = document.createElement('p');
      fqH.style.margin = '0 0 0.4rem';
      fqH.style.fontWeight = '700';
      fqH.style.fontSize = '0.84rem';
      fqH.textContent = '情報のつながりから尋ねられる新しい質問：';
      fqBox.appendChild(fqH);

      for (const fq of unlockedFollowUps) {
        const asked = Boolean(itState.flags[fq.flag]);
        const fqBtn = document.createElement('button');
        fqBtn.type = 'button';
        fqBtn.className = 'info-card-btn';
        fqBtn.style.marginBottom = '0.35rem';
        fqBtn.setAttribute('aria-pressed', asked ? 'true' : 'false');
        const t = document.createElement('strong');
        t.textContent = asked ? `✓ 尋ねた質問：${fq.label}` : fq.label;
        fqBtn.appendChild(t);
        if (asked) {
          const rep = document.createElement('span');
          rep.style.fontSize = '0.82rem';
          rep.style.fontFamily = 'var(--font-serif)';
          rep.textContent = `バルドの言葉：${fq.baldoReply}`;
          fqBtn.appendChild(rep);
        }
        fqBtn.addEventListener('click', () => {
          stateManager.setInteractiveFlag(fq.flag, true);
          for (const uid of fq.unlockInfoIds || []) {
            stateManager.collectInformation(uid, {
              confirmedByClient: true,
              evidenceStatus: 'corroborated',
              clientResponse: fq.baldoReply,
              reason: `followUp:${fq.id}`
            });
          }
          for (const upid of fq.upgradeInfoIds || []) {
            stateManager.upgradeInformationStatus(upid, 'corroborated', fq.baldoReply);
          }
          for (const [resId, patch] of Object.entries(fq.resourceUpdates || {})) {
            stateManager.updateResourceState(resId, patch, `followUp:${fq.id}`);
          }
          showToast('バルドさんへの質問の答えが帳簿に記されました');
          renderInteractiveSpread();
        });
        fqBox.appendChild(fqBtn);
      }
      rightPage.appendChild(fqBox);
    }

    const candidateBox = document.createElement('div');
    candidateBox.style.marginBottom = '0.85rem';
    rightPage.appendChild(candidateBox);

    function bringIntoView(node) {
      node.tabIndex = -1;
      node.focus({ preventScroll: true });
      node.scrollIntoView({ block: 'nearest' });
    }
    function revealEntry() {
      mobileInteractiveTab = 'right';
      renderInteractiveSpread();
      const id = stateManager.getInteractive().activeHypothesisId;
      const entry = Array.from(spread.querySelectorAll('[data-hypothesis]')).find(el => el.dataset.hypothesis === id);
      if (entry) {
        entry.classList.add('ink-entry');
        bringIntoView(entry);
        audioManager?.playSe('se_quill');
      }
    }

    function renderCandidates(arr) {
      candidateBox.textContent = '';
      const matches = templates.filter(
        (t) => hasEvidencePair(t, arr)
      );

      const candHeader = document.createElement('p');
      candHeader.style.fontWeight = '700';
      candHeader.style.fontSize = '0.88rem';
      candHeader.style.margin = '0 0 0.45rem';
      candHeader.textContent =
        matches.length > 0
          ? `${arr.length}枚の手がかりから考えたこと（${matches.length}件）`
          : `選んだ手がかり（${arr.length}枚）から考えをまとめる：`;
      candidateBox.appendChild(candHeader);

      for (const m of matches) {
        const card = document.createElement('div');
        card.style.padding = '0.6rem';
        card.style.border = '1px solid var(--border-strong)';
        card.style.borderRadius = '4px';
        card.style.marginBottom = '0.45rem';
        card.style.backgroundColor = 'var(--bg-surface-alt)';

        const t = document.createElement('strong');
        t.textContent = m.title;
        const d = document.createElement('p');
        d.style.margin = '0.25rem 0 0.4rem';
        d.style.fontSize = '0.82rem';
        d.textContent = m.description;

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn btn-primary btn-sm';
        addBtn.textContent = 'この仮説を帳簿に書き留める';
        addBtn.addEventListener('click', () => {
          stateManager.createHypothesis({
            hypothesisId: m.id,
            templateId: m.id,
            claim: m.claim ? { ...m.claim } : null,
            evidenceIds: arr,
            counterEvidenceIds: (m.counterEvidenceIds || []).filter((id) => collectedIds.includes(id)),
            unknownNotes: m.unknownHints || '',
            hypothesisText: m.title,
            description: m.description,
            questionId: m.questionId || null,
            questionToClient: m.questionToClient || ''
          });
          showToast('帳簿に仮説を書き留めました');
          revealEntry();
        });
        card.append(t, d, addBtn);
        candidateBox.appendChild(card);
      }

      // 別の解釈・慎重な仮説・自由メモも構造化解釈と切り分けて作れる
      const titles = arr.map((id) => infoMap[id]?.title).filter(Boolean).join('」「');
      const altCard = document.createElement('div');
      altCard.style.padding = '0.55rem';
      altCard.style.border = '1px dashed var(--border-strong)';
      altCard.style.borderRadius = '4px';

      const altSelect = document.createElement('select');
      altSelect.setAttribute('aria-label', '別の解釈を選ぶ');
      altSelect.style.width = '100%';
      altSelect.style.padding = '0.38rem';
      altSelect.style.marginBottom = '0.45rem';

      const optFree = document.createElement('option');
      optFree.value = '__free_note__';
      optFree.textContent = '（解釈を決めず、自分の言葉でメモとして残す）';
      altSelect.appendChild(optFree);

      for (const [key, catEntry] of Object.entries(claimCatalog)) {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = `別の見方：${catEntry.title}`;
        altSelect.appendChild(opt);
      }

      const customBtn = document.createElement('button');
      customBtn.type = 'button';
      customBtn.className = 'btn btn-sm';
      customBtn.textContent = `選んだ手がかり「${titles}」で作成する`;
      customBtn.addEventListener('click', () => {
        const chosenKey = altSelect.value;
        const catEntry = claimCatalog[chosenKey];
        const ts = Date.now().toString(36).slice(-4);
        if (catEntry) {
          stateManager.createHypothesis({
            hypothesisId: `hyp_claim_${chosenKey}_${ts}`,
            templateId: null,
            claim: { ...catEntry.claim },
            evidenceIds: arr,
            counterEvidenceIds: [],
            playerNote: `手がかり：${titles}`,
            hypothesisText: catEntry.title,
            description: catEntry.description,
            questionId: catEntry.questionId,
            questionToClient: catEntry.questionToClient
          });
          showToast('別の解釈を含む仮説を帳簿に加えました');
        } else {
          stateManager.createHypothesis({
            hypothesisId: `hyp_note_${ts}`,
            templateId: null,
            claim: null,
            evidenceIds: arr,
            counterEvidenceIds: [],
            playerNote: `「${titles}」のつながりについて考えているメモ`,
            hypothesisText: `「${titles}」から考えた自分のメモ`,
            description: 'プレイヤーが自由に書き留めた視点（自動同意・否定の対象外）。',
            questionId: null,
            questionToClient: ''
          });
          showToast('自分の言葉のメモを帳簿に加えました');
        }
        revealEntry();
      });
      altCard.append(altSelect, customBtn);
      candidateBox.appendChild(altCard);
    }

    buildCandBtn.addEventListener('click', () => {
      const arr = [...selectedCards];
      renderCandidates(arr);
      if (window.innerWidth <= 780) {
        mobileInteractiveTab = 'right';
        mLeftBtn.setAttribute('aria-selected', 'false');
        mRightBtn.setAttribute('aria-selected', 'true');
        leftPage.classList.add('is-mobile-hidden');
        rightPage.classList.remove('is-mobile-hidden');
      }
      bringIntoView(candidateBox);
    });

    // 保存済み仮説（現在有効な仮説と撤回済みを分けて見やすく表示）
    const hyps = itState.hypotheses || [];
    const activeHyps = hyps.filter((h) => !h.withdrawn);
    const withdrawnHyps = hyps.filter((h) => h.withdrawn);

    if (activeHyps.length === 0) {
      const emptyH = document.createElement('p');
      emptyH.style.fontSize = '0.86rem';
      emptyH.style.color = 'var(--text-secondary)';
      emptyH.textContent =
        '手がかりをつなげると、本人に尋ねたいことを整理できます。考えがまとまらないときも、そのまま相談できます。';
      rightPage.appendChild(emptyH);
    } else {
      for (const h of activeHyps) {
        const hBox = document.createElement('article');
        hBox.dataset.hypothesis = h.hypothesisId;
        hBox.style.padding = '0.75rem';
        hBox.style.border = h.hypothesisId === itState.activeHypothesisId ? '2px solid var(--border-gold)' : '1px solid var(--border-subtle)';
        hBox.style.borderRadius = '5px';
        hBox.style.marginBottom = '0.75rem';
        hBox.style.backgroundColor = 'var(--bg-surface-alt)';

        const statusLine = document.createElement('div');
        statusLine.style.display = 'flex';
        statusLine.style.justifyContent = 'space-between';
        statusLine.style.alignItems = 'center';
        statusLine.style.flexWrap = 'wrap';
        statusLine.style.gap = '0.35rem';
        statusLine.style.marginBottom = '0.35rem';

        const stBadge = document.createElement('span');
        stBadge.className =
          h.status === 'accepted' || h.status === 'partiallyAccepted'
            ? 'badge badge-moss'
            : h.status === 'rejected'
              ? 'badge'
              : 'badge badge-gold';
        if (h.status === 'rejected') {
          stBadge.style.borderColor = 'var(--accent-warn)';
          stBadge.style.color = 'var(--accent-warn)';
        }
        stBadge.textContent = `${HYP_STATUS_LABELS[h.status] || h.status}（第${h.revision || 1}版）`;
        statusLine.appendChild(stBadge);

        if (!h.claim) {
          const noteBadge = document.createElement('span');
          noteBadge.className = 'badge';
          noteBadge.textContent = '自由記述メモ';
          statusLine.appendChild(noteBadge);
        }
        hBox.appendChild(statusLine);

        const hTitle = document.createElement('strong');
        hTitle.style.display = 'block';
        hTitle.textContent = h.hypothesisText;
        hBox.appendChild(hTitle);

        if (h.description) {
          const hDesc = document.createElement('p');
          hDesc.style.margin = '0.2rem 0 0.4rem';
          hDesc.style.fontSize = '0.83rem';
          hDesc.textContent = h.description;
          hBox.appendChild(hDesc);
        }

        const evTitles = (h.evidenceIds || []).map((id) => infoMap[id]?.title || id);
        const evP = document.createElement('p');
        evP.style.margin = '0 0 0.25rem';
        evP.style.fontSize = '0.8rem';
        evP.textContent = `選んだ根拠：${evTitles.length > 0 ? evTitles.join(' ／ ') : 'なし'}`;
        hBox.appendChild(evP);

        if (h.counterEvidenceIds?.length) {
          const ceTitles = h.counterEvidenceIds.map((id) => infoMap[id]?.title || id);
          const ceP = document.createElement('p');
          ceP.style.margin = '0 0 0.25rem';
          ceP.style.fontSize = '0.8rem';
          ceP.style.color = 'var(--accent-warn)';
          ceP.textContent = `気に留めておきたいこと：${ceTitles.join(' ／ ')}`;
          hBox.appendChild(ceP);
        }

        if (h.playerNote) {
          const memoP = document.createElement('p');
          memoP.style.margin = '0 0 0.25rem';
          memoP.style.fontSize = '0.8rem';
          memoP.style.color = 'var(--text-secondary)';
          memoP.textContent = `メモ：${h.playerNote}`;
          hBox.appendChild(memoP);
        }

        if (h.questionToClient) {
          const qP = document.createElement('p');
          qP.style.margin = '0 0 0.25rem';
          qP.style.fontSize = '0.82rem';
          qP.style.fontFamily = 'var(--font-serif)';
          qP.textContent = h.hasCustomQuestion
            ? `自分の質問メモ（自由記述・自動回答なし）：${h.questionToClient}`
            : `バルドさんへの質問：${h.questionToClient}`;
          hBox.appendChild(qP);
        }
        if (h.freeQuestionNote && !h.hasCustomQuestion) {
          const fqNote = document.createElement('p');
          fqNote.style.margin = '0 0 0.35rem';
          fqNote.style.fontSize = '0.8rem';
          fqNote.style.color = 'var(--text-secondary)';
          fqNote.textContent = `自分の質問メモ：${h.freeQuestionNote}`;
          hBox.appendChild(fqNote);
        }

        if (h.clientResponse?.text) {
          const respBox = document.createElement('blockquote');
          respBox.style.margin = '0.35rem 0 0.45rem';
          respBox.style.padding = '0.45rem 0.65rem';
          respBox.style.borderLeft = '3px solid var(--border-gold)';
          respBox.style.backgroundColor = 'var(--bg-surface)';
          respBox.style.fontFamily = 'var(--font-serif)';
          respBox.style.fontSize = '0.86rem';
          respBox.textContent = `バルド：${h.clientResponse.text}`;
          if (h.clientResponse.addedCondition) {
            const condSpan = document.createElement('span');
            condSpan.style.display = 'block';
            condSpan.style.fontSize = '0.78rem';
            condSpan.style.marginTop = '0.2rem';
            condSpan.style.color = 'var(--text-secondary)';
            condSpan.textContent = `大切にしたいこと：${h.clientResponse.addedCondition}`;
            respBox.appendChild(condSpan);
          }
          hBox.appendChild(respBox);
        }

        const actRow = document.createElement('div');
        actRow.style.display = 'flex';
        actRow.style.flexWrap = 'wrap';
        actRow.style.gap = '0.35rem';
        actRow.style.marginTop = '0.4rem';

        if (h.claim) {
          const askBtn = document.createElement('button');
          askBtn.type = 'button';
          askBtn.className = 'btn btn-primary btn-sm';
          askBtn.textContent = h.clientResponse ? 'バルドさんに再確認する' : 'この見方をバルドさんに尋ねる';
          askBtn.addEventListener('click', () => {
            const result = evaluateHypothesisAgainstBaldo(h, stateManager.getInteractive());
            stateManager.recordHypothesisClientCheck(h.hypothesisId, result);
            renderInteractiveSpread();
            const updated = Array.from(spread.querySelectorAll('article')).find(el => el.dataset.hypothesis === h.hypothesisId);
            if (updated) bringIntoView(updated);
          });
          actRow.appendChild(askBtn);
        }

        const revBtn = document.createElement('button');
        revBtn.type = 'button';
        revBtn.className = 'btn btn-sm';
        revBtn.textContent = '修正・根拠編集';
        revBtn.addEventListener('click', () => openReviseHypothesisModal(h, collectedIds, infoMap, claimCatalog));
        actRow.appendChild(revBtn);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger btn-sm';
        delBtn.textContent = '撤回';
        delBtn.addEventListener('click', () => {
          stateManager.withdrawHypothesis(h.hypothesisId, 'プレイヤーが仮説を撤回');
          showToast('仮説を撤回し、記録を履歴へ移しました');
          renderInteractiveSpread();
        });
        actRow.appendChild(delBtn);

        hBox.appendChild(actRow);

        // P1: 過去の改訂・本人回答の履歴を読み返せるようにする
        if (h.revisionHistory?.length > 1) {
          const hist = document.createElement('details');
          hist.style.marginTop = '0.45rem';
          hist.style.fontSize = '0.78rem';
          const sum = document.createElement('summary');
          sum.textContent = `過去の仮説と確認の履歴（${h.revisionHistory.length}件）`;
          hist.appendChild(sum);
          const ul = document.createElement('ul');
          ul.style.margin = '0.3rem 0 0';
          ul.style.paddingLeft = '1.1rem';
          for (const entry of h.revisionHistory) {
            const li = document.createElement('li');
            li.style.marginBottom = '0.2rem';
            const label = HYP_STATUS_LABELS[entry.status || entry.previousStatus] || entry.status || '';
            const prevTxt = entry.hypothesisText ? ` 「${entry.hypothesisText}」` : '';
            const respTxt = entry.response ? ` → ${entry.response}` : entry.clientResponse?.text ? ` → 当時の返答：${entry.clientResponse.text}` : '';
            const noteTxt = entry.note ? `（${entry.note}）` : '';
            li.textContent = `[第${entry.revision || 1}版] ${entry.action} ${label}${prevTxt}${noteTxt}${respTxt}`;
            ul.appendChild(li);
          }
          hist.appendChild(ul);
          hBox.appendChild(hist);
        }

        rightPage.appendChild(hBox);
      }
    }

    if (withdrawnHyps.length > 0) {
      const wDet = document.createElement('details');
      wDet.style.marginBottom = '0.8rem';
      wDet.style.fontSize = '0.8rem';
      wDet.style.color = 'var(--text-secondary)';
      const wSum = document.createElement('summary');
      wSum.textContent = `撤回した仮説の履歴（${withdrawnHyps.length}件）`;
      wDet.appendChild(wSum);
      const wUl = document.createElement('ul');
      wUl.style.paddingLeft = '1.1rem';
      for (const wh of withdrawnHyps) {
        const li = document.createElement('li');
        li.textContent = `${wh.hypothesisText}${wh.clientResponse?.text ? ` ／ 当時の返答：${wh.clientResponse.text}` : ''}`;
        wUl.appendChild(li);
      }
      wDet.appendChild(wUl);
      rightPage.appendChild(wDet);
    }

    const goPropRow = document.createElement('div');
    goPropRow.style.marginTop = '0.85rem';
    goPropRow.style.display = 'flex';
    goPropRow.style.gap = '0.5rem';
    goPropRow.style.flexWrap = 'wrap';
    const goPropBtn = document.createElement('button');
    goPropBtn.type = 'button';
    goPropBtn.className = 'btn btn-primary btn-sm';
    goPropBtn.textContent = 'バルドさんとの相談（提案）へ →';
    goPropBtn.addEventListener('click', () => navigate('proposal'));
    goPropRow.appendChild(goPropBtn);
    rightPage.appendChild(goPropRow);

    spread.append(leftPage, rightPage);
    if (selectedCards.size >= 2 && mobileInteractiveTab === 'right' && !activeHyps.length) {
      renderCandidates([...selectedCards]);
    }
  }

  function openReviseHypothesisModal(h, collectedIds, infoMap, claimCatalog) {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '0.55rem';

    const lblClaim = document.createElement('label');
    lblClaim.textContent = '仮説の主張（構造化された解釈）';
    const claimSel = document.createElement('select');
    claimSel.style.width = '100%';
    claimSel.style.padding = '0.4rem';

    const optNone = document.createElement('option');
    optNone.value = '__free__';
    optNone.textContent = '（解釈を確定しない自由メモとして扱う）';
    claimSel.appendChild(optNone);

    let currentCatKey = '__free__';
    for (const [k, entry] of Object.entries(claimCatalog)) {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = entry.title;
      claimSel.appendChild(opt);
      if (h.claim?.interpretation === entry.claim.interpretation) {
        currentCatKey = k;
      }
    }
    claimSel.value = currentCatKey;

    const lblText = document.createElement('label');
    lblText.textContent = '仮説の見出し（内容を書き換えると自由メモ扱いになります）';
    const textInput = document.createElement('input');
    textInput.type = 'text';
    textInput.value = h.hypothesisText;
    textInput.style.width = '100%';
    textInput.style.padding = '0.4rem';

    const lblQ = document.createElement('label');
    lblQ.textContent = '正式な確認質問（構造化解釈に連動・自動判定用）';
    const qInput = document.createElement('input');
    qInput.type = 'text';
    qInput.readOnly = true;
    qInput.value = currentCatKey !== '__free__' ? claimCatalog[currentCatKey]?.questionToClient || '' : '（自由メモのため構造化質問なし）';
    qInput.style.width = '100%';
    qInput.style.padding = '0.4rem';
    qInput.style.backgroundColor = 'var(--bg-surface)';
    qInput.style.color = 'var(--text-secondary)';

    const lblFreeQ = document.createElement('label');
    lblFreeQ.textContent = '自分の質問メモ（自由記述・自動回答は生成しません）';
    const freeQInput = document.createElement('input');
    freeQInput.type = 'text';
    freeQInput.placeholder = '自分で書き留めたい問いかけがあれば記入…';
    freeQInput.value = h.hasCustomQuestion ? h.questionToClient || '' : h.freeQuestionNote || '';
    freeQInput.style.width = '100%';
    freeQInput.style.padding = '0.4rem';

    claimSel.addEventListener('change', () => {
      const entry = claimCatalog[claimSel.value];
      if (entry) {
        textInput.value = entry.title;
        qInput.value = entry.questionToClient;
      } else {
        qInput.value = '（自由メモのため構造化質問なし）';
      }
    });

    const lblNote = document.createElement('label');
    lblNote.textContent = '自由記述メモ（プレイヤー自身の考え・自動判定の対象外）';
    const noteInput = document.createElement('textarea');
    noteInput.rows = 2;
    noteInput.value = h.playerNote || h.unknownNotes || '';
    noteInput.style.width = '100%';
    noteInput.style.padding = '0.4rem';

    const lblReason = document.createElement('label');
    lblReason.textContent = '修正の理由（任意）';
    const reasonInput = document.createElement('input');
    reasonInput.type = 'text';
    reasonInput.placeholder = '例：本人の話を聞いて見方を改めた';
    reasonInput.style.width = '100%';
    reasonInput.style.padding = '0.4rem';

    const lblEv = document.createElement('span');
    lblEv.textContent = '根拠カードの追加・削除（変更時は再確認になります）';
    const evWrap = document.createElement('div');
    evWrap.style.display = 'grid';
    evWrap.style.gap = '0.25rem';
    evWrap.style.maxHeight = '10rem';
    evWrap.style.overflowY = 'auto';
    const checked = new Set(h.evidenceIds || []);
    for (const cid of collectedIds) {
      const card = infoMap[cid];
      if (!card) continue;
      const row = document.createElement('label');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.gap = '0.4rem';
      row.style.fontSize = '0.85rem';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = checked.has(cid);
      cb.addEventListener('change', () => {
        if (cb.checked) checked.add(cid);
        else checked.delete(cid);
      });
      row.append(cb, document.createTextNode(card.title));
      evWrap.appendChild(row);
    }

    box.append(lblClaim, claimSel, lblText, textInput, lblQ, qInput, lblFreeQ, freeQInput, lblNote, noteInput, lblReason, reasonInput, lblEv, evWrap);

    openModal({
      title: '仮説の見直し・根拠編集',
      contentNode: box,
      actions: [
        { label: 'キャンセル', onClick: () => {} },
        {
          label: '変更を保存する',
          variant: 'primary',
          onClick: () => {
            const selectedEntry = claimCatalog[claimSel.value] || null;
            const trimmedTitle = textInput.value.trim();
            // 見出しを構造化解釈の文面から書き換えた場合は自由メモ扱いとし、文章と解釈の矛盾を防ぐ
            const nextClaim =
              selectedEntry && trimmedTitle === selectedEntry.title ? { ...selectedEntry.claim } : null;

            stateManager.reviseHypothesis(h.hypothesisId, {
              hypothesisText: trimmedTitle || h.hypothesisText,
              claim: nextClaim,
              questionId: nextClaim ? selectedEntry.questionId : null,
              questionToClient: nextClaim ? selectedEntry.questionToClient : '',
              freeQuestionNote: freeQInput.value.trim(),
              hasCustomQuestion: !nextClaim && Boolean(freeQInput.value.trim()),
              evidenceIds: [...checked],
              playerNote: noteInput.value,
              note: reasonInput.value.trim() || '仮説・根拠を見直した'
            });
            renderInteractiveSpread();
          }
        }
      ]
    });
  }

  function renderArchiveSpread() {
    tabs.hidden = false;
    mobileSpreadTabs.hidden = true;
    tabs.textContent = '';
    for (const ep of episodes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ledger-tab';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', ep.id === selectedEpId ? 'true' : 'false');
      btn.textContent = `第${ep.number}話`;
      btn.addEventListener('click', () => {
        selectedEpId = ep.id;
        renderArchiveSpread();
      });
      tabs.appendChild(btn);
    }

    spread.textContent = '';
    const ep = engine.getEpisode(selectedEpId) || episodes[0];
    const isRead = readEpisodes.includes(ep.id);
    const item = engine.getItemForEpisode(ep.id);

    const leftPage = document.createElement('div');
    leftPage.className = 'ledger-page';
    const rightPage = document.createElement('div');
    rightPage.className = 'ledger-page';

    if (!isRead) {
      const leftH = document.createElement('h2');
      leftH.className = 'ledger-page-heading';
      leftH.textContent = `第${ep.number}話「${ep.title}」`;
      leftPage.appendChild(leftH);

      const p1 = document.createElement('p');
      p1.textContent = 'このページはまだ白紙です。';
      const p2 = document.createElement('p');
      p2.style.color = 'var(--text-secondary)';
      p2.style.fontSize = '0.9rem';
      p2.textContent = '物語を最初から最後まで読み終えると、依頼人の背景や暮らしの記録がここに記されます。';
      leftPage.append(p1, p2);

      const readBtn = document.createElement('button');
      readBtn.type = 'button';
      readBtn.className = 'btn btn-primary btn-sm';
      readBtn.textContent = `第${ep.number}話を開く`;
      readBtn.addEventListener('click', () => {
        if (ep.id === 'ep01') return openFirstChapter(engine, stateManager, navigate);
        const firstScene = engine.getEpisodeScenes(ep.id)[0];
        if (firstScene) {
          navigate('novel', { episodeId: ep.id, sceneId: firstScene.id, eventIndex: 0 });
        }
      });
      leftPage.appendChild(readBtn);

      const rightH = document.createElement('h2');
      rightH.className = 'ledger-page-heading';
      rightH.textContent = '記録欄';
      rightPage.appendChild(rightH);

      const pRight = document.createElement('p');
      pRight.style.color = 'var(--text-muted)';
      pRight.textContent = '（未読のため非表示）';
      rightPage.appendChild(pRight);

      spread.append(leftPage, rightPage);
      return;
    }

    const prof = item?.ledgerProfile;
    let displayClient = prof?.clientName || ep.client;
    if (ep.id === 'ep11' && !unlockedSecrets.includes('secret_mio_name')) {
      displayClient = '受付嬢';
    } else if (ep.id === 'ep12' && !unlockedSecrets.includes('secret_theo_name')) {
      displayClient = '僕';
    }

    const leftH = document.createElement('h2');
    leftH.className = 'ledger-page-heading';
    leftH.textContent = `第${ep.number}話「${ep.title}」`;
    leftPage.appendChild(leftH);

    const dlLeft = document.createElement('dl');
    dlLeft.className = 'ledger-dl';
    addField(dlLeft, '依頼人・人物', displayClient);
    addField(dlLeft, '年齢', prof?.age || '未確定');
    addField(dlLeft, '職業・立場', prof?.occupation || '―');
    addField(dlLeft, '依頼内容', prof?.request || ep.request || '―');
    addField(dlLeft, '本人の希望', prof?.clientWish || '―');
    addField(dlLeft, '生活背景', prof?.background || '―');
    addField(dlLeft, '心身の状態', prof?.condition || '―');
    leftPage.appendChild(dlLeft);

    const rightH = document.createElement('h2');
    rightH.className = 'ledger-page-heading';
    rightH.textContent = '資源・経過・次の予定';
    rightPage.appendChild(rightH);

    const dlRight = document.createElement('dl');
    dlRight.className = 'ledger-dl';
    if (prof?.humanResources?.length) addField(dlRight, '人的資源', createTagsNode(prof.humanResources));
    if (prof?.materialResources?.length) addField(dlRight, '物的資源・環境', createTagsNode(prof.materialResources));
    addField(dlRight, '引き受けたこと', prof?.accepted || '―');
    addField(dlRight, '試したこと', prof?.tried || '―');
    addField(dlRight, 'できたこと', prof?.achieved || '―');
    addField(dlRight, 'まだ難しいこと', prof?.stillDifficult || '―');
    addField(dlRight, '本人の反応', prof?.reaction || '―');
    addField(dlRight, '希望の変化', prof?.wishChange || '―');

    const plans = prof?.nextPlans ?? ep.next_plans ?? [];
    if (plans.length === 0) {
      const blank = document.createElement('span');
      blank.className = 'ledger-blank-line';
      blank.setAttribute('aria-label', '空欄');
      blank.textContent = '　';
      addField(dlRight, '次の予定', blank);
    } else if (plans.length === 1) {
      addField(dlRight, '次の予定', plans[0]);
    } else {
      const ul = document.createElement('ul');
      ul.style.margin = '0';
      ul.style.paddingLeft = '1.2rem';
      for (const pText of plans) {
        const li = document.createElement('li');
        li.textContent = pText;
        ul.appendChild(li);
      }
      addField(dlRight, '次の予定', ul);
    }
    rightPage.appendChild(dlRight);

    const readBtn = document.createElement('button');
    readBtn.type = 'button';
    readBtn.className = 'btn btn-sm';
    readBtn.style.marginTop = '0.85rem';
    readBtn.textContent = 'この話を読み返す';
    readBtn.addEventListener('click', () => {
      if (ep.id === 'ep01') return openFirstChapter(engine, stateManager, navigate);
      const firstScene = engine.getEpisodeScenes(ep.id)[0];
      if (firstScene) {
        navigate('novel', { episodeId: ep.id, sceneId: firstScene.id, eventIndex: 0 });
      }
    });
    rightPage.appendChild(readBtn);

    spread.append(leftPage, rightPage);
  }

  function updateModeView() {
    btnArchive.setAttribute('aria-pressed', activeMode === 'archive' ? 'true' : 'false');
    btnInteractive.setAttribute('aria-pressed', activeMode === 'interactive' ? 'true' : 'false');
    if (activeMode === 'interactive') {
      renderInteractiveSpread();
    } else {
      renderArchiveSpread();
    }
  }

  btnArchive.addEventListener('click', () => {
    activeMode = 'archive';
    updateModeView();
  });
  btnInteractive.addEventListener('click', () => {
    activeMode = 'interactive';
    updateModeView();
  });

  updateModeView();
  container.appendChild(frame);
}
