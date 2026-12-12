/**
 * セーブシステム（localStorage, バージョン管理・厳格構造バリデーション付き）。
 * - 物語モード（autosave / manualSave 完全分離）と第1話体験モード（interactive）を分離保存
 * - JSON構文・型（厳格boolean含む）・参照関係（episodeId/sceneId/eventId/eventIndex）・状態整合性を検証
 * - 旧セーブ（v1 / v2 / v3）を破壊せず移行（書き込み失敗時は移行成功と偽らず旧キーを保持）
 */

const SAVE_KEY = 'tsuzuki_game_save_v4';
const LEGACY_V3_KEY = 'tsuzuki_game_save_v3';
const LEGACY_V2_KEY = 'tsuzuki_game_save_v2';
const LEGACY_V1_PROGRESS_KEY = 'tsuzuki_reader_v1_progress';
const LEGACY_V1_SETTINGS_KEY = 'tsuzuki_reader_v1_settings';

export const SAVE_VERSION = 4;

export const DEFAULT_SETTINGS = Object.freeze({
  fontSize: 'medium',
  lineHeight: 'normal',
  textSpeed: 'normal',
  instantText: false,
  allowSkipUnread: false,
  showExpressionLabel: false,
  bgmVolume: 45,
  seVolume: 65,
  animations: true,
  theme: 'light',
  readingDisplayMode: 'adv'
});

const RESOURCE_DEFAULTS = {
  client_preference: {
    resourceId: 'client_preference',
    sourceType: 'clientReport',
    availability: 'unknown',
    verificationStatus: 'unverified',
    clientPreference: 'unknown'
  },
  safety_considerations: {
    resourceId: 'safety_considerations',
    sourceType: 'professionalAssessment',
    availability: 'unknown',
    verificationStatus: 'unverified',
    clientPreference: 'neutral'
  },
  alternative_transport: {
    resourceId: 'alternative_transport',
    sourceType: 'resourceCandidate',
    availability: 'unknown',
    verificationStatus: 'unverified',
    clientPreference: 'hesitant'
  },
  companion_support: {
    resourceId: 'companion_support',
    sourceType: 'familyReport',
    availability: 'unknown',
    verificationStatus: 'unverified',
    clientPreference: 'unknown'
  },
  adapted_tools: {
    resourceId: 'adapted_tools',
    sourceType: 'resourceCandidate',
    availability: 'unknown',
    verificationStatus: 'unverified',
    clientPreference: 'unknown'
  },
  activity_location: {
    resourceId: 'activity_location',
    sourceType: 'resourceCandidate',
    availability: 'unknown',
    verificationStatus: 'unverified',
    clientPreference: 'unknown'
  }
};

export function createDefaultResources() {
  const out = {};
  for (const [k, def] of Object.entries(RESOURCE_DEFAULTS)) {
    out[k] = {
      ...def,
      conditionMet: false,
      conditionNote: null,
      verificationHistory: []
    };
  }
  return out;
}

export function createDefaultInteractiveState() {
  return {
    schemaVersion: 3,
    mode: 'interactive',
    episodeId: 'ep01',
    currentRoute: 'interactive', // 'interactive' | 'investigation' | 'ledger' | 'proposal' | 'epilogue'
    sceneId: 'ep01-int-01',
    eventId: 'ep01-int-01-e001',
    epilogueId: null,
    selectedObjectId: null,
    lastQuestionId: null,
    selectedEvidenceIds: [],
    activeHypothesisId: null,
    collectedInformation: [],
    confirmedInformation: [],
    infoMeta: {}, // { [infoId]: { acquiredAt, evidenceStatus, sourceType, clientResponse, history } }
    resources: createDefaultResources(),
    currentPreference: {
      value: 'unknown',
      source: 'clientReport',
      verificationStatus: 'unverified',
      revision: 0
    },
    preferenceHistory: [],
    investigatedObjects: [],
    hypotheses: [],
    unknownNotes: [],
    proposals: [],
    planStatus: 'none', // 'none' | 'proposed' | 'agreed' | 'deferred' | 'rejected' | 'invalidated'
    executionStatus: 'not_started', // 'not_started' | 'in_progress' | 'completed'
    proposalRevision: 0,
    resourceRevision: 0,
    preferenceRevision: 0,
    flags: {
      askedDrivingPurpose: false,
      reportedBodyDifficulty: false,
      confirmedSafetyConcerns: false,
      askedAboutFamily: false,
      askedMeaningDriveVsSea: false,
      askedFriendReluctance: false,
      confirmedFishingInterest: false,
      heardFamilyConcerns: false,
      discoveredAlternativeTransport: false,
      verifiedAlternativeTransport: false,
      proposalStatus: 'not_proposed',
      clientResponse: null
    },
    clientResponses: [],
    lastProposalResult: null,
    lastInvalidation: null,
    epilogueAuthorization: null,
    epilogueProgress: {
      epilogueId: null,
      eventId: null,
      stepIndex: 0,
      completed: false
    },
    completedExperiences: [],
    viewedEpilogues: [],
    updatedAt: null
  };
}

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    story: {
      autosave: null,
      manualSave: null,
      readEpisodes: [],
      completedEpisodes: [],
      reachedScenes: {},
      eventStates: {}, // { [eventId]: { reached, fullyDisplayed, advanced, readCompleted, skippedUnread } }
      readEventIds: [],
      unlockedItems: [],
      unlockedSecrets: []
    },
    interactive: createDefaultInteractiveState(),
    settings: { ...DEFAULT_SETTINGS },
    hubTimeOfDay: 'dusk'
  };
}

function getDefaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function safeParseJson(raw) {
  if (raw === null || raw === undefined || raw === '') return { parsed: null, corrupted: false };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { parsed: null, corrupted: true };
    }
    return { parsed, corrupted: false };
  } catch {
    return { parsed: null, corrupted: true };
  }
}

function isValidIdString(val) {
  return typeof val === 'string' && val.length > 0 && val.length <= 80;
}

function isStrictBoolean(val) {
  return typeof val === 'boolean';
}

function isEpisodeAllowed(epId, validIds) {
  if (!isValidIdString(epId)) return false;
  if (validIds?.episodeIds) return validIds.episodeIds.has(epId);
  return /^ep(0[1-9]|1[0-2])$/.test(epId);
}

function isSceneAllowed(scId, epId, validIds) {
  if (!isValidIdString(scId)) return false;
  if (validIds?.sceneIds && !validIds.sceneIds.has(scId)) return false;
  if (validIds?.sceneToEpisode) {
    const owner = validIds.sceneToEpisode.get(scId);
    if (!owner || (epId && owner !== epId)) return false;
    return true;
  }
  const m = scId.match(/^(ep(?:0[1-9]|1[0-2]))-s0[1-8]$/);
  if (!m) return false;
  return !epId || m[1] === epId;
}

function isEventAllowed(evId, scId, validIds) {
  if (!isValidIdString(evId)) return false;
  if (validIds?.sceneEventIds && scId) {
    const set = validIds.sceneEventIds.get(scId);
    return Boolean(set && set.has(evId));
  }
  if (validIds?.allEventIds) {
    return validIds.allEventIds.has(evId);
  }
  const m = evId.match(/^(ep(?:0[1-9]|1[0-2])-s0[1-8])-(e\d{3}|bg0|ch[01]|end)$/);
  if (!m) return false;
  return !scId || m[1] === scId;
}

function normalizeSlot(slot, validIds) {
  if (!slot || typeof slot !== 'object' || Array.isArray(slot)) return { slot: null, hadInvalid: Boolean(slot) };
  let hadInvalid = false;

  if (!isEpisodeAllowed(slot.episodeId, validIds) || !isSceneAllowed(slot.sceneId, slot.episodeId, validIds)) {
    return { slot: null, hadInvalid: true };
  }

  let cleanEventId = null;
  if (slot.eventId !== null && slot.eventId !== undefined) {
    if (isEventAllowed(slot.eventId, slot.sceneId, validIds)) {
      cleanEventId = slot.eventId;
    } else {
      hadInvalid = true;
    }
  }

  let cleanIndex = 0;
  const maxPlayable = validIds?.scenePlayableCount?.get(slot.sceneId);
  if (Number.isInteger(slot.eventIndex) && slot.eventIndex >= 0) {
    if (typeof maxPlayable === 'number' && slot.eventIndex >= maxPlayable) {
      hadInvalid = true;
      cleanIndex = 0;
    } else {
      cleanIndex = slot.eventIndex;
    }
  } else if (slot.eventIndex !== undefined) {
    hadInvalid = true;
  }

  return {
    slot: {
      episodeId: slot.episodeId,
      sceneId: slot.sceneId,
      eventId: cleanEventId,
      eventIndex: cleanIndex,
      stageSnapshot:
        slot.stageSnapshot && typeof slot.stageSnapshot === 'object' && !Array.isArray(slot.stageSnapshot)
          ? slot.stageSnapshot
          : null,
      updatedAt: typeof slot.updatedAt === 'string' ? slot.updatedAt : null
    },
    hadInvalid
  };
}

const VALID_HYP_STATUSES = new Set([
  'draft',
  'asked',
  'accepted',
  'partiallyAccepted',
  'rejected',
  'deferred',
  'revised',
  'withdrawn'
]);

const VALID_CLAIM_INTERPRETATIONS = new Set([
  'drive_safety_consult',
  'sea_core_meaning',
  'alternative_participation',
  'no_sea_interest',
  'give_up_driving',
  'pause_decision'
]);

const VALID_AVAILABILITIES = new Set(['unknown', 'candidate', 'evaluated', 'available', 'conditional', 'unavailable']);
const VALID_VERIFICATION_STATUSES = new Set(['recorded', 'unverified', 'corroborated', 'disputed', 'outdated']);
const VALID_PREFERENCES = new Set([
  'unknown',
  'neutral',
  'positive',
  'hesitant',
  'conditional',
  'negative',
  'deferred',
  'reluctant_but_aware',
  'welcomed'
]);
const VALID_PLAN_STATUSES = new Set(['none', 'proposed', 'agreed', 'deferred', 'rejected', 'invalidated']);
const VALID_EXECUTION_STATUSES = new Set(['not_started', 'in_progress', 'completed']);

function normalizeClaim(claim) {
  if (claim === null || claim === undefined) return null;
  if (typeof claim !== 'object' || Array.isArray(claim)) return null;
  if (!VALID_CLAIM_INTERPRETATIONS.has(claim.interpretation)) return null;
  return {
    subjectId: isValidIdString(claim.subjectId) ? claim.subjectId : 'baldo',
    occupation: isValidIdString(claim.occupation) ? claim.occupation : 'living',
    value: isValidIdString(claim.value) ? claim.value : 'autonomy',
    interpretation: claim.interpretation
  };
}

function normalizeClientResponse(resp, defaultRevision = 1) {
  if (resp === null || resp === undefined) return null;
  if (typeof resp === 'string') {
    return {
      text: resp,
      status: 'asked',
      addedCondition: null,
      alternativeWish: null,
      forRevision: defaultRevision,
      at: null
    };
  }
  if (typeof resp !== 'object' || Array.isArray(resp) || typeof resp.text !== 'string') return null;
  return {
    text: resp.text,
    status: VALID_HYP_STATUSES.has(resp.status) ? resp.status : 'asked',
    addedCondition: typeof resp.addedCondition === 'string' ? resp.addedCondition : null,
    alternativeWish: typeof resp.alternativeWish === 'string' ? resp.alternativeWish : null,
    forRevision: Number.isInteger(resp.forRevision) && resp.forRevision >= 1 ? resp.forRevision : defaultRevision,
    at: typeof resp.at === 'string' ? resp.at : null
  };
}

function normalizeHypothesis(h, validIds) {
  if (!h || typeof h !== 'object' || Array.isArray(h)) return null;
  const id = isValidIdString(h.hypothesisId || h.id) ? h.hypothesisId || h.id : null;
  if (!id) return null;
  const text = typeof (h.hypothesisText || h.title) === 'string' ? h.hypothesisText || h.title : null;
  if (!text) return null;

  const revision = Number.isInteger(h.revision) && h.revision >= 1 ? h.revision : 1;
  const rawStatus = VALID_HYP_STATUSES.has(h.status) ? h.status : 'draft';
  const withdrawn = isStrictBoolean(h.withdrawn) ? h.withdrawn : rawStatus === 'withdrawn';
  const status = withdrawn ? 'withdrawn' : rawStatus;
  const claim = normalizeClaim(h.claim);
  const templateId = isValidIdString(h.templateId) ? h.templateId : null;

  const filterCardIds = (arr) => {
    if (!Array.isArray(arr)) return [];
    const clean = arr.filter((cid) => isValidIdString(cid) && (!validIds?.infoCardIds || validIds.infoCardIds.has(cid)));
    return [...new Set(clean)];
  };

  return {
    hypothesisId: id,
    templateId,
    revision,
    claim,
    evidenceIds: filterCardIds(h.evidenceIds),
    counterEvidenceIds: filterCardIds(h.counterEvidenceIds),
    playerNote: typeof h.playerNote === 'string' ? h.playerNote : typeof h.unknownNotes === 'string' ? h.unknownNotes : '',
    unknownNotes: typeof h.unknownNotes === 'string' ? h.unknownNotes : '',
    hypothesisText: text,
    description: typeof h.description === 'string' ? h.description : '',
    questionId: isValidIdString(h.questionId) ? h.questionId : null,
    questionToClient: typeof h.questionToClient === 'string' ? h.questionToClient : '',
    freeQuestionNote: typeof h.freeQuestionNote === 'string' ? h.freeQuestionNote : '',
    hasCustomQuestion: isStrictBoolean(h.hasCustomQuestion) ? h.hasCustomQuestion : false,
    clientResponse: normalizeClientResponse(h.clientResponse, revision),
    status,
    withdrawn,
    withdrawnAt: typeof h.withdrawnAt === 'string' ? h.withdrawnAt : null,
    revisionHistory: Array.isArray(h.revisionHistory)
      ? h.revisionHistory.filter((r) => r && typeof r === 'object' && !Array.isArray(r))
      : [],
    updatedAt: typeof h.updatedAt === 'string' ? h.updatedAt : null
  };
}

function normalizeEventStateEntry(rawVal) {
  if (!rawVal) return null;
  if (typeof rawVal === 'string') {
    if (rawVal === 'skippedUnread') {
      return { reached: true, fullyDisplayed: false, advanced: false, readCompleted: false, skippedUnread: true };
    }
    if (rawVal === 'reached') {
      return { reached: true, fullyDisplayed: false, advanced: false, readCompleted: false, skippedUnread: false };
    }
    if (rawVal === 'displayed') {
      return { reached: true, fullyDisplayed: true, advanced: false, readCompleted: false, skippedUnread: false };
    }
    if (rawVal === 'advanced') {
      return { reached: true, fullyDisplayed: true, advanced: true, readCompleted: true, skippedUnread: false };
    }
    return null;
  }
  if (typeof rawVal !== 'object' || Array.isArray(rawVal)) return null;
  const keys = ['reached', 'fullyDisplayed', 'advanced', 'readCompleted', 'skippedUnread'];
  for (const k of keys) {
    if (rawVal[k] !== undefined && !isStrictBoolean(rawVal[k])) {
      return null;
    }
  }
  return {
    reached: rawVal.reached === true,
    fullyDisplayed: rawVal.fullyDisplayed === true,
    advanced: rawVal.advanced === true,
    readCompleted: rawVal.readCompleted === true,
    skippedUnread: rawVal.skippedUnread === true
  };
}

function normalizeResources(rawRes) {
  const base = createDefaultResources();
  let hadInvalid = false;
  if (rawRes === undefined || rawRes === null) return { resources: base, hadInvalid: false };
  if (typeof rawRes !== 'object' || Array.isArray(rawRes)) return { resources: base, hadInvalid: true };

  for (const [key, def] of Object.entries(RESOURCE_DEFAULTS)) {
    const incoming = rawRes[key];
    if (!incoming) continue;
    if (typeof incoming !== 'object' || Array.isArray(incoming)) {
      hadInvalid = true;
      continue;
    }
    base[key] = {
      resourceId: def.resourceId,
      sourceType: isValidIdString(incoming.sourceType) ? incoming.sourceType : def.sourceType,
      availability: VALID_AVAILABILITIES.has(incoming.availability) ? incoming.availability : def.availability,
      verificationStatus: VALID_VERIFICATION_STATUSES.has(incoming.verificationStatus)
        ? incoming.verificationStatus
        : def.verificationStatus,
      clientPreference: VALID_PREFERENCES.has(incoming.clientPreference)
        ? incoming.clientPreference
        : def.clientPreference,
      conditionMet: isStrictBoolean(incoming.conditionMet) ? incoming.conditionMet : false,
      conditionNote: typeof incoming.conditionNote === 'string' ? incoming.conditionNote : null,
      verificationHistory: Array.isArray(incoming.verificationHistory)
        ? incoming.verificationHistory.filter((e) => e && typeof e === 'object' && !Array.isArray(e))
        : []
    };
    if (
      (incoming.availability && !VALID_AVAILABILITIES.has(incoming.availability)) ||
      (incoming.verificationStatus && !VALID_VERIFICATION_STATUSES.has(incoming.verificationStatus)) ||
      (incoming.clientPreference && !VALID_PREFERENCES.has(incoming.clientPreference)) ||
      (incoming.conditionMet !== undefined && !isStrictBoolean(incoming.conditionMet))
    ) {
      hadInvalid = true;
    }
  }
  return { resources: base, hadInvalid };
}

export class SaveManager {
  constructor(storage = null, validIds = null) {
    this.storage = storage || getDefaultStorage();
    this.validIds = validIds;
  }

  setValidIds(validIds) {
    this.validIds = validIds;
  }

  load() {
    const base = createDefaultSave();
    if (!this.storage) {
      return {
        data: base,
        ok: false,
        recovered: false,
        migratedFrom: null,
        error: 'ブラウザのストレージ機能を利用できません。'
      };
    }

    try {
      const rawV4 = this.storage.getItem(SAVE_KEY);
      if (rawV4 !== null) {
        const { parsed, corrupted } = safeParseJson(rawV4);
        if (corrupted) {
          return {
            data: base,
            ok: false,
            recovered: true,
            migratedFrom: null,
            error: 'セーブデータが破損していたため初期状態で復旧しました。'
          };
        }
        if (parsed) {
          if (parsed.version !== SAVE_VERSION) {
            return {
              data: base,
              ok: false,
              recovered: true,
              migratedFrom: null,
              error: `未対応のセーブバージョン（${String(parsed.version)}）のため初期状態で起動しました。`
            };
          }
          const validated = this.validateAndNormalize(parsed);
          let errMsg = null;
          if (validated.hadInvalidFields) {
            if (validated.issues.includes('unauthorized_epilogue_state') || validated.issues.includes('invalid_epilogue_authorization')) {
              errMsg = '未確認・不整合な計画認可が見つかったため安全な提案画面へ戻しました。';
            } else if (validated.issues.includes('epilogue_step_out_of_range') || validated.issues.includes('invalid_epilogue_progress')) {
              errMsg = '範囲外のエピローグ位置を安全な値に補正しました。';
            } else {
              errMsg = '一部の不正な保存項目を安全な値に補正しました。';
            }
          }
          return {
            data: validated.data,
            ok: !validated.hadInvalidFields,
            recovered: validated.hadInvalidFields,
            migratedFrom: null,
            issues: validated.issues,
            error: errMsg
          };
        }
      }

      // v3 からの非破壊移行
      const rawV3 = this.storage.getItem(LEGACY_V3_KEY);
      if (rawV3) {
        const { parsed, corrupted } = safeParseJson(rawV3);
        if (!corrupted && parsed) {
          const migrated = this.migrateFromV3(parsed);
          const writeRes = this.save(migrated);
          return {
            data: migrated,
            ok: writeRes.ok,
            recovered: false,
            migratedFrom: writeRes.ok ? 3 : null,
            error: writeRes.ok ? null : `旧セーブ移行の保存に失敗しました：${writeRes.error}`
          };
        }
      }

      // v2 からの非破壊移行
      const rawV2 = this.storage.getItem(LEGACY_V2_KEY);
      if (rawV2) {
        const { parsed, corrupted } = safeParseJson(rawV2);
        if (!corrupted && parsed) {
          const migrated = this.migrateFromV2(parsed);
          const writeRes = this.save(migrated);
          return {
            data: migrated,
            ok: writeRes.ok,
            recovered: false,
            migratedFrom: writeRes.ok ? 2 : null,
            error: writeRes.ok ? null : `旧セーブ移行の保存に失敗しました：${writeRes.error}`
          };
        }
      }

      // v1 からの非破壊移行
      const { parsed: v1Prog } = safeParseJson(this.storage.getItem(LEGACY_V1_PROGRESS_KEY));
      const { parsed: v1Sett } = safeParseJson(this.storage.getItem(LEGACY_V1_SETTINGS_KEY));
      if (v1Prog || v1Sett) {
        const migrated = this.migrateFromV1(v1Prog, v1Sett);
        const writeRes = this.save(migrated);
        return {
          data: migrated,
          ok: writeRes.ok,
          recovered: false,
          migratedFrom: writeRes.ok ? 1 : null,
          error: writeRes.ok ? null : `旧セーブ移行の保存に失敗しました：${writeRes.error}`
        };
      }
    } catch (err) {
      return {
        data: base,
        ok: false,
        recovered: false,
        migratedFrom: null,
        error: err instanceof Error ? err.message : 'ストレージへのアクセスが拒否されました。'
      };
    }

    return { data: base, ok: true, recovered: false, migratedFrom: null, error: null };
  }

  migrateFromV3(v3) {
    const converted = {
      ...v3,
      version: SAVE_VERSION,
      story: { ...(v3.story || {}) },
      interactive: { ...(v3.interactive || {}) }
    };
    const readEps = Array.isArray(converted.story.readEpisodes) ? converted.story.readEpisodes : [];
    const secrets = new Set(Array.isArray(converted.story.unlockedSecrets) ? converted.story.unlockedSecrets : []);
    if (readEps.includes('ep11')) secrets.add('secret_mio_name');
    if (readEps.includes('ep12')) {
      secrets.add('secret_theo_name');
      secrets.add('secret_wooden_boat');
    }
    converted.story.unlockedSecrets = [...secrets];

    const v3Flags = converted.interactive.flags || {};
    const v3Info = converted.interactive.infoMeta || {};
    const res = createDefaultResources();
    if (v3Flags.confirmedFishingInterest) {
      res.client_preference.availability = 'available';
      res.client_preference.verificationStatus = 'corroborated';
      res.client_preference.clientPreference = 'positive';
    }
    if (v3Flags.confirmedSafetyConcerns) {
      res.safety_considerations.availability = 'evaluated';
      res.safety_considerations.verificationStatus = 'corroborated';
    }
    if (v3Flags.verifiedAlternativeTransport && v3Info.info_alt_transport?.evidenceStatus === 'corroborated') {
      res.alternative_transport.availability = 'available';
      res.alternative_transport.verificationStatus = 'corroborated';
      res.companion_support.availability = 'available';
      res.companion_support.verificationStatus = 'corroborated';
      res.adapted_tools.availability = 'available';
      res.adapted_tools.verificationStatus = 'corroborated';
      res.activity_location.availability = 'available';
      res.activity_location.verificationStatus = 'corroborated';
    } else if (v3Flags.discoveredAlternativeTransport) {
      res.alternative_transport.availability = 'candidate';
      res.adapted_tools.availability = 'candidate';
    }
    converted.interactive.resources = res;
    // v3移行では確認可能な提案・返答・前提条件が揃っている場合のみ認可を引き継ぎ、曖昧な合意は捏造しない
    if (converted.interactive.currentRoute === 'epilogue') {
      const targetEpId = converted.interactive.epilogueId;
      const recordedProposals = Array.isArray(converted.interactive.proposals) ? converted.interactive.proposals : [];
      const matchingProp = recordedProposals.find(
        (p) =>
          p &&
          isValidIdString(p.proposalId) &&
          this.validIds?.proposalToEpilogues?.get(p.proposalId)?.has(targetEpId) &&
          this.validIds?.proposalAllowedStatuses?.get(p.proposalId)?.has(p.status)
      );
      if (matchingProp && targetEpId) {
        converted.interactive.epilogueAuthorization = {
          epilogueId: targetEpId,
          proposalId: matchingProp.proposalId,
          proposalRevision: Number.isInteger(matchingProp.revision) ? matchingProp.revision : 1,
          resourceRevision: 1,
          preferenceRevision: 1,
          responseStatus: matchingProp.status,
          evidenceSnapshot: [...(converted.interactive.collectedInformation || [])],
          approvedAt: matchingProp.at || converted.interactive.updatedAt || null
        };
      } else {
        converted.interactive.epilogueAuthorization = null;
        converted.interactive.currentRoute = 'proposal';
        converted.interactive.epilogueId = null;
      }
    }

    return this.validateAndNormalize(converted).data;
  }

  migrateFromV2(v2) {
    const base = createDefaultSave();
    if (v2.progress && typeof v2.progress === 'object') {
      base.story.autosave = normalizeSlot(v2.progress, this.validIds).slot;
    }
    if (Array.isArray(v2.readEpisodes)) {
      const validEps = [...new Set(v2.readEpisodes.filter((id) => isEpisodeAllowed(id, this.validIds)))];
      base.story.readEpisodes = validEps;
      base.story.completedEpisodes = [...validEps];
      base.story.unlockedItems = validEps.map((id) => `item_${id}`);
      const secrets = [];
      if (validEps.includes('ep11')) secrets.push('secret_mio_name');
      if (validEps.includes('ep12')) secrets.push('secret_theo_name', 'secret_wooden_boat');
      base.story.unlockedSecrets = secrets;
    }
    if (v2.settings) {
      base.settings = this.normalizeSettings(v2.settings).settings;
    }
    return base;
  }

  migrateFromV1(v1Prog, v1Sett) {
    const base = createDefaultSave();
    if (v1Prog && typeof v1Prog === 'object') {
      base.story.autosave = normalizeSlot(
        {
          episodeId: v1Prog.currentEpisodeId,
          sceneId: v1Prog.currentSceneId,
          eventIndex: 0,
          updatedAt: v1Prog.updatedAt || null
        },
        this.validIds
      ).slot;
      if (Array.isArray(v1Prog.readEpisodeIds)) {
        const validEps = [...new Set(v1Prog.readEpisodeIds.filter((id) => isEpisodeAllowed(id, this.validIds)))];
        base.story.readEpisodes = validEps;
        base.story.completedEpisodes = [...validEps];
        base.story.unlockedItems = validEps.map((id) => `item_${id}`);
        const secrets = [];
        if (validEps.includes('ep11')) secrets.push('secret_mio_name');
        if (validEps.includes('ep12')) secrets.push('secret_theo_name', 'secret_wooden_boat');
        base.story.unlockedSecrets = secrets;
      }
    }
    if (v1Sett) {
      base.settings = this.normalizeSettings({
        ...v1Sett,
        animations: isStrictBoolean(v1Sett.reducedMotion) ? !v1Sett.reducedMotion : true
      }).settings;
    }
    return base;
  }

  /**
   * 厳格型検証つき設定正規化（文字列 "false" を真とみなさない）
   */
  normalizeSettings(s = {}) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) {
      return { settings: { ...DEFAULT_SETTINGS }, hadInvalid: Boolean(s) };
    }
    let hadInvalid = false;

    const strictBool = (key, fallback) => {
      if (!(key in s)) return fallback;
      if (isStrictBoolean(s[key])) return s[key];
      hadInvalid = true;
      return fallback;
    };

    const pickEnum = (key, allowed, fallback) => {
      if (!(key in s)) return fallback;
      if (allowed.includes(s[key])) return s[key];
      hadInvalid = true;
      return fallback;
    };

    const pickVolume = (key, fallback) => {
      if (!(key in s)) return fallback;
      if (typeof s[key] === 'number' && Number.isFinite(s[key]) && s[key] >= 0 && s[key] <= 100) {
        return s[key];
      }
      hadInvalid = true;
      return fallback;
    };

    return {
      settings: {
        fontSize: pickEnum('fontSize', ['small', 'medium', 'large', 'xlarge'], DEFAULT_SETTINGS.fontSize),
        lineHeight: pickEnum('lineHeight', ['compact', 'normal', 'relaxed'], DEFAULT_SETTINGS.lineHeight),
        textSpeed: pickEnum('textSpeed', ['slow', 'normal', 'fast'], DEFAULT_SETTINGS.textSpeed),
        instantText: strictBool('instantText', DEFAULT_SETTINGS.instantText),
        allowSkipUnread: strictBool('allowSkipUnread', DEFAULT_SETTINGS.allowSkipUnread),
        showExpressionLabel: strictBool('showExpressionLabel', DEFAULT_SETTINGS.showExpressionLabel),
        bgmVolume: pickVolume('bgmVolume', DEFAULT_SETTINGS.bgmVolume),
        seVolume: pickVolume('seVolume', DEFAULT_SETTINGS.seVolume),
        animations: strictBool('animations', DEFAULT_SETTINGS.animations),
        theme: pickEnum('theme', ['light', 'dark', 'high-contrast'], DEFAULT_SETTINGS.theme),
        readingDisplayMode: pickEnum('readingDisplayMode', ['adv', 'sound_novel'], DEFAULT_SETTINGS.readingDisplayMode)
      },
      hadInvalid
    };
  }

  validateAndNormalize(raw) {
    let hadInvalidFields = false;
    const issues = [];
    const base = createDefaultSave();

    const st = raw.story && typeof raw.story === 'object' && !Array.isArray(raw.story) ? raw.story : {};
    if (raw.story && (typeof raw.story !== 'object' || Array.isArray(raw.story))) {
      hadInvalidFields = true;
      issues.push('story_not_object');
    }

    const autoRes = normalizeSlot(st.autosave, this.validIds);
    if (autoRes.hadInvalid) {
      hadInvalidFields = true;
      issues.push('invalid_autosave');
    }
    const manualRes = normalizeSlot(st.manualSave, this.validIds);
    if (manualRes.hadInvalid) {
      hadInvalidFields = true;
      issues.push('invalid_manual_save');
    }

    const rawRead = Array.isArray(st.readEpisodes) ? st.readEpisodes : [];
    if (st.readEpisodes !== undefined && !Array.isArray(st.readEpisodes)) {
      hadInvalidFields = true;
      issues.push('invalid_read_episodes');
    }
    const readEpisodes = [...new Set(rawRead.filter((id) => isEpisodeAllowed(id, this.validIds)))];
    if (readEpisodes.length !== rawRead.length) {
      hadInvalidFields = true;
      issues.push('filtered_read_episodes');
    }

    const rawReached = st.reachedScenes && typeof st.reachedScenes === 'object' && !Array.isArray(st.reachedScenes) ? st.reachedScenes : {};
    if (st.reachedScenes !== undefined && (typeof st.reachedScenes !== 'object' || Array.isArray(st.reachedScenes))) {
      hadInvalidFields = true;
      issues.push('invalid_reached_scenes');
    }
    const reachedScenes = {};
    for (const [epId, scList] of Object.entries(rawReached)) {
      if (!isEpisodeAllowed(epId, this.validIds) || !Array.isArray(scList)) {
        hadInvalidFields = true;
        issues.push('invalid_reached_episode');
        continue;
      }
      const cleanSc = [...new Set(scList.filter((scId) => isSceneAllowed(scId, epId, this.validIds)))];
      if (cleanSc.length !== scList.length) {
        hadInvalidFields = true;
        issues.push('filtered_reached_scene');
      }
      if (cleanSc.length > 0) reachedScenes[epId] = cleanSc;
    }

    const rawEvStates = st.eventStates && typeof st.eventStates === 'object' && !Array.isArray(st.eventStates) ? st.eventStates : {};
    if (st.eventStates !== undefined && (typeof st.eventStates !== 'object' || Array.isArray(st.eventStates))) {
      hadInvalidFields = true;
      issues.push('invalid_event_states');
    }
    const eventStates = {};
    for (const [evId, state] of Object.entries(rawEvStates)) {
      const normalized = normalizeEventStateEntry(state);
      if (normalized && isEventAllowed(evId, null, this.validIds)) {
        eventStates[evId] = normalized;
      } else {
        hadInvalidFields = true;
        issues.push('invalid_event_state_entry');
      }
    }

    const readEventIds = Object.entries(eventStates)
      .filter(([, s]) => s.readCompleted)
      .map(([id]) => id);

    const rawSecrets = Array.isArray(st.unlockedSecrets) ? st.unlockedSecrets : [];
    const allowedSecrets = this.validIds?.secretIds || new Set(['secret_mio_name', 'secret_theo_name', 'secret_wooden_boat']);
    const unlockedSecrets = [...new Set(rawSecrets.filter((sid) => isValidIdString(sid) && allowedSecrets.has(sid)))];
    if (unlockedSecrets.length !== rawSecrets.length) {
      hadInvalidFields = true;
      issues.push('invalid_secrets');
    }

    base.story = {
      autosave: autoRes.slot,
      manualSave: manualRes.slot,
      previous: (Array.isArray(st.previous) ? st.previous : []).slice(0, 2)
        .map(slot => normalizeSlot(slot, this.validIds).slot).filter(Boolean),
      readEpisodes,
      completedEpisodes: [...readEpisodes],
      reachedScenes,
      eventStates,
      readEventIds,
      unlockedItems: readEpisodes.map((id) => `item_${id}`).filter((it) => it !== 'item_ep12' || unlockedSecrets.includes('secret_wooden_boat')),
      unlockedSecrets
    };

    // Interactive state validation
    const inter = raw.interactive && typeof raw.interactive === 'object' && !Array.isArray(raw.interactive) ? raw.interactive : {};
    if (raw.interactive && (typeof raw.interactive !== 'object' || Array.isArray(raw.interactive))) {
      hadInvalidFields = true;
      issues.push('interactive_not_object');
    }
    const defInter = createDefaultInteractiveState();

    if (inter.mode !== undefined && inter.mode !== 'interactive') {
      hadInvalidFields = true;
      issues.push('invalid_interactive_mode');
    }
    if (inter.episodeId !== undefined && inter.episodeId !== 'ep01') {
      hadInvalidFields = true;
      issues.push('invalid_interactive_episode');
    }

    // Deduplicate hypotheses and strip nulls/invalid entries
    const rawHyps = Array.isArray(inter.hypotheses) ? inter.hypotheses : [];
    if (inter.hypotheses !== undefined && !Array.isArray(inter.hypotheses)) {
      hadInvalidFields = true;
      issues.push('hypotheses_not_array');
    }
    const seenHypIds = new Set();
    const hypotheses = [];
    for (const rawH of rawHyps) {
      const h = normalizeHypothesis(rawH, this.validIds);
      if (!h) {
        hadInvalidFields = true;
        issues.push('invalid_hypothesis');
        continue;
      }
      if (seenHypIds.has(h.hypothesisId)) {
        hadInvalidFields = true;
        issues.push('duplicate_hypothesis_id');
        continue;
      }
      seenHypIds.add(h.hypothesisId);
      hypotheses.push(h);
    }

    const cleanFlags = { ...defInter.flags };
    if (inter.flags && typeof inter.flags === 'object' && !Array.isArray(inter.flags)) {
      for (const k of Object.keys(defInter.flags)) {
        if (!(k in inter.flags)) continue;
        if (k === 'proposalStatus' || k === 'clientResponse') {
          if (inter.flags[k] === null || typeof inter.flags[k] === 'string') {
            cleanFlags[k] = inter.flags[k];
          } else {
            hadInvalidFields = true;
            issues.push(`invalid_flag_${k}`);
          }
        } else if (isStrictBoolean(inter.flags[k])) {
          cleanFlags[k] = inter.flags[k];
        } else {
          hadInvalidFields = true;
          issues.push(`invalid_bool_flag_${k}`);
        }
      }
    } else if (inter.flags !== undefined) {
      hadInvalidFields = true;
      issues.push('flags_not_object');
    }

    const resNorm = normalizeResources(inter.resources);
    if (resNorm.hadInvalid) {
      hadInvalidFields = true;
      issues.push('invalid_resources');
    }

    const filterInfoIds = (arr) => {
      if (!Array.isArray(arr)) return [];
      const clean = arr.filter((id) => isValidIdString(id) && (!this.validIds?.infoCardIds || this.validIds.infoCardIds.has(id)));
      if (clean.length !== arr.length) {
        hadInvalidFields = true;
        issues.push('invalid_info_id');
      }
      return [...new Set(clean)];
    };

    const collectedInformation = filterInfoIds(inter.collectedInformation);
    const confirmedInformation = filterInfoIds(inter.confirmedInformation);

    const proposals = Array.isArray(inter.proposals)
      ? inter.proposals.filter(
          (p) =>
            p &&
            typeof p === 'object' &&
            !Array.isArray(p) &&
            isValidIdString(p.proposalId) &&
            (!this.validIds?.proposalIds || this.validIds.proposalIds.has(p.proposalId))
        )
      : [];

    const completedExperiences = Array.isArray(inter.completedExperiences)
      ? inter.completedExperiences.filter(
          (c) =>
            c &&
            typeof c === 'object' &&
            !Array.isArray(c) &&
            isValidIdString(c.epilogueId) &&
            (!this.validIds?.epilogueIds || this.validIds.epilogueIds.has(c.epilogueId))
        )
      : [];

    const viewedEpilogues = Array.isArray(inter.viewedEpilogues)
      ? [...new Set(inter.viewedEpilogues.filter((id) => isValidIdString(id) && (!this.validIds?.epilogueIds || this.validIds.epilogueIds.has(id))))]
      : [];

    const rawProg =
      inter.epilogueProgress && typeof inter.epilogueProgress === 'object' && !Array.isArray(inter.epilogueProgress)
        ? inter.epilogueProgress
        : {};

    const isResReady = (r) =>
      Boolean(
        r &&
          r.verificationStatus === 'corroborated' &&
          (r.availability === 'available' || (r.availability === 'conditional' && r.conditionMet === true))
      );

    const checkUncompletedPreconditions = (proposalId) => {
      const rMap = resNorm.resources;
      const req = this.validIds?.proposalRequirements?.get(proposalId);
      if (req) {
        if (req.alwaysRejected) return false;
        if (req.requiresSeaPreference) {
          const cp = rMap.client_preference;
          if (!cp || cp.verificationStatus !== 'corroborated' || cp.clientPreference !== 'positive') {
            return false;
          }
        }
        if (req.requiresSeasideResources) {
          if (
            !isResReady(rMap.alternative_transport) ||
            !isResReady(rMap.companion_support) ||
            !isResReady(rMap.adapted_tools) ||
            !isResReady(rMap.activity_location)
          ) {
            return false;
          }
        }
        if (req.requiresSafety) {
          const sf = rMap.safety_considerations;
          if (sf && (sf.availability === 'unavailable' || sf.verificationStatus === 'disputed' || sf.verificationStatus === 'outdated')) {
            return false;
          }
        }
        return true;
      }
      return true;
    };

    // Epilogue authorization 意味整合検証（P0-C / P0-D）
    let epilogueAuthorization = null;
    if (inter.epilogueAuthorization !== undefined && inter.epilogueAuthorization !== null) {
      const ea = inter.epilogueAuthorization;
      const isObj = ea && typeof ea === 'object' && !Array.isArray(ea);
      const validEp = isObj && isValidIdString(ea.epilogueId) && (!this.validIds?.epilogueIds || this.validIds.epilogueIds.has(ea.epilogueId));
      const validProp = validEp && isValidIdString(ea.proposalId) && (!this.validIds?.proposalIds || this.validIds.proposalIds.has(ea.proposalId));

      const allowedEpForProp = this.validIds?.proposalToEpilogues?.get(ea?.proposalId);
      const pairMatches = !allowedEpForProp || allowedEpForProp.has(ea?.epilogueId);

      // 不明・null・undefined・拒否系の回答を accepted へ自動補正しない
      const rawRespStatus = ea?.responseStatus;
      const allowedStatuses = this.validIds?.proposalAllowedStatuses?.get(ea?.proposalId);
      const DEFAULT_ALLOWED = new Set([
        'accepted',
        'partiallyAccepted',
        'deferred',
        '合意（専門家との相談継続）',
        '合意（代替移動手段の活用）',
        '条件付き承認（安全配慮の共有）',
        '合意・条件付き承認',
        '保留'
      ]);
      const validStatus =
        typeof rawRespStatus === 'string' &&
        rawRespStatus.length > 0 &&
        (allowedStatuses ? allowedStatuses.has(rawRespStatus) : DEFAULT_ALLOWED.has(rawRespStatus));

      const propMatchesRecord =
        proposals.length === 0 ||
        proposals.some((p) => p.proposalId === ea?.proposalId && (!allowedStatuses || allowedStatuses.has(p.status)));

      const revMatches =
        !Number.isInteger(inter.proposalRevision) ||
        inter.proposalRevision <= 0 ||
        ea?.proposalRevision === inter.proposalRevision;

      const isAlreadyCompleted =
        inter.executionStatus === 'completed' ||
        (rawProg.epilogueId === ea?.epilogueId && rawProg.completed === true) ||
        completedExperiences.some((c) => c.epilogueId === ea?.epilogueId);

      const preconditionsOk = isAlreadyCompleted || checkUncompletedPreconditions(ea?.proposalId);

      if (validProp && pairMatches && validStatus && propMatchesRecord && revMatches && preconditionsOk) {
        epilogueAuthorization = {
          epilogueId: ea.epilogueId,
          proposalId: ea.proposalId,
          proposalRevision: Number.isInteger(ea.proposalRevision) && ea.proposalRevision >= 1 ? ea.proposalRevision : 1,
          resourceRevision: Number.isInteger(ea.resourceRevision) && ea.resourceRevision >= 0 ? ea.resourceRevision : 0,
          preferenceRevision: Number.isInteger(ea.preferenceRevision) && ea.preferenceRevision >= 0 ? ea.preferenceRevision : 0,
          responseStatus: rawRespStatus,
          evidenceSnapshot: Array.isArray(ea.evidenceSnapshot) ? [...new Set(ea.evidenceSnapshot.filter(isValidIdString))] : [],
          approvedAt: typeof ea.approvedAt === 'string' ? ea.approvedAt : null
        };
      } else {
        hadInvalidFields = true;
        issues.push('invalid_epilogue_authorization');
      }
    }

    const validRoutes = new Set(['interactive', 'investigation', 'ledger', 'proposal', 'epilogue']);
    let currentRoute = validRoutes.has(inter.currentRoute) ? inter.currentRoute : 'interactive';
    if (inter.currentRoute !== undefined && !validRoutes.has(inter.currentRoute)) {
      hadInvalidFields = true;
      issues.push('invalid_interactive_route');
    }

    let epilogueId =
      isValidIdString(inter.epilogueId) && (!this.validIds?.epilogueIds || this.validIds.epilogueIds.has(inter.epilogueId))
        ? inter.epilogueId
        : null;
    if (inter.epilogueId && !epilogueId) {
      hadInvalidFields = true;
      issues.push('invalid_epilogue_id');
    }

    const isReplayAuthorized = (targetId) =>
      Boolean(targetId && (completedExperiences.some((c) => c.epilogueId === targetId) || viewedEpilogues.includes(targetId)));

    // 未許可のエピローグ状態を検出して保護
    if (
      currentRoute === 'epilogue' &&
      (!epilogueAuthorization || (epilogueId && epilogueId !== epilogueAuthorization.epilogueId)) &&
      !isReplayAuthorized(epilogueId)
    ) {
      hadInvalidFields = true;
      issues.push('unauthorized_epilogue_state');
      currentRoute = 'proposal';
      epilogueId = null;
    }

    let epilogueProgress = { ...defInter.epilogueProgress };
    if (rawProg.epilogueId) {
      const validProgEp =
        isValidIdString(rawProg.epilogueId) &&
        (!this.validIds?.epilogueIds || this.validIds.epilogueIds.has(rawProg.epilogueId)) &&
        (epilogueAuthorization?.epilogueId === rawProg.epilogueId ||
          (rawProg.completed === true && isReplayAuthorized(rawProg.epilogueId)));
      if (validProgEp) {
        const completedBool = isStrictBoolean(rawProg.completed) ? rawProg.completed : false;
        if (rawProg.completed !== undefined && !isStrictBoolean(rawProg.completed)) {
          hadInvalidFields = true;
          issues.push('invalid_epilogue_completed_flag');
        }

        const stepCount = this.validIds?.epilogueStepCount?.get(rawProg.epilogueId);
        let safeStep = 0;
        if (Number.isInteger(rawProg.stepIndex) && rawProg.stepIndex >= 0) {
          const upper = typeof stepCount === 'number' ? (completedBool ? stepCount : Math.max(0, stepCount - 1)) : Number.MAX_SAFE_INTEGER;
          if (rawProg.stepIndex > upper) {
            hadInvalidFields = true;
            issues.push('epilogue_step_out_of_range');
            safeStep = completedBool && typeof stepCount === 'number' ? stepCount : 0;
          } else {
            safeStep = rawProg.stepIndex;
          }
        } else if (rawProg.stepIndex !== undefined) {
          hadInvalidFields = true;
          issues.push('invalid_epilogue_step_index');
        }

        let safeEvId = null;
        if (rawProg.eventId !== null && rawProg.eventId !== undefined) {
          const allowedEvSet = this.validIds?.epilogueEventIds?.get(rawProg.epilogueId);
          if (isValidIdString(rawProg.eventId) && (!allowedEvSet || allowedEvSet.has(rawProg.eventId))) {
            safeEvId = rawProg.eventId;
          } else {
            hadInvalidFields = true;
            issues.push('invalid_epilogue_event_id');
          }
        }

        epilogueProgress = {
          epilogueId: rawProg.epilogueId,
          eventId: safeEvId,
          stepIndex: safeStep,
          completed: completedBool
        };
      } else {
        hadInvalidFields = true;
        issues.push('invalid_epilogue_progress');
      }
    }

    const cpRes = resNorm.resources.client_preference;
    const rawCurPref =
      inter.currentPreference && typeof inter.currentPreference === 'object' && !Array.isArray(inter.currentPreference)
        ? inter.currentPreference
        : {};
    const prefRevision = Number.isInteger(inter.preferenceRevision) && inter.preferenceRevision >= 0 ? inter.preferenceRevision : 0;
    const currentPreference = {
      value: VALID_PREFERENCES.has(cpRes.clientPreference)
        ? cpRes.clientPreference
        : VALID_PREFERENCES.has(rawCurPref.value)
          ? rawCurPref.value
          : 'unknown',
      source: isValidIdString(rawCurPref.source) ? rawCurPref.source : cpRes.sourceType || 'clientReport',
      verificationStatus: cpRes.verificationStatus || 'unverified',
      revision: Number.isInteger(rawCurPref.revision) && rawCurPref.revision >= 0 ? rawCurPref.revision : prefRevision
    };

    const planStatus = VALID_PLAN_STATUSES.has(inter.planStatus)
      ? epilogueAuthorization || inter.planStatus !== 'agreed'
        ? inter.planStatus
        : 'invalidated'
      : epilogueAuthorization
        ? 'agreed'
        : 'none';
    const executionStatus = VALID_EXECUTION_STATUSES.has(inter.executionStatus)
      ? inter.executionStatus
      : epilogueProgress.completed
        ? 'completed'
        : epilogueProgress.epilogueId
          ? 'in_progress'
          : 'not_started';

    const settRes = this.normalizeSettings(raw.settings || {});
    if (settRes.hadInvalid) {
      hadInvalidFields = true;
      issues.push('invalid_settings');
    }

    base.interactive = {
      ...defInter,
      episodeId: 'ep01',
      currentRoute,
      sceneId: isValidIdString(inter.sceneId) ? inter.sceneId : defInter.sceneId,
      eventId: isValidIdString(inter.eventId) ? inter.eventId : defInter.eventId,
      epilogueId,
      selectedObjectId: isValidIdString(inter.selectedObjectId) ? inter.selectedObjectId : null,
      lastQuestionId: isValidIdString(inter.lastQuestionId) ? inter.lastQuestionId : null,
      selectedEvidenceIds: filterInfoIds(inter.selectedEvidenceIds),
      activeHypothesisId: isValidIdString(inter.activeHypothesisId) ? inter.activeHypothesisId : null,
      collectedInformation,
      confirmedInformation,
      infoMeta: inter.infoMeta && typeof inter.infoMeta === 'object' && !Array.isArray(inter.infoMeta) ? { ...inter.infoMeta } : {},
      resources: resNorm.resources,
      currentPreference,
      preferenceHistory: Array.isArray(inter.preferenceHistory)
        ? inter.preferenceHistory.filter((p) => p && typeof p === 'object' && !Array.isArray(p))
        : [],
      investigatedObjects: Array.isArray(inter.investigatedObjects)
        ? [...new Set(inter.investigatedObjects.filter((id) => isValidIdString(id) && (!this.validIds?.objectIds || this.validIds.objectIds.has(id))))]
        : [],
      hypotheses,
      unknownNotes: Array.isArray(inter.unknownNotes)
        ? inter.unknownNotes.filter((n) => typeof n === 'string' && n.trim().length > 0)
        : [],
      proposals,
      planStatus,
      executionStatus,
      proposalRevision: Number.isInteger(inter.proposalRevision) && inter.proposalRevision >= 0 ? inter.proposalRevision : proposals.length,
      resourceRevision: Number.isInteger(inter.resourceRevision) && inter.resourceRevision >= 0 ? inter.resourceRevision : 0,
      preferenceRevision: prefRevision,
      flags: cleanFlags,
      clientResponses: Array.isArray(inter.clientResponses)
        ? inter.clientResponses.filter((r) => r && typeof r === 'object' && !Array.isArray(r))
        : [],
      lastProposalResult:
        inter.lastProposalResult && typeof inter.lastProposalResult === 'object' && !Array.isArray(inter.lastProposalResult)
          ? { ...inter.lastProposalResult }
          : null,
      lastInvalidation:
        inter.lastInvalidation && typeof inter.lastInvalidation === 'object' && !Array.isArray(inter.lastInvalidation)
          ? { ...inter.lastInvalidation }
          : null,
      epilogueAuthorization,
      epilogueProgress,
      completedExperiences,
      viewedEpilogues,
      updatedAt: typeof inter.updatedAt === 'string' ? inter.updatedAt : null
    };

    base.settings = settRes.settings;
    base.hubTimeOfDay = ['morning', 'afternoon', 'dusk'].includes(raw.hubTimeOfDay) ? raw.hubTimeOfDay : 'dusk';

    return {
      data: base,
      hadInvalidFields,
      severity: hadInvalidFields ? (autoRes.slot === null && manualRes.slot === null && issues.length > 3 ? 'corrupted' : 'minor') : 'none',
      issues
    };
  }

  normalize(raw) {
    return this.validateAndNormalize(raw).data;
  }

  save(saveData) {
    const result = this.writeSave(saveData);
    this.onWrite?.(result);
    return result;
  }

  writeSave(saveData) {
    if (!this.storage) {
      return { ok: false, error: 'ストレージ機能を利用できません。' };
    }
    const payload = this.normalize(saveData);
    payload.version = SAVE_VERSION;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(payload));
      return { ok: true, error: null };
    } catch (err) {
      const name = err && typeof err === 'object' ? err.name : '';
      if (name === 'QuotaExceededError') {
        return { ok: false, error: '保存容量の上限を超えました（QuotaExceededError）。' };
      }
      return { ok: false, error: err instanceof Error ? err.message : 'セーブデータの書き込みに失敗しました。' };
    }
  }

  clearProgressOnly(currentSettings) {
    const fresh = createDefaultSave();
    if (currentSettings) {
      fresh.settings = this.normalizeSettings(currentSettings).settings;
    }
    const res = this.save(fresh);
    if (res.ok && this.storage) {
      try {
        this.storage.removeItem(LEGACY_V3_KEY);
        this.storage.removeItem(LEGACY_V2_KEY);
        this.storage.removeItem(LEGACY_V1_PROGRESS_KEY);
      } catch {
        // ignore
      }
    }
    return { data: fresh, ...res };
  }

  clearAll() {
    if (!this.storage) {
      return { data: createDefaultSave(), ok: false, error: 'ストレージ機能を利用できません。' };
    }
    try {
      this.storage.removeItem(SAVE_KEY);
      this.storage.removeItem(LEGACY_V3_KEY);
      this.storage.removeItem(LEGACY_V2_KEY);
      this.storage.removeItem(LEGACY_V1_PROGRESS_KEY);
      this.storage.removeItem(LEGACY_V1_SETTINGS_KEY);
      return { data: createDefaultSave(), ok: true, error: null };
    } catch (err) {
      return {
        data: createDefaultSave(),
        ok: false,
        error: err instanceof Error ? err.message : '削除に失敗しました。'
      };
    }
  }
}
