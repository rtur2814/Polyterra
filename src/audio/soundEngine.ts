class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(m: boolean): void {
    this.muted = m;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    freqEnd?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, freqEnd),
        now + duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTap(): void {
    this.tone(520, 0.06, 'triangle', 0.08, 0, 340);
  }

  playMove(): void {
    this.tone(240, 0.11, 'sine', 0.1, 0, 390);
    this.tone(360, 0.08, 'triangle', 0.06, 0.06, 260);
  }

  playHarvest(): void {
    this.tone(587.33, 0.12, 'triangle', 0.11, 0);
    this.tone(783.99, 0.14, 'triangle', 0.11, 0.06);
    this.tone(1046.5, 0.18, 'sine', 0.12, 0.12);
  }

  playBuild(): void {
    this.tone(180, 0.12, 'square', 0.07, 0, 110);
    this.tone(320, 0.1, 'triangle', 0.09, 0.06, 440);
  }

  playAttack(): void {
    this.tone(220, 0.14, 'sawtooth', 0.11, 0, 75);
    this.tone(140, 0.18, 'square', 0.09, 0.03, 55);
  }

  playCapture(): void {
    this.tone(392.0, 0.14, 'triangle', 0.12, 0);
    this.tone(493.88, 0.14, 'triangle', 0.12, 0.09);
    this.tone(587.33, 0.16, 'triangle', 0.13, 0.18);
    this.tone(783.99, 0.28, 'sine', 0.14, 0.27);
  }

  playLevelUp(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, 0.22, 'triangle', 0.12, i * 0.07);
    });
  }

  playGiant(): void {
    this.tone(110, 0.35, 'sawtooth', 0.14, 0, 92);
    this.tone(164.8, 0.35, 'triangle', 0.13, 0.08);
    this.tone(220, 0.45, 'triangle', 0.15, 0.18);
  }

  playTechUnlock(): void {
    this.tone(440, 0.15, 'sine', 0.1, 0);
    this.tone(554.37, 0.15, 'sine', 0.1, 0.07);
    this.tone(659.25, 0.22, 'triangle', 0.12, 0.14);
    this.tone(880, 0.28, 'sine', 0.12, 0.21);
  }

  playEndTurn(): void {
    this.tone(330, 0.1, 'triangle', 0.09, 0, 440);
    this.tone(440, 0.14, 'sine', 0.08, 0.07, 520);
  }

  playVictory(): void {
    const chord = [392, 493.88, 587.33, 783.99, 987.77];
    chord.forEach((n, i) => {
      this.tone(n, 0.36, 'triangle', 0.13, i * 0.09);
    });
  }
}

export const soundEngine = new SoundEngine();
