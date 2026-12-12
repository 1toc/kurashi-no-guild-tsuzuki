/**
 * 音声・音響演出システム（BGM・環境音・効果音）。
 * 想定音源：clock, tea, door, quill, page, canal, waves, magic_vehicle, rain, bgm_guild
 * 初期版では音源ファイルが未収録の場合、架空の読み込み成功を報告せず
 * `{ played: false, reason: 'asset_unavailable' }` を返して静かにスキップする。
 */

export class AudioManager {
  constructor(assetsRegistry = {}) {
    this.registry = assetsRegistry.assets || {};
    this.bgmVolume = 0.45;
    this.seVolume = 0.65;
    this.currentBgmId = null;
    this.currentAmbientId = null;
    this.bgmAudio = null;
    this.ambientAudio = null;
  }

  setVolumes({ bgmVolume, seVolume }) {
    if (typeof bgmVolume === 'number') {
      this.bgmVolume = Math.max(0, Math.min(1, bgmVolume / 100));
      if (this.bgmAudio) this.bgmAudio.volume = this.bgmVolume;
      if (this.ambientAudio) this.ambientAudio.volume = this.bgmVolume * 0.65;
    }
    if (typeof seVolume === 'number') {
      this.seVolume = Math.max(0, Math.min(1, seVolume / 100));
    }
  }

  async playBgm(assetId) {
    if (this.currentBgmId === assetId) return { played: Boolean(this.bgmAudio), reason: 'already_active' };
    const entry = this.registry[assetId];
    if (!entry || !entry.path || entry.available === false) {
      return { played: false, reason: 'asset_unavailable' };
    }
    this.stopBgm();
    try {
      const audio = new Audio(entry.path);
      audio.loop = true;
      audio.volume = this.bgmVolume;
      this.bgmAudio = audio;
      this.currentBgmId = assetId;
      try {
        await audio.play();
        return { played: this.bgmAudio === audio, reason: null };
      } catch (error) {
        if (this.bgmAudio === audio) this.stopBgm();
        throw error;
      }
    } catch {
      return { played: false, reason: 'playback_blocked_or_missing' };
    }
  }

  async playAmbient(assetId) {
    if (!assetId) {
      this.stopAmbient();
      return { played: false, reason: 'none' };
    }
    if (this.currentAmbientId === assetId) return { played: Boolean(this.ambientAudio), reason: 'already_active' };
    const entry = this.registry[assetId];
    if (!entry || !entry.path || entry.available === false) {
      this.stopAmbient();
      return { played: false, reason: 'asset_unavailable' };
    }
    this.stopAmbient();
    try {
      const audio = new Audio(entry.path);
      audio.loop = true;
      audio.volume = this.bgmVolume * 0.65;
      this.ambientAudio = audio;
      this.currentAmbientId = assetId;
      try {
        await audio.play();
        return { played: this.ambientAudio === audio, reason: null };
      } catch (error) {
        if (this.ambientAudio === audio) this.stopAmbient();
        throw error;
      }
    } catch {
      return { played: false, reason: 'playback_blocked_or_missing' };
    }
  }

  stopBgm() {
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio = null;
    }
    this.currentBgmId = null;
  }

  stopAmbient() {
    if (this.ambientAudio) {
      this.ambientAudio.pause();
      this.ambientAudio = null;
    }
    this.currentAmbientId = null;
  }

  async playSe(assetId) {
    const entry = this.registry[assetId];
    if (!entry || !entry.path || entry.available === false) {
      return { played: false, reason: 'asset_unavailable' };
    }
    if (this.seVolume <= 0) {
      return { played: false, reason: 'muted' };
    }
    try {
      const audio = new Audio(entry.path);
      audio.volume = this.seVolume;
      await audio.play();
      return { played: true, reason: null };
    } catch {
      return { played: false, reason: 'playback_blocked_or_missing' };
    }
  }

  stopAll() {
    this.stopBgm();
    this.stopAmbient();
  }
}
