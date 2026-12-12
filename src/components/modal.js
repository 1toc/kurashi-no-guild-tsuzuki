/**
 * アクセシブルなモーダルダイアログ（フォーカストラップ・Escape閉じ・多重開閉安全・onClose対応）
 */

const modalStack = [];
let keyHandler = null;

function getFocusableElements(root) {
  return [
    ...root.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ].filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
}

function renderTopModal() {
  const backdrop = document.getElementById('modal-root');
  const card = backdrop?.querySelector('.modal-card');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  const actionsEl = document.getElementById('modal-actions');
  if (!backdrop || !card || !titleEl || !bodyEl || !actionsEl) return;

  const top = modalStack[modalStack.length - 1];
  if (!top) {
    backdrop.hidden = true;
    if (keyHandler) {
      document.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
    return;
  }

  titleEl.textContent = top.title;
  bodyEl.textContent = '';
  if (top.message) {
    const p = document.createElement('p');
    p.style.margin = '0';
    p.textContent = top.message;
    bodyEl.appendChild(p);
  }
  if (top.contentNode) {
    bodyEl.appendChild(top.contentNode);
  }

  actionsEl.textContent = '';
  let firstBtn = null;
  for (const act of top.actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm';
    if (act.variant === 'primary') btn.classList.add('btn-primary');
    if (act.variant === 'danger') btn.classList.add('btn-danger');
    btn.textContent = act.label;
    btn.addEventListener('click', () => {
      closeModal(true);
      if (act.onClick) act.onClick();
    });
    actionsEl.appendChild(btn);
    if (!firstBtn) firstBtn = btn;
  }

  backdrop.hidden = false;
  const focusables = getFocusableElements(card);
  if (focusables[0]) {
    focusables[0].focus();
  } else if (firstBtn) {
    firstBtn.focus();
  }

  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  keyHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal(true);
      return;
    }
    if (e.key === 'Tab') {
      const items = getFocusableElements(card);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !card.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !card.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  document.addEventListener('keydown', keyHandler);
}

export function closeModal(invokeOnClose = true) {
  const backdrop = document.getElementById('modal-root');
  if (!backdrop || modalStack.length === 0) return;
  const popped = modalStack.pop();
  if (modalStack.length > 0) {
    renderTopModal();
  } else {
    backdrop.hidden = true;
    if (keyHandler) {
      document.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
    if (popped.previousFocus && typeof popped.previousFocus.focus === 'function') {
      popped.previousFocus.focus();
    }
  }
  if (invokeOnClose && typeof popped.onClose === 'function') {
    popped.onClose();
  }
}

export function openModal({
  title,
  message = null,
  contentNode = null,
  actions = [{ label: '閉じる', onClick: () => {} }],
  onClose = null
}) {
  modalStack.push({
    title,
    message,
    contentNode,
    actions,
    onClose,
    previousFocus: document.activeElement
  });
  renderTopModal();
}

export function dismissRouteModals() {
  while (modalStack.length) closeModal(false);
}
