/**
 * アセット管理（画像・SVGフォールバック）。
 * data/assets.json を参照し、画像ファイルが存在しない場合もエラーで停止せず、
 * 世界観に沿ったSVGイラスト／背景へ安全にフォールバックする。
 */

const PALETTE = {
  darkBrown: '#30261F',
  warmBrown: '#79583F',
  parchment: '#E8DCC2',
  ivory: '#F5EEDF',
  moss: '#526450',
  canalBlue: '#6594AA',
  gold: '#B49A63',
  ink: '#302B26'
};

export class AssetManager {
  constructor(assetsRegistry = {}) {
    this.registry = assetsRegistry.assets || {};
    this.imageStatus = new Map(); // assetId -> 'loaded' | 'failed'
  }

  getEntry(assetId) {
    return this.registry[assetId] || null;
  }

  /**
   * 画像URLをプリロード確認し、利用可能ならパスを返す。欠損時は null。
   */
  async resolveImagePath(assetId) {
    const entry = this.getEntry(assetId);
    if (!entry || !entry.path || entry.available === false) return null;

    const cached = this.imageStatus.get(assetId);
    if (cached === 'loaded') return entry.path;
    if (cached === 'failed') return null;

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.imageStatus.set(assetId, 'loaded');
        resolve(entry.path);
      };
      img.onerror = () => {
        this.imageStatus.set(assetId, 'failed');
        resolve(null);
      };
      img.src = entry.path;
    });
  }

  /**
   * 背景用フォールバックSVGを生成する（DOM要素）
   */
  createFallbackBackgroundSvg(theme = 'guild') {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 960 540');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('fallback-bg-svg');

    const skyMap = {
      sea: ['#3d5c6e', '#6594AA', '#E8DCC2'],
      forest: ['#263328', '#526450', '#96a88c'],
      hospital: ['#3a352f', '#7a756b', '#E8DCC2'],
      workshop: ['#2b221c', '#543e2d', '#B49A63'],
      adventurer_guild: ['#30261F', '#614630', '#B49A63'],
      government_office: ['#2f3338', '#56606b', '#E8DCC2'],
      community_center: ['#3a3128', '#6e5c48', '#F5EEDF'],
      temporary_housing: ['#33302c', '#5b564e', '#E8DCC2'],
      guild: ['#30261F', '#594230', '#B49A63']
    };
    const [topCol, midCol, accentCol] = skyMap[theme] || skyMap.guild;

    const defs = document.createElementNS(svgNS, 'defs');
    const grad = document.createElementNS(svgNS, 'linearGradient');
    grad.setAttribute('id', `bg-grad-${theme}`);
    grad.setAttribute('x1', '0');
    grad.setAttribute('y1', '0');
    grad.setAttribute('x2', '0');
    grad.setAttribute('y2', '1');

    const s1 = document.createElementNS(svgNS, 'stop');
    s1.setAttribute('offset', '0%');
    s1.setAttribute('stop-color', topCol);
    const s2 = document.createElementNS(svgNS, 'stop');
    s2.setAttribute('offset', '62%');
    s2.setAttribute('stop-color', midCol);
    const s3 = document.createElementNS(svgNS, 'stop');
    s3.setAttribute('offset', '100%');
    s3.setAttribute('stop-color', PALETTE.darkBrown);
    grad.append(s1, s2, s3);
    defs.appendChild(grad);
    svg.appendChild(defs);

    const rect = document.createElementNS(svgNS, 'rect');
    rect.setAttribute('width', '960');
    rect.setAttribute('height', '540');
    rect.setAttribute('fill', `url(#bg-grad-${theme})`);
    svg.appendChild(rect);

    // 場所ごとの静かなシルエット装飾
    const g = document.createElementNS(svgNS, 'g');
    g.setAttribute('opacity', '0.48');

    if (theme === 'sea') {
      const water = document.createElementNS(svgNS, 'rect');
      water.setAttribute('x', '0');
      water.setAttribute('y', '320');
      water.setAttribute('width', '960');
      water.setAttribute('height', '220');
      water.setAttribute('fill', PALETTE.canalBlue);
      g.appendChild(water);
    } else if (theme === 'forest') {
      [120, 260, 440, 620, 810].forEach((x, idx) => {
        const trunk = document.createElementNS(svgNS, 'rect');
        trunk.setAttribute('x', String(x));
        trunk.setAttribute('y', String(140 + (idx % 2) * 30));
        trunk.setAttribute('width', '26');
        trunk.setAttribute('height', '400');
        trunk.setAttribute('fill', PALETTE.darkBrown);
        const canopy = document.createElementNS(svgNS, 'circle');
        canopy.setAttribute('cx', String(x + 13));
        canopy.setAttribute('cy', String(140 + (idx % 2) * 30));
        canopy.setAttribute('r', '74');
        canopy.setAttribute('fill', PALETTE.moss);
        g.append(trunk, canopy);
      });
    } else {
      // 建物の梁・窓・明かりの表現
      const windowFrame = document.createElementNS(svgNS, 'rect');
      windowFrame.setAttribute('x', '560');
      windowFrame.setAttribute('y', '90');
      windowFrame.setAttribute('width', '250');
      windowFrame.setAttribute('height', '220');
      windowFrame.setAttribute('rx', '6');
      windowFrame.setAttribute('fill', PALETTE.canalBlue);
      windowFrame.setAttribute('stroke', PALETTE.darkBrown);
      windowFrame.setAttribute('stroke-width', '14');
      g.appendChild(windowFrame);

      const lamp = document.createElementNS(svgNS, 'circle');
      lamp.setAttribute('cx', '220');
      lamp.setAttribute('cy', '170');
      lamp.setAttribute('r', '34');
      lamp.setAttribute('fill', accentCol);
      g.appendChild(lamp);
    }

    svg.appendChild(g);
    return svg;
  }

  /**
   * 人物立ち絵フォールバックSVG（落ち着いたシルエット＋色調）
   */
  createFallbackPortraitSvg(character) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 300 400');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('fallback-portrait-svg');

    const bg = document.createElementNS(svgNS, 'rect');
    bg.setAttribute('width', '300');
    bg.setAttribute('height', '400');
    bg.setAttribute('rx', '12');
    bg.setAttribute('fill', PALETTE.darkBrown);
    svg.appendChild(bg);

    const halo = document.createElementNS(svgNS, 'circle');
    halo.setAttribute('cx', '150');
    halo.setAttribute('cy', '150');
    halo.setAttribute('r', '96');
    halo.setAttribute('fill', character?.colorToken || PALETTE.warmBrown);
    halo.setAttribute('opacity', '0.25');
    svg.appendChild(halo);

    const shoulders = document.createElementNS(svgNS, 'path');
    shoulders.setAttribute('d', 'M55 395 C55 290, 95 255, 150 255 C205 255, 245 290, 245 395 Z');
    shoulders.setAttribute('fill', character?.colorToken || PALETTE.warmBrown);
    shoulders.setAttribute('opacity', '0.88');
    svg.appendChild(shoulders);

    const collar = document.createElementNS(svgNS, 'path');
    collar.setAttribute('d', 'M120 255 L150 295 L180 255 Z');
    collar.setAttribute('fill', PALETTE.parchment);
    svg.appendChild(collar);

    const head = document.createElementNS(svgNS, 'ellipse');
    head.setAttribute('cx', '150');
    head.setAttribute('cy', '165');
    head.setAttribute('rx', '46');
    head.setAttribute('ry', '56');
    head.setAttribute('fill', PALETTE.parchment);
    svg.appendChild(head);

    const hair = document.createElementNS(svgNS, 'path');
    hair.setAttribute('d', 'M100 155 C100 100, 200 100, 200 155 C195 122, 105 122, 100 155 Z');
    hair.setAttribute('fill', PALETTE.ink);
    hair.setAttribute('opacity', '0.8');
    svg.appendChild(hair);

    return svg;
  }

  /**
   * 象徴物アイコンSVG（12種類の品＋帳簿）
   */
  createFallbackItemSvg(key = 'shell') {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('item-fallback-svg');

    const paths = {
      shell: `<path d="M12 42 C12 24, 22 14, 32 14 C42 14, 52 24, 52 42 L38 50 L26 50 Z" fill="${PALETTE.ivory}" stroke="${PALETTE.warmBrown}" stroke-width="2.5"/><path d="M32 16 L32 48 M22 20 L28 48 M42 20 L36 48" stroke="${PALETTE.gold}" stroke-width="1.6"/>`,
      painting: `<rect x="12" y="14" width="40" height="36" rx="2" fill="${PALETTE.parchment}" stroke="${PALETTE.warmBrown}" stroke-width="3"/><circle cx="26" cy="28" r="5" fill="${PALETTE.gold}"/><path d="M16 44 L28 33 L38 41 L46 34 L48 44 Z" fill="${PALETTE.moss}"/>`,
      clock: `<rect x="16" y="14" width="32" height="38" rx="6" fill="${PALETTE.warmBrown}" stroke="${PALETTE.darkBrown}" stroke-width="2.5"/><circle cx="32" cy="31" r="11" fill="${PALETTE.ivory}"/><path d="M32 31 L32 23 M32 31 L38 33" stroke="${PALETTE.ink}" stroke-width="2" stroke-linecap="round"/>`,
      map: `<path d="M10 16 L24 12 L40 18 L54 14 L54 48 L40 52 L24 46 L10 50 Z" fill="${PALETTE.parchment}" stroke="${PALETTE.warmBrown}" stroke-width="2.5"/><path d="M18 38 Q28 24 38 30" fill="none" stroke="${PALETTE.canalBlue}" stroke-width="2" stroke-dasharray="3 3"/>`,
      mat: `<rect x="10" y="18" width="44" height="28" rx="3" fill="${PALETTE.canalBlue}" stroke="${PALETTE.ivory}" stroke-width="2"/><rect x="16" y="24" width="32" height="16" fill="none" stroke="${PALETTE.parchment}" stroke-width="1.5" stroke-dasharray="3 2"/>`,
      house: `<path d="M14 30 L32 14 L50 30 L50 50 L14 50 Z" fill="${PALETTE.parchment}" stroke="${PALETTE.warmBrown}" stroke-width="2.5"/><rect x="27" y="34" width="10" height="16" fill="${PALETTE.darkBrown}"/>`,
      bookmark: `<path d="M22 10 L42 10 L42 54 L32 45 L22 54 Z" fill="${PALETTE.warmBrown}" stroke="${PALETTE.gold}" stroke-width="2"/>`,
      emblem: `<path d="M32 10 L48 18 L44 40 L32 54 L20 40 L16 18 Z" fill="${PALETTE.ivory}" stroke="${PALETTE.canalBlue}" stroke-width="2.5"/><circle cx="32" cy="30" r="6" fill="${PALETTE.gold}"/>`,
      postcard: `<rect x="10" y="16" width="44" height="32" rx="2" fill="${PALETTE.ivory}" stroke="${PALETTE.warmBrown}" stroke-width="2.5"/><rect x="40" y="21" width="9" height="10" fill="${PALETTE.canalBlue}"/><path d="M15 26 H34 M15 34 H30" stroke="${PALETTE.ink}" stroke-width="1.8"/>`,
      lamp: `<path d="M24 22 H40 L44 42 H20 Z" fill="${PALETTE.canalBlue}" stroke="${PALETTE.gold}" stroke-width="2.5"/><circle cx="32" cy="32" r="5" fill="${PALETTE.ivory}"/><rect x="22" y="42" width="20" height="8" rx="2" fill="${PALETTE.darkBrown}"/>`,
      key: `<circle cx="22" cy="24" r="9" fill="none" stroke="${PALETTE.gold}" stroke-width="3"/><path d="M29 29 L50 50 M42 42 L48 36 M46 46 L52 40" stroke="${PALETTE.gold}" stroke-width="3" stroke-linecap="round"/>`,
      boat: `<path d="M10 38 L54 38 L46 50 L18 50 Z" fill="${PALETTE.warmBrown}" stroke="${PALETTE.darkBrown}" stroke-width="2"/><path d="M32 14 L32 38 M32 16 L46 32 L32 32 Z" fill="${PALETTE.ivory}" stroke="${PALETTE.warmBrown}" stroke-width="1.8"/>`,
      ledger: `<rect x="12" y="14" width="40" height="36" rx="3" fill="${PALETTE.warmBrown}" stroke="${PALETTE.darkBrown}" stroke-width="2.5"/><rect x="16" y="18" width="15" height="28" fill="${PALETTE.parchment}"/><rect x="33" y="18" width="15" height="28" fill="${PALETTE.parchment}"/>`,
      stone: `<path d="M20 22 L34 12 L48 24 L44 46 L24 50 L16 36 Z" fill="${PALETTE.canalBlue}" stroke="${PALETTE.ivory}" stroke-width="2"/><path d="M26 24 L36 18 M24 34 L34 40" stroke="${PALETTE.ivory}" stroke-width="1.5" opacity="0.65"/>`,
      fishing: `<path d="M12 52 Q30 22 50 14" fill="none" stroke="${PALETTE.warmBrown}" stroke-width="3" stroke-linecap="round"/><path d="M50 14 L50 38" fill="none" stroke="${PALETTE.ivory}" stroke-width="1.4" stroke-dasharray="2 2"/><rect x="30" y="38" width="22" height="14" rx="3" fill="${PALETTE.gold}" stroke="${PALETTE.darkBrown}" stroke-width="2"/>`
    };

    svg.innerHTML = paths[key] || paths.shell;
    return svg;
  }
}
