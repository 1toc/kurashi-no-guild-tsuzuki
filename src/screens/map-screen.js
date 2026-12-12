/**
 * SCREEN 04: 街の地図（運河を中心とした2Dマップ・Phase 3探索基盤）
 * 初期開発では暮らしのギルドへの移動が有効で、その他の地点は場所紹介とPhase 3探索予定であることを明示する。
 */
export function renderMapScreen(container, { engine, stateManager, navigate }) {
  const locations = engine.getLocations();

  const frame = document.createElement('section');
  frame.className = 'screen-frame';
  frame.setAttribute('aria-labelledby', 'map-heading');

  const returnTarget = stateManager?.getReturnTarget();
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
  h1.id = 'map-heading';
  h1.className = 'page-title';
  h1.textContent = '街の地図';
  frame.appendChild(h1);

  const lead = document.createElement('p');
  lead.className = 'page-lead';
  lead.textContent =
    '運河の流れる地方都市の全体図です。現在の版では各地点の案内を確認でき、自由探索は今後のフェーズで実装予定です。';
  frame.appendChild(lead);

  const board = document.createElement('div');
  board.className = 'town-map-board';

  // 運河を中心とした2DマップSVG
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 960 540');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('map-base-svg');
  svg.innerHTML = `
    <rect width="960" height="540" fill="#E8DCC2"/>
    <rect x="720" y="0" width="240" height="540" fill="#d9cfb7"/>
    <path d="M 780 320 Q 860 360 960 350 L 960 540 L 730 540 Z" fill="#6594AA" opacity="0.85"/>
    <path d="M 0 300 Q 280 285 450 325 T 960 400" fill="none" stroke="#6594AA" stroke-width="34" opacity="0.85"/>
    <path d="M 180 120 Q 450 220 740 180" fill="none" stroke="#B49A63" stroke-width="6" stroke-dasharray="10 8" opacity="0.65"/>
    <path d="M 380 80 L 420 460" fill="none" stroke="#79583F" stroke-width="5" stroke-dasharray="8 6" opacity="0.5"/>
    <ellipse cx="820" cy="210" rx="110" ry="95" fill="#526450" opacity="0.35"/>
  `;
  board.appendChild(svg);

  const infoBox = document.createElement('div');
  infoBox.className = 'parchment-panel';
  infoBox.style.marginTop = '1rem';

  const infoTitle = document.createElement('h2');
  infoTitle.style.fontFamily = 'var(--font-serif)';
  infoTitle.style.fontSize = '1.15rem';
  infoTitle.style.margin = '0 0 0.35rem';

  const infoDesc = document.createElement('p');
  infoDesc.style.margin = '0 0 0.8rem';

  const infoActionWrap = document.createElement('div');
  infoBox.append(infoTitle, infoDesc, infoActionWrap);

  function selectLocation(loc) {
    infoTitle.textContent = loc.name;
    infoDesc.textContent = loc.description;
    infoActionWrap.textContent = '';

    if (loc.id === 'guild') {
      const enterBtn = document.createElement('button');
      enterBtn.type = 'button';
      enterBtn.className = 'btn btn-primary btn-sm';
      enterBtn.textContent = '暮らしのギルドへ戻る';
      enterBtn.addEventListener('click', () => navigate('hub'));
      infoActionWrap.appendChild(enterBtn);
    } else {
      const note = document.createElement('span');
      note.className = 'badge';
      note.textContent = '今は場所の紹介だけをご覧いただけます。';
      infoActionWrap.appendChild(note);
    }
  }

  for (const loc of locations) {
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = loc.id === 'guild' ? 'map-node-btn is-active' : 'map-node-btn';
    pin.style.left = `${loc.mapPos.x}%`;
    pin.style.top = `${loc.mapPos.y}%`;
    pin.textContent = loc.shortName;
    pin.addEventListener('click', () => selectLocation(loc));
    board.appendChild(pin);
  }

  frame.appendChild(board);
  frame.appendChild(infoBox);

  // モバイル・キーボード向けの地点一覧
  const listFallback = document.createElement('div');
  listFallback.className = 'map-list-fallback';
  for (const loc of locations) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = loc.id === 'guild' ? 'btn btn-primary btn-sm' : 'btn btn-sm';
    b.textContent = loc.shortName;
    b.addEventListener('click', () => selectLocation(loc));
    listFallback.appendChild(b);
  }
  frame.appendChild(listFallback);

  selectLocation(locations[0]);
  container.appendChild(frame);
}
