import { loadExperiencePrefs } from './experience.ts';

export type SoundEffectName =
  | 'coinDrop'
  | 'coinsJingle'
  | 'reverseCoin'
  | 'cashRegister'
  | 'subscriptionBell'
  | 'successChime'
  | 'warningBeep'
  | 'cartoonFall'
  | 'errorReject'
  | 'achievement'
  | 'celebration'
  | 'bellRing'
  | 'softPop'
  | 'click'
  | 'printer'
  | 'squeak'
  | 'sleep'
  | 'wakeup'
  | 'paperAirplane'
  | 'cashCount'
  | 'scratch'
  | 'atmBeep'
  | 'bubblePop';

class SoundManager {
  private ctx: AudioContext | null = null;
  private lastPlayed = new Map<SoundEffectName, number>();
  private unlocked = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) {
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlockOnUserGesture(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    const handler = () => {
      this.ensureContext();
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
    };
    window.addEventListener('pointerdown', handler, { passive: true, once: true });
    window.addEventListener('keydown', handler, { passive: true, once: true });
  }

  public play(name: SoundEffectName, options?: { force?: boolean; volumeOverride?: number }): void {
    const prefs = loadExperiencePrefs();
    if (!options?.force) {
      if (prefs.mode === 'silent' || !prefs.soundEnabled) return;
      if (prefs.mode === 'professional' && name !== 'softPop' && name !== 'click') return;
    }

    const nowMs = Date.now();
    const prev = this.lastPlayed.get(name) ?? 0;
    const minCooldown = name === 'click' ? 80 : 220;
    if (nowMs - prev < minCooldown && !options?.force) return;
    this.lastPlayed.set(name, nowMs);

    const ctx = this.ensureContext();
    if (!ctx) return;

    const vol = Math.max(0.02, Math.min(1, options?.volumeOverride ?? prefs.volume ?? 0.25));
    const t = ctx.currentTime;

    const playTone = (
      freqStart: number,
      freqEnd: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = 'sine',
      gainScale = 1,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t + startOffset);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + startOffset + duration);
      }
      gain.gain.setValueAtTime(0.0001, t + startOffset);
      gain.gain.linearRampToValueAtTime(vol * gainScale, t + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + startOffset);
      osc.stop(t + startOffset + duration + 0.02);
    };

    switch (name) {
      case 'coinDrop': {
        // Metallic dual-harmonic rupee coin drop
        playTone(1320, 1320, 0, 0.22, 'sine', 0.65);
        playTone(2640, 2600, 0, 0.14, 'triangle', 0.35);
        playTone(1760, 1740, 0.065, 0.28, 'sine', 0.55);
        playTone(3520, 3480, 0.065, 0.16, 'triangle', 0.22);
        break;
      }
      case 'coinsJingle': {
        [1480, 1975, 2217, 2637].forEach((f, idx) => {
          playTone(f, f * 0.99, idx * 0.055, 0.22, 'sine', 0.42);
          playTone(f * 2, f * 1.98, idx * 0.055, 0.12, 'triangle', 0.18);
        });
        break;
      }
      case 'reverseCoin': {
        // Rising coin return ping for deleted expense
        playTone(880, 1320, 0, 0.14, 'sine', 0.45);
        playTone(1320, 1975, 0.08, 0.24, 'triangle', 0.35);
        break;
      }
      case 'cashRegister': {
        // Classic bright ka-ching bell chime
        playTone(1046, 1046, 0, 0.08, 'triangle', 0.35);
        playTone(2093, 2093, 0.07, 0.38, 'sine', 0.55);
        playTone(3136, 3136, 0.07, 0.28, 'triangle', 0.28);
        playTone(2637, 2637, 0.12, 0.34, 'sine', 0.38);
        break;
      }
      case 'subscriptionBell': {
        playTone(1174, 1174, 0, 0.22, 'sine', 0.45);
        playTone(1568, 1568, 0.09, 0.32, 'sine', 0.48);
        playTone(3136, 3136, 0.09, 0.18, 'triangle', 0.16);
        break;
      }
      case 'successChime': {
        playTone(523.25, 523.25, 0, 0.18, 'sine', 0.45);
        playTone(659.25, 659.25, 0.075, 0.2, 'sine', 0.45);
        playTone(783.99, 783.99, 0.15, 0.32, 'triangle', 0.42);
        break;
      }
      case 'warningBeep': {
        playTone(580, 540, 0, 0.11, 'triangle', 0.42);
        playTone(520, 460, 0.14, 0.16, 'triangle', 0.44);
        break;
      }
      case 'cartoonFall': {
        playTone(680, 175, 0, 0.38, 'triangle', 0.45);
        playTone(340, 110, 0.08, 0.32, 'sine', 0.3);
        break;
      }
      case 'errorReject': {
        playTone(280, 210, 0, 0.13, 'sawtooth', 0.2);
        playTone(210, 145, 0.12, 0.2, 'triangle', 0.32);
        break;
      }
      case 'achievement': {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          playTone(f, f, idx * 0.08, 0.32, 'triangle', 0.38);
          playTone(f * 2, f * 2, idx * 0.08, 0.18, 'sine', 0.14);
        });
        break;
      }
      case 'celebration': {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
          playTone(f, f, idx * 0.07, 0.35, 'sine', 0.36);
        });
        break;
      }
      case 'bellRing': {
        playTone(1396, 1396, 0, 0.28, 'sine', 0.42);
        playTone(2792, 2792, 0, 0.16, 'triangle', 0.15);
        playTone(1396, 1396, 0.18, 0.26, 'sine', 0.32);
        break;
      }
      case 'softPop': {
        playTone(460, 690, 0, 0.075, 'sine', 0.3);
        break;
      }
      case 'click': {
        playTone(720, 480, 0, 0.035, 'sine', 0.18);
        break;
      }
      case 'printer': {
        // Mini thermal receipt printer ticks
        [0, 0.045, 0.09, 0.135, 0.18].forEach((offset, i) => {
          playTone(900 + i * 40, 620, offset, 0.032, 'square', 0.09);
        });
        break;
      }
      case 'squeak': {
        // Cute mascot toy squeak
        playTone(620, 1280, 0, 0.075, 'sine', 0.28);
        playTone(1280, 920, 0.065, 0.08, 'sine', 0.22);
        break;
      }
      case 'sleep': {
        // Soft descending lullaby tone for pausing subscription
        playTone(587.33, 440, 0, 0.18, 'sine', 0.25);
        playTone(440, 329.63, 0.16, 0.26, 'sine', 0.22);
        break;
      }
      case 'wakeup': {
        // Cheerful rising chime for resuming subscription
        playTone(392, 523.25, 0, 0.14, 'sine', 0.28);
        playTone(523.25, 783.99, 0.12, 0.22, 'triangle', 0.3);
        break;
      }
      case 'paperAirplane': {
        // Paper fold rustle + airy whoosh using filtered noise burst
        const bufferSize = Math.floor(ctx.sampleRate * 0.55);
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
        }
        const fold = ctx.createBufferSource();
        fold.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400, t);
        filter.frequency.exponentialRampToValueAtTime(420, t + 0.45);
        filter.Q.value = 1.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol * 0.55, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
        fold.connect(filter);
        filter.connect(g);
        g.connect(ctx.destination);
        fold.start(t);
        fold.stop(t + 0.5);
        // Subtle whistling takeoff tone
        playTone(520, 980, 0.1, 0.35, 'sine', 0.12);
        break;
      }
      case 'cashCount': {
        // Rapid rhythmic bank note counter flapping sound
        for (let i = 0; i < 12; i++) {
          const offset = i * 0.055;
          playTone(1150 + (i % 3) * 140, 380, offset, 0.028, 'triangle', 0.22);
        }
        break;
      }
      case 'scratch': {
        // Short soft metallic foil scratch burst
        const len = Math.floor(ctx.sampleRate * 0.06);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          ch[i] = (Math.random() * 2 - 1) * 0.7;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 2600;
        const gn = ctx.createGain();
        gn.gain.setValueAtTime(vol * 0.24, t);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
        src.connect(hp);
        hp.connect(gn);
        gn.connect(ctx.destination);
        src.start(t);
        src.stop(t + 0.06);
        break;
      }
      case 'atmBeep': {
        playTone(1800, 1800, 0, 0.075, 'sine', 0.24);
        playTone(2200, 2200, 0.095, 0.09, 'sine', 0.26);
        break;
      }
      case 'bubblePop': {
        playTone(320, 920, 0, 0.065, 'sine', 0.28);
        playTone(920, 1240, 0.04, 0.03, 'sine', 0.14);
        break;
      }
    }
  }
}

export const soundManager = new SoundManager();
