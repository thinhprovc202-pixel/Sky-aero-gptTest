import type { AeroTelemetry } from './types';

export class FlightAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private propOsc1: OscillatorNode | null = null;
  private propOsc2: OscillatorNode | null = null;
  private propGain: GainNode | null = null;
  private rotorLfo: OscillatorNode | null = null;
  private rotorLfoGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private stallOsc: OscillatorNode | null = null;
  private stallGain: GainNode | null = null;
  private enabled = false;
  private masterVolume = 0.72;
  private wasOnGround = true;

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (next && !this.ctx) {
      this.init();
    }
    this.syncMasterGain();
  }

  public setVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    this.syncMasterGain();
  }

  private syncMasterGain(): void {
    if (this.ctx && this.masterGain) {
      if (this.enabled && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const target = this.enabled ? 0.42 * this.masterVolume : 0.0;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private init(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.enabled ? 0.42 * this.masterVolume : 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Propeller / Rotor Engine Harmonic Pair + Rotor Blade-Slap LFO
    const propFilter = ctx.createBiquadFilter();
    propFilter.type = 'lowpass';
    propFilter.frequency.value = 340;
    const propGain = ctx.createGain();
    propGain.gain.value = 0.22;
    propFilter.connect(propGain);
    propGain.connect(master);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 54;
    osc1.connect(propFilter);
    osc1.start();

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 108;
    osc2.connect(propFilter);
    osc2.start();

    // Helicopter Main Rotor Blade-Slap LFO (~14-20 Hz rhythmic thump)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 16;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0; // 0 for fixed-wing, >0 for helicopter
    lfo.connect(lfoGain);
    lfoGain.connect(propGain.gain);
    lfo.start();

    this.propOsc1 = osc1;
    this.propOsc2 = osc2;
    this.propGain = propGain;
    this.rotorLfo = lfo;
    this.rotorLfoGain = lfoGain;

    // Aerodynamic Wind Rush Noise
    const bufSize = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.85;

    const windGain = ctx.createGain();
    windGain.gain.value = 0;

    noiseSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noiseSrc.start();

    this.windFilter = windFilter;
    this.windGain = windGain;

    // Stall Warning Horn
    const stallOsc = ctx.createOscillator();
    stallOsc.type = 'square';
    stallOsc.frequency.value = 780;
    const stallGain = ctx.createGain();
    stallGain.gain.value = 0;
    stallOsc.connect(stallGain);
    stallGain.connect(master);
    stallOsc.start();

    this.stallOsc = stallOsc;
    this.stallGain = stallGain;
  }

  public update(telemetry: AeroTelemetry, elapsedTime: number): void {
    if (!this.ctx || !this.enabled) {
      this.wasOnGround = telemetry.onGround;
      return;
    }

    const now = this.ctx.currentTime;

    if (this.propOsc1 && this.propOsc2 && this.propGain && this.rotorLfo && this.rotorLfoGain) {
      if (telemetry.vehicleKind === 'helicopter') {
        const rpmNorm = telemetry.rotorRpmPct / 100;
        const baseFreq = 32 + rpmNorm * 28 + telemetry.throttle * 16;
        this.propOsc1.frequency.setTargetAtTime(baseFreq, now, 0.08);
        this.propOsc2.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.08);
        this.propGain.gain.setTargetAtTime(0.14 + rpmNorm * 0.14, now, 0.08);
        this.rotorLfo.frequency.setTargetAtTime(11 + rpmNorm * 9.5, now, 0.08);
        this.rotorLfoGain.gain.setTargetAtTime(0.09 + telemetry.throttle * 0.06, now, 0.08);
      } else {
        const baseFreq = 46 + telemetry.throttle * 78 + Math.min(25, telemetry.airspeedMs * 0.25);
        this.propOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
        this.propOsc2.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.06);
        this.propGain.gain.setTargetAtTime(0.14 + telemetry.throttle * 0.22, now, 0.08);
        this.rotorLfoGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    if (this.windFilter && this.windGain) {
      const speedNorm = Math.min(1.4, telemetry.airspeedMs / 65);
      const windLevel = Math.min(
        0.45,
        speedNorm * speedNorm * 0.22 + telemetry.inVortexIntensity * 0.14
      );
      const centerFreq = 260 + speedNorm * 720 + telemetry.inVortexIntensity * 320;
      this.windFilter.frequency.setTargetAtTime(centerFreq, now, 0.08);
      this.windGain.gain.setTargetAtTime(windLevel, now, 0.08);
    }

    if (this.stallGain && this.stallOsc) {
      if (telemetry.stallWarning && !telemetry.crashed) {
        const pulse = (elapsedTime * 5) % 1 < 0.5 ? 0.12 : 0.02;
        this.stallGain.gain.setTargetAtTime(pulse, now, 0.02);
      } else {
        this.stallGain.gain.setTargetAtTime(0, now, 0.03);
      }
    }

    if (!this.wasOnGround && telemetry.onGround && !telemetry.crashed) {
      this.playTouchdownChirp();
    }
    this.wasOnGround = telemetry.onGround;
  }

  public playGateChime(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playMissionSuccessChime(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.18, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.35);
    });
  }

  private playTouchdownChirp(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(950, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.09);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
