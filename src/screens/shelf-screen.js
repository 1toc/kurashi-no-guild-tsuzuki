import { openModal } from '../components/modal.js';

/**
 * SCREEN 07: ギルドの棚
 * 全12話を象徴する品を閲覧できる。未読話の品は表示しない。達成率やコンプリート報酬は強調しない。
 */
export async function renderShelfScreen(container, { engine, stateManager, assetManager, navigate }) {
  const items = engine.getItems();
  const readEpisodes = stateManager.getReadEpisodes();
  const unlockedSecrets = stateManager.getUnlockedSecrets();

  const frame = document.createElement('section');
  frame.className = 'screen-frame';
  frame.setAttribute('aria-labelledby', 'shelf-heading');

  const returnTarget = stateManager.getReturnTarget();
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
  h1.id = 'shelf-heading';
  h1.className = 'page-title';
  h1.textContent = 'ギルドの棚';
  frame.appendChild(h1);

  const lead = document.createElement('p');
  lead.className = 'page-lead';
  lead.textContent =
    'それぞれの依頼人と過ごした時間の象徴です。まだ読んでいない話の品は伏せられています。';
  frame.appendChild(lead);

  const grid = document.createElement('div');
  grid.className = 'shelf-grid';

  for (const item of items) {
    const ep = engine.getEpisode(item.episodeId);
    const isRead = readEpisodes.includes(item.episodeId) && (item.episodeId !== 'ep12' || unlockedSecrets.includes('secret_wooden_boat'));

    const card = document.createElement('article');
    card.className = isRead ? 'shelf-card' : 'shelf-card is-locked';

    const thumb = document.createElement('div');
    thumb.className = 'shelf-card-thumb';

    if (isRead) {
      const iconPath = await assetManager.resolveImagePath(item.assetId);
      if (iconPath) {
        const img = document.createElement('img');
        img.src = iconPath;
        img.alt = item.name;
        thumb.appendChild(img);
      } else {
        thumb.appendChild(assetManager.createFallbackItemSvg(item.iconSvgKey));
      }
      card.appendChild(thumb);

      const title = document.createElement('h2');
      title.style.fontFamily = 'var(--font-serif)';
      title.style.fontSize = '1.08rem';
      title.style.margin = '0';
      title.textContent = item.name;
      card.appendChild(title);

      const sub = document.createElement('p');
      sub.style.fontSize = '0.82rem';
      sub.style.color = 'var(--text-secondary)';
      sub.style.margin = '0';
      sub.textContent = `第${ep.number}話「${ep.title}」`;
      card.appendChild(sub);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm';
      btn.textContent = '思い出を開く';
      btn.addEventListener('click', () => {
        const body = document.createElement('div');
        body.style.display = 'grid';
        body.style.gap = '0.55rem';

        const pPerson = document.createElement('p');
        pPerson.style.margin = '0';
        pPerson.textContent = `関連する人物：${item.ledgerProfile.clientName} ／ 第${ep.number}話「${ep.title}」`;
        body.appendChild(pPerson);

        const quote = document.createElement('blockquote');
        quote.style.margin = '0.25rem 0';
        quote.style.padding = '0.55rem 0.85rem';
        quote.style.borderLeft = '3px solid var(--border-gold)';
        quote.style.backgroundColor = 'var(--bg-surface-alt)';
        quote.style.fontFamily = 'var(--font-serif)';
        quote.textContent = item.quote;
        body.appendChild(quote);

        const plans = item.ledgerProfile.nextPlans || [];
        const pPlan = document.createElement('p');
        pPlan.style.margin = '0';
        pPlan.textContent = plans.length > 0 ? `次の予定：${plans.join(' ／ ')}` : '次の予定：（空欄）';
        body.appendChild(pPlan);

        openModal({
          title: item.name,
          contentNode: body,
          actions: [
            { label: '閉じる', onClick: () => {} },
            {
              label: '該当する物語を読み返す',
              variant: 'primary',
              onClick: () => {
                const firstScene = engine.getEpisodeScenes(ep.id)[0];
                if (firstScene) {
                  navigate('novel', { episodeId: ep.id, sceneId: firstScene.id, eventIndex: 0 });
                }
              }
            }
          ]
        });
      });
      card.appendChild(btn);
    } else {
      const qMark = document.createElement('span');
      qMark.textContent = '？';
      qMark.style.fontFamily = 'var(--font-serif)';
      qMark.style.fontSize = '1.4rem';
      qMark.style.color = 'var(--text-muted)';
      thumb.appendChild(qMark);
      card.appendChild(thumb);

      const title = document.createElement('h2');
      title.style.fontFamily = 'var(--font-serif)';
      title.style.fontSize = '1rem';
      title.style.margin = '0';
      title.textContent = `第${ep.number}話の品`;
      card.appendChild(title);

      const sub = document.createElement('p');
      sub.style.fontSize = '0.8rem';
      sub.style.color = 'var(--text-muted)';
      sub.style.margin = '0';
      sub.textContent = '読了後に棚へ加わります';
      card.appendChild(sub);
    }

    grid.appendChild(card);
  }

  frame.appendChild(grid);
  container.appendChild(frame);
}
