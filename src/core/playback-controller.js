/**
 * ノベル画面の進行制御コントローラ（P0-05）。
 * - manual / auto / skipRead / skipAll とモーダル一時停止（modalDepth スタック）を一元管理
 * - モーダル開閉時に表示途中だった文章・文字数・待機状態を引き継ぎ、欠落や二重進行を防止
 * - タイマーAPIを注入可能にし、Node単体テストでも決定的に検証可能
 */

const defaultTimers = {
  setTimeout: (fn, ms) => (typeof window !== 'undefined' ? window.setTimeout(fn, ms) : globalThis.setTimeout(fn, ms)),
  clearTimeout: (id) => (typeof window !== 'undefined' ? window.clearTimeout(id) : globalThis.clearTimeout(id)),
  setInterval: (fn, ms) => (typeof window !== 'undefined' ? window.setInterval(fn, ms) : globalThis.setInterval(fn, ms)),
  clearInterval: (id) => (typeof window !== 'undefined' ? window.clearInterval(id) : globalThis.clearInterval(id))
};

export class PlaybackController {
  constructor({ timers = defaultTimers, onModeChange = null } = {}) {
    this.timers = timers;
    this.onModeChange = onModeChange;
    this.mode = 'manual'; // 'manual' | 'auto' | 'skipRead' | 'skipAll'
    this.modeBeforePause = 'manual';
    this.modalDepth = 0;
    this.disposed = false;
    this.typeTimer = null;
    this.stepTimer = null;

    this.typingState = {
      eventId: null,
      fullText: '',
      displayedChars: 0,
      isTyping: false,
      textCompleted: true,
      stepMs: 20,
      onProgress: null,
      onComplete: null
    };
    this.pendingAdvance = null;
  }

  isPaused() {
    return this.modalDepth > 0;
  }

  getMode() {
    return this.modalDepth > 0 ? 'paused' : this.mode;
  }

  getActivePlaybackMode() {
    return this.mode;
  }

  clearTypeTimer() {
    if (this.typeTimer !== null) {
      this.timers.clearInterval(this.typeTimer);
      this.typeTimer = null;
    }
  }

  clearStepTimer() {
    if (this.stepTimer !== null) {
      this.timers.clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
  }

  clearAllTimers() {
    this.clearTypeTimer();
    this.clearStepTimer();
  }

  setMode(nextMode) {
    if (this.disposed) return;
    if (!['manual', 'auto', 'skipRead', 'skipAll'].includes(nextMode)) return;
    this.clearStepTimer();
    this.mode = nextMode;
    if (this.modalDepth === 0 && this.onModeChange) {
      this.onModeChange(this.getMode());
    }
  }

  setModeBeforePause(nextMode) {
    if (['manual', 'auto', 'skipRead', 'skipAll'].includes(nextMode)) {
      this.mode = nextMode;
      this.modeBeforePause = nextMode;
    }
  }

  startTyping({ eventId, fullText, stepMs = 20, instant = false, startPos = 0, onProgress, onComplete }) {
    if (this.disposed) return;
    this.clearTypeTimer();
    const len = fullText ? fullText.length : 0;
    this.typingState = {
      eventId,
      fullText: fullText || '',
      displayedChars: Math.min(len, startPos),
      isTyping: !instant,
      textCompleted: Boolean(instant || startPos >= len),
      stepMs,
      onProgress,
      onComplete
    };

    if (instant || startPos >= len) {
      this.typingState.isTyping = false;
      this.typingState.textCompleted = true;
      this.typingState.displayedChars = len;
      if (onComplete) onComplete(this.typingState.fullText);
      return;
    }

    if (this.isPaused()) return;
    this._runTypeInterval();
  }

  _runTypeInterval() {
    this.clearTypeTimer();
    if (this.disposed || this.isPaused() || this.typingState.textCompleted) return;
    const st = this.typingState;
    st.isTyping = true;
    this.typeTimer = this.timers.setInterval(() => {
      if (this.disposed || this.isPaused()) {
        this.clearTypeTimer();
        return;
      }
      st.displayedChars = Math.min(st.fullText.length, st.displayedChars + 2);
      if (st.displayedChars >= st.fullText.length) {
        this.finishTypingImmediately();
      } else if (st.onProgress) {
        st.onProgress(st.fullText.slice(0, st.displayedChars), st.displayedChars);
      }
    }, st.stepMs);
  }

  finishTypingImmediately() {
    this.clearTypeTimer();
    if (this.typingState.textCompleted && !this.typingState.isTyping) return false;
    this.typingState.isTyping = false;
    this.typingState.textCompleted = true;
    this.typingState.displayedChars = this.typingState.fullText.length;
    if (this.typingState.onComplete) {
      this.typingState.onComplete(this.typingState.fullText);
    }
    return true;
  }

  scheduleAdvance(fn, delayMs) {
    if (this.disposed || this.isPaused() || this.mode === 'manual') return;
    this.clearStepTimer();
    this.pendingAdvance = { fn, delayMs };
    this.stepTimer = this.timers.setTimeout(() => {
      this.stepTimer = null;
      this.pendingAdvance = null;
      if (!this.disposed && !this.isPaused() && this.mode !== 'manual') {
        fn();
      }
    }, delayMs);
  }

  pauseForModal() {
    if (this.disposed) return;
    if (this.modalDepth === 0) {
      this.modeBeforePause = this.mode;
      this.clearAllTimers();
      this.typingState.isTyping = false;
    }
    this.modalDepth += 1;
    if (this.onModeChange) this.onModeChange('paused');
  }

  resumeFromModal() {
    if (this.disposed || this.modalDepth === 0) return;
    this.modalDepth -= 1;
    if (this.modalDepth > 0) return;

    this.mode = this.modeBeforePause;
    if (this.onModeChange) this.onModeChange(this.mode);

    // 文字送り途中だった場合は表示済み文字数から安全に再開（全文表示しない・欠落させない）
    if (!this.typingState.textCompleted && this.typingState.fullText) {
      if (this.mode === 'skipRead' || this.mode === 'skipAll') {
        this.finishTypingImmediately();
      } else {
        this._runTypeInterval();
        return;
      }
    }

    if (this.pendingAdvance && this.mode !== 'manual') {
      const { fn, delayMs } = this.pendingAdvance;
      this.scheduleAdvance(fn, delayMs);
    }
  }

  dispose() {
    this.disposed = true;
    this.pendingAdvance = null;
    this.clearAllTimers();
  }
}
