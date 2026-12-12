/**
 * トースト通知と画面遷移演出
 */

let toastTimer = null;

export function showToast(message, durationMs = 2200) {
  const el = document.getElementById('toast-banner');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.hidden = true;
  }, durationMs);
}

export function announceSr(message) {
  const el = document.getElementById('sr-announcer');
  if (!el) return;
  el.textContent = '';
  window.requestAnimationFrame(() => {
    el.textContent = message;
  });
}
