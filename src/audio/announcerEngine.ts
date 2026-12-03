import {
  ANNOUNCER_CUES,
  type AnnouncerCueId,
  getStaticClipUrls,
  isStaticAnnouncerUrl,
  pickNextVariantIndex,
} from '../game/announcerCues';

type ErrorListener = (message: string | null) => void;
type ClipKey = `${AnnouncerCueId}:${number}`;

function makeClipKey(cueId: AnnouncerCueId, variantIndex: number): ClipKey {
  return `${cueId}:${variantIndex}`;
}

/**
 * Plays pre-generated Let's Get Rich–style announcer voice clips directly from static
 * local audio assets (/audio/announcer/*.wav) using Web Audio API with zero external API calls.
 */
class AnnouncerVoiceEngine {
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private inflight = new Map<string, Promise<boolean>>();
  private lastPlayedAt = new Map<AnnouncerCueId, number>();
  private recentVariantsByCue = new Map<AnnouncerCueId, number[]>();

  private activeSource: AudioBufferSourceNode | null = null;
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private activePriority = 0;

  private voiceEnabled = true;
  private muted = false;
  private lastError: string | null = null;
  private errorListeners = new Set<ErrorListener>();

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled) {
      this.stopCurrent();
    } else {
      this.setError(null);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopCurrent();
    }
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public onErrorChange(listener: ErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  }

  private setError(message: string | null): void {
    if (this.lastError === message) return;
    this.lastError = message;
    for (const fn of this.errorListeners) {
      fn(message);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private stopCurrent(): void {
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
      } catch {
        // Ignore already stopped source
      }
      this.activeSource = null;
    }
    if (this.activeHtmlAudio) {
      try {
        this.activeHtmlAudio.pause();
        this.activeHtmlAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeHtmlAudio = null;
    }
    this.activePriority = 0;
  }

  private resolvePublicUrl(url: string): string {
    const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
    return url.startsWith('/') ? `${base.replace(/\/$/, '')}${url}` : url;
  }

  private async loadStaticUrl(url: string): Promise<boolean> {
    if (!isStaticAnnouncerUrl(url)) {
      return false;
    }
    if (this.bufferCache.has(url)) {
      return true;
    }

    const existing = this.inflight.get(url);
    if (existing) return existing;

    const promise = (async () => {
      try {
        const res = await fetch(this.resolvePublicUrl(url));
        if (!res.ok) {
          return false;
        }
        const arrayBuf = await res.arrayBuffer();
        const ctx = this.ensureContext();
        if (ctx) {
          try {
            const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
            this.bufferCache.set(url, decoded);
          } catch {
            // HTMLAudioElement playback fallback remains available
          }
        }
        return true;
      } catch {
        return false;
      } finally {
        this.inflight.delete(url);
      }
    })();

    this.inflight.set(url, promise);
    return promise;
  }

  /**
   * Pre-warms ONLY bundled static announcer audio clips into memory (zero API calls).
   */
  public async prewarmCues(cueIds: AnnouncerCueId[], maxVariantsPerCue = 1): Promise<void> {
    if (!this.voiceEnabled || typeof window === 'undefined') return;
    for (let variantRound = 0; variantRound < maxVariantsPerCue; variantRound++) {
      for (const cueId of cueIds) {
        if (!this.voiceEnabled) return;
        const urls = getStaticClipUrls(cueId);
        if (variantRound >= urls.length) continue;
        await this.loadStaticUrl(urls[variantRound]);
      }
    }
  }

  private recordPlayedVariant(cueId: AnnouncerCueId, variantIndex: number): void {
    const prev = this.recentVariantsByCue.get(cueId) ?? [];
    const next = [...prev, variantIndex].slice(-6);
    this.recentVariantsByCue.set(cueId, next);
  }

  public async playCue(cueId: AnnouncerCueId, options?: { force?: boolean }): Promise<void> {
    if (!this.voiceEnabled || this.muted) return;
    if (typeof window === 'undefined') return;

    const def = ANNOUNCER_CUES[cueId];
    const urls = getStaticClipUrls(cueId);
    if (!def || urls.length === 0) return;

    const now = Date.now();
    const prevPlayed = this.lastPlayedAt.get(cueId) ?? 0;
    if (!options?.force && now - prevPlayed < def.cooldownMs) {
      return;
    }

    if ((this.activeSource || this.activeHtmlAudio) && !options?.force && def.priority < this.activePriority) {
      return;
    }

    const history = this.recentVariantsByCue.get(cueId) ?? [];
    const candidatePool = urls.map((_, idx) => idx);
    const chosenVariant = pickNextVariantIndex(cueId, history, Math.random, candidatePool);
    const chosenUrl = urls[chosenVariant] ?? urls[0];

    const loaded = await this.loadStaticUrl(chosenUrl);
    if (!loaded || !this.voiceEnabled || this.muted) return;

    if (!options?.force && Date.now() - now > 1800) {
      return;
    }

    this.lastPlayedAt.set(cueId, Date.now());
    this.recordPlayedVariant(cueId, chosenVariant);
    this.stopCurrent();
    this.activePriority = def.priority;

    const ctx = this.ensureContext();
    const audioBuf = this.bufferCache.get(chosenUrl);

    if (ctx && audioBuf) {
      try {
        const source = ctx.createBufferSource();
        source.buffer = audioBuf;
        const gain = ctx.createGain();
        gain.gain.value = 0.65;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.onended = () => {
          if (this.activeSource === source) {
            this.activeSource = null;
            this.activePriority = 0;
          }
        };
        this.activeSource = source;
        source.start(0);
        return;
      } catch {
        this.activeSource = null;
      }
    }

    try {
      const el = new Audio(this.resolvePublicUrl(chosenUrl));
      el.volume = 0.65;
      el.onended = () => {
        if (this.activeHtmlAudio === el) {
          this.activeHtmlAudio = null;
          this.activePriority = 0;
        }
      };
      this.activeHtmlAudio = el;
      await el.play();
    } catch {
      this.activeHtmlAudio = null;
      this.activePriority = 0;
    }

    // Keep unused ClipKey helper referenced cleanly if needed
    void makeClipKey(cueId, chosenVariant);
  }
}

export const announcerEngine = new AnnouncerVoiceEngine();
