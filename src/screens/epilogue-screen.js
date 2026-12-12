import { openFirstChapter } from '../components/load-modal.js';
import { composeShot } from '../components/ep01-art.js';
import { confirmRestart } from '../components/restart.js';
import { renderSceneBackground, renderCharacterSlot } from '../components/scene-canvas.js';
import { renderSafeProseFragment } from '../components/text-render.js';
import { showToast } from '../components/transition.js';

/**
 * P0-03 & P0-06 & P1 第16項: 体験モード専用の独立エピローグ画面（#epilogue/<epilogueId>）
 * - epilogueAuthorization が無ければ進入を許可せず、既定ルートへの勝手なフォールバックもしない
 * - stepIndex / completed を永続化し、途中再開と完了重複防止を保証
 * - 各ステップ固有の背景・場所・環境・立ち絵切替に対応（海辺→ギルドへの帰還等）
 */
export async function renderEpilogueScreen(
  container,
  { interactiveData, engine, stateManager, assetManager, audioManager, params, navigate }
) {
  const requestedId = params.epilogueId || null;
  const authCheck = stateManager.canEnterEpilogue(requestedId, interactiveData, { allowReplay: true });

  if (!authCheck.allowed) {
    const it = stateManager.getInteractive();
    const fallbackRoute =
      it.currentRoute && it.currentRoute !== 'epilogue' ? it.currentRoute : it.hypotheses?.length ? 'proposal' : 'interactive';
    showToast('まだ本人の合意や確認が整っていないため、そのエピローグには進めません');
    navigate(fallbackRoute);
    return;
  }

  const isReplayMode = authCheck.mode === 'replay';
  const epilogueId = requestedId;
  const epilogue = interactiveData.epilogues[epilogueId];
  const steps = epilogue.steps || [];

  const itState = stateManager.getInteractive();
  let stepIdx = 0;
  if (isReplayMode && itState.epilogueProgress?.epilogueId !== epilogueId) {
    stepIdx = 0;
  } else if (itState.epilogueProgress?.epilogueId === epilogueId) {
    stepIdx = itState.epilogueProgress.completed
      ? steps.length
      : Math.max(0, Math.min(steps.length, itState.epilogueProgress.stepIndex || 0));
  }

  let isDisposed = false;
  let isRenderingStep = false;
  let stepRenderSeq = 0;

  const shell = document.createElement('section');
  shell.className = 'novel-shell';
  shell.setAttribute('aria-label', epilogue.title);

  const stage = document.createElement('div');
  stage.className = 'novel-stage ep01-stage';

  // 上部バー
  const topBar = document.createElement('header');
  topBar.className = 'novel-top-bar';

  const metaDiv = document.createElement('div');
  metaDiv.className = 'novel-location-meta';
  const epBadge = document.createElement('span');
  epBadge.className = 'novel-ep-badge';
  epBadge.textContent = epilogue.title;
  const placeBadge = document.createElement('span');
  placeBadge.className = 'novel-place-label';
  placeBadge.textContent = epilogue.place;
  metaDiv.append(epBadge, placeBadge);

  const topActions = document.createElement('div');
  topActions.className = 'novel-top-actions';
  const btnHub = document.createElement('button');
  btnHub.type = 'button';
  btnHub.className = 'hud-btn';
  btnHub.textContent = 'ギルド拠点へ';
  btnHub.addEventListener('click', () => navigate('hub'));
  topActions.appendChild(btnHub);

  topBar.append(metaDiv, topActions);
  stage.appendChild(topBar);

  // 背景と立ち絵
  const mediaFrame = document.createElement('div');
  mediaFrame.className = 'novel-media-frame';
  const visualLayer = document.createElement('div');
  visualLayer.className = 'novel-visual-layer';
  const charSlot = document.createElement('div');
  charSlot.className = 'novel-character-slot';
  mediaFrame.append(visualLayer, charSlot);
  stage.appendChild(mediaFrame);

  // 下部ウィンドウ
  const dock = document.createElement('div');
  dock.className = 'novel-dialogue-dock';

  const speakerRow = document.createElement('div');
  speakerRow.className = 'novel-speaker-row';
  speakerRow.hidden = true;
  const speakerPlate = document.createElement('span');
  speakerPlate.className = 'novel-speaker-plate';
  speakerRow.appendChild(speakerPlate);
  const narration = document.createElement('div');
  narration.className = 'ep01-narration';
  narration.hidden = true;
  dock.append(narration, speakerRow);

  const textArea = document.createElement('div');
  textArea.className = 'novel-text-area';
  dock.appendChild(textArea);

  const bottomControls = document.createElement('div');
  bottomControls.className = 'novel-bottom-controls';
  const counterEl = document.createElement('span');
  counterEl.className = 'novel-progress-counter';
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
  bottomControls.append(counterEl, navBtns);
  dock.appendChild(bottomControls);
  stage.appendChild(dock);
  shell.appendChild(stage);
  container.appendChild(shell);

  function defaultCharactersForEpilogue() {
    if (epilogueId === 'epilogue_seaside_c' || epilogueId === 'epilogue_seaside_b') {
      return [
        { characterId: 'baldo', position: 'left', expression: 'smile' },
        { characterId: 'noah', position: 'right', expression: 'smile' }
      ];
    }
    if (epilogueId === 'epilogue_workshop_a') {
      return [
        { characterId: 'baldo', position: 'left', expression: 'serious' },
        { characterId: 'engineer', position: 'right', expression: 'normal' }
      ];
    }
    return [
      { characterId: 'receptionist', position: 'left', expression: 'normal' },
      { characterId: 'baldo', position: 'right', expression: 'normal' }
    ];
  }

  function themeForPlace(place) {
    if (place === '海辺') return 'sea';
    if (place?.includes('工房')) return 'workshop';
    return 'guild';
  }

  function applyAmbient(amb) {
    if (amb === 'seaside') audioManager.playAmbient('amb_waves');
    else if (amb === 'guild_dusk') audioManager.playAmbient('amb_canal');
    else audioManager.playAmbient(null);
  }

  async function renderStep() {
    if (isDisposed) return;
    const mySeq = ++stepRenderSeq;
    isRenderingStep = true;
    const readEpisodes = stateManager.getReadEpisodes();
    const unlockedSecrets = stateManager.getUnlockedSecrets();

    // 最終幕カード（ギルドの帳簿記録）
    narration.hidden = true;
    if (stepIdx >= steps.length) {
      const compRes = isReplayMode ? { alreadyCompleted: true } : stateManager.markEpilogueCompleted(epilogueId);
      const endBg = epilogueId === 'epilogue_pause_d' ? 'bg_guild_exterior' : 'bg_guild_interior';
      placeBadge.textContent = epilogueId === 'epilogue_pause_d' ? '商店街の夕暮れ' : '暮らしのギルド「つづき」';

      await renderSceneBackground(visualLayer, {
        assetManager,
        bgAssetId: composeShot(mediaFrame, 'end', endBg),
        locationTheme: 'guild',
        ambientType: 'guild_dusk'
      });
      if (isDisposed || mySeq !== stepRenderSeq) {
        isRenderingStep = false;
        return;
      }

      await renderCharacterSlot(charSlot, {
        assetManager,
        engine,
        characterStates: [{ characterId: 'receptionist', position: 'left', expression: 'smile' }],
        activeSpeakerId: null,
        readEpisodes,
        unlockedSecrets
      });
      if (isDisposed || mySeq !== stepRenderSeq) {
        isRenderingStep = false;
        return;
      }
      isRenderingStep = false;

      applyAmbient('guild_dusk');
      speakerRow.hidden = true;
      speakerPlate.textContent = '';
      textArea.className = 'novel-text-area';
      textArea.textContent = '';

      const endBox = document.createElement('div');
      endBox.className = 'episode-end-card';

      const t = document.createElement('p');
      t.className = 'episode-end-title';
      t.textContent = `${epilogue.title}（体験モード一区切り）`;
      endBox.appendChild(t);

      const ledgerNote = document.createElement('p');
      ledgerNote.style.fontSize = '0.88rem';
      ledgerNote.style.color = '#E8DCC2';
      ledgerNote.style.margin = '0.25rem 0 0.45rem';
      ledgerNote.textContent =
        epilogue.nextPlans.length > 0
          ? `体験帳簿『次の予定』：${epilogue.nextPlans.join(' ／ ')}`
          : '体験帳簿『次の予定』：（空欄のまま）';
      ledgerNote.className = 'next-entry';
      if (epilogue.nextPlans.length) audioManager.playSe('se_quill');
      endBox.appendChild(ledgerNote);
      const review = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'これまでの相談を振り返る';
      review.appendChild(summary);
      const record = stateManager.getInteractive();
      const lines = [
        '初めの願い　もう一度、魔導車に乗りたい。',
        ...record.collectedInformation.filter(id => id !== 'info_wish_drive').map(id => interactiveData.informationCards[id]?.title).filter(Boolean),
        ...record.hypotheses.flatMap(h => [h.hypothesisText, h.clientResponse?.text ?? h.clientResponse]).filter(v => typeof v === 'string' && v),
        ...record.clientResponses.flatMap(response => [
          interactiveData.proposals.find(p => p.id === response.proposalId)?.intentSummary,
          response.summary
        ]).filter(Boolean)
      ];
      for (const line of lines) {
        const entry = document.createElement('p');
        entry.textContent = line;
        review.appendChild(entry);
      }
      endBox.appendChild(review);

      const revNote = document.createElement('p');
      revNote.style.fontSize = '0.76rem';
      revNote.style.color = '#C9BBA3';
      revNote.style.margin = '0 0 0.55rem';
      revNote.textContent = compRes.alreadyCompleted
        ? 'この相談の結末は、すでに帳簿に記されています。'
        : '物語モードでは、原作の結末を読めます。';
      endBox.appendChild(revNote);

      if (epilogue.itemId) {
        const unlockRow = document.createElement('div');
        unlockRow.className = 'episode-end-unlock';
        const shellPath = await assetManager.resolveImagePath('item_white_shell');
        if (shellPath) {
          const img = document.createElement('img');
          img.src = shellPath;
          img.alt = '白い貝殻';
          unlockRow.appendChild(img);
        } else {
          unlockRow.appendChild(assetManager.createFallbackItemSvg('shell'));
        }
        const lbl = document.createElement('span');
        lbl.textContent = '机の上に「白い貝殻」が置かれた（体験モード記録）';
        unlockRow.appendChild(lbl);
        endBox.appendChild(unlockRow);
      }

      const actRow = document.createElement('div');
      actRow.style.display = 'flex';
      actRow.style.justifyContent = 'center';
      actRow.style.gap = '0.45rem';
      actRow.style.flexWrap = 'wrap';

      const bStory = document.createElement('button');
      bStory.type = 'button';
      bStory.className = 'btn btn-primary btn-sm';
      bStory.textContent = '第1話 原作（物語モード）を読む';
      bStory.addEventListener('click', () => {
        openFirstChapter(engine, stateManager, navigate);
      });

      const bOther = document.createElement('button');
      bOther.type = 'button';
      bOther.className = 'btn btn-sm';
      bOther.textContent = '他の相談をやり直す';
      bOther.addEventListener('click', () => navigate('proposal'));

      const bReset = document.createElement('button');
      bReset.type = 'button';
      bReset.className = 'btn btn-sm';
      bReset.textContent = '体験モードを最初から';
      bReset.addEventListener('click', () => {
        confirmRestart(stateManager, navigate);
      });

      const bHub = document.createElement('button');
      bHub.type = 'button';
      bHub.className = 'btn btn-sm';
      bHub.textContent = 'ギルド拠点へ';
      bHub.addEventListener('click', () => navigate('hub'));

      actRow.append(bStory, bOther, bReset, bHub);
      endBox.appendChild(actRow);
      textArea.appendChild(endBox);

      counterEl.textContent = '帳簿への記録';
      btnPrev.disabled = false;
      btnNext.disabled = true;
      return;
    }

    const cur = steps[stepIdx];
    const stepEventId = `${epilogueId}-e${String(stepIdx + 1).padStart(3, '0')}`;
    if (!isReplayMode) {
      stateManager.updateEpilogueProgress({ epilogueId, eventId: stepEventId, stepIndex: stepIdx });
    }

    const stepBg = cur.backgroundAssetId || epilogue.backgroundAssetId;
    const stepPlace = cur.place || epilogue.place;
    const stepAmbient = 'ambient' in cur ? cur.ambient : epilogue.ambient;
    const stepChars = Array.isArray(cur.characters) ? cur.characters : defaultCharactersForEpilogue();

    placeBadge.textContent = isReplayMode ? `${stepPlace}（再閲覧）` : stepPlace;
    if (stepEventId === 'epilogue_seaside_c-e006' || stepEventId === 'epilogue_seaside_c-e007' || stepEventId === 'epilogue_seaside_b-e005') audioManager.playAmbient('ep01_coda');
    else if (stepPlace.includes('工房')) audioManager.playAmbient('ep01_workshop_sound');
    else applyAmbient(stepAmbient);

    await renderSceneBackground(visualLayer, {
      assetManager,
      bgAssetId: composeShot(mediaFrame, stepEventId, stepBg),
      locationTheme: themeForPlace(stepPlace),
      ambientType: stepAmbient
    });
    if (isDisposed || mySeq !== stepRenderSeq) {
      isRenderingStep = false;
      return;
    }

    await renderCharacterSlot(charSlot, {
      assetManager,
      engine,
      characterStates: stepChars,
      activeSpeakerId: cur.speakerId || null,
      readEpisodes,
      unlockedSecrets
    });
    if (isDisposed || mySeq !== stepRenderSeq) {
      isRenderingStep = false;
      return;
    }
    isRenderingStep = false;

    if (cur.speakerId) {
      speakerRow.hidden = false;
      speakerPlate.textContent = engine.getCharacterDisplayName(cur.speakerId, readEpisodes, unlockedSecrets);
      textArea.className = 'novel-text-area is-dialogue';
    } else {
      speakerRow.hidden = true;
      speakerPlate.textContent = '';
      textArea.className = 'novel-text-area';
    }
    textArea.textContent = '';
    // Keep the saved step number stable when a quote follows narration.
    const parts = splitSpeech(cur);
    narration.textContent = parts.lead;
    narration.hidden = !parts.lead;
    textArea.appendChild(renderSafeProseFragment(parts.line));
    textArea.scrollTop = 0;

    counterEl.textContent = `${stepIdx + 1} / ${steps.length}`;
    btnPrev.disabled = stepIdx === 0;
    btnNext.disabled = false;
  }

  btnNext.addEventListener('click', () => {
    if (isDisposed || isRenderingStep) return;
    if (stepIdx < steps.length) {
      stepIdx += 1;
      audioManager.playSe('se_page');
      renderStep();
    }
  });
  btnPrev.addEventListener('click', () => {
    if (isDisposed || isRenderingStep) return;
    if (stepIdx > 0) {
      stepIdx -= 1;
      renderStep();
    }
  });
  textArea.addEventListener('click', () => {
    if (!isDisposed && !isRenderingStep && stepIdx < steps.length) btnNext.click();
  });

  await renderStep();

  return () => {
    isDisposed = true;
  };
}

export function splitSpeech({ speakerId, text }) {
  const start = speakerId ? Math.max(0, text.indexOf('「')) : 0;
  return { lead: text.slice(0, start), line: text.slice(start) };
}
