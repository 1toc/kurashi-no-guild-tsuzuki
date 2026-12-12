import { openModal } from '../components/modal.js';

/**
 * SCREEN 08: 物語一覧
 * 古い本の目次・帳簿の索引風デザイン。未読話のネタバレを隠しつつ独立して読み返せる。
 */
export function renderEpisodesScreen(container, { engine, stateManager, navigate }) {
  const episodes = engine.getEpisodes();
  const readEpisodes = stateManager.getReadEpisodes();
  const unlockedSecrets = stateManager.getUnlockedSecrets();
  const latestSave = stateManager.getLatestStorySave();
  const returnTarget = stateManager.getReturnTarget();

  const frame = document.createElement('section');
  frame.className = 'screen-frame';
  frame.setAttribute('aria-labelledby', 'episodes-heading');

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
  h1.id = 'episodes-heading';
  h1.className = 'page-title';
  h1.textContent = '物語一覧';
  frame.appendChild(h1);

  const lead = document.createElement('p');
  lead.className = 'page-lead';
  lead.textContent =
    '全12話・各8幕。未読の物語の人物名や品目などの詳細は、読了後に帳簿へ記録されます。';
  frame.appendChild(lead);

  const list = document.createElement('ol');
  list.className = 'book-index';

  episodes.forEach((ep, index) => {
    const isRead = readEpisodes.includes(ep.id);
    const reached = stateManager.getReachedScenes(ep.id);
    const isCurrent = latestSave?.episodeId === ep.id && !isRead;
    const isInProgress = !isRead && (isCurrent || reached.length > 0);

    const li = document.createElement('li');
    li.className = 'book-index-row';

    const info = document.createElement('div');
    info.className = 'book-index-info';

    const meta = document.createElement('div');
    meta.className = 'book-index-meta';

    const num = document.createElement('span');
    num.className = 'book-index-num';
    num.textContent = `第${ep.number}話`;
    meta.appendChild(num);

    const badge = document.createElement('span');
    badge.className = 'badge';
    if (isRead) {
      badge.className = 'badge badge-moss';
      badge.textContent = '読了';
    } else if (isInProgress) {
      badge.className = 'badge badge-gold';
      badge.textContent = `読書中（${reached.length || 1}/8幕到達）`;
    } else {
      badge.textContent = '未読';
    }
    meta.appendChild(badge);
    info.appendChild(meta);

    const title = document.createElement('h2');
    title.className = 'book-index-title';
    title.textContent = ep.title;
    info.appendChild(title);

    const desc = document.createElement('p');
    desc.className = 'book-index-desc';
    if (isRead) {
      let clientLabel = ep.client;
      if (ep.id === 'ep11' && !unlockedSecrets.includes('secret_mio_name')) clientLabel = '受付嬢';
      if (ep.id === 'ep12' && !unlockedSecrets.includes('secret_theo_name')) clientLabel = '僕';
      const itemLabel = ep.id === 'ep12' && !unlockedSecrets.includes('secret_wooden_boat') ? '（未開示）' : ep.item;
      desc.textContent = `人物：${clientLabel} ／ テーマ：${ep.theme} ／ 品：${itemLabel}`;
    } else {
      desc.textContent = '（人物・品・詳細は読了後に公開されます）';
    }
    info.appendChild(desc);

    li.appendChild(info);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = isCurrent ? 'btn btn-primary btn-sm' : 'btn btn-sm';
    btn.textContent = isCurrent ? '続きから' : isRead ? '読み返す' : 'この話を開く';

    btn.addEventListener('click', () => {
      const targetSceneId =
        isCurrent && latestSave?.sceneId
          ? latestSave.sceneId
          : engine.getEpisodeScenes(ep.id)[0]?.id;
      const targetEventId = isCurrent ? latestSave?.eventId || null : null;
      const targetEventIdx = isCurrent ? latestSave?.eventIndex || 0 : 0;
      if (!targetSceneId) return;

      const hasUnreadEarlier = episodes
        .slice(0, index)
        .some((prev) => !readEpisodes.includes(prev.id));

      if (!isRead && (hasUnreadEarlier || ep.number >= 11)) {
        openModal({
          title: `第${ep.number}話「${ep.title}」を開きますか？`,
          message:
            'まだ読んでいない前の話があります。物語の展開や登場人物に関するネタバレを含む場合がありますが、このまま読み進めますか？',
          actions: [
            { label: '一覧に戻る', onClick: () => {} },
            {
              label: 'このまま開く',
              variant: 'primary',
              onClick: () =>
                navigate('novel', {
                  episodeId: ep.id,
                  sceneId: targetSceneId,
                  eventId: targetEventId,
                  eventIndex: targetEventIdx
                })
            }
          ]
        });
      } else {
        navigate('novel', {
          episodeId: ep.id,
          sceneId: targetSceneId,
          eventId: targetEventId,
          eventIndex: targetEventIdx
        });
      }
    });

    li.appendChild(btn);
    list.appendChild(li);
  });

  frame.appendChild(list);
  container.appendChild(frame);
}
