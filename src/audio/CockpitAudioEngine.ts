import type { AircraftState } from '../core/types/aircraft';

type AudioListener = (enabled: boolean) => void;

class CockpitAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private busOsc: OscillatorNode | null = null;
  private busGain: GainNode | null = null;
  private apuOsc: OscillatorNode | null = null;
  private apuGain: GainNode | null = null;
  private fanOsc: OscillatorNode | null = null;
  private fanGain: GainNode | null = null;
  private jetFilter: BiquadFilterNode | null = null;
  private jetGain: GainNode | null = null;
  private jetNoiseSrc: AudioBufferSourceNode | null = null;

  private enabled = false;
  private listeners = new Set<AudioListener>();
  private lastWarnLatched = false;
  private lastCautLatched = false;
  private lastChimeMs = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public subscribe(listener: AudioListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public toggleEnabled(): boolean {
    if (this.enabled) {
      this.setEnabled(false);
    } else {
      this.setEnabled(true);
    }
    return this.enabled;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      this.ensureGraph();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.24, this.ctx.currentTime, 0.05);
      }
      this.playSwitchClick();
    } else if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
    for (const listener of this.listeners) {
      listener(this.enabled);
    }
  }

  private ensureGraph(): void {
    if (this.ctx || typeof window === 'undefined') return;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    const ctx = new Ctor();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. 400 Hz Avionics AC Bus & Cooling Fan Hum
    const busOsc = ctx.createOscillator();
    const busGain = ctx.createGain();
    busOsc.type = 'sine';
    busOsc.frequency.value = 185;
    busGain.gain.value = 0;
    busOsc.connect(busGain);
    busGain.connect(master);
    busOsc.start();
    this.busOsc = busOsc;
    this.busGain = busGain;

    // 2. APU Turbine Whine (420..920 Hz tracking RPM)
    const apuOsc = ctx.createOscillator();
    const apuGain = ctx.createGain();
    apuOsc.type = 'triangle';
    apuOsc.frequency.value = 340;
    apuGain.gain.value = 0;
    apuOsc.connect(apuGain);
    apuGain.connect(master);
    apuOsc.start();
    this.apuOsc = apuOsc;
    this.apuGain = apuGain;

    // 3. CFM56 Fan Blade Passing Tone (110..340 Hz tracking N1%)
    const fanOsc = ctx.createOscillator();
    const fanGain = ctx.createGain();
    fanOsc.type = 'sawtooth';
    fanOsc.frequency.value = 110;
    const fanLowPass = ctx.createBiquadFilter();
    fanLowPass.type = 'lowpass';
    fanLowPass.frequency.value = 620;
    fanGain.gain.value = 0;
    fanOsc.connect(fanLowPass);
    fanLowPass.connect(fanGain);
    fanGain.connect(master);
    fanOsc.start();
    this.fanOsc = fanOsc;
    this.fanGain = fanGain;

    // 4. Filtered Broadband Jet Core / Airflow Noise
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, length, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.8;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    const jetFilter = ctx.createBiquadFilter();
    jetFilter.type = 'lowpass';
    jetFilter.frequency.value = 260;

    const jetGain = ctx.createGain();
    jetGain.gain.value = 0;

    noiseSrc.connect(jetFilter);
    jetFilter.connect(jetGain);
    jetGain.connect(master);
    noiseSrc.start();

    this.jetNoiseSrc = noiseSrc;
    this.jetFilter = jetFilter;
    this.jetGain = jetGain;
  }

  public playSwitchClick(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1150, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.028);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playMasterChime(level: 'WARNING' | 'CAUTION'): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (level === 'CAUTION') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now); // C5 single chime
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
      return;
    }

    // Master Warning dual-tone repeating chime
    for (const [offset, freq] of [
      [0, 740],
      [0.14, 520],
    ] as const) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.14, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    }
  }

  public syncFromState(state: AircraftState, nowMs = performance.now()): void {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const sys = state.systems;

    // 1. Avionics / AC_ESS / DC_BAT cooling hum
    const elecOn = sys.electrical.buses.AC_ESS.energized
      ? 0.055
      : sys.electrical.buses.DC_BAT.energized
        ? 0.022
        : 0;
    this.busGain?.gain.setTargetAtTime(elecOn, t, 0.12);
    this.busOsc?.frequency.setTargetAtTime(
      sys.electrical.buses.AC_ESS.energized ? 200 : 140,
      t,
      0.12,
    );

    // 2. APU spool whine
    const apuNorm = Math.max(0, Math.min(1, sys.apu.rpmPct / 100));
    this.apuOsc?.frequency.setTargetAtTime(280 + apuNorm * 580, t, 0.15);
    this.apuGain?.gain.setTargetAtTime(apuNorm > 0.02 ? 0.015 + apuNorm * 0.04 : 0, t, 0.15);

    // 3. Engines fan tone + broadband jet rumble
    const avgN1 =
      (sys.propulsion.engines[0].n1Pct + sys.propulsion.engines[1].n1Pct) * 0.5;
    const n1Norm = Math.max(0, Math.min(1, avgN1 / 100));
    this.fanOsc?.frequency.setTargetAtTime(95 + n1Norm * 225, t, 0.1);
    this.fanGain?.gain.setTargetAtTime(avgN1 > 3 ? 0.015 + n1Norm * 0.075 : 0, t, 0.1);

    const airNoise = Math.min(0.09, (state.kinematics.casKt / 420) * 0.07);
    this.jetFilter?.frequency.setTargetAtTime(220 + n1Norm * 720 + state.kinematics.casKt * 1.1, t, 0.12);
    this.jetGain?.gain.setTargetAtTime(
      (avgN1 > 3 ? 0.03 + n1Norm * 0.18 : 0) + airNoise,
      t,
      0.12,
    );

    // 4. Master Warning / Caution alert audio chime
    const warnLatched = sys.avionics.masterWarningLatched;
    const cautLatched = sys.avionics.masterCautionLatched;
    if (warnLatched && (!this.lastWarnLatched || nowMs - this.lastChimeMs > 1800)) {
      this.playMasterChime('WARNING');
      this.lastChimeMs = nowMs;
    } else if (cautLatched && !this.lastCautLatched) {
      this.playMasterChime('CAUTION');
      this.lastChimeMs = nowMs;
    }
    this.lastWarnLatched = warnLatched;
    this.lastCautLatched = cautLatched;
  }

  public dispose(): void {
    try {
      this.busOsc?.stop();
      this.apuOsc?.stop();
      this.fanOsc?.stop();
      this.jetNoiseSrc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.ctx = null;
  }
}

export const cockpitAudio = new CockpitAudioEngine();
