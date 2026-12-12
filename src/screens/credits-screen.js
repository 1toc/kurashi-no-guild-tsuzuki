/**
 * クレジット・作品情報画面
 */
export function renderCreditsScreen(container, { engine, navigate }) {
  const { series } = engine;

  const frame = document.createElement('section');
  frame.className = 'screen-frame';
  frame.setAttribute('aria-labelledby', 'credits-heading');

  const panel = document.createElement('div');
  panel.className = 'parchment-panel';

  const h1 = document.createElement('h1');
  h1.id = 'credits-heading';
  h1.className = 'page-title';
  h1.textContent = 'クレジット・作品について';
  panel.appendChild(h1);

  const blocks = [
    {
      heading: '作品情報',
      lines: [
        `正式タイトル：${series.title}`,
        `副題：${series.subtitle}`,
        'ジャンル：生活再構築アドベンチャー（Life Reframing Adventure）'
      ]
    },
    {
      heading: '制作クレジット',
      lines: [
        `原作：${series.credits.original}`,
        `監修：${series.credits.supervision}`,
        `構成・執筆協力：${series.credits.writing_assistance}`
      ]
    },
    {
      heading: '作品の基本思想',
      lines: [
        'この物語は、身体機能の回復だけを成功としたり、人の暮らしを数値で評価したりするものではありません。',
        '他者の暮らしに関わることで、これからをどう生きるか一緒に考えるための連作ファンタジーです。'
      ]
    },
    {
      heading: '原稿・医療表現・プライバシーについて',
      lines: [
        '本作品はフィクションであり、医療・福祉・運転再開・契約等の個別助言や診断を目的とするものではありません。',
        '利用者の氏名、病歴、障害情報などの個人情報は取得せず、外部へのデータ送信やアクセス解析も行いません。',
        '読書位置、設定、体験モードの進行・仮説・自由記述メモをお使いのブラウザ（localStorage）に保存します。'
      ]
    }
  ];

  for (const blk of blocks) {
    const sec = document.createElement('div');
    sec.className = 'settings-section';
    const h2 = document.createElement('h2');
    h2.style.fontFamily = 'var(--font-serif)';
    h2.style.fontSize = '1.08rem';
    h2.style.margin = '0 0 0.45rem';
    h2.textContent = blk.heading;
    sec.appendChild(h2);

    for (const line of blk.lines) {
      const p = document.createElement('p');
      p.style.margin = '0 0 0.35rem';
      p.style.fontSize = '0.92rem';
      p.textContent = line;
      sec.appendChild(p);
    }
    panel.appendChild(sec);
  }

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'btn btn-primary btn-sm';
  backBtn.textContent = 'タイトル画面へ戻る';
  backBtn.addEventListener('click', () => navigate('title'));
  panel.appendChild(backBtn);

  frame.appendChild(panel);
  container.appendChild(frame);
}
