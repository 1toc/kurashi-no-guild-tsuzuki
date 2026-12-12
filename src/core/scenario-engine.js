/**
 * 共通シナリオエンジン（ScenarioEngine）。
 *
 * - 第1話等は明示的な演出スクリプト（data/scripts/ep01.json）を優先読み込み
 * - 第2〜12話は data/scenes.json の全幕を原文改変ゼロでイベントストリームに変換
 * - eventId による永続的位置特定、および任意イベント位置までの背景・立ち絵・表情スナップショット再構築
 */

export const SECRET_REVEALS = Object.freeze({
  'ep11-s01-e030': 'secret_mio_name',
  'ep12-s01-e052': 'secret_theo_name',
  'ep12-s08-e054': 'secret_wooden_boat'
});

const CHARACTER_SECRET_MAP = Object.freeze({
  receptionist: 'secret_mio_name',
  protagonist: 'secret_theo_name'
});

export const SUPPORTED_EVENT_TYPES = Object.freeze([
  'narration',
  'dialogue',
  'background',
  'character',
  'expression',
  'animation',
  'bgm',
  'sound',
  'ambient',
  'choice',
  'condition',
  'flag',
  'investigation',
  'unlockInformation',
  'openLedger',
  'proposal',
  'response',
  'unlockItem',
  'minigame',
  'transition',
  'episodeEnd'
]);

export class ScenarioEngine {
  constructor({ seriesData, scenesData, charactersData, locationsData, itemsData, explicitScripts = {} }) {
    this.series = seriesData;
    this.episodes = seriesData.episodes || [];
    this.scenes = scenesData.scenes || [];
    this.characters = charactersData.characters || [];
    this.locations = locationsData.locations || [];
    this.items = itemsData.items || [];
    this.explicitScripts = explicitScripts; // { [episodeId]: { scenes: { [sceneId]: { ... } } } }

    this.episodeMap = new Map(this.episodes.map((e) => [e.id, e]));
    this.sceneMap = new Map(this.scenes.map((s) => [s.id, s]));
    this.characterMap = new Map(this.characters.map((c) => [c.id, c]));
    this.locationMap = new Map(this.locations.map((l) => [l.id, l]));
    this.itemByEpisodeMap = new Map(this.items.map((it) => [it.episodeId, it]));

    this.scenesByEpisode = new Map();
    for (const ep of this.episodes) {
      this.scenesByEpisode.set(ep.id, []);
    }
    for (const sc of this.scenes) {
      const list = this.scenesByEpisode.get(sc.episode_id);
      if (list) list.push(sc);
    }
  }

  getEpisodes() {
    return this.episodes;
  }

  getEpisode(episodeId) {
    return this.episodeMap.get(episodeId) || null;
  }

  getScene(sceneId) {
    return this.sceneMap.get(sceneId) || null;
  }

  getEpisodeScenes(episodeId) {
    return this.scenesByEpisode.get(episodeId) || [];
  }

  getLocations() {
    return this.locations;
  }

  getLocation(locationId) {
    return this.locationMap.get(locationId) || this.locationMap.get('guild');
  }

  getItems() {
    return this.items;
  }

  getItemForEpisode(episodeId) {
    return this.itemByEpisodeMap.get(episodeId) || null;
  }

  getCharacter(characterId) {
    return this.characterMap.get(characterId) || null;
  }

  /**
   * ネタバレ配慮付きキャラクター表示名（P0-04 secretReveal 準拠）：
   * - 受付嬢：secret_mio_name 解禁前（またはep11未読了）は「受付嬢」、解禁後は「ミオ」
   * - 主人公：secret_theo_name 解禁前（またはep12未読了）は「僕」、解禁後は「セオ（僕）」
   */
  getCharacterDisplayName(characterId, readEpisodes = [], unlockedSecrets = null) {
    if (!characterId) return '';
    const char = this.characterMap.get(characterId);
    if (!char) return '';
    const requiredSecret = CHARACTER_SECRET_MAP[characterId];
    if (requiredSecret && Array.isArray(unlockedSecrets)) {
      if (unlockedSecrets.includes(requiredSecret) && char.revealName) {
        return char.id === 'protagonist' ? `${char.revealName}（僕）` : char.revealName;
      }
      return char.displayName;
    }
    if (char.revealAfterEpisode && char.revealName) {
      if (readEpisodes.includes(char.revealAfterEpisode)) {
        return char.id === 'protagonist' ? `${char.revealName}（僕）` : char.revealName;
      }
    }
    return char.displayName;
  }

  getNextEpisode(episodeId) {
    const idx = this.episodes.findIndex((e) => e.id === episodeId);
    return idx >= 0 && idx + 1 < this.episodes.length ? this.episodes[idx + 1] : null;
  }

  getPrevEpisode(episodeId) {
    const idx = this.episodes.findIndex((e) => e.id === episodeId);
    return idx > 0 ? this.episodes[idx - 1] : null;
  }

  getNextScene(sceneId) {
    const current = this.getScene(sceneId);
    if (!current) return null;
    const epScenes = this.getEpisodeScenes(current.episode_id);
    const idx = epScenes.findIndex((s) => s.id === sceneId);
    return idx >= 0 && idx + 1 < epScenes.length ? epScenes[idx + 1] : null;
  }

  getPrevScene(sceneId) {
    const current = this.getScene(sceneId);
    if (!current) return null;
    const epScenes = this.getEpisodeScenes(current.episode_id);
    const idx = epScenes.findIndex((s) => s.id === sceneId);
    if (idx > 0) return epScenes[idx - 1];
    const prevEp = this.getPrevEpisode(current.episode_id);
    if (!prevEp) return null;
    const prevList = this.getEpisodeScenes(prevEp.id);
    return prevList[prevList.length - 1] || null;
  }

  inferLocationId(scene) {
    const titleAndHead = `${scene.title} ${scene.body_markdown.slice(0, 420)}`;
    if (/ギルド「つづき」/.test(titleAndHead)) return 'guild';
    if (/海辺|潮風|釣り場|海へ/.test(titleAndHead)) return 'sea';
    if (/冒険者ギルド|訓練場|実地試験/.test(scene.title) || /訓練場|実地試験/.test(titleAndHead)) {
      return 'adventurer_guild';
    }
    if (/入り口|帳簿|受付嬢/.test(titleAndHead)) return 'guild';
    if (/療養院|院長|病室/.test(titleAndHead)) return 'hospital';
    if (/共同工房|魔導技師|工房/.test(titleAndHead)) return 'workshop';
    if (/交流所|木曜日/.test(titleAndHead)) return 'community_center';
    if (/仮住居|水害/.test(titleAndHead)) return 'temporary_housing';
    if (/森/.test(titleAndHead)) return 'forest';
    if (/市場/.test(titleAndHead)) return 'market';
    if (/行政|役所/.test(titleAndHead)) return 'government_office';
    if (/パン屋|本屋|商店街/.test(titleAndHead)) return 'shopping_street';
    if (/広場/.test(titleAndHead)) return 'canal_plaza';
    if (/自宅|家を訪ねる|家の前|玄関|台所/.test(titleAndHead)) return 'residential';
    return 'guild';
  }

  /**
   * 1幕のイベントスクリプトを構築。
   * explicitScripts[episodeId] が存在する場合は明示演出スクリプトを優先利用する。
   */
  buildSceneScript(scene, readEpisodes = [], unlockedSecrets = null) {
    const explicitEp = this.explicitScripts[scene.episode_id];
    const explicitScene = explicitEp?.scenes?.[scene.id];
    if (explicitScene && Array.isArray(explicitScene.events)) {
      const events = explicitScene.events.map((ev) => {
        const secretReveal = SECRET_REVEALS[ev.id] || ev.secretReveal || null;
        if (ev.type === 'dialogue' && ev.speakerId && !ev.speakerLabel) {
          return {
            ...ev,
            ...(secretReveal ? { secretReveal } : {}),
            speakerLabel: this.getCharacterDisplayName(ev.speakerId, readEpisodes, unlockedSecrets)
          };
        }
        return secretReveal ? { ...ev, secretReveal } : ev;
      });
      return {
        sceneId: scene.id,
        episodeId: scene.episode_id,
        locationId: explicitScene.locationId || 'guild',
        isExplicitScript: true,
        events
      };
    }

    // 第2〜12話フォールバックアダプター
    const locationId = this.inferLocationId(scene);
    const loc = this.getLocation(locationId);


    const events = [
      {
        id: `${scene.id}-bg0`,
        type: 'background',
        assetId: loc?.bgAssetId || 'bg_guild_interior',
        locationId
      }
    ];

    // 原稿に登場するまで人物を表示しない
    let portrait = null;
    const cast = this.explicitScripts.cast || {};
    const rawBlocks = scene.body_markdown.replace(/\r\n/g, '\n').split(/\n{2,}/);
    let pCounter = 0;

    for (const rawBlock of rawBlocks) {
      const trimmed = rawBlock.trim();
      if (!trimmed) continue;
      pCounter += 1;
      const pRef = `${scene.id}-p${String(pCounter).padStart(3, '0')}`;
      const evId = `${scene.id}-e${String(pCounter).padStart(3, '0')}`;

      if (trimmed.startsWith('「') && trimmed.endsWith('」')) {
        const cue = cast[evId];
        const name = cue && cue[1] === trimmed ? cue[0] : null;
        const speakerId = name === '僕' ? 'protagonist' : name === '受付嬢' ? 'receptionist'
          : this.characters.find(c => c.displayName === name)?.id || null;
        const speakerLabel = speakerId ? this.getCharacterDisplayName(speakerId, readEpisodes, unlockedSecrets) : name;
        const nextPortrait = ['receptionist', 'baldo', 'noah', 'engineer', 'mira'].includes(speakerId) ? speakerId : null;
        if (speakerId !== 'protagonist' && portrait !== nextPortrait) {
          if (portrait) events.push({ id: evId + '-exit', type: 'character', characterId: portrait, visible: false });
          portrait = nextPortrait;
          if (portrait) events.push({ id: evId + '-enter', type: 'character', characterId: portrait, position: 'center', visible: true });
        }
        const secretReveal = SECRET_REVEALS[evId] || null;
        events.push({
          id: evId,
          type: 'dialogue',
          speakerId,
          speakerLabel,
          ...(nextPortrait ? { expression: cue[2] || 'normal' } : {}),
          text: trimmed,
          sourceRef: pRef,
          ...(secretReveal ? { secretReveal } : {})
        });
      } else if ((trimmed.startsWith('『') && trimmed.endsWith('』')) || trimmed.startsWith('――')) {
        const secretReveal = SECRET_REVEALS[evId] || null;
        events.push({
          id: evId,
          type: 'narration',
          style: 'inscription',
          text: trimmed,
          sourceRef: pRef,
          ...(secretReveal ? { secretReveal } : {})
        });
      } else {
        const secretReveal = SECRET_REVEALS[evId] || null;
        events.push({
          id: evId,
          type: 'narration',
          style: 'prose',
          text: trimmed,
          sourceRef: pRef,
          ...(secretReveal ? { secretReveal } : {})
        });
      }
    }

    if (scene.number === 8) {
      events.push({
        id: `${scene.id}-end`,
        type: 'episodeEnd',
        episodeId: scene.episode_id
      });
    }

    return {
      sceneId: scene.id,
      episodeId: scene.episode_id,
      locationId,
      isExplicitScript: false,
      events
    };
  }

  /**
   * 表示対象イベントのみ抽出し、元イベント配列との対応を保って返す
   */
  getPlayableSteps(script) {
    const steps = [];
    script.events.forEach((ev, rawIdx) => {
      if (ev.type === 'narration' || ev.type === 'dialogue' || ev.type === 'episodeEnd') {
        steps.push({ event: ev, rawIndex: rawIdx });
      }
    });
    return steps;
  }

  /**
   * eventId から再生ステップのインデックスを検索（位置ズレ耐性）
   */
  findStepIndexByEventId(steps, eventId, fallbackIndex = 0) {
    if (eventId) {
      const idx = steps.findIndex((s) => s.event.id === eventId);
      if (idx >= 0) return idx;
    }
    if (fallbackIndex >= 0 && fallbackIndex < steps.length) return fallbackIndex;
    return 0;
  }

  /**
   * 任意ステップまでの演出状態（背景・場所・環境・立ち絵・表情・話者）を再現する
   */
  computeStageSnapshot(script, rawIndexLimit) {
    let backgroundAssetId = 'bg_guild_interior';
    let locationId = script.locationId || 'guild';
    let ambient = null;
    const charMap = new Map();
    let activeSpeakerId = null;

    const maxIdx = Math.min(rawIndexLimit, script.events.length - 1);
    for (let i = 0; i <= maxIdx; i += 1) {
      const ev = script.events[i];
      if (ev.type === 'background') {
        backgroundAssetId = ev.assetId || backgroundAssetId;
        if (ev.locationId) locationId = ev.locationId;
        if ('ambient' in ev) ambient = ev.ambient || null;
      } else if (ev.type === 'ambient') {
        ambient = ev.ambient || null;
      } else if (ev.type === 'character') {
        if (ev.visible === false) {
          charMap.delete(ev.characterId);
        } else if (ev.characterId) {
          const prev = charMap.get(ev.characterId) || {};
          charMap.set(ev.characterId, {
            characterId: ev.characterId,
            position: ev.position || prev.position || 'center',
            expression: ev.expression || prev.expression || 'normal',
            facing: ev.facing || prev.facing || 'front',
            priority: ev.priority ?? prev.priority ?? 1
          });
        }
      } else if (ev.type === 'expression' && ev.characterId) {
        const prev = charMap.get(ev.characterId);
        if (prev) {
          prev.expression = ev.expression || prev.expression;
        }
      } else if (ev.type === 'dialogue') {
        activeSpeakerId = ev.speakerId || null;
        if (ev.speakerId && ev.expression && charMap.has(ev.speakerId)) {
          charMap.get(ev.speakerId).expression = ev.expression;
        }
      } else if (ev.type === 'narration' || ev.type === 'episodeEnd') {
        activeSpeakerId = null;
      }
    }

    const characters = [...charMap.values()].sort((a, b) => (a.priority || 1) - (b.priority || 1));
    return {
      backgroundAssetId,
      locationId,
      ambient,
      characters,
      activeSpeakerId
    };
  }

  /**
   * SaveManager 用に全有効IDと親子参照マップを生成する（P0-07）
   */
  buildValidationManifest(interactiveData = null) {
    const episodeIds = new Set(this.episodes.map((e) => e.id));
    const sceneIds = new Set(this.scenes.map((s) => s.id));
    const sceneToEpisode = new Map(this.scenes.map((s) => [s.id, s.episode_id]));
    const sceneEventIds = new Map();
    const scenePlayableCount = new Map();
    const allEventIds = new Set();

    for (const sc of this.scenes) {
      const script = this.buildSceneScript(sc, [], []);
      const playable = this.getPlayableSteps(script);
      const evSet = new Set(script.events.map((e) => e.id).filter(Boolean));
      sceneEventIds.set(sc.id, evSet);
      scenePlayableCount.set(sc.id, playable.length);
      for (const id of evSet) allEventIds.add(id);
    }

    const secretIds = new Set(Object.values(SECRET_REVEALS));
    const manifest = {
      episodeIds,
      sceneIds,
      sceneToEpisode,
      sceneEventIds,
      scenePlayableCount,
      allEventIds,
      secretIds
    };

    if (interactiveData) {
      manifest.infoCardIds = new Set(Object.keys(interactiveData.informationCards || {}));
      manifest.objectIds = new Set((interactiveData.investigationObjects || []).map((o) => o.id));
      manifest.hypothesisTemplateIds = new Set((interactiveData.hypothesisTemplates || []).map((h) => h.id));
      manifest.proposalIds = new Set((interactiveData.proposals || []).map((p) => p.id));
      manifest.epilogueIds = new Set(Object.keys(interactiveData.epilogues || {}));

      const proposalToEpilogues = new Map();
      const proposalAllowedStatuses = new Map();
      const proposalRequirements = new Map();
      for (const p of interactiveData.proposals || []) {
        proposalToEpilogues.set(p.id, new Set(p.allowedEpilogueIds || []));
        proposalAllowedStatuses.set(p.id, new Set(p.allowedResponseStatuses || []));
        proposalRequirements.set(p.id, p.requiredConditions || {});
      }
      manifest.proposalToEpilogues = proposalToEpilogues;
      manifest.proposalAllowedStatuses = proposalAllowedStatuses;
      manifest.proposalRequirements = proposalRequirements;

      const epilogueStepCount = new Map();
      const epilogueEventIds = new Map();
      for (const [epId, ep] of Object.entries(interactiveData.epilogues || {})) {
        const steps = ep.steps || [];
        epilogueStepCount.set(epId, steps.length);
        const evSet = new Set(['end']);
        for (let i = 0; i < steps.length; i += 1) {
          evSet.add(`${epId}-e${String(i + 1).padStart(3, '0')}`);
        }
        epilogueEventIds.set(epId, evSet);
      }
      manifest.epilogueStepCount = epilogueStepCount;
      manifest.epilogueEventIds = epilogueEventIds;

      const claimQuestions = new Map();
      for (const entry of Object.values(interactiveData.claimCatalog || {})) {
        const interp = entry?.claim?.interpretation;
        if (interp) {
          claimQuestions.set(interp, {
            questionId: entry.questionId || null,
            questionToClient: entry.questionToClient || ''
          });
        }
      }
      manifest.claimQuestions = claimQuestions;
    }

    return manifest;
  }
}
