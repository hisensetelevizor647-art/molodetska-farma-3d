import type { VehicleKind } from './types';

/**
 * Procedural Web Audio synthesizer for Молодецька Ферма:
 * - Authentic distinct vehicle engine profiles:
 *   * Tractors (T-25A, MTZ-82, T-150K, K-700, John Deere, Fendt, Case): chugging diesel + LFO cylinder thump + turbo whine
 *   * Combines (John Deere S780, Claas, New Holland): heavy diesel + spinning thresher drum hum
 *   * Trucks (ZIL-130, KAMAZ, MAN TGX): rumbling V8/I6 diesel + pneumatic air-brake hiss on stop
 *   * Cars/SUVs (Lada Niva, UAZ-452): crisp 4-cylinder petrol purr
 *   * Forestry (Harvester / Forwarder): heavy hydraulic diesel + chainsaw/felling buzz
 *   * Freight Train (TEP70): deep locomotive diesel thrum + twin-tone rail horn
 * - Hydraulic clanks, grain pour shimmer, cash chimes, and distinct horns
 */
export class FarmAudioEngine {
  private ctx: AudioContext | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private roadNoise: AudioBufferSourceNode | null = null;
  private roadFilter: BiquadFilterNode | null = null;
  private roadGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private prevSpeedAbs = 0;
  private muted = false;
  private initialized = false;

  public ensureStarted() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Reusable 1s white-noise buffer for air-brakes, hydraulics & chainsaw effects
      const bufSize = this.ctx.sampleRate;
      const nb = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = nb.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = nb;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 260;
      this.filter.Q.value = 2.2;

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 42;

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 84;

      this.subOsc = this.ctx.createOscillator();
      this.subOsc.type = 'sine';
      this.subOsc.frequency.value = 28;

      // Diesel chug LFO modulating engine filter cutoff for unmistakable tractor/diesel thump!
      this.lfoOsc = this.ctx.createOscillator();
      this.lfoOsc.type = 'sine';
      this.lfoOsc.frequency.value = 9;
      this.lfoGain = this.ctx.createGain();
      this.lfoGain.gain.value = 45;
      this.lfoOsc.connect(this.lfoGain);
      this.lfoGain.connect(this.filter.frequency);

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.55;

      this.osc1.connect(this.filter);
      this.osc2.connect(this.filter);
      this.subOsc.connect(subGain);
      subGain.connect(this.filter);
      this.filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);

      this.osc1.start();
      this.osc2.start();
      this.subOsc.start();
      this.lfoOsc.start();

      // Subtle turbocharger whistle for heavy tractors/combines/trucks under throttle
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 620;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.ctx.destination);
      this.turboOsc.start();

      // Speed-proportional rolling tire / gravel road hum
      this.roadNoise = this.ctx.createBufferSource();
      this.roadNoise.buffer = nb;
      this.roadNoise.loop = true;
      this.roadFilter = this.ctx.createBiquadFilter();
      this.roadFilter.type = 'bandpass';
      this.roadFilter.frequency.value = 260;
      this.roadFilter.Q.value = 0.9;
      this.roadGain = this.ctx.createGain();
      this.roadGain.gain.value = 0;
      this.roadNoise.connect(this.roadFilter);
      this.roadFilter.connect(this.roadGain);
      this.roadGain.connect(this.ctx.destination);
      this.roadNoise.start();

      this.initialized = true;
    } catch {
      // AudioContext not available in headless environment
    }
  }

  private playNativeHaptic(ms: number) {
    try {
      (
        window as unknown as {
          MolodetskaNative?: { vibrate?: (durationMs: number) => void };
        }
      ).MolodetskaNative?.vibrate?.(ms);
    } catch {
      // Browser environment
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) {
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      if (this.turboGain) this.turboGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      if (this.roadGain) this.roadGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateEngine(
    active: boolean,
    vehicle: VehicleKind,
    speedMs: number,
    opts?: { headerActive?: boolean; isTrain?: boolean },
  ) {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.osc1 ||
      !this.osc2 ||
      !this.subOsc ||
      !this.lfoOsc ||
      !this.lfoGain ||
      !this.filter ||
      !this.engineGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      if (this.turboGain) this.turboGain.gain.setTargetAtTime(0, now, 0.08);
      if (this.roadGain) this.roadGain.gain.setTargetAtTime(0, now, 0.08);
      this.prevSpeedAbs = 0;
      return;
    }

    const absSpeed = Math.abs(speedMs);
    const isTractor =
      vehicle === 't25' ||
      vehicle === 'mtz82' ||
      vehicle === 't150k' ||
      vehicle === 'k700' ||
      vehicle === 'johnDeere' ||
      vehicle === 'fendt942' ||
      vehicle === 'case380';
    const isCombine =
      vehicle === 'combine' || vehicle === 'combine_claas' || vehicle === 'combine_nh';
    const isHeavyTruck = vehicle === 'kamaz' || vehicle === 'man' || vehicle === 'zil130';
    const isForestry = vehicle === 'forestry_harvester' || vehicle === 'forestry_forwarder';

    // Air-brake pneumatic "pssshh!" when a heavy truck brakes from > 3.5 m/s to near stop
    if (isHeavyTruck && this.prevSpeedAbs > 3.2 && absSpeed < 0.45) {
      this.playAirBrakeHiss();
    }
    this.prevSpeedAbs = absSpeed;

    let baseFreq = 54;
    let slope = 4.2;
    let cutoff = 320;
    let chugRate = 6;
    let chugDepth = 20;
    let harmonic = 1.98;

    if (opts?.isTrain) {
      baseFreq = 24;
      slope = 1.4;
      cutoff = 190;
      chugRate = 4.5 + absSpeed * 0.45;
      chugDepth = 65;
      harmonic = 1.5;
    } else if (isCombine) {
      baseFreq = opts?.headerActive ? 42 : 34;
      slope = 2.6;
      cutoff = opts?.headerActive ? 390 : 250;
      chugRate = opts?.headerActive ? 14 : 8;
      chugDepth = opts?.headerActive ? 75 : 42;
      harmonic = opts?.headerActive ? 2.5 : 2.0;
    } else if (isTractor) {
      baseFreq = vehicle === 'k700' || vehicle === 't150k' ? 28 : vehicle === 't25' ? 33 : 31;
      slope = vehicle === 't25' ? 4.4 : 3.4;
      cutoff = 250 + Math.min(240, absSpeed * 16);
      chugRate = (vehicle === 't25' ? 7.5 : 10) + absSpeed * 1.1;
      chugDepth = 80; // iconic rhythmic tractor diesel chug!
      harmonic = 1.5;
    } else if (isHeavyTruck) {
      baseFreq = vehicle === 'man' ? 30 : vehicle === 'kamaz' ? 32 : 38;
      slope = 2.7;
      cutoff = 240 + Math.min(260, absSpeed * 12);
      chugRate = 9 + absSpeed * 0.8;
      chugDepth = 55;
      harmonic = 1.96;
    } else if (isForestry) {
      baseFreq = 32;
      slope = 3.1;
      cutoff = 280 + Math.min(200, absSpeed * 14);
      chugRate = 10 + absSpeed * 0.9;
      chugDepth = 60;
      harmonic = 1.75;
    } else {
      // Niva / UAZ-452 petrol 4-cylinder
      baseFreq = vehicle === 'uaz452' ? 46 : 54;
      slope = 4.3;
      cutoff = 360 + Math.min(340, absSpeed * 18);
      chugRate = 14 + absSpeed * 1.4;
      chugDepth = 18;
      harmonic = 2.0;
    }

    const revFreq = baseFreq + Math.min(86, absSpeed * slope);
    this.osc1.frequency.setTargetAtTime(revFreq, now, 0.08);
    this.osc2.frequency.setTargetAtTime(revFreq * harmonic, now, 0.08);
    this.subOsc.frequency.setTargetAtTime(revFreq * 0.5, now, 0.08);
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.1);
    this.lfoOsc.frequency.setTargetAtTime(chugRate, now, 0.1);
    this.lfoGain.gain.setTargetAtTime(chugDepth, now, 0.1);

    const vol = Math.min(0.068, (opts?.headerActive ? 0.032 : 0.021) + absSpeed * 0.002);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
    if (this.turboOsc && this.turboGain) {
      const hasTurbo = isTractor || isCombine || isHeavyTruck || isForestry;
      const turboSpool = hasTurbo ? Math.min(1, absSpeed / 12) : 0;
      this.turboOsc.frequency.setTargetAtTime(540 + turboSpool * 720, now, 0.12);
      this.turboGain.gain.setTargetAtTime(turboSpool * 0.0085, now, 0.12);
    }
    if (this.roadFilter && this.roadGain) {
      const rollFactor = Math.min(1, absSpeed / 22);
      this.roadFilter.frequency.setTargetAtTime(190 + rollFactor * 520, now, 0.1);
      this.roadGain.gain.setTargetAtTime(absSpeed > 0.6 ? rollFactor * 0.022 : 0, now, 0.1);
    }
  }

  public playAirBrakeHiss() {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.045, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.36);
  }

  public playHorn(vehicle: VehicleKind) {
    this.playNativeHaptic(32);
    if (this.muted) return;
    this.ensureStarted();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.085, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    const oA = this.ctx.createOscillator();
    const oB = this.ctx.createOscillator();
    oA.type = 'sawtooth';
    oB.type = 'sawtooth';
    if (vehicle === 'man' || vehicle === 'kamaz') {
      oA.frequency.value = 156;
      oB.frequency.value = 196;
    } else if (vehicle === 'zil130') {
      oA.frequency.value = 210;
      oB.frequency.value = 264;
    } else if (vehicle === 'combine' || vehicle === 'combine_claas' || vehicle === 'combine_nh') {
      oA.frequency.value = 185;
      oB.frequency.value = 233;
    } else if (
      vehicle === 't25' ||
      vehicle === 'mtz82' ||
      vehicle === 't150k' ||
      vehicle === 'k700' ||
      vehicle === 'johnDeere' ||
      vehicle === 'fendt942' ||
      vehicle === 'case380'
    ) {
      oA.frequency.value = 275;
      oB.frequency.value = 348;
    } else {
      oA.frequency.value = 340;
      oB.frequency.value = 428;
    }
    oA.connect(gain);
    oB.connect(gain);
    gain.connect(this.ctx.destination);
    oA.start(now);
    oB.start(now);
    oA.stop(now + 0.44);
    oB.stop(now + 0.44);
  }

  public playHitchSound() {
    this.playNativeHaptic(22);
    if (this.muted) return;
    this.ensureStarted();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [180, 265].forEach((freq, idx) => {
      if (!this.ctx) return;
      const start = now + idx * 0.07;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.exponentialRampToValueAtTime(0.06, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      const o = this.ctx.createOscillator();
      o.type = idx === 0 ? 'square' : 'triangle';
      o.frequency.value = freq;
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(start);
      o.stop(start + 0.13);
    });
  }

  public playChime(isSuccess: boolean) {
    this.playNativeHaptic(isSuccess ? 38 : 18);
    if (this.muted) return;
    this.ensureStarted();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = isSuccess ? [523.25, 659.25, 783.99] : [440, 554.37];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const start = now + i * 0.085;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.exponentialRampToValueAtTime(0.065, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.24);

      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq;
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(start);
      o.stop(start + 0.26);
    });
  }

  public dispose() {
    try {
      this.osc1?.stop();
      this.osc2?.stop();
      this.subOsc?.stop();
      this.lfoOsc?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
