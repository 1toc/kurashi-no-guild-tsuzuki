import { composeShot } from '../components/ep01-art.js';
import { paintPortrait, renderSceneBackground, renderCharacterSlot } from '../components/scene-canvas.js';
import { renderSafeProseFragment } from '../components/text-render.js';
import { openModal, closeModal } from '../components/modal.js';
import { openBacklogModal } from '../components/backlog-modal.js';
import { openLoadModal } from '../components/load-modal.js';
import { PlaybackController } from '../core/playback-controller.js';
import { showToast, announceSr } from '../components/transition.js';

const SPEED_MS_MAP = {
  slow: 36,
  normal: 20,
  fast: 8
};

const EXPRESSION_LABELS = {
  normal: '',
  smile: '微笑み',
  confused: '困惑',
  sad: '悲しみ',
  surprised: '驚き',
  serious: '真剣',
  anxious: '不安',
  angry: '怒り'
};

/**
 * SCREEN 03: 会話・ノベル画面（全12話・96幕 物語モード）
 * - P0-04: 独立フラグイベント状態（reached/fullyDisplayed/advanced/readCompleted/skippedUnread）＋秘密開示＋厳密読了判定
 * - P0-05: PlaybackController による統一進行制御・文字送り途中モーダル開閉での継続/補完・非同期描画世代ガード
 * - P0-07: オートセーブ／手動セーブ分離＋ロードモーダル
 */
export async function renderNovelScreen(
  container,
  { engine, stateManager, assetManager, audioManager, params, navigate, syncPosition }
) {
  const episodes = engine.getEpisodes();
  const episode = engine.getEpisode(params.episodeId) || episodes[0];
  if (!episode) return;

  const epScenes = engine.getEpisodeScenes(episode.id);
  const scene =
    (params.sceneId && engine.getScene(params.sceneId)?.episode_id === episode.id
      ? engine.getScene(params.sceneId)
      : epScenes[0]) || epScenes[0];
  if (!scene) return;

  stateManager.markSceneReached(episode.id, scene.id);

  const script = engine.buildSceneScript(scene, stateManager.getReadEpisodes(), stateManager.getUnlockedSecrets());
  const playableSteps = engine.getPlayableSteps(script);
  if (playableSteps.length === 0) return;

  let stepIdx = engine.findStepIndexByEventId(playableSteps, params.eventId, params.eventIndex || 0);
  if (stepIdx < 0) stepIdx = 0;
  if (stepIdx >= playableSteps.length) stepIdx = playableSteps.length - 1;

  let isSoundNovel = stateManager.getSettings().readingDisplayMode === 'sound_novel';
  let isDisposed = false;
  let isStepPreparing = false;
  let renderGeneration = 0;
  let endingReached = false;

  const shell = document.createElement('section');
  shell.className = 'novel-shell';
  shell.setAttribute('aria-label', `第${episode.number}話 ${episode.title}`);

  const stage = document.createElement('div');
  stage.className = isSoundNovel ? 'novel-stage is-sound-novel' : 'novel-stage';

  // 上部HUD
  const topBar = document.createElement('header');
  topBar.className = 'novel-top-bar';

  const metaDiv = document.createElement('div');
  metaDiv.className = 'novel-location-meta';

  const epBadge = document.createElement('span');
  epBadge.className = 'novel-ep-badge';
  epBadge.textContent = `第${episode.number}話「${episode.title}」`;
  metaDiv.appendChild(epBadge);

  const actLabel = document.createElement('span');
  actLabel.className = 'novel-act-label';
  actLabel.textContent = `${scene.roman} ${scene.title}`;
  metaDiv.appendChild(actLabel);

  const placeLabel = document.createElement('span');
  placeLabel.className = 'novel-place-label';
  metaDiv.appendChild(placeLabel);

  topBar.appendChild(metaDiv);

  const topActions = document.createElement('div');
  topActions.className = 'novel-top-actions';

  const btnSoundNovel = document.createElement('button');
  btnSoundNovel.type = 'button';
  btnSoundNovel.className = 'hud-btn hud-desktop-only';
  btnSoundNovel.textContent = 'ノベル表示';
  btnSoundNovel.setAttribute('aria-pressed', isSoundNovel ? 'true' : 'false');

  const btnBacklog = document.createElement('button');
  btnBacklog.type = 'button';
  btnBacklog.className = 'hud-btn hud-desktop-only';
  btnBacklog.textContent = 'バックログ';

  const btnAuto = document.createElement('button');
  btnAuto.type = 'button';
  btnAuto.className = 'hud-btn hud-desktop-only';
  btnAuto.textContent = 'オート';

  const btnSkipRead = document.createElement('button');
  btnSkipRead.type = 'button';
  btnSkipRead.className = 'hud-btn hud-desktop-only';
  btnSkipRead.textContent = '既読スキップ';
  btnSkipRead.setAttribute('aria-pressed', 'false');

  const btnSkipAll = document.createElement('button');
  btnSkipAll.type = 'button';
  btnSkipAll.className = 'hud-btn hud-desktop-only';
  btnSkipAll.textContent = '全スキップ';
  btnSkipAll.hidden = !stateManager.getSettings().allowSkipUnread;
  btnSkipAll.setAttribute('aria-pressed', 'false');

  const btnLedger = document.createElement('button');
  btnLedger.type = 'button';
  btnLedger.className = 'hud-btn';
  btnLedger.textContent = '帳簿';

  const btnSave = document.createElement('button');
  btnSave.type = 'button';
  btnSave.className = 'hud-btn hud-desktop-only';
  btnSave.textContent = 'セーブ';

  const btnMenu = document.createElement('button');
  btnMenu.type = 'button';
  btnMenu.className = 'hud-btn';
  btnMenu.textContent = 'メニュー';

  topActions.append(btnSoundNovel, btnBacklog, btnAuto, btnSkipRead, btnSkipAll, btnLedger, btnSave, btnMenu);
  topBar.appendChild(topActions);
  stage.appendChild(topBar);

  // 背景と立ち絵レイヤ
  const mediaFrame = document.createElement('div');
  mediaFrame.className = 'novel-media-frame';

  const visualLayer = document.createElement('div');
  visualLayer.className = 'novel-visual-layer';
  mediaFrame.appendChild(visualLayer);

  const charSlot = document.createElement('div');
  charSlot.className = 'novel-character-slot';
  mediaFrame.appendChild(charSlot);
  const closeup = document.createElement('img');
  closeup.className = 'story-object';
  closeup.hidden = true;
  mediaFrame.appendChild(closeup);

  stage.appendChild(mediaFrame);

  // 下部ウィンドウ
  const dock = document.createElement('div');
  dock.className = 'novel-dialogue-dock';

  const speakerRow = document.createElement('div');
  speakerRow.className = 'novel-speaker-row';
  speakerRow.hidden = true;

  const speakerPlate = document.createElement('span');
  speakerPlate.className = 'novel-speaker-plate';
  const exprBadge = document.createElement('span');
  exprBadge.className = 'novel-expression-badge';
  speakerRow.append(speakerPlate, exprBadge);
  dock.appendChild(speakerRow);

  const textArea = document.createElement('div');
  textArea.className = 'novel-text-area';
  textArea.setAttribute('role', 'region');
  textArea.setAttribute('aria-label', '物語本文');
  dock.appendChild(textArea);

  const bottomControls = document.createElement('div');
  bottomControls.className = 'novel-bottom-controls';

  const counterEl = document.createElement('span');
  counterEl.className = 'novel-progress-counter';
  bottomControls.appendChild(counterEl);

  const navBtns = document.createElement('div');
  navBtns.className = 'novel-nav-btns';

  const btnPrev = document.createElement('button');
  btnPrev.type = 'button';
  btnPrev.className = 'btn btn-sm';
  btnPrev.textContent = '← 前へ';

  const btnNext = document.createElement('button');
  btnNext.type = 'button';
  btnNext.className = 'btn btn-primary btn-sm';
  btnNext.textContent = '次へ →';

  navBtns.append(btnPrev, btnNext);
  bottomControls.appendChild(navBtns);
  dock.appendChild(bottomControls);
  stage.appendChild(dock);

  if (episode.id === 'ep01') stage.classList.add('ep01-stage');
  shell.appendChild(stage);
  container.appendChild(shell);

  function syncModeButtons(effectiveMode) {
    const mode = effectiveMode || playback.getMode();
    btnAuto.setAttribute('aria-pressed', mode === 'auto' ? 'true' : 'false');
    btnSkipRead.setAttribute('aria-pressed', mode === 'skipRead' ? 'true' : 'false');
    btnSkipAll.setAttribute('aria-pressed', mode === 'skipAll' ? 'true' : 'false');
    if (mode !== 'paused') {
      stateManager.setPlaybackMode(mode);
    }
  }

  const playback = new PlaybackController({
    onModeChange: syncModeButtons
  });
  const savedMode = stateManager.getPlaybackMode();
  if (savedMode === 'auto' || savedMode === 'skipRead' || (savedMode === 'skipAll' && stateManager.getSettings().allowSkipUnread)) {
    playback.setMode(savedMode);
  }
  syncModeButtons();

  function isModalOpen() {
    const m = document.getElementById('modal-root');
    return Boolean(m && !m.hidden);
  }

  function appendAdvanceHint() {
    const hint = document.createElement('span');
    hint.className = 'novel-advance-hint';
    hint.setAttribute('aria-hidden', 'true');
    hint.textContent = '▼';
    textArea.appendChild(hint);
  }

  function scheduleNextStepForCurrent() {
    const mode = playback.getMode();
    if (isDisposed || isModalOpen() || mode === 'manual' || mode === 'paused') return;
    const ev = playableSteps[stepIdx]?.event;
    if (!ev || ev.type === 'episodeEnd') return;
    if (mode === 'skipRead' || mode === 'skipAll') {
      playback.scheduleAdvance(() => goNext(true), 85);
    } else if (mode === 'auto') {
      const waitMs = Math.min(6000, Math.max(1700, (ev?.text?.length || 20) * 55));
      const hold = mediaFrame.classList.contains('ep01-plate') || (episode.id === 'ep01' && !closeup.hidden);
      playback.scheduleAdvance(() => goNext(true), waitMs + (hold ? 1250 : 0));
    }
  }

  function handleSecretReveal(ev, isSkippingUnread) {
    if (!ev?.secretReveal || isSkippingUnread) return;
    const unlocked = stateManager.unlockSecret(ev.secretReveal);
    if (unlocked && ev.secretReveal === 'secret_mio_name') {
      speakerPlate.textContent = engine.getCharacterDisplayName('receptionist', stateManager.getReadEpisodes(), stateManager.getUnlockedSecrets());
    }
  }

  function renderEpisodeEndContent() {
    endingReached = true;
    playback.setMode('manual');
    const evalRes = stateManager.evaluateEpisodeCompletion(episode.id, engine, { endingReached: true });

    let saveOk = true;
    if (evalRes.eligible) {
      const res = stateManager.markEpisodeRead(episode.id);
      saveOk = res.ok;
      if (!res.ok) {
        showToast(`読了保存に失敗しました: ${res.error || ''}`);
      }
    }

    const canShowEp12Item = episode.id !== 'ep12' || stateManager.hasSecret('secret_wooden_boat');
    const unlockedItem = evalRes.eligible && canShowEp12Item ? engine.getItemForEpisode(episode.id) : null;
    const nextEp = engine.getNextEpisode(episode.id);

    speakerRow.hidden = true;
    speakerPlate.textContent = '';
    exprBadge.textContent = '';
    textArea.className = 'novel-text-area';
    textArea.textContent = '';

    const box = document.createElement('div');
    box.className = 'episode-end-card';

    const title = document.createElement('p');
    title.className = 'episode-end-title';
    if (!evalRes.eligible) {
      title.textContent = `第${episode.number}話「${episode.title}」の終わりに到達しました`;
    } else {
      title.textContent = nextEp
        ? `第${episode.number}話「${episode.title}」を読み終えました`
        : `全12話「${engine.series.title}」を読み終えました`;
    }
    box.appendChild(title);
    if (unlockedItem) {
      const plans = unlockedItem.ledgerProfile.nextPlans;
      const plan = document.createElement('p');
      plan.className = 'next-entry';
      plan.textContent = '次の予定　' + (plans.length ? plans.join(' ／ ') : '　　　　　　　　　');
      box.appendChild(plan);
      if (plans.length) audioManager.playSe('se_quill');
      else audioManager.stopAmbient();
    }

    if (!evalRes.eligible) {
      const warn = document.createElement('p');
      warn.style.fontSize = '0.86rem';
      warn.style.color = '#E8DCC2';
      warn.style.margin = '0.2rem 0 0.75rem';
      warn.textContent =
        `まだ通っていない幕や未読スキップ・未閲覧の場面があるため、完全読了およびギルドの品は未解放です（到達 ${evalRes.reachedCount}/${evalRes.totalScenes}幕・通常閲覧 ${evalRes.readProseEvents}/${evalRes.totalProseEvents}文）。第Ⅰ幕から順に読み進めると解放されます。`;
      box.appendChild(warn);
    } else if (unlockedItem && saveOk) {
      const unlockBadge = document.createElement('div');
      unlockBadge.className = 'episode-end-unlock';
      unlockBadge.appendChild(assetManager.createFallbackItemSvg(unlockedItem.iconSvgKey));
      const label = document.createElement('span');
      label.textContent = `ギルドの棚に「${unlockedItem.name}」が加わりました`;
      unlockBadge.appendChild(label);
      box.appendChild(unlockBadge);
    }

    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.justifyContent = 'center';
    row.style.gap = '0.5rem';
    row.style.flexWrap = 'wrap';

    if (nextEp) {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'btn btn-primary btn-sm';
      nextBtn.textContent = `第${nextEp.number}話「${nextEp.title}」へ →`;
      nextBtn.addEventListener('click', () => {
        const nextFirst = engine.getEpisodeScenes(nextEp.id)[0];
        if (nextFirst) {
          navigate('novel', { episodeId: nextEp.id, sceneId: nextFirst.id, eventIndex: 0 });
        }
      });
      row.appendChild(nextBtn);
    }

    const ledgerBtn = document.createElement('button');
    ledgerBtn.type = 'button';
    ledgerBtn.className = 'btn btn-sm';
    ledgerBtn.textContent = '帳簿を開く';
    ledgerBtn.addEventListener('click', () => {
      stateManager.setReturnTarget({ route: 'hub' });
      navigate('ledger', { episodeId: episode.id });
    });
    row.appendChild(ledgerBtn);

    const hubBtn = document.createElement('button');
    hubBtn.type = 'button';
    hubBtn.className = 'btn btn-sm';
    hubBtn.textContent = 'ギルド拠点へ';
    hubBtn.addEventListener('click', () => navigate('hub'));
    row.appendChild(hubBtn);

    box.appendChild(row);
    textArea.appendChild(box);
    btnNext.disabled = !nextEp;
  }

  async function renderCurrentStep() {
    if (isDisposed) return;
    const myGen = ++renderGeneration;
    isStepPreparing = true;
    playback.clearAllTimers();

    const step = playableSteps[stepIdx];
    if (!step) {
      isStepPreparing = false;
      return;
    }
    const ev = step.event;

    if (ev.type !== 'episodeEnd') {
      stateManager.markEventReached(ev.id);
    }

    const readEps = stateManager.getReadEpisodes();
    const secrets = stateManager.getUnlockedSecrets();
    const snapshot = engine.computeStageSnapshot(script, step.rawIndex);
    const shell = /^(ep01-s08-e0(44|45|60)|ep02-s01-e00[1-4])$/.test(ev.id);
    const book = ['ep01-s01-e036','ep01-s05-e004','ep01-s08-e034','ep11-s01-e002'].includes(ev.id);
    closeup.hidden = !(shell || book);
    charSlot.style.visibility = closeup.hidden ? '' : 'hidden';
    if (!closeup.hidden) {
      closeup.src = shell ? 'assets/items/white_shell.png' : 'assets/items/old_ledger.png';
      closeup.alt = shell ? '白い貝殻' : '古い帳簿';
    }
    const loc = engine.getLocation(snapshot.locationId);
    const shot = composeShot(mediaFrame, ev.id, snapshot.backgroundAssetId);
    placeLabel.textContent = shot === 'ep01_craft' ? '工房' : loc?.shortName || '暮らしのギルド';

    await renderSceneBackground(visualLayer, {
      assetManager,
      bgAssetId: shot,
      locationTheme: snapshot.locationId,
      ambientType: snapshot.ambient
    });
    if (isDisposed || myGen !== renderGeneration) return;

    await renderCharacterSlot(charSlot, {
      assetManager,
      engine,
      characterStates: snapshot.characters,
      activeSpeakerId: snapshot.activeSpeakerId,
      readEpisodes: readEps,
      unlockedSecrets: secrets
    });
    if (isDisposed || myGen !== renderGeneration) return;
    isStepPreparing = false;

    if (shot === 'ep01_trial' || ev.id === 'ep01-s02-e040') {
      audioManager.stopAmbient();
    } else if (scene.id === 'ep01-s08' && step.rawIndex >= 9) {
      audioManager.playAmbient('ep01_coda');
    } else if (shot === 'ep01_workshop' || shot === 'ep01_craft') {
      audioManager.playAmbient('ep01_workshop_sound');
    } else if (snapshot.ambient === 'rain') {
      audioManager.playAmbient('amb_rain');
    } else if (snapshot.ambient === 'seaside') {
      audioManager.playAmbient('amb_waves');
    } else {
      audioManager.playAmbient('amb_canal');
    }

    if (step.rawIndex > 0) {
      const prevRaw = script.events[step.rawIndex - 1];
      if (prevRaw?.type === 'sound' && prevRaw.assetId) {
        audioManager.playSe(prevRaw.assetId);
      }
    }

    syncPosition?.({ episodeId: episode.id, sceneId: scene.id, eventId: ev.id, eventIndex: stepIdx });
    stateManager.saveAutosave(episode.id, scene.id, ev.id, stepIdx, snapshot);

    counterEl.textContent = `${scene.roman}（${stepIdx + 1} / ${playableSteps.length}）`;
    const hasPrev = stepIdx > 0 || Boolean(engine.getPrevScene(scene.id));
    btnPrev.disabled = !hasPrev;
    btnNext.disabled = false;

    if (ev.type === 'episodeEnd') {
      renderEpisodeEndContent();
      return;
    }

    const wasReadBefore = stateManager.isEventReadForSkip(ev.id);
    if (playback.getMode() === 'skipRead' && !wasReadBefore) {
      playback.setMode('manual');
      showToast('未読の文章に到達したため既読スキップを停止しました');
    }

    const resolvedSpeaker =
      ev.speakerId
        ? engine.getCharacterDisplayName(ev.speakerId, readEps, secrets)
        : ev.speakerLabel || null;

    stateManager.pushBacklog({
      episodeId: episode.id,
      sceneId: scene.id,
      eventId: ev.id,
      eventIndex: stepIdx,
      roman: scene.roman,
      speaker: resolvedSpeaker || (ev.type === 'dialogue' ? '会話' : null),
      text: ev.text,
      type: ev.type
    });

    const settings = stateManager.getSettings();
    if (ev.type === 'dialogue') {
      speakerRow.hidden = false;
      speakerPlate.className = ev.speakerId === 'protagonist' ? 'novel-speaker-plate is-protagonist' : 'novel-speaker-plate';
      speakerPlate.textContent = resolvedSpeaker || '会話';
      const exprText =
        settings.showExpressionLabel && ev.expression && EXPRESSION_LABELS[ev.expression]
          ? `（${EXPRESSION_LABELS[ev.expression]}）`
          : '';
      exprBadge.textContent = exprText;
      textArea.className = 'novel-text-area is-dialogue';
    } else if (ev.style === 'inscription') {
      speakerRow.hidden = true;
      speakerPlate.textContent = '';
      exprBadge.textContent = '';
      textArea.className = 'novel-text-area is-inscription';
    } else {
      speakerRow.hidden = true;
      speakerPlate.textContent = '';
      exprBadge.textContent = '';
      textArea.className = 'novel-text-area';
    }

    const activeMode = playback.getMode();
    const isSkipping = activeMode === 'skipRead' || activeMode === 'skipAll';
    const instant = settings.instantText || !settings.animations || isSkipping;
    const stepMs = SPEED_MS_MAP[settings.textSpeed] || 20;

    textArea.textContent = '';
    const cue = !instant && !matchMedia('(prefers-reduced-motion: reduce)').matches && {
      'ep01-s01-e032': 'normal', 'ep01-s02-e010': 'serious',
      'ep01-s07-e038': 'normal', 'ep01-s08-e018': 'normal',
      'ep01-s08-e027': 'serious'
    }[ev.id];
    const frame = cue && charSlot.querySelector('[data-actor="' + ev.speakerId + '"]');
    let changing = !!frame;
    const changeFace = mood => paintPortrait(frame, engine.getCharacter(ev.speakerId), assetManager, resolvedSpeaker, mood);
    if (changing) changeFace(cue);
    if (!isSkipping && ev.id === 'ep01-s07-e065') audioManager.playSe('ep01_reel');
    playback.startTyping({
      eventId: ev.id,
      fullText: ev.text,
      stepMs,
      instant,
      onProgress: (partial) => {
        if (isDisposed || myGen !== renderGeneration) return;
        if (changing && partial.length >= ev.text.length * .48) {
          changeFace(ev.expression);
          changing = false;
        }
        textArea.textContent = partial;
      },
      onComplete: (full) => {
        if (isDisposed || myGen !== renderGeneration) return;
        textArea.textContent = '';
        if (changing) changeFace(ev.expression);
        textArea.appendChild(renderSafeProseFragment(full));
        appendAdvanceHint();
        const isSkippingUnreadNow = playback.getActivePlaybackMode() === 'skipAll' && !wasReadBefore;
        if (isSkippingUnreadNow) {
          stateManager.markEventSkippedUnread(ev.id);
        } else {
          stateManager.markEventDisplayed(ev.id);
          handleSecretReveal(ev, false);
        }
        announceSr(resolvedSpeaker ? `${resolvedSpeaker} ${full}` : full);
        scheduleNextStepForCurrent();
      }
    });
  }

  function goNext(fromTimer = false) {
    if (isDisposed || isStepPreparing) return;
    if (isModalOpen() || playback.isPaused()) return;

    if (playback.typingState.isTyping && !fromTimer) {
      playback.finishTypingImmediately();
      return;
    }

    const curEv = playableSteps[stepIdx]?.event;
    if (curEv && curEv.type !== 'episodeEnd') {
      const wasRead = stateManager.isEventReadForSkip(curEv.id);
      const isSkipUnread = playback.getActivePlaybackMode() === 'skipAll' && !wasRead;
      stateManager.markEventAdvanced(curEv.id, { skippedUnread: isSkipUnread });
      if (!isSkipUnread) {
        handleSecretReveal(curEv, false);
      }
    }

    if (curEv?.type === 'episodeEnd') {
      const nextEp = engine.getNextEpisode(episode.id);
      if (nextEp) {
        const nextFirst = engine.getEpisodeScenes(nextEp.id)[0];
        if (nextFirst) {
          navigate('novel', { episodeId: nextEp.id, sceneId: nextFirst.id, eventIndex: 0 });
        }
      }
      return;
    }

    if (stepIdx + 1 < playableSteps.length) {
      stepIdx += 1;
      audioManager.playSe('se_page');
      renderCurrentStep();
    } else {
      const nextSc = engine.getNextScene(scene.id);
      if (nextSc) {
        audioManager.playSe('se_page');
        navigate('novel', { episodeId: nextSc.episode_id, sceneId: nextSc.id, eventIndex: 0 });
      }
    }
  }

  function goPrev() {
    if (isDisposed || isStepPreparing) return;
    playback.setMode('manual');
    if (stepIdx > 0) {
      stepIdx -= 1;
      renderCurrentStep();
      return;
    }
    const prevSc = engine.getPrevScene(scene.id);
    if (prevSc) {
      const prevScript = engine.buildSceneScript(prevSc, stateManager.getReadEpisodes(), stateManager.getUnlockedSecrets());
      const prevSteps = engine.getPlayableSteps(prevScript);
      const lastStep = prevSteps[prevSteps.length - 1];
      navigate('novel', {
        episodeId: prevSc.episode_id,
        sceneId: prevSc.id,
        eventId: lastStep?.event?.id || null,
        eventIndex: Math.max(0, prevSteps.length - 1)
      });
    }
  }

  function performManualSave() {
    const step = playableSteps[stepIdx];
    const snapshot = step ? engine.computeStageSnapshot(script, step.rawIndex) : null;
    const res = stateManager.saveManual(episode.id, scene.id, step?.event?.id || null, stepIdx, snapshot);
    if (res.ok) {
      audioManager.playSe('se_quill');
      showToast(`手動セーブしました（第${episode.number}話 ${scene.roman}）`);
    } else {
      showToast(`手動セーブに失敗しました：${res.error || '保存領域エラー'}`);
    }
  }

  function openNovelMenu() {
    playback.pauseForModal();

    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '0.75rem';

    const toolHeading = document.createElement('p');
    toolHeading.style.margin = '0';
    toolHeading.style.fontWeight = '700';
    toolHeading.textContent = '読書操作・記録';
    box.appendChild(toolHeading);

    const toolRow = document.createElement('div');
    toolRow.style.display = 'flex';
    toolRow.style.flexWrap = 'wrap';
    toolRow.style.gap = '0.4rem';

    const mBacklog = document.createElement('button');
    mBacklog.type = 'button';
    mBacklog.className = 'btn btn-sm';
    mBacklog.textContent = 'バックログ';
    mBacklog.addEventListener('click', () => {
      openBacklogModal(stateManager.getBacklog());
    });

    const mSave = document.createElement('button');
    mSave.type = 'button';
    mSave.className = 'btn btn-sm';
    mSave.textContent = '手動セーブ';
    mSave.addEventListener('click', performManualSave);

    const mLoad = document.createElement('button');
    mLoad.type = 'button';
    mLoad.className = 'btn btn-sm';
    mLoad.textContent = 'ロード';
    mLoad.addEventListener('click', () => {
      openLoadModal({ engine, stateManager, audioManager, navigate });
    });

    const mSoundNovel = document.createElement('button');
    mSoundNovel.type = 'button';
    mSoundNovel.className = 'btn btn-sm';
    mSoundNovel.textContent = isSoundNovel ? '通常会話表示へ' : 'サウンドノベル表示へ';
    mSoundNovel.addEventListener('click', () => {
      btnSoundNovel.click();
      mSoundNovel.textContent = isSoundNovel ? '通常会話表示へ' : 'サウンドノベル表示へ';
    });

    const mAuto = document.createElement('button');
    mAuto.type = 'button';
    mAuto.className = 'btn btn-sm';
    mAuto.textContent = playback.modeBeforePause === 'auto' ? 'オート解除' : 'オート開始';
    mAuto.addEventListener('click', () => {
      playback.setModeBeforePause(playback.modeBeforePause === 'auto' ? 'manual' : 'auto');
      closeModal(true);
    });

    toolRow.append(mBacklog, mSave, mLoad, mSoundNovel, mAuto);
    box.appendChild(toolRow);

    const actHeading = document.createElement('p');
    actHeading.style.margin = '0.2rem 0 0';
    actHeading.style.fontWeight = '700';
    actHeading.textContent = `第${episode.number}話の幕へ移動`;
    box.appendChild(actHeading);

    const actRow = document.createElement('div');
    actRow.style.display = 'flex';
    actRow.style.flexWrap = 'wrap';
    actRow.style.gap = '0.4rem';
    for (const sc of epScenes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = sc.id === scene.id ? 'btn btn-primary btn-sm' : 'btn btn-sm';
      b.textContent = `${sc.roman} ${sc.title}`;
      b.addEventListener('click', () => {
        closeModal(false);
        navigate('novel', { episodeId: episode.id, sceneId: sc.id, eventIndex: 0 });
      });
      actRow.appendChild(b);
    }
    box.appendChild(actRow);

    const navHeading = document.createElement('p');
    navHeading.style.margin = '0.2rem 0 0';
    navHeading.style.fontWeight = '700';
    navHeading.textContent = '移動先';
    box.appendChild(navHeading);

    const navRow = document.createElement('div');
    navRow.style.display = 'flex';
    navRow.style.flexWrap = 'wrap';
    navRow.style.gap = '0.42rem';

    const curEv = playableSteps[stepIdx]?.event;
    const retTarget = {
      route: 'novel',
      params: { episodeId: episode.id, sceneId: scene.id, eventId: curEv?.id || null, eventIndex: stepIdx }
    };

    const routes = [
      { label: 'ギルド拠点へ', route: 'hub', keepReturn: false },
      { label: '物語一覧', route: 'episodes', keepReturn: true },
      { label: '暮らしの帳簿', route: 'ledger', keepReturn: true },
      { label: '設定', route: 'settings', keepReturn: true },
      { label: 'タイトル画面', route: 'title', keepReturn: false }
    ];
    for (const r of routes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm';
      b.textContent = r.label;
      b.addEventListener('click', () => {
        closeModal(false);
        if (r.keepReturn) stateManager.setReturnTarget(retTarget);
        navigate(r.route, r.route === 'ledger' ? { episodeId: episode.id } : {});
      });
      navRow.appendChild(b);
    }
    box.appendChild(navRow);

    openModal({
      title: '読書メニュー',
      contentNode: box,
      actions: [{ label: '物語に戻る', variant: 'primary', onClick: () => {} }],
      onClose: () => playback.resumeFromModal()
    });
  }

  let pointerDownPos = null;
  textArea.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });
  textArea.addEventListener('click', (e) => {
    if (pointerDownPos) {
      const dx = Math.abs(e.clientX - pointerDownPos.x);
      const dy = Math.abs(e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dx > 8 || dy > 8) return;
    }
    if (window.getSelection && String(window.getSelection()).length > 0) return;
    if (playableSteps[stepIdx]?.event?.type !== 'episodeEnd') {
      goNext(false);
    }
  });

  btnNext.addEventListener('click', () => goNext(false));
  btnPrev.addEventListener('click', () => goPrev());

  btnSoundNovel.addEventListener('click', () => {
    isSoundNovel = !isSoundNovel;
    stage.classList.toggle('is-sound-novel', isSoundNovel);
    btnSoundNovel.setAttribute('aria-pressed', isSoundNovel ? 'true' : 'false');
    stateManager.updateSettings({ readingDisplayMode: isSoundNovel ? 'sound_novel' : 'adv' });
    announceSr(isSoundNovel ? 'サウンドノベル表示に切り替えました。' : '通常会話表示に切り替えました。');
  });

  btnBacklog.addEventListener('click', () => {
    playback.pauseForModal();
    openBacklogModal(stateManager.getBacklog(), () => playback.resumeFromModal());
  });

  btnAuto.addEventListener('click', () => {
    if (playback.getMode() === 'auto') {
      playback.setMode('manual');
    } else {
      playback.setMode('auto');
      if (!playback.typingState.isTyping) scheduleNextStepForCurrent();
    }
  });

  btnSkipRead.addEventListener('click', () => {
    if (playback.getMode() === 'skipRead') {
      playback.setMode('manual');
    } else {
      const curEv = playableSteps[stepIdx]?.event;
      if (curEv && curEv.type !== 'episodeEnd' && !stateManager.isEventReadForSkip(curEv.id)) {
        playback.setMode('manual');
        showToast('未読の文章に到達したため既読スキップを停止しました');
        return;
      }
      playback.setMode('skipRead');
      if (playback.typingState.isTyping) {
        playback.finishTypingImmediately();
      } else {
        scheduleNextStepForCurrent();
      }
    }
  });

  btnSkipAll.addEventListener('click', () => {
    if (playback.getMode() === 'skipAll') {
      playback.setMode('manual');
    } else {
      playback.setMode('skipAll');
      if (playback.typingState.isTyping) {
        playback.finishTypingImmediately();
      } else {
        scheduleNextStepForCurrent();
      }
    }
  });

  btnLedger.addEventListener('click', () => {
    const curEv = playableSteps[stepIdx]?.event;
    stateManager.setReturnTarget({
      route: 'novel',
      params: { episodeId: episode.id, sceneId: scene.id, eventId: curEv?.id || null, eventIndex: stepIdx }
    });
    navigate('ledger', { episodeId: episode.id });
  });

  btnSave.addEventListener('click', performManualSave);
  btnMenu.addEventListener('click', openNovelMenu);

  const keyHandler = (e) => {
    if (isModalOpen()) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = e.target?.tagName;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext(false);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if ((e.key === 'Enter' || e.key === ' ') && tag !== 'BUTTON' && tag !== 'A') {
      e.preventDefault();
      goNext(false);
    } else if (e.key === 'l' || e.key === 'L') {
      e.preventDefault();
      btnBacklog.click();
    } else if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      btnSoundNovel.click();
    } else if (e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      btnAuto.click();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      openNovelMenu();
    }
  };
  document.addEventListener('keydown', keyHandler);

  await renderCurrentStep();

  return () => {
    isDisposed = true;
    playback.dispose();
    document.removeEventListener('keydown', keyHandler);
  };
}
