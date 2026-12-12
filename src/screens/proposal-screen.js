import { paintPortrait } from '../components/scene-canvas.js';
import { discoveries } from '../core/discoveries.js';
import { evaluateSeasideReadiness } from '../core/state-manager.js';

const RESOURCE_LABELS_JA = {
  alternative_transport: '仲間の送迎・代替移動手段',
  companion_support: '同行者・介助',
  adapted_tools: '釣り道具の調整・固定具',
  activity_location: '釣り場・休憩場所'
};

/**
 * P0-02 & P0-08 & P0-A/B: 提案評価ロジック（純粋関数としてテスト可能）
 * - 帳簿で合意/一部同意を得た有効な仮説を反映し、否定・撤回済み仮説は使用しない
 * - 個別資源の確認状態（verificationStatus）と利用可能性（availability / conditionMet）を区別する
 * - 本人の最新の意思（positive / negative / deferred / unknown）を過去の肯定発言で上書きしない
 */
export function evaluateProposalChoice(proposalId, interactiveState) {
  const flags = interactiveState.flags || {};
  const readiness = evaluateSeasideReadiness(interactiveState);

  // 否定済み・撤回済み・旧版の仮説を除外して、有効な合意済み仮説のみ抽出
  const validHyps = (interactiveState.hypotheses || []).filter(
    (h) =>
      !h.withdrawn &&
      h.status !== 'rejected' &&
      h.status !== 'withdrawn' &&
      (h.status === 'accepted' || h.status === 'partiallyAccepted') &&
      h.claim !== null &&
      (!h.clientResponse || h.clientResponse.forRevision === h.revision)
  );
  const validInterpretations = new Set(validHyps.map((h) => h.claim?.interpretation).filter(Boolean));
  const usedLedgerHypotheses = validHyps.length > 0;

  const knowsSeaWish = readiness.preferencePositive;
  const prefValue = readiness.preference;
  const safetyChecked = readiness.safetyChecked;
  const altVerified = readiness.allSeasideResourcesReady;

  function seaWishDeniedResult() {
    if (prefValue === 'negative') {
      return {
        status: '不成立（本人が現在は希望しない）',
        line: '「今は海へ行く気にはなれねえって話したばかりだろう？　昔の話を持ち出して、勝手に話を進めないでくれ」',
        epilogueId: null,
        needsReinvestigation: true,
        usedLedgerHypotheses
      };
    }
    if (prefValue === 'deferred') {
      return {
        status: '保留中（本人が判断を保留）',
        line: '「海へ行くかどうかは、今はまだ答えを出さねえでおきたいんだ。気持ちが定まるまで待ってくれ」',
        epilogueId: null,
        needsReinvestigation: true,
        usedLedgerHypotheses
      };
    }
    return {
      status: '拒否・本人希望未確認',
      line: '「別の移動手段って……俺が今も海へ行きたいかなんて、ちゃんとは話してないだろう？　勝手に話を進めないでくれ」',
      epilogueId: null,
      needsReinvestigation: true,
      usedLedgerHypotheses
    };
  }

  function resourceBlockedResult() {
    const blocked = readiness.blockedResources;
    const unavailableOnes = blocked.filter((b) => b.availability === 'unavailable');
    const conditionalOnes = blocked.filter((b) => b.availability === 'conditional' && !b.conditionMet);
    if (unavailableOnes.length > 0) {
      const names = unavailableOnes.map((b) => RESOURCE_LABELS_JA[b.resourceId] || b.resourceId).join('・');
      return {
        status: '見直しが必要（利用不可の資源あり）',
        line: `「${names}が使えなくなったんじゃ、今のまま海へ行く計画は無理があるな。別のやり方を一緒に考え直してくれ」`,
        epilogueId: null,
        needsReinvestigation: true,
        usedLedgerHypotheses
      };
    }
    if (conditionalOnes.length > 0) {
      const names = conditionalOnes
        .map((b) => `${RESOURCE_LABELS_JA[b.resourceId] || b.resourceId}${b.conditionNote ? `（条件：${b.conditionNote}）` : ''}`)
        .join('・');
      return {
        status: '保留・条件未達成',
        line: `「${names}の条件がまだ整ってねえだろう？　その条件を確かめてからまた相談しよう」`,
        epilogueId: null,
        needsReinvestigation: true,
        usedLedgerHypotheses
      };
    }
    return {
      status: '保留・資源未確認',
      line: '「海へ行く別の方法って言ってもな、誰が送ってくれるのか、釣り竿や足場はどうするのか、本当にできるのか確かめてから話してくれよ」',
      epilogueId: null,
      needsReinvestigation: true,
      usedLedgerHypotheses
    };
  }

  if (proposalId === 'unilateral_give_up') {
    return {
      status: '拒否',
      line: '「ちょっと待ってくれ。危ないかどうかは俺もわかってる。だが、あんたに『もう諦めろ』って決めつけられる筋合いはねえよ」',
      epilogueId: null,
      needsReinvestigation: true,
      usedLedgerHypotheses
    };
  }

  if (proposalId === 'proposal_a') {
    if (!safetyChecked) {
      return {
        status: '部分的承認（要確認）',
        line: '「相談を続けてくれるのはありがたい。……ただ、俺の練習場の記録、あんた自身はまだ確かめてねえだろう？　それを見た上で話そうや」',
        epilogueId: null,
        needsReinvestigation: true,
        usedLedgerHypotheses
      };
    }
    const line = validInterpretations.has('drive_safety_consult')
      ? '「帳簿にまでまとめて、俺の身体と安全のことを正面から話してくれたな。すぐに乗れるとは思わねえが、魔導技師や治癒術師と相談を続けるなら、俺も向き合うよ」'
      : '「ああ、試運転の記録は悔しいが事実だ。すぐに乗れるとは思わねえが、魔導技師や治癒術師と相談を続けられるなら、俺も向き合うよ」';
    return {
      status: '合意（専門家との相談継続）',
      line,
      epilogueId: 'epilogue_workshop_a',
      needsReinvestigation: false,
      usedLedgerHypotheses
    };
  }

  if (proposalId === 'proposal_b') {
    if (!knowsSeaWish) return seaWishDeniedResult();
    if (!altVerified) return resourceBlockedResult();
    const baseNote =
      validInterpretations.has('sea_core_meaning') || validInterpretations.has('alternative_participation')
        ? '「『海で過ごす時間そのものが大事なんじゃないか』って、あんたが帳簿に書き留めてくれた話は妙に腑に落ちたよ。あいつの運転は荒いが、そこまで準備してくれたんなら一度乗ってみるか」'
        : '「……あいつが迎えに来てくれて、道具も工夫できるってのか。まあ、車のことはまだ俺も手放しちゃいねえが、まずは一度海へ行ってみるのも悪くねえか」';
    return {
      status: '合意（代替移動手段の活用）',
      line: baseNote,
      epilogueId: 'epilogue_seaside_b',
      needsReinvestigation: false,
      usedLedgerHypotheses
    };
  }

  if (proposalId === 'proposal_c') {
    if (!knowsSeaWish) return seaWishDeniedResult();
    if (!altVerified) return resourceBlockedResult();
    if (!safetyChecked) {
      return {
        status: '修正希望・安全確認不足',
        line: '「並行して考えるってのは悪くねえが、肝心の試運転の記録をまだ見てねえんだろう？　そこを曖昧にしたままじゃ納得できねえな」',
        epilogueId: null,
        needsReinvestigation: true,
        usedLedgerHypotheses
      };
    }

    let line;
    if (usedLedgerHypotheses) {
      line = flags.heardFamilyConcerns
        ? '「あんたと帳簿を見ながら整理して、ようやく吹っ切れたよ。ミラもノアも待ってるし、あいつが何度も迎えに来てくれてたのも知ってる。車の相談も続けてくれるってんなら、一度くらい乗せてもらってもいいかな」'
        : '「帳簿で俺の思いや安全のことを一緒に整理してくれた上で言ってくれるなら……まあ、乗れるようになるまで家で待ってる必要もねえか。一度、海へ行ってみよう」';
    } else {
      line =
        '「段取りはよく調べてくれたみてえだな。ただ、俺が何を大事にしてるかは、折を見てまたゆっくり帳簿にも付き合ってくれ。……車の相談も続けてくれるなら、一度、海へ行ってみよう」';
    }

    return {
      status: '合意・条件付き承認',
      line,
      epilogueId: 'epilogue_seaside_c',
      needsReinvestigation: false,
      usedLedgerHypotheses
    };
  }

  // proposal_d（判断保留：仮説や情報収集を強制しない）
  const pauseLine = validInterpretations.has('pause_decision')
    ? '「急いで結論を出さなくていいって、帳簿の方でも受け止めてくれたよな。今日は青い起動石を持って帰って、ばあさんともゆっくり話してみるよ」'
    : '「そうか……急かさないでくれて助かる。今日はまだ答えが出ねえ。もう少し、自分で考えてみてからまたギルドに行くよ」';
  return {
    status: '保留',
    line: pauseLine,
    epilogueId: 'epilogue_pause_d',
    needsReinvestigation: false,
    usedLedgerHypotheses
  };
}

/**
 * 第1話 体験モード：支援計画の相談と提案画面（P0-02 / P0-06 / P1 第14項）
 * - ロード時は保存済み lastProposalResult を忠実に復元し、再計算で上書きしない
 * - 選択肢には開発用IDではなく主人公が実際に語る言葉を表示する
 */
export async function renderProposalScreen(
  container,
  { interactiveData, engine, stateManager, assetManager, audioManager, navigate }
) {
  stateManager.saveInteractivePosition('ep01-int-04', 'ep01-int-04-e001', 'proposal', null);
  const itState = stateManager.getInteractive();
  const flags = itState.flags;
  const readiness = evaluateSeasideReadiness(itState);
  const validHyps = stateManager.getActiveValidHypotheses();
  const { fishing: knowsSea, travel } = discoveries(itState.collectedInformation);
  const proposals = interactiveData.proposals.filter(p => (knowsSea && travel) || !['proposal_b', 'proposal_c'].includes(p.id));

  const viewport = document.createElement('section');
  viewport.className = 'inv-viewport';
  viewport.setAttribute('aria-labelledby', 'prop-heading');

  const frame = document.createElement('div');
  frame.className = 'inv-frame consultation proposal';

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
  b2.textContent = 'バルドさんとの相談';
  meta.append(b1, b2);

  const navRow = document.createElement('div');
  navRow.style.display = 'flex';
  navRow.style.gap = '0.35rem';
  navRow.style.flexWrap = 'wrap';

  const btnInv = document.createElement('button');
  btnInv.type = 'button';
  btnInv.className = 'hud-btn';
  btnInv.textContent = '調査へ戻る';
  btnInv.addEventListener('click', () => navigate('investigation'));

  const btnLedger = document.createElement('button');
  btnLedger.type = 'button';
  btnLedger.className = 'hud-btn';
  btnLedger.textContent = '帳簿を見直す';
  btnLedger.addEventListener('click', () => {
    stateManager.setReturnTarget({ route: 'proposal' });
    navigate('ledger', { episodeId: 'ep01', mode: 'interactive' });
  });

  const btnHub = document.createElement('button');
  btnHub.type = 'button';
  btnHub.className = 'hud-btn';
  btnHub.textContent = 'ギルド拠点へ';
  btnHub.addEventListener('click', () => navigate('hub'));

  navRow.append(btnInv, btnLedger, btnHub);
  topBar.append(meta, navRow);
  frame.appendChild(topBar);

  // ビジュアルステージ
  const stage = document.createElement('div');
  stage.className = 'novel-stage';
  stage.style.minHeight = '290px';
  stage.style.maxHeight = '350px';

  const bgLayer = document.createElement('div');
  bgLayer.className = 'novel-visual-layer';
  const bgPath = await assetManager.resolveImagePath('bg_baldo_home');
  if (bgPath) {
    const img = document.createElement('img');
    img.src = bgPath;
    img.alt = 'バルドの自宅';
    img.className = 'novel-bg-media';
    bgLayer.appendChild(img);
  } else {
    bgLayer.appendChild(assetManager.createFallbackBackgroundSvg('residential'));
  }
  stage.appendChild(bgLayer);

  const charLayer = document.createElement('div');
  charLayer.className = 'novel-character-slot';
  charLayer.style.bottom = '4%';
  charLayer.style.height = '86%';
  const pFrame = document.createElement('div');
  pFrame.className = 'novel-portrait-frame pos-center is-speaking';
  const react = expression => paintPortrait(pFrame, engine.getCharacter('baldo'), assetManager, 'バルド', expression);
  react('serious');
  charLayer.appendChild(pFrame);
  stage.appendChild(charLayer);
  frame.appendChild(stage);

  const panel = document.createElement('div');
  panel.className = 'parchment-panel';

  const h1 = document.createElement('h1');
  h1.id = 'prop-heading';
  h1.className = 'page-title';
  h1.textContent = 'これからのことを話す';
  panel.appendChild(h1);

  const statusWrap = document.createElement('div');
  statusWrap.className = 'ledger-cards';
  statusWrap.style.marginBottom = '0.9rem';

  const prefLabel =
    readiness.preferencePositive
      ? '✓ 本人の海への言葉（希望あり）'
      : readiness.preference === 'negative'
        ? '本人の現在の意思：海を希望しない'
        : readiness.preference === 'deferred'
          ? '本人の現在の意思：判断保留中'
          : '未確認：本人の海への言葉';

  const resBlocked = readiness.blockedResources;
  const resStatusLabel = readiness.allSeasideResourcesReady
    ? '✓ 送迎・道具・場所（利用可能）'
    : resBlocked.some((b) => b.availability === 'unavailable')
      ? `利用不可あり：${resBlocked.filter((b) => b.availability === 'unavailable').map((b) => RESOURCE_LABELS_JA[b.resourceId] || b.resourceId).join('／')}`
      : resBlocked.some((b) => b.availability === 'conditional' && !b.conditionMet)
        ? '条件付き資源（未達成の条件あり）'
        : '未確認：送迎・道具・場所の実現性';

  const statusChips = [
    { ok: readiness.safetyChecked, label: readiness.safetyChecked ? '✓ 練習場の記録（安全）' : '未確認：練習場の記録（安全）' },
    { ok: readiness.preferencePositive, label: knowsSea ? prefLabel : '未確認：運転を再開したい理由' },
    { ok: flags.heardFamilyConcerns, label: flags.heardFamilyConcerns ? '✓ 家族・仲間の話' : '未確認：ご家族の話' },
    { ok: readiness.allSeasideResourcesReady, label: travel ? resStatusLabel : '暮らしの手がかりを探す' },
    { ok: validHyps.length > 0, label: validHyps.length > 0 ? `✓ 帳簿で確認済みの考え（${validHyps.length}件）` : '未確認：帳簿の確認はまだ' }
  ];
  for (const fp of statusChips) {
    const s = document.createElement('span');
    s.className = fp.ok ? 'badge badge-moss' : 'badge';
    s.textContent = fp.label;
    statusWrap.appendChild(s);
  }
  const checks = document.createElement('details');
  const checksTitle = document.createElement('summary');
  checksTitle.textContent = '相談の前に確認したこと';
  checks.append(checksTitle, statusWrap);
  panel.appendChild(checks);

  const invalidBanner = document.createElement('div');
  invalidBanner.className = 'phase-notice';
  invalidBanner.hidden = true;
  panel.appendChild(invalidBanner);

  const reactionBox = document.createElement('div');
  reactionBox.className = 'hub-dialogue-box';
  reactionBox.style.marginBottom = '1rem';
  const rSpeaker = document.createElement('span');
  rSpeaker.className = 'hub-speaker';
  rSpeaker.textContent = 'バルド（現在の相談）';
  const rStatus = document.createElement('span');
  rStatus.className = 'badge badge-gold';
  rStatus.style.marginLeft = '0.5rem';
  rStatus.hidden = true;
  const rLine = document.createElement('p');
  rLine.className = 'hub-line';
  rLine.textContent = '「……それで、あんたはこれからどうするのがいいと思うんだ？　遠慮なく話してみてくれ」';
  const rNextActions = document.createElement('div');
  rNextActions.style.marginTop = '0.75rem';
  rNextActions.style.display = 'flex';
  rNextActions.style.gap = '0.5rem';
  rNextActions.style.flexWrap = 'wrap';
  reactionBox.append(rSpeaker, rStatus, rLine, rNextActions);
  rLine.setAttribute('aria-live','polite');
  panel.appendChild(reactionBox);
  if (!knowsSea || !travel) {
    const hint = document.createElement('p');
    hint.className = 'visit-guide';
    hint.textContent = '暮らしの中で見つけた手がかりによって、提案できることが増えます。今は決めずにおくこともできます。';
    panel.appendChild(hint);
  }

  function showReaction(res) {
    const curState = stateManager.getInteractive();
    const authCheck = res.epilogueId
      ? stateManager.canEnterEpilogue(res.epilogueId, interactiveData, { allowReplay: false })
      : { allowed: false, reason: 'no_epilogue' };
    const isInvalidatedAgreement = Boolean(
      res.epilogueId && (!authCheck.allowed || res.agreementValid === false || curState.planStatus === 'invalidated')
    );

    react(isInvalidatedAgreement ? 'anxious' : res.status.startsWith('合意') ? 'smile'
      : res.status === '拒否' ? 'angry' : res.status === '保留' ? 'normal'
      : res.status.startsWith('拒否') ? 'confused' : 'sad');
    rStatus.hidden = false;
    rNextActions.textContent = '';

    if (isInvalidatedAgreement) {
      const reasonText = res.invalidationReason || curState.lastInvalidation?.reason || '状況変化または再確認が必要になりました';
      rSpeaker.textContent = '以前のバルドさんの言葉（状況変化前）';
      rStatus.textContent = `${res.status}（合意失効・要再検討）`;
      rLine.textContent = res.line;
      invalidBanner.hidden = false;
      invalidBanner.textContent = `【再確認が必要】以前の合意は現在の状況変化により無効になりました（理由：${reasonText}）。下の選択肢や調査・帳簿から今の状態に合わせて改めて相談してください。`;
    } else {
      invalidBanner.hidden = true;
      rSpeaker.textContent = 'バルド';
      rStatus.textContent = res.status;
      rLine.textContent = res.line;

      if (res.epilogueId && authCheck.allowed) {
        const epBtn = document.createElement('button');
        epBtn.type = 'button';
        epBtn.className = 'btn btn-canal btn-sm';
        epBtn.textContent = 'その後の場面へ進む →';
        epBtn.addEventListener('click', () => {
          navigate('epilogue', { epilogueId: res.epilogueId });
        });
        rNextActions.appendChild(epBtn);
      }
    }

    if (res.needsReinvestigation || isInvalidatedAgreement) {
      const reInvBtn = document.createElement('button');
      reInvBtn.type = 'button';
      reInvBtn.className = 'btn btn-primary btn-sm';
      reInvBtn.textContent = '自宅や記録をもう一度確かめる';
      reInvBtn.addEventListener('click', () => navigate('investigation'));
      rNextActions.appendChild(reInvBtn);

      const reLedBtn = document.createElement('button');
      reLedBtn.type = 'button';
      reLedBtn.className = 'btn btn-sm';
      reLedBtn.textContent = '帳簿で考えを整理する';
      reLedBtn.addEventListener('click', () => {
        stateManager.setReturnTarget({ route: 'proposal' });
        navigate('ledger', { episodeId: 'ep01', mode: 'interactive' });
      });
      rNextActions.appendChild(reLedBtn);
    }
  }

  // P0-06: ロード時は保存済みレスポンスを再計算せず忠実に復元
  if (itState.lastProposalResult) {
    showReaction(itState.lastProposalResult);
  }

  const list = document.createElement('div');
  list.style.display = 'grid';
  list.style.gap = '0.55rem';
  for (const prop of proposals) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'info-card-btn';
    const title = document.createElement('strong');
    title.style.fontFamily = 'var(--font-serif)';
    title.textContent = prop.spokenLine || prop.label;
    btn.append(title);
    btn.addEventListener('click', () => {
      audioManager.playSe('se_page');
      const res = evaluateProposalChoice(prop.id, stateManager.getInteractive());
      stateManager.recordProposal({
        proposalId: prop.id,
        status: res.status,
        responseSummary: res.line,
        result: res
      });
      showReaction(res);
      if (innerWidth >= 931) panel.scrollIntoView({block:'start'});
      else reactionBox.scrollIntoView({block:'center'});
    });
    list.appendChild(btn);
  }
  panel.appendChild(list);

  // P0-E: 過去の提案と本人回答の履歴、および実践完了済みの物語再閲覧を現在の合意と分けて表示
  if (Array.isArray(itState.clientResponses) && itState.clientResponses.length > 0) {
    const histDet = document.createElement('details');
    histDet.style.marginTop = '0.9rem';
    histDet.style.fontSize = '0.84rem';
    const histSum = document.createElement('summary');
    histSum.textContent = `これまでの提案とバルドさんの返答履歴（${itState.clientResponses.length}件）`;
    histDet.appendChild(histSum);
    const histUl = document.createElement('ul');
    histUl.style.margin = '0.45rem 0 0';
    histUl.style.paddingLeft = '1.2rem';
    for (const cr of itState.clientResponses) {
      const li = document.createElement('li');
      li.style.marginBottom = '0.3rem';
      li.textContent = `[第${cr.revision || 1}回 / ${cr.status}] ${cr.summary}`;
      histUl.appendChild(li);
    }
    histDet.appendChild(histUl);
    panel.appendChild(histDet);
  }

  if (Array.isArray(itState.completedExperiences) && itState.completedExperiences.length > 0) {
    const repBox = document.createElement('div');
    repBox.style.marginTop = '0.8rem';
    repBox.style.display = 'flex';
    repBox.style.gap = '0.4rem';
    repBox.style.flexWrap = 'wrap';
    repBox.style.alignItems = 'center';
    const repLbl = document.createElement('span');
    repLbl.style.fontSize = '0.82rem';
    repLbl.style.color = 'var(--text-secondary)';
    repLbl.textContent = '実践済みの結末を再閲覧：';
    repBox.appendChild(repLbl);
    for (const comp of itState.completedExperiences) {
      const epMeta = interactiveData.epilogues?.[comp.epilogueId];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm';
      b.textContent = epMeta ? epMeta.title.replace('第1話 体験版エンディング ― ', '') : comp.epilogueId;
      b.addEventListener('click', () => navigate('epilogue', { epilogueId: comp.epilogueId }));
      repBox.appendChild(b);
    }
    panel.appendChild(repBox);
  }

  frame.appendChild(panel);
  viewport.appendChild(frame);
  container.appendChild(viewport);
}
