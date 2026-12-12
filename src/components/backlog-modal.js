import { openModal } from './modal.js';
import { renderSafeProseFragment } from './text-render.js';

/**
 * バックログ表示モーダル（会話・地の文の読み返し）
 */
export function openBacklogModal(backlogEntries = [], onClose = null) {
  const container = document.createElement('div');
  container.style.display = 'grid';
  container.style.gap = '0.7rem';

  if (backlogEntries.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = 'まだ読み進めた記録がありません。';
    empty.style.margin = '0';
    container.appendChild(empty);
  } else {
    for (const entry of backlogEntries) {
      const row = document.createElement('div');
      row.style.paddingBottom = '0.55rem';
      row.style.borderBottom = '1px solid var(--border-subtle)';

      const meta = document.createElement('div');
      meta.style.fontSize = '0.78rem';
      meta.style.color = 'var(--text-secondary)';
      meta.style.marginBottom = '0.15rem';
      meta.textContent = entry.speaker
        ? `${entry.roman || ''} ・ ${entry.speaker}`
        : `${entry.roman || ''} ・ 地の文`;
      row.appendChild(meta);

      const textEl = document.createElement('div');
      textEl.style.fontFamily = 'var(--font-serif)';
      textEl.style.fontSize = '0.94rem';
      textEl.appendChild(renderSafeProseFragment(entry.text));
      row.appendChild(textEl);

      container.appendChild(row);
    }
  }

  openModal({
    title: 'バックログ（読み返し）',
    contentNode: container,
    actions: [{ label: '閉じる', variant: 'primary', onClick: () => {} }],
    onClose
  });
}
