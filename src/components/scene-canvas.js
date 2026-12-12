/**
 * 背景・環境レイヤ・立ち絵キャンバス描画コンポーネント（P0-05 非同期描画世代保護）。
 * 読み込み遅延中により新しい場面へ切り替わった場合、古いPromise結果がDOMを上書きしない。
 */

export async function renderSceneBackground(targetEl, { assetManager, bgAssetId, locationTheme, ambientType = null }) {
  const key = `${bgAssetId || ''}::${ambientType || ''}`;
  if (targetEl.dataset.renderedBgKey === key) return;

  const gen = String((Number.parseInt(targetEl.dataset.bgGen || '0', 10) || 0) + 1);
  targetEl.dataset.bgGen = gen;

  const path = bgAssetId ? await assetManager.resolveImagePath(bgAssetId) : null;
  if (targetEl.dataset.bgGen !== gen) return;

  targetEl.dataset.renderedBgKey = key;
  targetEl.textContent = '';

  if (path) {
    const img = document.createElement('img');
    img.src = path;
    img.alt = bgAssetId?.startsWith('ep01_') ? assetManager.getEntry(bgAssetId)?.alt || '' : '';
    img.className = 'novel-bg-media';
    if (bgAssetId?.startsWith('ep01_')) targetEl.style.setProperty('--scene', 'url(' + JSON.stringify(img.src) + ')');
    if (targetEl.closest('.ep01-stage')) img.classList.add('scene-arrival');
    targetEl.appendChild(img);
  } else {
    targetEl.appendChild(assetManager.createFallbackBackgroundSvg(locationTheme || 'guild'));
  }

  const ambient = document.createElement('div');
  ambient.className = 'ambient-layer';
  if ((bgAssetId || '').includes('guild_interior') || ambientType === 'guild_dusk') {
    const steam = document.createElement('div');
    steam.className = 'ambient-steam';
    const lamp = document.createElement('div');
    lamp.className = 'ambient-lamp';
    const canal = document.createElement('div');
    canal.className = 'ambient-canal';
    ambient.append(steam, lamp, canal);
  }
  if (ambientType === 'rain') {
    const rain = document.createElement('div');
    rain.className = 'ambient-rain-layer';
    ambient.appendChild(rain);
  }
  targetEl.appendChild(ambient);
}

export async function renderCharacterSlot(
  slotEl,
  { assetManager, engine, characterStates = [], activeSpeakerId = null, readEpisodes = [], unlockedSecrets = null }
) {
  const mioUnlocked = Array.isArray(unlockedSecrets)
    ? unlockedSecrets.includes('secret_mio_name')
    : readEpisodes.includes('ep11');
  const stateKey = JSON.stringify({ characterStates, activeSpeakerId, mioUnlocked });


  const gen = String((Number.parseInt(slotEl.dataset.charGen || '0', 10) || 0) + 1);
  slotEl.dataset.charGen = gen;
  if (slotEl.dataset.renderedCharKey === stateKey) return;

  const resolvedEntries = [];
  for (const st of characterStates) {
    const charId = st.characterId;
    if (!charId || charId === 'protagonist') continue;
    const char = engine.getCharacter(charId);
    if (!char) continue;

    const exprAssetId =
      (char.expressionAssets && st.expression && char.expressionAssets[st.expression]) || char.assetId;
    let path = exprAssetId ? await assetManager.resolveImagePath(exprAssetId) : null;
    if (!path && char.assetId && exprAssetId !== char.assetId) {
      path = await assetManager.resolveImagePath(char.assetId);
    }
    if (slotEl.dataset.charGen !== gen) return;
    resolvedEntries.push({ st, char, path });
  }

  if (slotEl.dataset.charGen !== gen) return;
  slotEl.dataset.renderedCharKey = stateKey;
  const existing = new Map(Array.from(slotEl.children, el => [el.dataset.actor, el]));
  for (const { st, char, path } of resolvedEntries) {
    if (!path) continue;
    const frame = existing.get(char.id) || document.createElement('div');
    existing.delete(char.id);
    frame.dataset.actor = char.id;
    frame.className = 'novel-portrait-frame pos-' + (st.position || 'center');
    if (activeSpeakerId && activeSpeakerId !== 'protagonist') {
      frame.classList.add(activeSpeakerId === char.id ? 'is-speaking' : 'is-dimmed');
    }
    frame.style.scale = st.facing === 'left' ? '-1 1' : '';
    const name = engine.getCharacterDisplayName(char.id, readEpisodes, unlockedSecrets);
    paintPortrait(frame, char, assetManager, name, st.expression, path);
    if (!frame.parentNode) slotEl.appendChild(frame);
  }
  for (const frame of existing.values()) frame.remove();
}

// The blink layer only covers the eyes. Keep its animation clock running
// through dialogue advances and expression changes.
export function paintPortrait(frame, char, assets, name, expression = 'normal', resolvedPath = null) {
  const fallback = assets.getEntry(char.assetId)?.path;
  const path = resolvedPath || assets.getEntry(char.expressionAssets?.[expression])?.path || fallback;
  if (!path) return;
  let actor = frame.querySelector('.actor');
  if (!actor) {
    actor = document.createElement('span');
    actor.className = 'actor';
    actor.dataset.person = char.id;
    if (char.id === 'fishing_friend') {
      const smile = assets.getEntry(char.expressionAssets.smile);
      if (smile) actor.style.setProperty('--eyelids', 'url(' + JSON.stringify(new URL(smile.path, document.baseURI).href) + ')');
    }
    const blink = assets.getEntry(char.blinkAsset)?.path;
    if (blink) actor.style.setProperty('--eyelids', 'url("' + new URL(blink, document.baseURI).href + '")');
    actor.style.setProperty('--cycle', (12 + Math.random() * 4) + 's');
    actor.style.setProperty('--offset', (-Math.random() * 2.2) + 's');
    actor.style.setProperty('--inhale', (3.6 + Math.random() * 1.4) + 's');
    frame.appendChild(actor);
  }
  const current = actor.querySelector('img:not(.leaving)');
  actor.dataset.expression = expression;
  actor.dataset.path = path;
  if (current?.getAttribute('src') === path) {
    current.alt = name;
    return;
  }
  const img = new Image();
  img.alt = name;
  img.onerror = () => {
    if (fallback && img.getAttribute('src') !== fallback) img.src = fallback;
  };
  if (current) {
    img.onload = () => {
      if (actor.dataset.path !== path || !current.parentNode) return;
      actor.querySelector('.leaving')?.remove();
      current.className = 'leaving';
      current.alt = '';
      actor.prepend(img);
      current.addEventListener('animationend', () => current.remove(), {once:true});
      setTimeout(() => current.remove(), 220);
    };
  } else actor.appendChild(img);
  img.src = path;
}
