import { openModal } from './modal.js';
import { showToast } from './transition.js';

export function confirmRestart(stateManager, navigate) {
  openModal({
    title: '第1話の相談を最初から始めますか？',
    message: '体験モードで集めた手がかり、メモ、仮説、結末の記録をすべて消します。物語の記録は残ります。設定から事前にバックアップできます。',
    actions: [
      { label: '記録を残して戻る' },
      { label: '記録を消して始める', variant: 'danger', onClick() {
        const result = stateManager.resetInteractiveMode();
        if (!result.ok) return showToast(result.error);
        navigate('interactive');
      } }
    ]
  });
}
