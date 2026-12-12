/**
 * アプリケーション状態管理（StateManager）。
 * - P0-01: 構造化仮説と自由記述メモの分離、7状態＋撤回履歴、変更時の同意失効と再確認要求
 * - P0-02/03: 仮説・資源状態の接続、エピローグ遷移認可（epilogueAuthorization）
 * - P0-04: 独立フラグによるイベント閲覧状態、厳密な読了・秘密開示管理
 * - P0-06/07: オートセーブ／手動セーブ分離、体験モード完全復元
 * - P0-08: 非退行型の情報取得・個別資源状態管理・カード/フラグ一貫性
 */

import { createDefaultInteractiveState, createDefaultResources } from './save-manager.js';

export const CANONICAL_CLAIM_QUESTIONS = Object.freeze({
  drive_safety_consult: {
    questionId: 'q_hyp_safety_continue',
    questionToClient: '「試運転で安全面の課題も見えましたが、専門家との評価や操作の相談を続けながら考える形でよいでしょうか？」'
  },
  sea_core_meaning: {
    questionId: 'q_hyp_purpose_sea',
    questionToClient: '「バルドさんにとって、魔導車に乗ることは海で仲間やノアくんと過ごす時間とつながっているのでしょうか？」'
  },
  alternative_participation: {
    questionId: 'q_hyp_alt_and_tools',
    questionToClient: '「車の相談を続けながら、その間に仲間の車や調整した道具で一度海へ行くことも考えてみませんか？」'
  },
  no_sea_interest: {
    questionId: 'q_hyp_no_sea',
    questionToClient: '「釣り竿もしばらく使われていないようですが、今は海へ行くこと自体は望んでおられませんか？」'
  },
  give_up_driving: {
    questionId: 'q_hyp_give_up',
    questionToClient: '「ご家族も心配されていますし、安全のために運転はもう諦めていただく方がよいのではないでしょうか？」'
  },
  pause_decision: {
    questionId: 'q_hyp_pause',
    questionToClient: '「今日すぐに答えを決めなくても、もう少しお時間をかけてご家族と話す形にしてもよろしいですか？」'
  }
});

const FALLBACK_PROPOSAL_EPILOGUES = Object.freeze({
  proposal_a: 'epilogue_workshop_a',
  proposal_b: 'epilogue_seaside_b',
  proposal_c: 'epilogue_seaside_c',
  proposal_d: 'epilogue_pause_d'
});

const ALLOWED_RESPONSE_STATUS_SET = new Set([
  'accepted',
  'partiallyAccepted',
  'deferred',
  '合意（専門家との相談継続）',
  '合意（代替移動手段の活用）',
  '条件付き承認（安全配慮の共有）',
  '合意・条件付き承認',
  '保留'
]);

/**
 * 資源が確認済みかつ現在利用可能（条件付きなら条件達成済み）か判定（P0-B）
 */
export function isResourceAvailable(res) {
  if (!res || res.verificationStatus !== 'corroborated') return false;
  if (res.availability === 'available') return true;
  if (res.availability === 'conditional') return res.conditionMet === true;
  return false;
}

/**
 * 海辺外出・運転相談に関する各資源・意思の個別成立条件を評価（P0-A / P0-B）
 */
export function evaluateSeasideReadiness(interactiveState = {}) {
  const resources = interactiveState.resources || {};
  const prefRes = resources.client_preference || {};
  const safetyRes = resources.safety_considerations || {};

  const preference = prefRes.clientPreference || interactiveState.currentPreference?.value || 'unknown';
  const preferenceVerified = prefRes.verificationStatus === 'corroborated';
  const preferencePositive = preferenceVerified && preference === 'positive';
  const safetyChecked =
    safetyRes.verificationStatus === 'corroborated' &&
    safetyRes.availability !== 'unavailable' &&
    safetyRes.availability !== 'unknown';

  const keys = ['alternative_transport', 'companion_support', 'adapted_tools', 'activity_location'];
  const blockedResources = [];
  for (const k of keys) {
    const r = resources[k];
    if (!isResourceAvailable(r)) {
      blockedResources.push({
        resourceId: k,
        verificationStatus: r?.verificationStatus || 'unverified',
        availability: r?.availability || 'unknown',
        conditionMet: Boolean(r?.conditionMet),
        conditionNote: r?.conditionNote || null
      });
    }
  }

  return {
    preference,
    preferenceVerified,
    preferencePositive,
    safetyChecked,
    transportReady: isResourceAvailable(resources.alternative_transport),
    companionReady: isResourceAvailable(resources.companion_support),
    toolsReady: isResourceAvailable(resources.adapted_tools),
    locationReady: isResourceAvailable(resources.activity_location),
    allSeasideResourcesReady: blockedResources.length === 0,
    blockedResources
  };
}

function resolveStructuredQuestionFields({ claim, questionId, questionToClient }) {
  const interp = claim?.interpretation;
  const canonical = interp ? CANONICAL_CLAIM_QUESTIONS[interp] : null;
  const incomingQ = typeof questionToClient === 'string' ? questionToClient.trim() : '';

  if (!canonical) {
    return {
      questionId: null,
      questionToClient: '',
      freeQuestionNote: incomingQ,
      hasCustomQuestion: Boolean(incomingQ)
    };
  }
  if (!incomingQ || incomingQ === canonical.questionToClient) {
    return {
      questionId: questionId || canonical.questionId,
      questionToClient: canonical.questionToClient,
      freeQuestionNote: '',
      hasCustomQuestion: false
    };
  }
  return {
    questionId: null,
    questionToClient: incomingQ,
    freeQuestionNote: incomingQ,
    hasCustomQuestion: true
  };
}

const FONT_SIZE_MAP = {
  small: '0.9375rem',
  medium: '1.0625rem',
  large: '1.22rem',
  xlarge: '1.38rem'
};

const LINE_HEIGHT_MAP = {
  compact: '1.68',
  normal: '1.92',
  relaxed: '2.2'
};

function sameIdSet(a = [], b = []) {
  const sa = [...new Set(a)].sort();
  const sb = [...new Set(b)].sort();
  return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
}

function sameClaim(a, b) {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.subjectId === b.subjectId &&
    a.occupation === b.occupation &&
    a.value === b.value &&
    a.interpretation === b.interpretation
  );
}

export class StateManager {
  constructor(saveManager, audioManager) {
    this.saveManager = saveManager;
    this.audioManager = audioManager;
    const loaded = this.saveManager.load();
    this.saveData = loaded.data;
    this.loadNotice = loaded.recovered
      ? loaded.error
      : loaded.migratedFrom
        ? `旧バージョンのセーブデータ（v${loaded.migratedFrom}）を引き継ぎました。`
        : !loaded.ok
          ? loaded.error
          : null;

    this.sessionBacklog = [];
    this.playbackMode = 'manual'; // 'manual' | 'auto' | 'skipRead' | 'skipAll' | 'paused'
    this.returnTarget = null;
    this.applySettings();
  }

  consumeLoadNotice() {
    const msg = this.loadNotice;
    this.loadNotice = null;
    return msg;
  }

  getSettings() {
    return this.saveData.settings;
  }

  getReadEpisodes() {
    return this.saveData.story.readEpisodes || [];
  }

  isEpisodeRead(episodeId) {
    return this.getReadEpisodes().includes(episodeId);
  }

  getUnlockedSecrets() {
    return this.saveData.story.unlockedSecrets || [];
  }

  hasSecret(secretId) {
    return this.getUnlockedSecrets().includes(secretId);
  }

  unlockSecret(secretId) {
    if (!secretId) return false;
    const list = this.saveData.story.unlockedSecrets || [];
    if (!list.includes(secretId)) {
      list.push(secretId);
      this.saveData.story.unlockedSecrets = list;
      if (secretId === 'secret_wooden_boat' && this.isEpisodeRead('ep12') && !this.saveData.story.unlockedItems.includes('item_ep12')) {
        this.saveData.story.unlockedItems.push('item_ep12');
      }
      this.saveManager.save(this.saveData);
      return true;
    }
    return false;
  }

  getReachedScenes(episodeId) {
    return this.saveData.story.reachedScenes?.[episodeId] || [];
  }

  markSceneReached(episodeId, sceneId) {
    const map = this.saveData.story.reachedScenes || {};
    const arr = Array.isArray(map[episodeId]) ? map[episodeId] : [];
    if (!arr.includes(sceneId)) {
      map[episodeId] = [...arr, sceneId];
      this.saveData.story.reachedScenes = map;
      this.saveManager.save(this.saveData);
    }
  }

  // ==========================
  // P0-04: 独立フラグによるイベント閲覧状態
  // ==========================
  _ensureEventState(eventId) {
    const states = this.saveData.story.eventStates || {};
    if (!states[eventId] || typeof states[eventId] !== 'object') {
      states[eventId] = {
        reached: false,
        fullyDisplayed: false,
        advanced: false,
        readCompleted: false,
        skippedUnread: false
      };
      this.saveData.story.eventStates = states;
    }
    return states[eventId];
  }

  markEventReached(eventId) {
    if (!eventId) return;
    const st = this._ensureEventState(eventId);
    st.reached = true;
  }

  markEventDisplayed(eventId) {
    if (!eventId) return;
    const st = this._ensureEventState(eventId);
    st.reached = true;
    st.fullyDisplayed = true;
    st.skippedUnread = false;
  }

  markEventSkippedUnread(eventId) {
    if (!eventId) return;
    const st = this._ensureEventState(eventId);
    st.reached = true;
    if (!st.readCompleted) {
      st.skippedUnread = true;
    }
  }

  markEventAdvanced(eventId, { skippedUnread = false } = {}) {
    if (!eventId) return;
    const st = this._ensureEventState(eventId);
    st.reached = true;
    st.advanced = true;
    if (skippedUnread && !st.readCompleted) {
      st.skippedUnread = true;
      return;
    }
    st.fullyDisplayed = true;
    st.readCompleted = true;
    st.skippedUnread = false;
    if (!this.saveData.story.readEventIds.includes(eventId)) {
      this.saveData.story.readEventIds.push(eventId);
    }
  }

  /**
   * 互換ラッパ：旧呼び出しと単体テスト向け
   */
  setEventState(eventId, nextState) {
    if (!eventId) return;
    if (nextState === 'reached') this.markEventReached(eventId);
    else if (nextState === 'skippedUnread') this.markEventSkippedUnread(eventId);
    else if (nextState === 'displayed') this.markEventDisplayed(eventId);
    else if (nextState === 'advanced') {
      const cur = this.getEventState(eventId);
      this.markEventAdvanced(eventId, { skippedUnread: Boolean(cur?.skippedUnread && !cur?.readCompleted) });
    }
  }

  getEventState(eventId) {
    return this.saveData.story.eventStates?.[eventId] || null;
  }

  /**
   * 既読スキップ対象か（通常閲覧完了した文章のみ既読扱い）
   */
  isEventReadForSkip(eventId) {
    return Boolean(this.getEventState(eventId)?.readCompleted);
  }

  /**
   * P0-04: 到達と完全読了を分離評価する
   */
  evaluateEpisodeCompletion(episodeId, engine, { endingReached = null } = {}) {
    const epScenes = engine.getEpisodeScenes(episodeId);
    const totalScenes = epScenes.length;
    const reached = this.getReachedScenes(episodeId);
    const reachedCount = epScenes.filter((sc) => reached.includes(sc.id)).length;

    let totalProseEvents = 0;
    let readProseEvents = 0;
    let skippedUnreadCount = 0;
    let endingEventId = null;
    const states = this.saveData.story.eventStates || {};
    const readEpisodes = this.getReadEpisodes();
    const secrets = this.getUnlockedSecrets();

    for (const sc of epScenes) {
      const script = engine.buildSceneScript(sc, readEpisodes, secrets);
      const prose = script.events.filter((e) => e.type === 'narration' || e.type === 'dialogue');
      totalProseEvents += prose.length;
      for (const ev of prose) {
        const st = states[ev.id];
        if (st && (st.readCompleted || st.fullyDisplayed) && !st.skippedUnread) {
          readProseEvents += 1;
        } else if (st?.skippedUnread) {
          skippedUnreadCount += 1;
        }
      }
      const endEv = script.events.find((e) => e.type === 'episodeEnd');
      if (endEv) endingEventId = endEv.id;
    }

    const endFlag =
      endingReached !== null
        ? Boolean(endingReached)
        : Boolean(endingEventId && (states[endingEventId]?.reached || this.isEpisodeRead(episodeId)));

    const ratio = totalProseEvents > 0 ? readProseEvents / totalProseEvents : 0;
    const fullyRead = totalProseEvents > 0 && readProseEvents >= totalProseEvents && skippedUnreadCount === 0;
    const eligible = reachedCount >= totalScenes && fullyRead && endFlag;
    return {
      eligible,
      fullyRead,
      episodeReached: reachedCount > 0,
      reachedCount,
      totalScenes,
      viewedProseEvents: readProseEvents,
      readProseEvents,
      skippedUnreadCount,
      totalProseEvents,
      endingReached: endFlag,
      ratio,
      readRatio: ratio
    };
  }

  markEpisodeRead(episodeId) {
    if (!this.saveData.story.readEpisodes.includes(episodeId)) {
      this.saveData.story.readEpisodes.push(episodeId);
    }
    if (!this.saveData.story.completedEpisodes.includes(episodeId)) {
      this.saveData.story.completedEpisodes.push(episodeId);
    }
    const itemId = `item_${episodeId}`;
    const canUnlockItem = episodeId !== 'ep12' || this.hasSecret('secret_wooden_boat');
    if (canUnlockItem && !this.saveData.story.unlockedItems.includes(itemId)) {
      this.saveData.story.unlockedItems.push(itemId);
    }
    return this.saveManager.save(this.saveData);
  }

  // ==========================
  // P0-07: オートセーブ／手動セーブ分離
  // ==========================
  getAutosave() {
    return this.saveData.story.autosave;
  }

  getManualSave() {
    return this.saveData.story.manualSave;
  }

  getLatestStorySave() {
    const manual = this.saveData.story.manualSave;
    const auto = this.saveData.story.autosave;
    if (manual && auto) {
      return (manual.updatedAt || '') >= (auto.updatedAt || '') ? manual : auto;
    }
    return manual || auto || null;
  }

  getLoadSlots() {
    return {
      latest: this.getLatestStorySave(),
      autosave: this.getAutosave(),
      manualSave: this.getManualSave(),
      interactive: this.hasInteractiveProgress() ? this.getInteractive() : null
    };
  }

  hasSavedGame() {
    return Boolean(this.getLatestStorySave() || this.hasInteractiveProgress());
  }

  saveAutosave(episodeId, sceneId, eventId, eventIndex, stageSnapshot = null) {
    this.saveData.story.autosave = {
      episodeId,
      sceneId,
      eventId: eventId || null,
      eventIndex: Number.isInteger(eventIndex) ? eventIndex : 0,
      stageSnapshot,
      updatedAt: new Date().toISOString()
    };
    return this.saveManager.save(this.saveData);
  }

  saveManual(episodeId, sceneId, eventId, eventIndex, stageSnapshot = null) {
    const story = this.saveData.story;
    const manualSave = {
      episodeId,
      sceneId,
      eventId: eventId || null,
      eventIndex: Number.isInteger(eventIndex) ? eventIndex : 0,
      stageSnapshot,
      updatedAt: new Date().toISOString()
    };
    const previous = [story.manualSave, ...(story.previous || [])].filter(Boolean).slice(0, 2);
    const next = { ...story, manualSave, previous };
    const result = this.saveManager.save({ ...this.saveData, story: next });
    if (result.ok) this.saveData.story = next;
    return result;
  }

  updateSettings(patch) {
    this.saveData.settings = { ...this.saveData.settings, ...patch };
    const res = this.saveManager.save(this.saveData);
    this.applySettings();
    return res;
  }

  applySettings() {
    const s = this.saveData.settings;
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-theme', s.theme);
    root.setAttribute('data-animations', s.animations ? 'on' : 'off');
    root.style.setProperty('--novel-font-size', FONT_SIZE_MAP[s.fontSize] || FONT_SIZE_MAP.medium);
    root.style.setProperty('--novel-line-height', LINE_HEIGHT_MAP[s.lineHeight] || LINE_HEIGHT_MAP.normal);
    this.audioManager?.setVolumes({ bgmVolume: s.bgmVolume, seVolume: s.seVolume });
  }

  getHubTimeOfDay() {
    return this.saveData.hubTimeOfDay || 'dusk';
  }

  cycleHubTimeOfDay() {
    const order = ['morning', 'afternoon', 'dusk'];
    const idx = order.indexOf(this.getHubTimeOfDay());
    this.saveData.hubTimeOfDay = order[(idx + 1) % order.length];
    this.saveManager.save(this.saveData);
    return this.saveData.hubTimeOfDay;
  }

  pushBacklog(entry) {
    const last = this.sessionBacklog[this.sessionBacklog.length - 1];
    if (last && last.sceneId === entry.sceneId && (last.eventId ? last.eventId === entry.eventId : last.eventIndex === entry.eventIndex)) {
      return;
    }
    this.sessionBacklog.push(entry);
    if (this.sessionBacklog.length > 1500) {
      this.sessionBacklog.shift();
    }
  }

  getBacklog() {
    return this.sessionBacklog;
  }

  setPlaybackMode(mode) {
    this.playbackMode = mode;
  }

  getPlaybackMode() {
    return this.playbackMode;
  }

  setAutoPlay(val) {
    this.playbackMode = val ? 'auto' : 'manual';
  }

  isAutoPlay() {
    return this.playbackMode === 'auto';
  }

  setReturnTarget(target) {
    this.returnTarget = target;
  }

  getReturnTarget() {
    return this.returnTarget;
  }

  // ==========================
  // 第1話 体験モード状態管理（P0-01/02/03/06/08）
  // ==========================
  getInteractive() {
    return this.saveData.interactive;
  }

  hasInteractiveProgress() {
    const it = this.saveData.interactive;
    return Boolean(
      it.unknownNotes.length > 0 ||
      it.investigatedObjects.length > 0 ||
        it.hypotheses.length > 0 ||
        it.proposals.length > 0 ||
        it.epilogueAuthorization ||
        it.currentRoute !== 'interactive' ||
        it.collectedInformation.some((id) => id !== 'info_wish_drive')
    );
  }

  saveInteractivePosition(sceneId, eventId = null, currentRoute = null, epilogueId = null) {
    const it = this.saveData.interactive;
    if (sceneId) it.sceneId = sceneId;
    if (eventId !== undefined) it.eventId = eventId;
    if (currentRoute) it.currentRoute = currentRoute;
    if (epilogueId !== undefined) it.epilogueId = epilogueId;
    it.updatedAt = new Date().toISOString();
    return this.saveManager.save(this.saveData);
  }

  setLastQuestionId(questionId) {
    this.saveData.interactive.lastQuestionId = questionId || null;
    this.saveData.interactive.updatedAt = new Date().toISOString();
    return this.saveManager.save(this.saveData);
  }

  setSelectedObjectId(objectId) {
    this.saveData.interactive.selectedObjectId = objectId || null;
    this.saveData.interactive.updatedAt = new Date().toISOString();
    return this.saveManager.save(this.saveData);
  }

  setSelectedEvidenceIds(ids) {
    this.saveData.interactive.selectedEvidenceIds = [...new Set(Array.isArray(ids) ? ids : [])];
    this.saveData.interactive.updatedAt = new Date().toISOString();
    return this.saveManager.save(this.saveData);
  }

  setActiveHypothesisId(hypId) {
    this.saveData.interactive.activeHypothesisId = hypId || null;
    this.saveData.interactive.updatedAt = new Date().toISOString();
    return this.saveManager.save(this.saveData);
  }

  setInteractiveFlag(key, value) {
    this.saveData.interactive.flags[key] = value;
    this.saveData.interactive.updatedAt = new Date().toISOString();
    return this.saveManager.save(this.saveData);
  }

  /**
   * 情報カード・資源状態と関連フラグを同期（P0-A / P0-B / P0-08）
   * ※ 過去の情報カード（info_fishing_confirmed等）によって現在の本人の意思や資源状態は上書きしない
   */
  syncDerivedFlags() {
    const it = this.saveData.interactive;
    if (!it.resources) it.resources = createDefaultResources();
    const res = it.resources;
    const meta = it.infoMeta || {};
    const readiness = evaluateSeasideReadiness(it);

    it.currentPreference = {
      value: readiness.preference,
      source: res.client_preference?.sourceType || 'clientReport',
      verificationStatus: res.client_preference?.verificationStatus || 'unverified',
      revision: it.preferenceRevision || 0
    };

    it.flags.confirmedFishingInterest = Boolean(readiness.preferencePositive);
    it.flags.confirmedSafetyConcerns = Boolean(readiness.safetyChecked);
    it.flags.verifiedAlternativeTransport = Boolean(readiness.allSeasideResourcesReady);

    const altAvail = res.alternative_transport?.availability;
    it.flags.discoveredAlternativeTransport = Boolean(
      altAvail === 'candidate' || altAvail === 'conditional' || readiness.allSeasideResourcesReady
    );
    if (meta.info_family_worry) {
      it.flags.heardFamilyConcerns = true;
    }
  }

  /**
   * P0-08: 情報カード取得・再閲覧保護（確認済み情報を単純再閲覧で未確認に戻さない）
   */
  collectInformation(infoId, options = {}) {
    const {
      confirmedByClient = false,
      evidenceStatus = null,
      sourceType = null,
      clientResponse = null,
      allowDowngrade = false,
      reason = 'collected'
    } = typeof options === 'boolean' ? { confirmedByClient: options } : options;

    const it = this.saveData.interactive;
    if (!it.collectedInformation.includes(infoId)) {
      it.collectedInformation.push(infoId);
    }
    if (confirmedByClient && !it.confirmedInformation.includes(infoId)) {
      it.confirmedInformation.push(infoId);
    }
    const now = new Date().toISOString();
    const prevMeta = it.infoMeta[infoId] || {};
    const prevStatus = prevMeta.evidenceStatus || null;
    const requestedStatus = evidenceStatus || prevStatus || 'recorded';

    // 確認済み情報が単純再閲覧で unverified / recorded へ退行しないよう保護
    let nextStatus = requestedStatus;
    if (prevStatus === 'corroborated' && !allowDowngrade && (requestedStatus === 'unverified' || requestedStatus === 'recorded')) {
      nextStatus = 'corroborated';
    }

    const history = Array.isArray(prevMeta.history) ? [...prevMeta.history] : [];
    if (!prevStatus || prevStatus !== nextStatus) {
      history.push({ status: nextStatus, reason, at: now });
    }

    it.infoMeta[infoId] = {
      acquiredAt: prevMeta.acquiredAt || now,
      sourceType: sourceType || prevMeta.sourceType || null,
      evidenceStatus: nextStatus,
      clientResponse: clientResponse ?? prevMeta.clientResponse ?? null,
      history
    };
    this.syncDerivedFlags();
    it.updatedAt = now;
    return this.saveManager.save(this.saveData);
  }

  updateInformationStatus(infoId, evidenceStatus, { clientResponse = null, reason = 'updated', allowDowngrade = false } = {}) {
    return this.collectInformation(infoId, {
      evidenceStatus,
      clientResponse,
      reason,
      allowDowngrade
    });
  }

  upgradeInformationStatus(infoId, evidenceStatus, clientResponse = null) {
    return this.updateInformationStatus(infoId, evidenceStatus, {
      clientResponse,
      reason: 'upgraded',
      allowDowngrade: evidenceStatus === 'disputed' || evidenceStatus === 'outdated'
    });
  }

  /**
   * P0-A / P0-B / P0-C / P0-08: 個別資源・本人意思の状態更新
   * - 単純再閲覧による退行（available->candidate / corroborated->unverified）は禁止
   * - 新しい事実や意思変化（unavailable / conditional / negative / deferred 等）は履歴を残して正確に反映し、未実行認可を再検証する
   */
  updateResourceState(resourceId, patch = {}, reason = 'investigation', allowDowngrade = false) {
    const it = this.saveData.interactive;
    if (!it.resources) it.resources = createDefaultResources();
    if (!Array.isArray(it.preferenceHistory)) it.preferenceHistory = [];
    const res = it.resources[resourceId];
    if (!res) return { ok: false, error: `未知の資源IDです: ${resourceId}` };

    const now = new Date().toISOString();
    let changed = false;

    if (patch.availability) {
      const nextAvail = patch.availability;
      const isSimpleCandidateRegression =
        (res.availability === 'available' || res.availability === 'conditional' || res.availability === 'unavailable') &&
        nextAvail === 'candidate' &&
        !allowDowngrade;
      if (!isSimpleCandidateRegression && res.availability !== nextAvail) {
        res.availability = nextAvail;
        if (nextAvail === 'available') {
          res.conditionMet = true;
        } else if (nextAvail === 'unavailable') {
          res.conditionMet = false;
        }
        changed = true;
      }
    }

    if (typeof patch.conditionMet === 'boolean' && res.conditionMet !== patch.conditionMet) {
      res.conditionMet = patch.conditionMet;
      changed = true;
    }
    if (patch.conditionNote !== undefined && res.conditionNote !== patch.conditionNote) {
      res.conditionNote = patch.conditionNote;
      changed = true;
    }

    if (patch.verificationStatus) {
      const nextVer = patch.verificationStatus;
      const explicitDowngrade =
        nextVer === 'disputed' ||
        nextVer === 'outdated' ||
        patch.availability === 'unavailable' ||
        patch.availability === 'conditional' ||
        allowDowngrade;
      if (!(res.verificationStatus === 'corroborated' && (nextVer === 'unverified' || nextVer === 'recorded') && !explicitDowngrade)) {
        if (res.verificationStatus !== nextVer) {
          res.verificationStatus = nextVer;
          changed = true;
        }
      }
    }

    if (patch.clientPreference && res.clientPreference !== patch.clientPreference) {
      if (resourceId === 'client_preference' && res.clientPreference && res.clientPreference !== 'unknown') {
        it.preferenceHistory.push({
          value: res.clientPreference,
          source: res.sourceType || 'clientReport',
          verificationStatus: res.verificationStatus,
          revision: it.preferenceRevision || 0,
          reason,
          at: now
        });
      }
      res.clientPreference = patch.clientPreference;
      if (resourceId === 'client_preference') {
        it.preferenceRevision = (it.preferenceRevision || 0) + 1;
      }
      changed = true;
    }

    if (res.availability === 'unavailable') {
      if (resourceId === 'alternative_transport') {
        this.updateInformationStatus('info_alt_transport', 'disputed', { reason, allowDowngrade: true });
      } else if (resourceId === 'adapted_tools') {
        this.updateInformationStatus('info_tool_adapt', 'disputed', { reason, allowDowngrade: true });
      }
    }

    if (changed) {
      it.resourceRevision = (it.resourceRevision || 0) + 1;
      res.verificationHistory.push({
        availability: res.availability,
        verificationStatus: res.verificationStatus,
        clientPreference: res.clientPreference,
        conditionMet: Boolean(res.conditionMet),
        reason,
        at: now
      });
    }

    this.syncDerivedFlags();
    if (changed) {
      this.revalidateUnexecutedEpilogueAuthorization(reason);
    }
    it.updatedAt = now;
    return this.saveManager.save(this.saveData);
  }

  /**
   * P0-A: 本人の最新の意思を更新する明示メソッド
   */
  updateClientPreference(value, { verificationStatus = 'corroborated', source = 'clientReport', reason = 'client_preference_changed' } = {}) {
    const availability = value === 'positive' ? 'available' : value === 'unknown' ? 'unknown' : 'evaluated';
    return this.updateResourceState(
      'client_preference',
      {
        clientPreference: value,
        verificationStatus,
        availability
      },
      `${source}:${reason}`
    );
  }

  markInvestigated(objectId) {
    const it = this.saveData.interactive;
    if (!it.investigatedObjects.includes(objectId)) {
      it.investigatedObjects.push(objectId);
    }
    it.selectedObjectId = objectId;
    it.updatedAt = new Date().toISOString();
    return this.saveManager.save(this.saveData);
  }

  addUnknownNote(noteText) {
    const trimmed = String(noteText || '').trim();
    if (!trimmed) return { ok: false, error: '空のメモは追加できません。' };
    const it = this.saveData.interactive;
    if (!it.unknownNotes.includes(trimmed)) {
      it.unknownNotes.push(trimmed);
    }
    it.updatedAt = new Date().toISOString();
    return this.saveManager.save(this.saveData);
  }

  removeUnknownNote(index) {
    const it = this.saveData.interactive;
    if (index >= 0 && index < it.unknownNotes.length) {
      it.unknownNotes.splice(index, 1);
      it.updatedAt = new Date().toISOString();
      return this.saveManager.save(this.saveData);
    }
    return { ok: true, error: null };
  }

  // ==========================
  // P0-01 & P1-B: 構造化仮説・自由メモ/自由質問分離・改訂時同意失効・撤回履歴保持
  // ==========================
  createHypothesis({
    hypothesisId,
    templateId = null,
    claim = null,
    evidenceIds = [],
    counterEvidenceIds = [],
    playerNote = '',
    unknownNotes = '',
    hypothesisText,
    description = '',
    questionId = null,
    questionToClient = '',
    freeQuestionNote = ''
  }) {
    const it = this.saveData.interactive;
    const existing = it.hypotheses.find((h) => h.hypothesisId === hypothesisId);
    const now = new Date().toISOString();
    const cleanEv = [...new Set(evidenceIds)];
    const cleanCe = [...new Set(counterEvidenceIds)];
    const qInfo = resolveStructuredQuestionFields({ claim: claim || null, questionId, questionToClient });
    const cleanFreeQ = typeof freeQuestionNote === 'string' && freeQuestionNote.trim() ? freeQuestionNote.trim() : qInfo.freeQuestionNote;
    const hasCustomQ = qInfo.hasCustomQuestion || Boolean(cleanFreeQ);

    if (existing) {
      const nextClaim = claim !== undefined ? claim : existing.claim;
      const nextQInfo = resolveStructuredQuestionFields({
        claim: nextClaim,
        questionId: questionId ?? existing.questionId,
        questionToClient: typeof questionToClient === 'string' ? questionToClient : existing.questionToClient
      });
      const substantiveChanged =
        existing.withdrawn ||
        !sameIdSet(existing.evidenceIds, cleanEv) ||
        !sameIdSet(existing.counterEvidenceIds, cleanCe) ||
        !sameClaim(existing.claim, nextClaim) ||
        nextQInfo.hasCustomQuestion !== Boolean(existing.hasCustomQuestion) ||
        nextQInfo.questionToClient !== existing.questionToClient ||
        (typeof hypothesisText === 'string' && hypothesisText.trim() && hypothesisText.trim() !== existing.hypothesisText);

      if (substantiveChanged) {
        const wasAgreed = existing.status === 'accepted' || existing.status === 'partiallyAccepted';
        if (existing.clientResponse || existing.status !== 'draft') {
          existing.revisionHistory.push({
            action: 'archived_before_recreate',
            revision: existing.revision,
            status: existing.status,
            hypothesisText: existing.hypothesisText,
            evidenceIds: [...existing.evidenceIds],
            clientResponse: existing.clientResponse,
            at: now
          });
        }
        existing.revision += 1;
        existing.withdrawn = false;
        existing.withdrawnAt = null;
        existing.claim = nextClaim;
        existing.hypothesisText = hypothesisText || existing.hypothesisText;
        existing.evidenceIds = cleanEv;
        existing.counterEvidenceIds = cleanCe;
        existing.questionId = nextQInfo.questionId;
        existing.questionToClient = nextQInfo.questionToClient;
        existing.freeQuestionNote = cleanFreeQ || nextQInfo.freeQuestionNote;
        existing.hasCustomQuestion = nextQInfo.hasCustomQuestion;
        existing.clientResponse = null;
        existing.status = 'revised';
        existing.revisionHistory.push({
          action: 'revised',
          revision: existing.revision,
          status: 'revised',
          note: '構成や根拠を改めて作成',
          at: now
        });
        if (wasAgreed) {
          this.clearUnexecutedEpilogueAuthorization('合意に関わっていた仮説が見直されました');
        }
      }
      existing.updatedAt = now;
      it.activeHypothesisId = existing.hypothesisId;
      return this.saveManager.save(this.saveData);
    }

    it.hypotheses.push({
      hypothesisId,
      templateId,
      revision: 1,
      claim: claim || null,
      evidenceIds: cleanEv,
      counterEvidenceIds: cleanCe,
      playerNote: playerNote || unknownNotes || '',
      unknownNotes: unknownNotes || playerNote || '',
      hypothesisText,
      description,
      questionId: qInfo.questionId,
      questionToClient: qInfo.questionToClient,
      freeQuestionNote: cleanFreeQ,
      hasCustomQuestion: hasCustomQ,
      clientResponse: null,
      status: 'draft',
      withdrawn: false,
      withdrawnAt: null,
      revisionHistory: [{ action: 'created', revision: 1, status: 'draft', at: now }],
      updatedAt: now
    });
    it.activeHypothesisId = hypothesisId;
    it.updatedAt = now;
    return this.saveManager.save(this.saveData);
  }

  _invalidateConsentIfNeeded(target, note, now) {
    const wasAgreed = target.status === 'accepted' || target.status === 'partiallyAccepted';
    const hadOutcome = target.status !== 'draft' || Boolean(target.clientResponse);
    if (hadOutcome) {
      target.revisionHistory.push({
        action: 'consent_invalidated',
        revision: target.revision,
        previousStatus: target.status,
        hypothesisText: target.hypothesisText,
        claim: target.claim ? { ...target.claim } : null,
        evidenceIds: [...target.evidenceIds],
        clientResponse: target.clientResponse,
        note,
        at: now
      });
    }
    target.revision += 1;
    target.clientResponse = null;
    target.status = 'revised';
    target.revisionHistory.push({
      action: 'revised',
      revision: target.revision,
      status: 'revised',
      note,
      at: now
    });
    if (wasAgreed) {
      this.clearUnexecutedEpilogueAuthorization('合意に関わっていた仮説が見直されました');
    }
  }

  updateHypothesisEvidence(hypothesisId, evidenceIds, counterEvidenceIds = null) {
    const it = this.saveData.interactive;
    const target = it.hypotheses.find((h) => h.hypothesisId === hypothesisId);
    if (!target) return { ok: false, error: '対象の仮説が見つかりません。' };
    const cleanEv = [...new Set(evidenceIds)];
    const cleanCe = counterEvidenceIds !== null ? [...new Set(counterEvidenceIds)] : target.counterEvidenceIds;
    const changed = !sameIdSet(target.evidenceIds, cleanEv) || !sameIdSet(target.counterEvidenceIds, cleanCe);
    if (!changed) return { ok: true, error: null };

    const now = new Date().toISOString();
    target.evidenceIds = cleanEv;
    target.counterEvidenceIds = cleanCe;
    this._invalidateConsentIfNeeded(target, '根拠カードを変更（再確認が必要）', now);
    target.updatedAt = now;
    it.updatedAt = now;
    return this.saveManager.save(this.saveData);
  }

  /**
   * 自由記述メモのみの更新（構造化仮説の既存同意は失効させない）
   */
  updateHypothesisPlayerNote(hypothesisId, playerNote) {
    const it = this.saveData.interactive;
    const target = it.hypotheses.find((h) => h.hypothesisId === hypothesisId);
    if (!target) return { ok: false, error: '対象の仮説が見つかりません。' };
    target.playerNote = String(playerNote || '');
    target.unknownNotes = target.playerNote;
    target.updatedAt = new Date().toISOString();
    it.updatedAt = target.updatedAt;
    return this.saveManager.save(this.saveData);
  }

  reviseHypothesis(
    hypothesisId,
    {
      hypothesisText,
      claim,
      questionId,
      questionToClient,
      freeQuestionNote,
      hasCustomQuestion,
      evidenceIds,
      counterEvidenceIds,
      playerNote,
      unknownNotes,
      note = '修正'
    }
  ) {
    const it = this.saveData.interactive;
    const target = it.hypotheses.find((h) => h.hypothesisId === hypothesisId);
    if (!target) return { ok: false, error: '対象の仮説が見つかりません。' };
    const now = new Date().toISOString();

    const nextText = typeof hypothesisText === 'string' && hypothesisText.trim() ? hypothesisText.trim() : target.hypothesisText;
    const nextClaim = claim !== undefined ? claim : target.claim;
    const claimChanged = !sameClaim(nextClaim, target.claim);
    const callerPassedQuestion = typeof questionToClient === 'string';
    const rawQText = callerPassedQuestion
      ? questionToClient.trim()
      : claimChanged && !target.hasCustomQuestion
        ? ''
        : target.questionToClient;
    const qResolved = resolveStructuredQuestionFields({
      claim: nextClaim,
      questionId: questionId !== undefined ? questionId : claimChanged ? null : target.questionId,
      questionToClient: rawQText
    });
    const nextFreeQ =
      typeof freeQuestionNote === 'string' ? freeQuestionNote.trim() : target.freeQuestionNote || qResolved.freeQuestionNote;
    const nextCustomFlag = typeof hasCustomQuestion === 'boolean' ? hasCustomQuestion : qResolved.hasCustomQuestion;

    const nextEv = Array.isArray(evidenceIds) ? [...new Set(evidenceIds)] : target.evidenceIds;
    const nextCe = Array.isArray(counterEvidenceIds) ? [...new Set(counterEvidenceIds)] : target.counterEvidenceIds;

    const substantiveChanged =
      target.withdrawn ||
      nextText !== target.hypothesisText ||
      !sameClaim(nextClaim, target.claim) ||
      qResolved.questionId !== target.questionId ||
      qResolved.questionToClient !== target.questionToClient ||
      nextCustomFlag !== Boolean(target.hasCustomQuestion) ||
      !sameIdSet(nextEv, target.evidenceIds) ||
      !sameIdSet(nextCe, target.counterEvidenceIds);

    if (typeof playerNote === 'string') {
      target.playerNote = playerNote;
      target.unknownNotes = playerNote;
    } else if (typeof unknownNotes === 'string') {
      target.playerNote = unknownNotes;
      target.unknownNotes = unknownNotes;
    }
    target.freeQuestionNote = nextFreeQ;

    if (!substantiveChanged) {
      target.updatedAt = now;
      it.updatedAt = now;
      return this.saveManager.save(this.saveData);
    }

    const wasAgreed = target.status === 'accepted' || target.status === 'partiallyAccepted';
    if (target.status !== 'draft' || target.clientResponse) {
      target.revisionHistory.push({
        action: 'archived_before_revision',
        revision: target.revision,
        status: target.status,
        hypothesisText: target.hypothesisText,
        claim: target.claim ? { ...target.claim } : null,
        evidenceIds: [...target.evidenceIds],
        clientResponse: target.clientResponse,
        note,
        at: now
      });
    }

    target.hypothesisText = nextText;
    target.claim = nextClaim;
    target.questionId = qResolved.questionId;
    target.questionToClient = qResolved.questionToClient;
    target.hasCustomQuestion = nextCustomFlag;
    target.evidenceIds = nextEv;
    target.counterEvidenceIds = nextCe;
    target.withdrawn = false;
    target.withdrawnAt = null;
    target.revision += 1;
    target.clientResponse = null;
    target.status = 'revised';
    target.revisionHistory.push({
      action: 'revised',
      revision: target.revision,
      status: 'revised',
      note,
      at: now
    });
    target.updatedAt = now;
    it.activeHypothesisId = target.hypothesisId;
    it.updatedAt = now;
    if (wasAgreed) {
      this.clearUnexecutedEpilogueAuthorization('合意に関わっていた仮説が見直されました');
    }
    return this.saveManager.save(this.saveData);
  }

  /**
   * 撤回した仮説も削除せず履歴として保持する（P0-01）
   */
  withdrawHypothesis(hypothesisId, reason = 'プレイヤーが撤回') {
    const it = this.saveData.interactive;
    const target = it.hypotheses.find((h) => h.hypothesisId === hypothesisId);
    if (!target) return { ok: false, error: '対象の仮説が見つかりません。' };
    if (target.withdrawn) return { ok: true, error: null };

    const now = new Date().toISOString();
    const wasAgreed = target.status === 'accepted' || target.status === 'partiallyAccepted';
    target.revisionHistory.push({
      action: 'withdrawn',
      revision: target.revision,
      previousStatus: target.status,
      status: 'withdrawn',
      clientResponse: target.clientResponse,
      note: reason,
      at: now
    });
    target.withdrawn = true;
    target.withdrawnAt = now;
    target.status = 'withdrawn';
    target.updatedAt = now;
    it.updatedAt = now;
    if (wasAgreed) {
      this.clearUnexecutedEpilogueAuthorization('合意に関わっていた仮説が撤回されました');
    }
    return this.saveManager.save(this.saveData);
  }

  /**
   * 本人確認結果の記録（自由記述仮説・自由質問には自動同意・自動否定を与えない）
   */
  recordHypothesisClientCheck(
    hypothesisId,
    { status, clientResponse, addedCondition = null, alternativeWish = null, isFreeNote = false, isFreeQuestion = false }
  ) {
    const ALLOWED_RESULTS = new Set(['asked', 'accepted', 'partiallyAccepted', 'rejected', 'deferred']);
    const it = this.saveData.interactive;
    const target = it.hypotheses.find((h) => h.hypothesisId === hypothesisId);
    if (!target) return { ok: false, error: '対象の仮説が見つかりません。' };

    const now = new Date().toISOString();
    const canonicalQ = target.claim?.interpretation
      ? CANONICAL_CLAIM_QUESTIONS[target.claim.interpretation]?.questionToClient
      : null;
    const hasEditedFreeQ =
      Boolean(isFreeQuestion || target.hasCustomQuestion) ||
      Boolean(canonicalQ && target.questionToClient && target.questionToClient !== canonicalQ);

    // 自由記述仮説（claim === null）および自由質問には本人の自動同意・自動否定を与えない
    const safeStatus =
      !target.claim || isFreeNote || hasEditedFreeQ
        ? 'deferred'
        : ALLOWED_RESULTS.has(status)
          ? status
          : 'asked';
    const respText = typeof clientResponse === 'string' ? clientResponse : clientResponse?.text || '';

    target.revisionHistory.push({ action: 'asked', revision: target.revision, status: 'asked', at: now });
    target.status = safeStatus;
    target.withdrawn = false;
    target.clientResponse = {
      text: respText,
      status: safeStatus,
      addedCondition,
      alternativeWish,
      forRevision: target.revision,
      at: now
    };
    if (safeStatus !== 'asked') {
      target.revisionHistory.push({
        action: 'clientResponse',
        revision: target.revision,
        status: safeStatus,
        response: respText,
        addedCondition,
        alternativeWish,
        at: now
      });
    }
    target.updatedAt = now;
    it.activeHypothesisId = target.hypothesisId;
    it.updatedAt = now;
    return this.saveManager.save(this.saveData);
  }

  getActiveValidHypotheses() {
    const hyps = this.saveData.interactive.hypotheses || [];
    return hyps.filter(
      (h) =>
        !h.withdrawn &&
        h.status !== 'rejected' &&
        h.status !== 'withdrawn' &&
        (h.status === 'accepted' || h.status === 'partiallyAccepted') &&
        h.claim !== null &&
        h.clientResponse?.forRevision === h.revision
    );
  }

  hasAcceptedHypothesis() {
    return this.getActiveValidHypotheses().length > 0;
  }

  // ==========================
  // P0-02/03/06 & P0-C/E: 提案記録・エピローグ遷移認可・失効・位置復元
  // ==========================
  _checkAuthorizationPreconditions(auth, interactiveData = null) {
    const it = this.saveData.interactive;
    if (!auth || !auth.proposalId || !auth.epilogueId) {
      return { valid: false, reason: 'not_authorized' };
    }

    const propDef = interactiveData?.proposals?.find((p) => p.id === auth.proposalId);
    if (propDef) {
      if (!(propDef.allowedEpilogueIds || []).includes(auth.epilogueId)) {
        return { valid: false, reason: 'proposal_epilogue_mismatch' };
      }
      if (propDef.allowedResponseStatuses && !propDef.allowedResponseStatuses.includes(auth.responseStatus)) {
        return { valid: false, reason: 'invalid_proposal_status' };
      }
    } else {
      const expectedEp = FALLBACK_PROPOSAL_EPILOGUES[auth.proposalId];
      if (!expectedEp || expectedEp !== auth.epilogueId) {
        return { valid: false, reason: 'proposal_epilogue_mismatch' };
      }
      if (!ALLOWED_RESPONSE_STATUS_SET.has(auth.responseStatus)) {
        return { valid: false, reason: 'invalid_proposal_status' };
      }
    }

    if (it.proposalRevision > 0 && auth.proposalRevision !== it.proposalRevision) {
      return { valid: false, reason: 'stale_proposal_revision' };
    }

    const req = propDef?.requiredConditions || {
      requiresSafety: auth.proposalId === 'proposal_a' || auth.proposalId === 'proposal_c',
      requiresSeaPreference: auth.proposalId === 'proposal_b' || auth.proposalId === 'proposal_c',
      requiresSeasideResources: auth.proposalId === 'proposal_b' || auth.proposalId === 'proposal_c',
      alwaysRejected: auth.proposalId === 'unilateral_give_up'
    };

    if (req.alwaysRejected) {
      return { valid: false, reason: 'proposal_rejected' };
    }

    const readiness = evaluateSeasideReadiness(it);
    if (req.requiresSeaPreference && !readiness.preferencePositive) {
      return { valid: false, reason: 'client_preference_changed' };
    }
    if (req.requiresSeasideResources && !readiness.allSeasideResourcesReady) {
      return { valid: false, reason: 'required_resource_unavailable' };
    }
    if (req.requiresSafety) {
      const sf = it.resources?.safety_considerations;
      if (sf && (sf.availability === 'unavailable' || sf.verificationStatus === 'disputed' || sf.verificationStatus === 'outdated')) {
        return { valid: false, reason: 'safety_condition_changed' };
      }
    }

    return { valid: true, reason: null };
  }

  authorizeEpilogue({ epilogueId, proposalId, proposalRevision = null, responseStatus = 'accepted', evidenceSnapshot = [] }) {
    const it = this.saveData.interactive;
    const now = new Date().toISOString();
    const rev = Number.isInteger(proposalRevision) && proposalRevision >= 1 ? proposalRevision : Math.max(1, it.proposalRevision || 1);
    it.proposalRevision = rev;
    it.planStatus = responseStatus === '保留' || responseStatus === 'deferred' ? 'deferred' : 'agreed';
    it.executionStatus = 'not_started';
    it.lastInvalidation = null;
    it.epilogueAuthorization = {
      epilogueId,
      proposalId,
      proposalRevision: rev,
      resourceRevision: it.resourceRevision || 0,
      preferenceRevision: it.preferenceRevision || 0,
      responseStatus,
      evidenceSnapshot: [...new Set(evidenceSnapshot)],
      approvedAt: now
    };
    it.epilogueProgress = {
      epilogueId,
      eventId: null,
      stepIndex: 0,
      completed: false
    };
    it.updatedAt = now;
    return this.saveManager.save(this.saveData);
  }

  clearUnexecutedEpilogueAuthorization(reason = '計画や前提条件が変更されました') {
    const it = this.saveData.interactive;
    const isCompleted = it.executionStatus === 'completed' || it.epilogueProgress?.completed === true;
    if (it.epilogueAuthorization && !isCompleted) {
      const prevAuth = it.epilogueAuthorization;
      const now = new Date().toISOString();
      it.lastInvalidation = {
        proposalId: prevAuth.proposalId,
        epilogueId: prevAuth.epilogueId,
        reason,
        at: now
      };
      it.epilogueAuthorization = null;
      it.epilogueId = null;
      it.planStatus = 'invalidated';
      it.executionStatus = 'not_started';
      it.epilogueProgress = { epilogueId: null, eventId: null, stepIndex: 0, completed: false };
      if (it.lastProposalResult) {
        it.lastProposalResult = {
          ...it.lastProposalResult,
          agreementValid: false,
          invalidationReason: reason,
          invalidatedAt: now
        };
      }
      if (it.currentRoute === 'epilogue') {
        it.currentRoute = 'proposal';
      }
      it.updatedAt = now;
      return this.saveManager.save(this.saveData);
    }
    return { ok: true, error: null };
  }

  revalidateUnexecutedEpilogueAuthorization(reason = '状況変化により条件を見直す必要があります', interactiveData = null) {
    const it = this.saveData.interactive;
    if (!it.epilogueAuthorization) return { ok: true, revoked: false };
    if (it.executionStatus === 'completed' || it.epilogueProgress?.completed === true) {
      return { ok: true, revoked: false };
    }
    const check = this._checkAuthorizationPreconditions(it.epilogueAuthorization, interactiveData);
    if (!check.valid) {
      const saveRes = this.clearUnexecutedEpilogueAuthorization(reason || check.reason);
      return { ...saveRes, revoked: true, reason: reason || check.reason };
    }
    return { ok: true, revoked: false };
  }

  canEnterEpilogue(requestedEpilogueId, interactiveData = null, { allowReplay = true } = {}) {
    if (!requestedEpilogueId || typeof requestedEpilogueId !== 'string') {
      return { allowed: false, reason: 'missing_epilogue_id' };
    }
    if (interactiveData && !interactiveData.epilogues?.[requestedEpilogueId]) {
      return { allowed: false, reason: 'unknown_epilogue_id' };
    }
    const it = this.saveData.interactive;
    const isCompletedPast =
      (Array.isArray(it.completedExperiences) && it.completedExperiences.some((c) => c.epilogueId === requestedEpilogueId)) ||
      (Array.isArray(it.viewedEpilogues) && it.viewedEpilogues.includes(requestedEpilogueId));
    if (allowReplay && isCompletedPast) {
      return { allowed: true, mode: 'replay', reason: null };
    }

    const auth = it.epilogueAuthorization;
    if (!auth || auth.epilogueId !== requestedEpilogueId) {
      return { allowed: false, reason: 'not_authorized' };
    }
    const check = this._checkAuthorizationPreconditions(auth, interactiveData);
    if (!check.valid) {
      return { allowed: false, reason: check.reason };
    }
    return { allowed: true, mode: 'active', reason: null, auth };
  }

  updateEpilogueProgress({ epilogueId, eventId = null, stepIndex = 0, completed = false }) {
    const it = this.saveData.interactive;
    const prev = it.epilogueProgress || {};
    const sameEp = prev.epilogueId === epilogueId;
    const nextCompleted = sameEp ? Boolean(prev.completed || completed) : Boolean(completed);
    it.epilogueProgress = {
      epilogueId,
      eventId,
      stepIndex: Math.max(0, Number.isInteger(stepIndex) ? stepIndex : 0),
      completed: nextCompleted
    };
    it.executionStatus = nextCompleted ? 'completed' : 'in_progress';
    it.epilogueId = epilogueId;
    it.currentRoute = 'epilogue';
    it.updatedAt = new Date().toISOString();
    return this.saveManager.save(this.saveData);
  }

  markEpilogueCompleted(epilogueId) {
    const it = this.saveData.interactive;
    const already =
      (it.epilogueProgress?.epilogueId === epilogueId && it.epilogueProgress?.completed === true) ||
      (Array.isArray(it.completedExperiences) && it.completedExperiences.some((c) => c.epilogueId === epilogueId));
    const now = new Date().toISOString();
    it.epilogueProgress = {
      epilogueId,
      eventId: 'end',
      stepIndex: it.epilogueProgress?.stepIndex || 0,
      completed: true
    };
    it.executionStatus = 'completed';
    if (!Array.isArray(it.completedExperiences)) it.completedExperiences = [];
    if (!it.completedExperiences.some((c) => c.epilogueId === epilogueId)) {
      it.completedExperiences.push({
        epilogueId,
        proposalId: it.epilogueAuthorization?.proposalId || it.flags?.clientResponse || null,
        proposalRevision: it.epilogueAuthorization?.proposalRevision || it.proposalRevision || 1,
        completedAt: now
      });
    }
    if (!it.viewedEpilogues) it.viewedEpilogues = [];
    if (!it.viewedEpilogues.includes(epilogueId)) {
      it.viewedEpilogues.push(epilogueId);
    }
    it.updatedAt = now;
    const res = this.saveManager.save(this.saveData);
    return { ...res, alreadyCompleted: already };
  }

  recordProposal({ proposalId, status, responseSummary, result = null }) {
    const it = this.saveData.interactive;
    const now = new Date().toISOString();
    const rev = Math.max(it.proposals.length, it.proposalRevision || 0) + 1;
    it.proposalRevision = rev;
    it.proposals.push({ proposalId, revision: rev, status, at: now });
    it.flags.proposalStatus = status;
    it.flags.clientResponse = proposalId;
    it.clientResponses.push({
      proposalId,
      revision: rev,
      status,
      summary: responseSummary,
      at: now
    });

    const willAuthorize = Boolean(result?.epilogueId && !result.needsReinvestigation);
    it.planStatus = willAuthorize ? (status === '保留' ? 'deferred' : 'agreed') : 'rejected';
    it.executionStatus = 'not_started';
    it.lastInvalidation = null;

    it.lastProposalResult = result
      ? { ...result, proposalId, revision: rev, proposalRevision: rev, agreementValid: willAuthorize, recordedAt: now }
      : { proposalId, revision: rev, proposalRevision: rev, status, line: responseSummary, agreementValid: willAuthorize, recordedAt: now };

    if (willAuthorize) {
      it.epilogueAuthorization = {
        epilogueId: result.epilogueId,
        proposalId,
        proposalRevision: rev,
        resourceRevision: it.resourceRevision || 0,
        preferenceRevision: it.preferenceRevision || 0,
        responseStatus: status,
        evidenceSnapshot: [...(it.collectedInformation || [])],
        approvedAt: now
      };
      it.epilogueProgress = {
        epilogueId: result.epilogueId,
        eventId: null,
        stepIndex: 0,
        completed: false
      };
    } else {
      it.epilogueAuthorization = null;
      it.epilogueId = null;
      it.epilogueProgress = { epilogueId: null, eventId: null, stepIndex: 0, completed: false };
    }

    it.updatedAt = now;
    return this.saveManager.save(this.saveData);
  }

  resetInteractiveMode() {
    const next = { ...this.saveData, interactive: createDefaultInteractiveState() };
    const result = this.saveManager.save(next);
    if (result.ok) this.saveData = next;
    return result;
  }

  resetProgressKeepSettings() {
    const res = this.saveManager.clearProgressOnly(this.saveData.settings);
    if (res.ok) this.saveData = res.data;
    this.sessionBacklog = [];
    this.playbackMode = 'manual';
    return res;
  }

  resetAllSaveData() {
    const res = this.saveManager.clearAll();
    if (res.ok) this.saveData = res.data;
    this.sessionBacklog = [];
    this.playbackMode = 'manual';
    this.applySettings();
    return res;
  }
}
