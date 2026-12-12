import { dismissRouteModals } from './components/modal.js';
import { AssetManager } from './core/asset-manager.js';
import { AudioManager } from './core/audio-manager.js';
import { SaveManager } from './core/save-manager.js';
import { StateManager } from './core/state-manager.js';
import { ScenarioEngine } from './core/scenario-engine.js';

import { renderTitleScreen } from './screens/title-screen.js';
import { renderGuildHubScreen } from './screens/guild-hub-screen.js';
import { renderNovelScreen } from './screens/novel-screen.js';
import { renderEpisodesScreen } from './screens/episodes-screen.js';
import { renderLedgerScreen } from './screens/ledger-screen.js';
import { renderShelfScreen } from './screens/shelf-screen.js';
import { renderMapScreen } from './screens/map-screen.js';
import { renderInvestigationScreen } from './screens/investigation-screen.js';
import { renderEpilogueScreen } from './screens/epilogue-screen.js';
import { renderSettingsScreen } from './screens/settings-screen.js';
import { renderCreditsScreen } from './screens/credits-screen.js';
import { announceSr, showToast } from './components/transition.js';

const GAME_CHROME_ROUTES = new Set(['title', 'hub', 'novel', 'interactive', 'investigation', 'proposal', 'epilogue']);

let engine = null;
let assetManager = null;
let audioManager = null;
let stateManager = null;
let ep01InteractiveData = null;
let activeCleanup = null;
let renderSeq = 0;

function parseHash() {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw) return { route: 'title', params: {} };
  const parts = raw.split('/');
  const route = parts[0] || 'title';
  if (route === 'novel' || route === 'reader') {
    const third = parts[2] || null;
    const fourth = parts[3] || null;
    const isEventId = fourth && !/^\d+$/.test(fourth);
    const evIdx = fourth && /^\d+$/.test(fourth) ? Number.parseInt(fourth, 10) : 0;
    return {
      route: 'novel',
      params: {
        episodeId: parts[1] || 'ep01',
        sceneId: third,
        eventId: isEventId ? fourth : null,
        eventIndex: Number.isNaN(evIdx) ? 0 : evIdx
      }
    };
  }
  if (route === 'ledger' && parts[1]) {
    return { route: 'ledger', params: { episodeId: parts[1], mode: parts[2] || null } };
  }
  if (route === 'epilogue') {
    return { route: 'epilogue', params: { epilogueId: parts[1] || null } };
  }
  return { route, params: {} };
}

function buildHash(route, params = {}) {
  if (route === 'novel' && params.episodeId) {
    const sc = params.sceneId || '';
    const ref = params.eventId || (Number.isInteger(params.eventIndex) ? params.eventIndex : 0);
    return sc ? `#novel/${params.episodeId}/${sc}/${ref}` : `#novel/${params.episodeId}`;
  }
  if (route === 'ledger' && params.episodeId) {
    return params.mode ? `#ledger/${params.episodeId}/${params.mode}` : `#ledger/${params.episodeId}`;
  }
  if (route === 'epilogue' && params.epilogueId) {
    return `#epilogue/${params.epilogueId}`;
  }
  return `#${route}`;
}

function updateHeaderNav(activeRoute) {
  document.body.setAttribute('data-chrome', GAME_CHROME_ROUTES.has(activeRoute) ? 'game' : 'utility');
  document.querySelectorAll('.header-nav-btn').forEach((btn) => {
    const r = btn.getAttribute('data-route');
    if (r === activeRoute) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });
}

function navigate(route, params = {}) {
  const targetHash = buildHash(route, params);
  if (window.location.hash !== targetHash) {
    window.location.hash = targetHash;
  } else {
    renderRoute(route, params);
  }
}

async function renderRoute(route, params = {}) {
  if (!engine) return;
  dismissRouteModals();
  const seq = ++renderSeq;

  // P0-03: 未許可または不正なエピローグ遷移を進入前に遮断し、有効位置へ戻す
  if (route === 'epilogue') {
    const auth = stateManager.canEnterEpilogue(params.epilogueId, ep01InteractiveData);
    if (!auth.allowed) {
      const it = stateManager.getInteractive();
      const fallbackRoute =
        it.currentRoute && it.currentRoute !== 'epilogue' ? it.currentRoute : it.hypotheses?.length ? 'proposal' : 'interactive';
      showToast('まだ本人の合意や確認が整っていないため、そのエピローグには進めません');
      if (window.location.hash !== `#${fallbackRoute}`) {
        window.location.hash = `#${fallbackRoute}`;
        return;
      }
      route = fallbackRoute;
      params = {};
    }
  }

  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }

  // ノベル画面外へ離れた場合はオート状態を安全に停止
  if (route !== 'novel') {
    stateManager.setAutoPlay(false);
  }

  const mainEl = document.getElementById('main-content');
  if (!mainEl) return;

  const staging = document.createElement('div');
  const ctx = {
    engine,
    stateManager,
    assetManager,
    audioManager,
    interactiveData: ep01InteractiveData,
    params,
    navigate
  };

  let cleanup = null;
  switch (route) {
    case 'hub':
      await renderGuildHubScreen(staging, ctx);
      announceSr('暮らしのギルド拠点を開きました。');
      break;
    case 'novel':
      cleanup = await renderNovelScreen(staging, {
        ...ctx,
        syncPosition(position) {
          if (seq !== renderSeq || parseHash().route !== 'novel') return;
          const hash = buildHash('novel', position);
          if (location.hash !== hash) history.replaceState(history.state, '', hash);
        }
      });
      break;
    case 'episodes':
      renderEpisodesScreen(staging, ctx);
      announceSr('物語一覧を開きました。');
      break;
    case 'ledger':
      renderLedgerScreen(staging, ctx);
      announceSr('暮らしの帳簿を開きました。');
      break;
    case 'shelf':
      await renderShelfScreen(staging, ctx);
      announceSr('ギルドの棚を開きました。');
      break;
    case 'map':
      renderMapScreen(staging, ctx);
      announceSr('街の地図を開きました。');
      break;
    case 'interactive':
    case 'investigation':
    case 'proposal':
      await renderInvestigationScreen(staging, { ...ctx, subRoute: route });
      announceSr('第1話 体験モードを開きました。');
      break;
    case 'epilogue':
      cleanup = await renderEpilogueScreen(staging, ctx);
      announceSr('体験版エピローグを開きました。');
      break;
    case 'settings':
      renderSettingsScreen(staging, ctx);
      announceSr('設定画面を開きました。');
      break;
    case 'credits':
      renderCreditsScreen(staging, ctx);
      announceSr('クレジット画面を開きました。');
      break;
    case 'title':
    default:
      await renderTitleScreen(staging, ctx);
      announceSr('タイトル画面を開きました。');
      break;
  }

  if (seq !== renderSeq) {
    if (typeof cleanup === 'function') cleanup();
    return;
  }

  if (route !== 'novel' && route !== 'epilogue') audioManager.stopAmbient();
  if (['hub', 'title', 'settings', 'ledger', 'shelf', 'map', 'episodes'].includes(route)) {
    audioManager.playBgm('bgm_guild');
  } else audioManager.stopBgm();
  updateHeaderNav(route);
  mainEl.textContent = '';
  while (staging.firstChild) {
    mainEl.appendChild(staging.firstChild);
  }
  activeCleanup = typeof cleanup === 'function' ? cleanup : null;
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function bindGlobalNav() {
  const homeBtn = document.getElementById('nav-home');
  if (homeBtn) {
    homeBtn.addEventListener('click', () => navigate('title'));
  }
  document.querySelectorAll('.header-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const route = btn.getAttribute('data-route');
      if (route) navigate(route);
    });
  });

  window.addEventListener('hashchange', () => {
    const { route, params } = parseHash();
    renderRoute(route, params);
  });
}

async function fetchJson(path, optional = false) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) {
    if (optional) return null;
    throw new Error(`データ読み込みエラー (${res.status}): ${path}`);
  }
  return res.json();
}

async function bootstrap() {
  bindGlobalNav();

  try {
    const [seriesData, scenesData, charactersData, locationsData, itemsData, assetsData, ep01Script, interactiveJson] =
      await Promise.all([
        fetchJson('data/series.json'),
        fetchJson('data/scenes.json'),
        fetchJson('data/characters.json'),
        fetchJson('data/locations.json'),
        fetchJson('data/items.json'),
        fetchJson('data/assets.json'),
        fetchJson('data/scripts/ep01.json', true),
        fetchJson('data/scripts/ep01_interactive.json', true)
      ]);

    const cast = Object.assign({}, ...await Promise.all(seriesData.episodes.slice(1)
      .map(ep => fetchJson('data/scripts/' + ep.id + '_speakers.json'))));
    ep01InteractiveData = interactiveJson;

    assetManager = new AssetManager(assetsData);
    audioManager = new AudioManager(assetsData);
    // ブラウザが初回の自動再生を制限した場合はユーザー操作で開始
    document.addEventListener('click', () => {
      if (['title','hub','settings','ledger','shelf','map','episodes'].includes(parseHash().route)) audioManager.playBgm('bgm_guild');
    });

    // SaveManager の厳格検証用に全エピソード・全幕・全イベントID一覧を先に構築する
    engine = new ScenarioEngine({
      seriesData,
      scenesData,
      charactersData,
      locationsData,
      itemsData,
      explicitScripts: { ep01: ep01Script, cast }
    });
    const validIds = engine.buildValidationManifest(ep01InteractiveData);

    const saveManager = new SaveManager(null, validIds);
    const warning = document.createElement('div');
    warning.setAttribute('role', 'alert');
    warning.className = 'save-warning';
    document.body.prepend(warning);
    saveManager.onWrite = result => {
      warning.textContent = result.ok ? '' : '未保存　' + result.error + ' 設定から記録を書き出せます。';
    };
    stateManager = new StateManager(saveManager, audioManager);

    const loadNotice = stateManager.consumeLoadNotice();
    if (loadNotice) {
      showToast(loadNotice, 3500);
    }

    const { route, params } = parseHash();
    await renderRoute(route, params);
  } catch (err) {
    document.body.setAttribute('data-chrome', 'utility');
    const mainEl = document.getElementById('main-content');
    if (mainEl) {
      mainEl.textContent = '';
      const frame = document.createElement('div');
      frame.className = 'screen-frame';
      const panel = document.createElement('div');
      panel.className = 'parchment-panel';
      const h1 = document.createElement('h1');
      h1.className = 'page-title';
      h1.textContent = 'データを読み込めませんでした';
      const p = document.createElement('p');
      p.textContent = '起動.bat の画面が開いているか確認し、再読み込みしてください。';
      const detail = document.createElement('p');
      detail.style.fontSize = '0.85rem';
      detail.style.color = 'var(--text-secondary)';
      detail.textContent = err instanceof Error ? err.message : String(err);
      panel.append(h1, p, detail);
      frame.appendChild(panel);
      mainEl.appendChild(frame);
    }
  }
}

bootstrap();
