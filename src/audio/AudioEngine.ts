import type { WeaponAudioProfile } from '../data/WeaponCatalog';
import type { AudioHooks, ExplosionSize, WeaponAudioType, WeaponPickupCode } from './AudioHooks';

type MusicTrack = 'NONE' | 'STAGE1' | 'BOSS';

// Helper: convert MIDI note number to frequency (Hz)
function midiToFreq(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

// Authentic driving 145 BPM Stage 1 Jungle sequence (16th-note steps, 32-step bar loop)
const STAGE1_LEAD: readonly (number | null)[] = [
  76, null, 76, null, 79, null, 81, 83,
  null, 81, 79, null, 76, null, 74, null,
  72, null, 72, null, 76, null, 79, 81,
  null, 79, 76, null, 74, null, 71, null,
  76, null, 79, null, 83, null, 84, 83,
  null, 81, 79, null, 76, 79, 81, null,
  83, null, 81, 79, 76, null, 74, null,
  76, null, 76, 79, 76, null, null, null,
];

const STAGE1_HARMONY: readonly (number | null)[] = [
  64, null, null, 64, 67, null, 69, null,
  null, 67, 64, null, 64, null, 62, null,
  60, null, null, 60, 64, null, 67, null,
  null, 64, 62, null, 59, null, 59, null,
  64, null, 67, null, 71, null, 72, null,
  null, 69, 67, null, 64, null, 67, null,
  71, null, 69, null, 64, null, 62, null,
  64, null, 64, null, 64, null, null, null,
];

const STAGE1_BASS: readonly (number | null)[] = [
  40, 40, 52, 40, 40, 40, 52, 40,
  40, 40, 52, 40, 38, 38, 50, 38,
  36, 36, 48, 36, 36, 36, 48, 36,
  38, 38, 50, 38, 35, 35, 47, 35,
  40, 40, 52, 40, 43, 43, 55, 43,
  45, 45, 57, 45, 43, 43, 55, 43,
  47, 47, 59, 47, 45, 45, 43, 43,
  40, 40, 52, 40, 40, null, 40, null,
];

// High-tension minor-key Boss Fortress motif (~160 BPM)
const BOSS_LEAD: readonly (number | null)[] = [
  74, 74, null, 75, 74, null, 70, null,
  74, 74, null, 77, 75, null, 74, null,
  72, 72, null, 75, 74, null, 72, 70,
  69, null, 70, null, 73, null, null, null,
];

const BOSS_BASS: readonly (number | null)[] = [
  38, 38, 50, 38, 38, 38, 50, 38,
  39, 39, 51, 39, 38, 38, 50, 38,
  36, 36, 48, 36, 36, 36, 48, 36,
  33, 33, 45, 33, 37, 37, 49, 37,
];

/**
 * Pure Web Audio API 8-bit chiptune & SFX engine (2× Pulse, 1× Triangle Bass, 1× Filtered Noise).
 * Zero external audio files, drift-free lookahead BGM scheduler, and persistent mute support.
 */
export class AudioEngine implements AudioHooks {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted: boolean;
  private activeTrack: MusicTrack = 'NONE';
  private paused = false;

  // Drift-free lookahead scheduler state
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private readonly lookaheadMs = 25;
  private readonly scheduleAheadSec = 0.11;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.28;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.56;
      this.sfxGain.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Browsers may block until a trusted interaction finishes.
      });
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.015);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  startStageMusic(): void {
    this.switchTrack('STAGE1');
  }

  stopMusic(): void {
    this.activeTrack = 'NONE';
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  destroy(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private switchTrack(track: MusicTrack): void {
    if (this.activeTrack === track && this.schedulerId !== null) return;
    this.activeTrack = track;
    this.stepIndex = 0;

    if (this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }

    if (this.schedulerId === null) {
      this.schedulerId = window.setInterval(this.scheduleLoop, this.lookaheadMs);
    }
  }

  private readonly scheduleLoop = (): void => {
    if (!this.ctx || !this.musicGain || this.paused || this.activeTrack === 'NONE') {
      return;
    }
    if (this.ctx.state !== 'running') {
      return;
    }

    // Resync gracefully after tab suspend so we never burst queued notes
    if (this.nextNoteTime < this.ctx.currentTime - 0.15) {
      this.nextNoteTime = this.ctx.currentTime + 0.04;
    }

    const bpm = this.activeTrack === 'BOSS' ? 160 : 145;
    const stepDuration = 60 / bpm / 4; // 16th-note resolution

    while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAheadSec) {
      this.scheduleMusicStep(this.stepIndex, this.nextNoteTime, stepDuration);
      this.nextNoteTime += stepDuration;
      this.stepIndex += 1;
    }
  };

  private scheduleMusicStep(step: number, time: number, stepDur: number): void {
    if (!this.ctx || !this.musicGain) return;

    if (this.activeTrack === 'STAGE1') {
      const idx = step % STAGE1_LEAD.length;
      const lead = STAGE1_LEAD[idx];
      const harm = STAGE1_HARMONY[idx];
      const bass = STAGE1_BASS[idx];

      if (lead !== null && lead !== undefined) {
        this.playTone(this.musicGain, 'square', midiToFreq(lead), time, stepDur * 0.9, 0.2);
      }
      if (harm !== null && harm !== undefined) {
        this.playTone(this.musicGain, 'square', midiToFreq(harm), time, stepDur * 0.85, 0.1);
      }
      if (bass !== null && bass !== undefined) {
        this.playTone(this.musicGain, 'triangle', midiToFreq(bass), time, stepDur * 0.92, 0.34);
      }

      // Syncopated 8-bit drum groove (kick / snare / hi-hat)
      const beatStep = step % 8;
      if (beatStep === 0 || beatStep === 3) {
        this.playKick(this.musicGain, time, 0.28);
      } else if (beatStep === 4) {
        this.playNoiseBurst(this.musicGain, time, 0.08, 1800, 0.16, 'bandpass');
      } else if (step % 2 === 0) {
        this.playNoiseBurst(this.musicGain, time, 0.03, 6200, 0.06, 'highpass');
      }
      return;
    }

    if (this.activeTrack === 'BOSS') {
      const idx = step % BOSS_LEAD.length;
      const lead = BOSS_LEAD[idx];
      const bass = BOSS_BASS[idx];

      if (lead !== null && lead !== undefined) {
        this.playTone(this.musicGain, 'sawtooth', midiToFreq(lead), time, stepDur * 0.85, 0.18);
      }
      if (bass !== null && bass !== undefined) {
        this.playTone(this.musicGain, 'triangle', midiToFreq(bass), time, stepDur * 0.92, 0.38);
      }

      const b = step % 4;
      if (b === 0) {
        this.playKick(this.musicGain, time, 0.34);
      } else if (b === 2) {
        this.playNoiseBurst(this.musicGain, time, 0.09, 2200, 0.2, 'bandpass');
      } else {
        this.playNoiseBurst(this.musicGain, time, 0.03, 5400, 0.08, 'highpass');
      }
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Retro LFSR-like quantized white noise
    let lfsr = 0x7fff;
    for (let i = 0; i < length; i++) {
      const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1;
      lfsr = (lfsr >> 1) | (bit << 14);
      data[i] = lfsr & 1 ? 0.85 : -0.85;
    }
    return buffer;
  }

  private playTone(
    dest: AudioNode,
    type: OscillatorType,
    freqStart: number,
    startTime: number,
    duration: number,
    volume: number,
    freqEnd?: number,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private playKick(dest: AudioNode, time: number, volume: number): void {
    this.playTone(dest, 'triangle', 145, time, 0.09, volume, 42);
  }

  private playNoiseBurst(
    dest: AudioNode,
    time: number,
    duration: number,
    filterFreq: number,
    volume: number,
    filterType: BiquadFilterType = 'lowpass',
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + duration + 0.01);
  }

  // === AudioHooks Implementation ===

  onStartGame(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    // Punchy heroic arcade title start sting
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.playTone(this.sfxGain!, 'square', f, now + idx * 0.055, 0.14, 0.22);
    });
    this.paused = false;
    this.switchTrack('STAGE1');
  }

  onShoot(weapon: WeaponAudioType): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    switch (weapon) {
      case 'DEFAULT':
        this.playTone(this.sfxGain, 'square', 680, t, 0.055, 0.14, 180);
        this.playNoiseBurst(this.sfxGain, t, 0.03, 2800, 0.08, 'highpass');
        break;
      case 'M':
        this.playTone(this.sfxGain, 'square', 460, t, 0.042, 0.16, 120);
        this.playNoiseBurst(this.sfxGain, t, 0.035, 2100, 0.13, 'bandpass');
        break;
      case 'S':
        this.playTone(this.sfxGain, 'square', 920, t, 0.09, 0.18, 220);
        this.playTone(this.sfxGain, 'triangle', 580, t, 0.08, 0.14, 160);
        this.playNoiseBurst(this.sfxGain, t, 0.05, 3400, 0.1, 'highpass');
        break;
      case 'H':
        // Whistling shoulder-fired missile whoosh
        this.playNoiseBurst(this.sfxGain, t, 0.22, 1100, 0.2, 'bandpass');
        this.playTone(this.sfxGain, 'sawtooth', 420, t, 0.18, 0.12, 920);
        break;
      case 'Z':
        // Heavy Bazooka/RPG hollow thump + rocket ignition
        this.playTone(this.sfxGain, 'triangle', 190, t, 0.18, 0.28, 48);
        this.playNoiseBurst(this.sfxGain, t, 0.24, 640, 0.25, 'lowpass');
        break;
      case 'L':
        // Piercing Rail Laser zap
        this.playTone(this.sfxGain, 'sawtooth', 1680, t, 0.14, 0.19, 260);
        this.playTone(this.sfxGain, 'square', 1240, t + 0.01, 0.11, 0.12, 190);
        break;
      case 'F':
        // Roaring flamethrower burst
        this.playNoiseBurst(this.sfxGain, t, 0.13, 520, 0.16, 'bandpass');
        this.playTone(this.sfxGain, 'triangle', 180, t, 0.1, 0.09, 90);
        break;
    }
  }

  onGrenadeThrow(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Pin pull metallic tick + soft toss whoosh
    this.playTone(this.sfxGain, 'square', 1920, t, 0.025, 0.1, 1480);
    this.playNoiseBurst(this.sfxGain, t + 0.03, 0.09, 1400, 0.1, 'bandpass');
  }

  onGrenadeBounce(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'triangle', 980, t, 0.038, 0.14, 620);
  }

  onBunkerCrumble(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(this.sfxGain, t, 0.48, 340, 0.34, 'lowpass');
    this.playNoiseBurst(this.sfxGain, t + 0.08, 0.36, 780, 0.2, 'bandpass');
    this.playTone(this.sfxGain, 'triangle', 95, t, 0.4, 0.28, 30);
  }

  onHeliRotorTick(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(this.sfxGain, t, 0.06, 260, 0.12, 'lowpass');
  }

  onJetFlyby(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(this.sfxGain, t, 0.55, 920, 0.22, 'bandpass');
    this.playTone(this.sfxGain, 'sawtooth', 260, t, 0.48, 0.08, 88);
  }

  onAirstrikeWarning(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      this.playTone(this.sfxGain, 'sawtooth', 880, t + i * 0.22, 0.14, 0.18, 620);
    }
  }

  onShootProfile(p: WeaponAudioProfile): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, p.wave, p.fStart, t, p.dur, p.vol, p.fEnd);
    this.playNoiseBurst(this.sfxGain, t, p.noiseDur, p.noiseFreq, p.noiseVol, p.noiseType);
    if (p.subFreq) {
      this.playTone(this.sfxGain, 'triangle', p.subFreq, t, p.dur * 0.9, p.vol * 0.72, 34);
    }
    if (p.sciFi) {
      this.playTone(this.sfxGain, 'sine', p.fStart * 0.7, t + 0.015, p.dur * 0.85, p.vol * 0.55, p.fEnd * 1.4);
    }
  }

  onWeaponSwap(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'square', 740, t, 0.035, 0.11, 1080);
  }

  onC4Plant(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'square', 1120, t, 0.04, 0.12, 920);
    this.playTone(this.sfxGain, 'square', 1560, t + 0.05, 0.04, 0.1);
  }

  onC4Detonate(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'triangle', 120, t, 0.45, 0.36, 26);
    this.playNoiseBurst(this.sfxGain, t, 0.55, 320, 0.38, 'lowpass');
    this.playNoiseBurst(this.sfxGain, t + 0.04, 0.32, 960, 0.24, 'bandpass');
  }

  onKillstreakReady(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'square', 880, t, 0.07, 0.14);
    this.playTone(this.sfxGain, 'square', 1175, t + 0.08, 0.07, 0.14);
    this.playTone(this.sfxGain, 'square', 1568, t + 0.16, 0.14, 0.16);
  }

  onKillstreakLaunch(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Radio static chime + diving missile screech
    this.playNoiseBurst(this.sfxGain, t, 0.16, 2400, 0.18, 'bandpass');
    this.playTone(this.sfxGain, 'sawtooth', 1420, t + 0.08, 0.48, 0.16, 180);
  }

  onMinigunSpin(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'sawtooth', 110, t, 0.06, 0.08, 220);
  }

  onThunder(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(this.sfxGain, t, 0.9, 190, 0.22, 'lowpass');
    this.playTone(this.sfxGain, 'triangle', 68, t, 0.65, 0.14, 28);
  }

  onTankFire(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'triangle', 155, t, 0.28, 0.34, 34);
    this.playNoiseBurst(this.sfxGain, t, 0.34, 420, 0.32, 'lowpass');
  }

  onJetpackThrust(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(this.sfxGain, t, 0.075, 420, 0.09, 'bandpass');
  }

  onRailgunCharge(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'sine', 420, t, 0.08, 0.09, 1680);
  }

  onDroneBuzz(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'sawtooth', 260, t, 0.09, 0.06, 310);
  }

  onSiloOpen(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(this.sfxGain, t, 0.35, 360, 0.18, 'lowpass');
    this.playTone(this.sfxGain, 'sawtooth', 720, t, 0.14, 0.14, 540);
  }

  onNapalmCrackle(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(this.sfxGain, t, 0.2, 680, 0.14, 'bandpass');
  }

  onBunkerBusterThud(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'triangle', 120, t, 0.16, 0.26, 38);
    this.playNoiseBurst(this.sfxGain, t, 0.14, 280, 0.22, 'lowpass');
  }

  onBomberRumble(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(this.sfxGain, t, 1.0, 220, 0.28, 'lowpass');
    this.playTone(this.sfxGain, 'sawtooth', 74, t, 0.9, 0.16, 46);
  }

  onHitArmor(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'square', 1620, t, 0.038, 0.12, 1180);
  }

  onExplode(size: ExplosionSize): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (size === 'large') {
      this.playNoiseBurst(this.sfxGain, t, 0.42, 420, 0.36, 'lowpass');
      this.playNoiseBurst(this.sfxGain, t + 0.03, 0.26, 980, 0.22, 'bandpass');
      this.playTone(this.sfxGain, 'triangle', 120, t, 0.35, 0.28, 34);
    } else if (size === 'medium') {
      this.playNoiseBurst(this.sfxGain, t, 0.24, 620, 0.26, 'lowpass');
      this.playTone(this.sfxGain, 'triangle', 150, t, 0.18, 0.2, 42);
    } else {
      this.playNoiseBurst(this.sfxGain, t, 0.12, 920, 0.18, 'lowpass');
    }
  }

  onPickup(weapon: WeaponPickupCode): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const base = weapon === 'B' ? 587.33 : 493.88;
    const arp = [base, base * 1.25, base * 1.5, base * 2];
    arp.forEach((f, i) => {
      this.playTone(this.sfxGain!, 'square', f, t + i * 0.045, 0.09, 0.18);
    });
  }

  onOneUp(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, i) => {
      this.playTone(this.sfxGain!, 'square', f, t + i * 0.055, 0.13, 0.22);
    });
  }

  onSplash(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(this.sfxGain, t, 0.18, 1650, 0.2, 'bandpass');
    this.playTone(this.sfxGain, 'triangle', 320, t, 0.09, 0.1, 140);
  }

  onJump(fromWater: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'square', fromWater ? 240 : 280, t, 0.09, 0.11, fromWater ? 560 : 510);
  }

  onLand(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'triangle', 120, t, 0.045, 0.09, 60);
  }

  onDropThrough(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'square', 360, t, 0.07, 0.08, 140);
  }

  onWaterDuck(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'triangle', 220, t, 0.08, 0.1, 95);
  }

  onPlayerDeath(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'sawtooth', 620, t, 0.36, 0.24, 90);
    this.playNoiseBurst(this.sfxGain, t, 0.28, 720, 0.22, 'lowpass');
  }

  onRespawn(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'square', 330, t, 0.1, 0.1, 660);
  }

  onBossStart(): void {
    this.unlock();
    this.switchTrack('BOSS');
  }

  onBossClear(): void {
    this.stopMusic();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Triumphant short retro victory arpeggio + brassy pulse finish
    const fanfare: readonly [number, number, number][] = [
      [523.25, 0.0, 0.12],
      [659.25, 0.11, 0.12],
      [783.99, 0.22, 0.12],
      [1046.5, 0.34, 0.28],
      [783.99, 0.62, 0.14],
      [1046.5, 0.76, 0.5],
    ];
    for (const [freq, delay, dur] of fanfare) {
      this.playTone(this.sfxGain, 'square', freq, t + delay, dur, 0.22);
      this.playTone(this.sfxGain, 'triangle', freq / 2, t + delay, dur, 0.2);
    }
  }

  onGameOver(): void {
    this.stopMusic();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes: readonly [number, number][] = [
      [392, 0.0],
      [369.99, 0.14],
      [329.63, 0.28],
      [261.63, 0.44],
    ];
    for (const [freq, delay] of notes) {
      this.playTone(this.sfxGain, 'sawtooth', freq, t + delay, 0.2, 0.2);
    }
  }

  onPauseToggle(paused: boolean): void {
    this.paused = paused;
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'square', paused ? 520 : 680, t, 0.07, 0.15, paused ? 380 : 880);
    if (!paused && this.activeTrack !== 'NONE') {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }
  }
}
