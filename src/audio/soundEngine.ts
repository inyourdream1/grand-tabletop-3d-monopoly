/**
 * 100% procedural Web Audio API sound effects synthesizer.
 * Zero external audio files. Uses a compressed master bus for crisp, balanced SFX
 * and awaits suspended AudioContext resume so first-click sounds never drop.
 */
class ProceduralSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  private ensurePipeline(): { ctx: AudioContext; dest: AudioNode } | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (!this.masterGain || !this.compressor) {
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(16, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(2.25, this.ctx.currentTime);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
    }
    return { ctx: this.ctx, dest: this.masterGain };
  }

  private withAudio(run: (ctx: AudioContext, dest: AudioNode, now: number) => void): void {
    const pipeline = this.ensurePipeline();
    if (!pipeline) return;
    const { ctx, dest } = pipeline;

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (!this.muted) {
            run(ctx, dest, ctx.currentTime);
          }
        })
        .catch(() => {});
      return;
    }

    run(ctx, dest, ctx.currentTime);
  }

  public playDiceRattle(intensity = 0.5): void {
    this.withAudio((ctx, dest, now) => {
      const clamped = Math.max(0, Math.min(1, intensity));
      const clicks = clamped > 0.55 ? [0, 0.028] : [0];
      clicks.forEach((offset, idx) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        osc.type = 'triangle';
        const freq = 420 + clamped * 340 + (Math.random() * 140 - 70) + idx * 90;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(140, t + 0.026);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1150 + clamped * 950, t);
        filter.Q.value = 2.2;

        const vol = 0.035 + clamped * 0.08;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.032);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.036);
      });
    });
  }

  public playDiceBounce(impactStrength = 0.6): void {
    this.withAudio((ctx, dest, now) => {
      const strength = Math.max(0.12, Math.min(1, impactStrength));
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'triangle';
      const baseFreq = 260 + strength * 260 + Math.random() * 110;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.042);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(750 + strength * 750 + Math.random() * 250, now);
      filter.Q.value = 1.6;

      const vol = 0.028 + strength * 0.14;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.052);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.058);
    });
  }

  public playDiceClatter(): void {
    this.withAudio((ctx, dest, now) => {
      const hits = [0, 0.06, 0.13, 0.21, 0.31, 0.43, 0.56];
      hits.forEach((offset, i) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        osc.type = 'triangle';
        const baseFreq = 320 + Math.random() * 240 - i * 18;
        osc.frequency.setValueAtTime(baseFreq, t);
        osc.frequency.exponentialRampToValueAtTime(110, t + 0.045);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(900 + Math.random() * 600, t);
        filter.Q.value = 1.8;

        const vol = Math.max(0.03, 0.16 - i * 0.018);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.055);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.06);
      });
    });
  }

  public playTokenTap(stepIndex = 0): void {
    this.withAudio((ctx, dest, now) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const pitch = 210 + (stepIndex % 5) * 14 + (Math.random() * 14 - 7);
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.06);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.08);
    });
  }

  /**
   * Bright ascending two-tone coin/chime sound for gaining money (passing GO, collecting rent, dividends).
   */
  public playCashGain(): void {
    this.withAudio((ctx, dest, now) => {
      const notes = [
        { freq: 987.77, overtone: 1975.53, offset: 0, vol: 0.11 }, // B5
        { freq: 1318.51, overtone: 2637.02, offset: 0.085, vol: 0.125 }, // E6
      ];

      notes.forEach(({ freq, overtone, offset, vol }) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const sparkle = ctx.createOscillator();
        const gain = ctx.createGain();
        const sparkleGain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        sparkle.type = 'triangle';
        sparkle.frequency.setValueAtTime(overtone, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);

        sparkleGain.gain.setValueAtTime(0.0005, t);
        sparkleGain.gain.linearRampToValueAtTime(vol * 0.28, t + 0.006);
        sparkleGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);

        osc.connect(gain);
        sparkle.connect(sparkleGain);
        gain.connect(dest);
        sparkleGain.connect(dest);

        osc.start(t);
        sparkle.start(t);
        osc.stop(t + 0.39);
        sparkle.stop(t + 0.21);
      });
    });
  }

  /**
   * Subtle descending low tone + tactile paper-spend thud for paying taxes, fines, or rent.
   */
  public playCashLoss(): void {
    this.withAudio((ctx, dest, now) => {
      const osc = ctx.createOscillator();
      const toneGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(245, now);
      osc.frequency.exponentialRampToValueAtTime(142, now + 0.19);

      toneGain.gain.setValueAtTime(0.001, now);
      toneGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
      toneGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.23);

      osc.connect(toneGain);
      toneGain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.25);

      const bufLen = Math.floor(ctx.sampleRate * 0.075);
      const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 1.8);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(480, now);
      filter.Q.value = 1.2;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.001, now);
      noiseGain.gain.linearRampToValueAtTime(0.075, now + 0.008);
      noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.072);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(dest);
      noise.start(now);
    });
  }

  /**
   * Crisp brass deed stamp + vintage register clink when purchasing a property.
   */
  public playPropertyPurchase(): void {
    this.withAudio((ctx, dest, now) => {
      const stampOsc = ctx.createOscillator();
      const stampGain = ctx.createGain();
      stampOsc.type = 'triangle';
      stampOsc.frequency.setValueAtTime(210, now);
      stampOsc.frequency.exponentialRampToValueAtTime(78, now + 0.055);
      stampGain.gain.setValueAtTime(0.001, now);
      stampGain.gain.linearRampToValueAtTime(0.16, now + 0.004);
      stampGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
      stampOsc.connect(stampGain);
      stampGain.connect(dest);
      stampOsc.start(now);
      stampOsc.stop(now + 0.075);

      const clinkStart = now + 0.042;
      const partials = [
        { freq: 1480, vol: 0.1, dur: 0.32 },
        { freq: 2960, vol: 0.06, dur: 0.22 },
        { freq: 4186, vol: 0.03, dur: 0.14 },
      ];
      partials.forEach(({ freq, vol, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, clinkStart);
        gain.gain.setValueAtTime(0.0008, clinkStart);
        gain.gain.linearRampToValueAtTime(vol, clinkStart + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0006, clinkStart + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(clinkStart);
        osc.stop(clinkStart + dur + 0.02);
      });
    });
  }

  public playCashChime(): void {
    this.playCashGain();
  }

  public playCardWhoosh(): void {
    this.withAudio((ctx, dest, now) => {
      const bufferSize = Math.floor(ctx.sampleRate * 0.22);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(600, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + 0.14);
      filter.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      noise.start(now);
    });
  }

  public playBuildThud(): void {
    this.withAudio((ctx, dest, now) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.18);
    });
  }

  public playJailClang(): void {
    this.withAudio((ctx, dest, now) => {
      const partials = [285, 437, 712, 1085];
      partials.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i % 2 === 0 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.38);

        const vol = 0.075 / (i + 1);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.42);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.44);
      });
    });
  }

  public playGavel(): void {
    this.withAudio((ctx, dest, now) => {
      [0, 0.14].forEach((offset) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(240, t);
        osc.frequency.exponentialRampToValueAtTime(70, t + 0.09);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.12);
      });
    });
  }

  public playVictoryFanfare(mode: 'classic' | 'tycoon_rush' = 'classic'): void {
    this.withAudio((ctx, dest, now) => {
      const isTycoon = mode === 'tycoon_rush';

      // 1. Ceremonial timpani impacts grounding the opening call and climax chord
      const timpaniHits = isTycoon
        ? [
            { at: 0, startFreq: 132, endFreq: 56, peak: 0.24, dur: 0.24 },
            { at: 0.22, startFreq: 148, endFreq: 64, peak: 0.2, dur: 0.2 },
            { at: 0.56, startFreq: 130, endFreq: 50, peak: 0.3, dur: 0.42 },
          ]
        : [
            { at: 0, startFreq: 120, endFreq: 52, peak: 0.24, dur: 0.28 },
            { at: 0.34, startFreq: 136, endFreq: 58, peak: 0.2, dur: 0.24 },
            { at: 0.68, startFreq: 122, endFreq: 48, peak: 0.3, dur: 0.48 },
          ];

      for (const hit of timpaniHits) {
        const t = now + hit.at;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hit.startFreq, t);
        osc.frequency.exponentialRampToValueAtTime(hit.endFreq, t + hit.dur * 0.72);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(hit.peak, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + hit.dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + hit.dur + 0.03);
      }

      // 2. Triumphant brass fanfare lead melody (filtered sawtooth + warm triangle core)
      const leadNotes = isTycoon
        ? [
            { freq: 523.25, at: 0.02, dur: 0.14, peak: 0.13 }, // C5
            { freq: 659.25, at: 0.14, dur: 0.14, peak: 0.14 }, // E5
            { freq: 783.99, at: 0.25, dur: 0.14, peak: 0.15 }, // G5
            { freq: 880.0, at: 0.36, dur: 0.14, peak: 0.14 }, // A5
            { freq: 1046.5, at: 0.46, dur: 0.12, peak: 0.15 }, // C6
            { freq: 1174.66, at: 0.54, dur: 0.09, peak: 0.14 }, // D6
            { freq: 1318.51, at: 0.61, dur: 0.72, peak: 0.16 }, // E6
          ]
        : [
            { freq: 523.25, at: 0.03, dur: 0.18, peak: 0.13 }, // C5
            { freq: 659.25, at: 0.19, dur: 0.18, peak: 0.14 }, // E5
            { freq: 783.99, at: 0.35, dur: 0.2, peak: 0.15 }, // G5
            { freq: 987.77, at: 0.53, dur: 0.15, peak: 0.14 }, // B5
            { freq: 1046.5, at: 0.68, dur: 0.85, peak: 0.16 }, // C6
          ];

      for (const note of leadNotes) {
        const t = now + note.at;
        const brass = ctx.createOscillator();
        const body = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        brass.type = 'sawtooth';
        brass.frequency.setValueAtTime(note.freq, t);
        body.type = 'triangle';
        body.frequency.setValueAtTime(note.freq * 0.5, t);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(isTycoon ? 2800 : 2200, t);
        filter.frequency.exponentialRampToValueAtTime(1150, t + note.dur);
        filter.Q.value = 1.4;

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(note.peak, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + note.dur);

        brass.connect(filter);
        body.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        brass.start(t);
        body.start(t);
        brass.stop(t + note.dur + 0.03);
        body.stop(t + note.dur + 0.03);
      }

      // 3. Grand sustained championship chord (warm brass + cathedral chime harmonics)
      const climaxAt = isTycoon ? 0.56 : 0.68;
      const chordFreqs = isTycoon
        ? [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5, 1174.66] // Cmaj9 bright
        : [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5]; // Regal C major

      chordFreqs.forEach((freq, i) => {
        const t = now + climaxAt + i * 0.022;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i < 2 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        const peak = i < 2 ? 0.095 : 0.085;
        const sustain = isTycoon ? 1.35 : 1.5;

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(peak, t + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + sustain);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + sustain + 0.04);
      });

      // 4. Celebratory golden chime sparkle cascade over the climax tail
      const sparkleNotes = isTycoon
        ? [1567.98, 1760.0, 2093.0, 2349.32, 2637.02, 3135.96]
        : [1318.51, 1567.98, 2093.0, 2637.02];

      sparkleNotes.forEach((freq, i) => {
        const t = now + climaxAt + 0.14 + i * (isTycoon ? 0.065 : 0.095);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(isTycoon ? 0.068 : 0.052, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0006, t + 0.42);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.45);
      });
    });
  }

  /**
   * Dramatic descending defeat stinger for both Classic and Tycoon Rush modes
   * when the human player loses or fails to win the match.
   */
  public playDefeatFanfare(mode: 'classic' | 'tycoon_rush' = 'classic'): void {
    this.withAudio((ctx, dest, now) => {
      const isTycoon = mode === 'tycoon_rush';

      // 1. Muffled heavy bass / timpani drop
      const bassHits = isTycoon
        ? [
            { at: 0, startFreq: 112, endFreq: 48, peak: 0.24, dur: 0.26 },
            { at: 0.62, startFreq: 92, endFreq: 38, peak: 0.28, dur: 0.55 },
          ]
        : [
            { at: 0, startFreq: 105, endFreq: 46, peak: 0.22, dur: 0.3 },
            { at: 0.72, startFreq: 86, endFreq: 36, peak: 0.28, dur: 0.62 },
          ];

      for (const hit of bassHits) {
        const t = now + hit.at;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hit.startFreq, t);
        osc.frequency.exponentialRampToValueAtTime(hit.endFreq, t + hit.dur * 0.78);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(hit.peak, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + hit.dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + hit.dur + 0.03);
      }

      // 2. Descending sad brass / trombone cadence (with characteristic droop on final note)
      const leadNotes = isTycoon
        ? [
            { freq: 466.16, endFreq: 466.16, at: 0.02, dur: 0.2, peak: 0.14 }, // Bb4
            { freq: 440.0, endFreq: 440.0, at: 0.22, dur: 0.2, peak: 0.14 }, // A4
            { freq: 415.3, endFreq: 415.3, at: 0.42, dur: 0.2, peak: 0.14 }, // Ab4
            { freq: 392.0, endFreq: 358.0, at: 0.62, dur: 0.92, peak: 0.16 }, // G4 -> droop
          ]
        : [
            { freq: 392.0, endFreq: 392.0, at: 0.03, dur: 0.22, peak: 0.14 }, // G4
            { freq: 369.99, endFreq: 369.99, at: 0.25, dur: 0.22, peak: 0.14 }, // F#4
            { freq: 349.23, endFreq: 349.23, at: 0.48, dur: 0.22, peak: 0.14 }, // F4
            { freq: 311.13, endFreq: 298.0, at: 0.72, dur: 1.05, peak: 0.16 }, // Eb4 -> droop
          ];

      for (const note of leadNotes) {
        const t = now + note.at;
        const brass = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        brass.type = 'sawtooth';
        brass.frequency.setValueAtTime(note.freq, t);
        sub.type = 'triangle';
        sub.frequency.setValueAtTime(note.freq * 0.5, t);
        if (note.endFreq !== note.freq) {
          brass.frequency.exponentialRampToValueAtTime(note.endFreq, t + note.dur);
          sub.frequency.exponentialRampToValueAtTime(note.endFreq * 0.5, t + note.dur);
        }

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(isTycoon ? 1650 : 1350, t);
        filter.frequency.exponentialRampToValueAtTime(520, t + note.dur);
        filter.Q.value = 1.6;

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(note.peak, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + note.dur);

        brass.connect(filter);
        sub.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        brass.start(t);
        sub.start(t);
        brass.stop(t + note.dur + 0.03);
        sub.stop(t + note.dur + 0.03);
      }

      // 3. Dark resolving minor chord tail
      const resolveAt = isTycoon ? 0.62 : 0.72;
      const minorChord = isTycoon
        ? [130.81, 196.0, 233.08, 311.13] // Cm7 low
        : [130.81, 196.0, 261.63, 311.13]; // C minor solemn

      minorChord.forEach((freq, i) => {
        const t = now + resolveAt + i * 0.025;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i < 2 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.075, t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 1.35);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 1.4);
      });

      // 4. Fading descending coin / chime scatter (subtle empty-vault echo)
      const dropNotes = isTycoon
        ? [987.77, 830.61, 698.46, 523.25]
        : [783.99, 622.25, 523.25];
      dropNotes.forEach((freq, i) => {
        const t = now + resolveAt + 0.16 + i * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.045, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0006, t + 0.34);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    });
  }

  /**
   * Mid-match bankruptcy elimination stinger (low brass drop + gavel impact).
   */
  public playBankruptStinger(): void {
    this.withAudio((ctx, dest, now) => {
      const steps = [311.13, 277.18, 246.94, 196.0];
      steps.forEach((freq, i) => {
        const t = now + i * 0.11;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1200, t);
        filter.frequency.exponentialRampToValueAtTime(420, t + 0.24);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.12, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + (i === steps.length - 1 ? 0.55 : 0.22));
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + (i === steps.length - 1 ? 0.58 : 0.25));
      });
    });
  }

  /**
   * Tycoon Rush: Regal cathedral brass + golden bell resonance for crowning a Landmark.
   */
  public playLandmarkCrown(): void {
    this.withAudio((ctx, dest, now) => {
      // Timpani monument impact
      const impact = ctx.createOscillator();
      const impactGain = ctx.createGain();
      impact.type = 'sine';
      impact.frequency.setValueAtTime(140, now);
      impact.frequency.exponentialRampToValueAtTime(55, now + 0.2);
      impactGain.gain.setValueAtTime(0.001, now);
      impactGain.gain.linearRampToValueAtTime(0.28, now + 0.008);
      impactGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.25);
      impact.connect(impactGain);
      impactGain.connect(dest);
      impact.start(now);
      impact.stop(now + 0.28);

      const notes = [
        { freq: 523.25, offset: 0.02, dur: 0.65, vol: 0.17 }, // C5
        { freq: 659.25, offset: 0.08, dur: 0.65, vol: 0.16 }, // E5
        { freq: 783.99, offset: 0.14, dur: 0.72, vol: 0.17 }, // G5
        { freq: 1046.5, offset: 0.2, dur: 0.85, vol: 0.2 }, // C6
        { freq: 1567.98, offset: 0.28, dur: 0.9, vol: 0.15 }, // G6
      ];
      notes.forEach(({ freq, offset, dur, vol }) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const harmonic = ctx.createOscillator();
        const gain = ctx.createGain();
        const harmGain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        harmonic.type = 'sine';
        harmonic.frequency.setValueAtTime(freq * 2, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);

        harmGain.gain.setValueAtTime(0.0006, t);
        harmGain.gain.linearRampToValueAtTime(vol * 0.42, t + 0.01);
        harmGain.gain.exponentialRampToValueAtTime(0.0005, t + dur * 0.7);

        osc.connect(gain);
        harmonic.connect(harmGain);
        gain.connect(dest);
        harmGain.connect(dest);

        osc.start(t);
        harmonic.start(t);
        osc.stop(t + dur + 0.04);
        harmonic.stop(t + dur * 0.75);
      });
    });
  }

  /**
   * Tycoon Rush: Heavy corporate buyout stamp + brass power fifth for Hostile Takeover.
   */
  public playTakeoverImpact(): void {
    this.withAudio((ctx, dest, now) => {
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(190, now);
      sub.frequency.exponentialRampToValueAtTime(52, now + 0.16);
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.32, now + 0.006);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      sub.connect(subGain);
      subGain.connect(dest);
      sub.start(now);
      sub.stop(now + 0.22);

      [
        { freq: 293.66, offset: 0.04 }, // D4
        { freq: 440.0, offset: 0.09 }, // A4
        { freq: 587.33, offset: 0.15 }, // D5
      ].forEach(({ freq, offset }) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2600, t);
        filter.frequency.exponentialRampToValueAtTime(950, t + 0.34);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    });
  }

  /**
   * Tycoon Rush: Ethereal ascending celesta arpeggio when an Angel Card waives rent.
   */
  public playAngelChime(): void {
    this.withAudio((ctx, dest, now) => {
      const notes = [1046.5, 1318.51, 1567.98, 1975.53, 2349.32, 2637.02]; // C6..E7
      notes.forEach((freq, i) => {
        const t = now + i * 0.055;
        const osc = ctx.createOscillator();
        const shimmer = ctx.createOscillator();
        const gain = ctx.createGain();
        const shimmerGain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        shimmer.type = 'triangle';
        shimmer.frequency.setValueAtTime(freq * 1.5, t);

        gain.gain.setValueAtTime(0.0008, t);
        gain.gain.linearRampToValueAtTime(0.16, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.56);

        shimmerGain.gain.setValueAtTime(0.0005, t);
        shimmerGain.gain.linearRampToValueAtTime(0.05, t + 0.01);
        shimmerGain.gain.exponentialRampToValueAtTime(0.0004, t + 0.3);

        osc.connect(gain);
        shimmer.connect(shimmerGain);
        gain.connect(dest);
        shimmerGain.connect(dest);

        osc.start(t);
        shimmer.start(t);
        osc.stop(t + 0.6);
        shimmer.stop(t + 0.32);
      });
    });
  }

  /**
   * Tycoon Rush: Rising jet-charter sweep + twin boarding bells for World Travel flight.
   */
  public playWorldTravelWhoosh(): void {
    this.withAudio((ctx, dest, now) => {
      const bufLen = Math.floor(ctx.sampleRate * 0.52);
      const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        const env = Math.sin((i / bufLen) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(240, now);
      filter.frequency.exponentialRampToValueAtTime(2600, now + 0.38);
      filter.Q.value = 1.6;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.001, now);
      noiseGain.gain.linearRampToValueAtTime(0.24, now + 0.11);
      noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.5);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(dest);
      noise.start(now);

      // Crisp two-tone boarding chime
      [
        { freq: 698.46, offset: 0.14 }, // F5
        { freq: 987.77, offset: 0.25 }, // B5
      ].forEach(({ freq, offset }) => {
        const t = now + offset;
        const bell = ctx.createOscillator();
        const bellGain = ctx.createGain();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(freq, t);
        bellGain.gain.setValueAtTime(0.001, t);
        bellGain.gain.linearRampToValueAtTime(0.16, t + 0.008);
        bellGain.gain.exponentialRampToValueAtTime(0.0006, t + 0.42);
        bell.connect(bellGain);
        bellGain.connect(dest);
        bell.start(t);
        bell.stop(t + 0.45);
      });
    });
  }

  /**
   * Tycoon Rush: Joyous celebratory carnival fanfare when hosting a Festival.
   */
  public playFestivalFanfare(): void {
    this.withAudio((ctx, dest, now) => {
      const sequence = [
        { freq: 698.46, offset: 0, dur: 0.18, vol: 0.16 }, // F5
        { freq: 880.0, offset: 0.075, dur: 0.18, vol: 0.16 }, // A5
        { freq: 1046.5, offset: 0.15, dur: 0.24, vol: 0.17 }, // C6
        { freq: 1174.66, offset: 0.24, dur: 0.22, vol: 0.17 }, // D6
        { freq: 1567.98, offset: 0.32, dur: 0.65, vol: 0.2 }, // G6
      ];
      sequence.forEach(({ freq, offset, dur, vol }) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0007, t + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + dur + 0.03);
      });
    });
  }

  /**
   * Tycoon Rush: Rapid multi-ping metallic silver-dollar spin for Double-or-Nothing coin flip.
   */
  public playCoinFlip(): void {
    this.withAudio((ctx, dest, now) => {
      const pings = [
        { freq: 2093.0, offset: 0, dur: 0.2, vol: 0.15 },
        { freq: 2637.02, offset: 0.045, dur: 0.18, vol: 0.13 },
        { freq: 3135.96, offset: 0.09, dur: 0.2, vol: 0.14 },
        { freq: 3729.31, offset: 0.135, dur: 0.24, vol: 0.12 },
      ];
      pings.forEach(({ freq, offset, dur, vol }) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0008, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    });
  }

  /**
   * Tycoon Rush: Outcome flourish after Double-or-Nothing coin flip lands.
   */
  public playCoinOutcome(won: boolean): void {
    this.withAudio((ctx, dest, now) => {
      if (won) {
        [987.77, 1318.51, 1567.98, 1975.53].forEach((freq, i) => {
          const t = now + 0.16 + i * 0.065;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.17, t + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0006, t + 0.4);
          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.42);
        });
      } else {
        [246.94, 185.0].forEach((freq, i) => {
          const t = now + 0.16 + i * 0.13;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.18);
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.2, t + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0007, t + 0.22);
          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.24);
        });
      }
    });
  }

  /**
   * Tycoon Rush: Precision mechanical brass lock-in chime for toggling Odd/Even dice boost.
   */
  public playParityToggle(parity: 'odd' | 'even' | null): void {
    this.withAudio((ctx, dest, now) => {
      const notes =
        parity === 'odd'
          ? [659.25, 987.77] // E5 -> B5 (bright crisp lock)
          : parity === 'even'
            ? [587.33, 880.0] // D5 -> A5 (warm crisp lock)
            : [523.25, 392.0]; // C5 -> G4 (disarm click)

      notes.forEach((freq, i) => {
        const t = now + i * 0.045;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0007, t + 0.14);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.16);
      });
    });
  }
}

export const soundEngine = new ProceduralSoundEngine();
