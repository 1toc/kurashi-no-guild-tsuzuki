/**
 * 安全なインラインテキストレンダラ（生HTML挿入禁止）。
 * **太字** と *斜体*、改行を安全なDOMノードとして描画する。
 */
export function renderSafeProseFragment(text) {
  const frag = document.createDocumentFragment();
  if (!text) return frag;

  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  lines.forEach((line, idx) => {
    if (idx > 0) frag.appendChild(document.createElement('br'));
    const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
    let lastIndex = 0;
    let match;
    while ((match = tokenRegex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(line.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = token.slice(2, -2);
        frag.appendChild(strong);
      } else if (token.startsWith('*') && token.endsWith('*')) {
        const em = document.createElement('em');
        em.textContent = token.slice(1, -1);
        frag.appendChild(em);
      }
      lastIndex = tokenRegex.lastIndex;
    }
    if (lastIndex < line.length) {
      frag.appendChild(document.createTextNode(line.slice(lastIndex)));
    }
  });
  return frag;
}
