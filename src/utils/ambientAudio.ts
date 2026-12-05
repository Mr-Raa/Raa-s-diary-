export type AmbientSoundId = 'off' | 'rain' | 'ocean' | 'focus' | 'breeze';

export interface AmbientSoundPreset {
  id: AmbientSoundId;
  label: string;
  subtitle: string;
}

export const AMBIENT_SOUND_PRESETS: AmbientSoundPreset[] = [
  { id: 'rain', label: 'Soft Rain', subtitle: 'Calming pink rainfall for writing' },
  { id: 'ocean', label: 'Deep Tide', subtitle: 'Slow wave swell for calm focus' },
  { id: 'focus', label: '432Hz Horizon', subtitle: 'Subtle warm harmonic drone' },
  { id: 'breeze', label: 'Night Breeze', subtitle: 'Airy dusk white-filtered wind' },
];

export function clampAudioVolume(val: number): number {
  if (!Number.isFinite(val)) return 0.35;
  return Math.min(1, Math.max(0, Number(val.toFixed(2))));
}

/**
 * Pure Web Audio API procedural soundscape generator (zero external MP3s, 100% offline).
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private currentId: AmbientSoundId = 'off';
  private volume = 0.38;

  getState(): { id: AmbientSoundId; volume: number } {
    return { id: this.currentId, volume: this.volume };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) {
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private clearNodes(): void {
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped audio nodes
      }
    }
    this.activeNodes = [];
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.12) * 0.32));
    }
    return buffer;
  }

  setVolume(nextVol: number): void {
    this.volume = clampAudioVolume(nextVol);
    if (this.ctx && this.masterGain && this.currentId !== 'off') {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.45, this.ctx.currentTime, 0.12);
    }
  }

  play(id: AmbientSoundId): AmbientSoundId {
    if (id === 'off' || id === this.currentId) {
      this.stop();
      return 'off';
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      this.currentId = 'off';
      return 'off';
    }

    this.clearNodes();
    this.currentId = id;

    if (id === 'focus') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const subGain = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.value = 216; // Warm 432Hz octave undercurrent
      osc2.type = 'triangle';
      osc2.frequency.value = 324;
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      subGain.gain.value = 0.14;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(subGain);
      subGain.connect(this.masterGain);
      osc1.start();
      osc2.start();
      this.activeNodes.push(osc1, osc2, filter, subGain);
    } else {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 4);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      const modGain = ctx.createGain();
      modGain.gain.value = id === 'rain' ? 0.55 : id === 'ocean' ? 0.7 : 0.45;

      if (id === 'rain') {
        filter.type = 'bandpass';
        filter.frequency.value = 1150;
        filter.Q.value = 0.55;
      } else if (id === 'ocean') {
        filter.type = 'lowpass';
        filter.frequency.value = 380;
        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        lfo.frequency.value = 0.14; // Slow 7-second wave cycle
        lfoDepth.gain.value = 220;
        lfo.connect(lfoDepth);
        lfoDepth.connect(filter.frequency);
        lfo.start();
        this.activeNodes.push(lfo, lfoDepth);
      } else {
        filter.type = 'bandpass';
        filter.frequency.value = 620;
        filter.Q.value = 0.85;
      }

      src.connect(filter);
      filter.connect(modGain);
      modGain.connect(this.masterGain);
      src.start();
      this.activeNodes.push(src, filter, modGain);
    }

    this.masterGain.gain.setTargetAtTime(this.volume * 0.45, ctx.currentTime, 0.25);
    return id;
  }

  stop(): void {
    this.currentId = 'off';
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    }
    window.setTimeout(() => {
      if (this.currentId === 'off') {
        this.clearNodes();
      }
    }, 180);
  }
}

export const ambientAudioController = new AmbientAudioEngine();
