/** Quiet rotor bed generated in the browser. Nothing is fetched. */
export class MotorAudio {
  muted = false;
  private ctx: AudioContext | null = null;
  private tone: OscillatorNode | null = null;
  private toneGain: GainNode | null = null;
  private noiseGain: GainNode | null = null;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const tone = ctx.createOscillator();
    tone.type = 'sawtooth';
    tone.frequency.value = 74;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 220;
    const toneGain = ctx.createGain();
    toneGain.gain.value = 0;
    tone.connect(lowpass);
    lowpass.connect(toneGain);
    toneGain.connect(ctx.destination);
    tone.start();

    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 160;
    band.Q.value = 0.7;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start();

    this.ctx = ctx;
    this.tone = tone;
    this.toneGain = toneGain;
    this.noiseGain = noiseGain;
  }

  update(armed: boolean, thrustScale: number): void {
    if (!this.ctx || !this.tone || !this.toneGain || !this.noiseGain) return;
    const level = this.muted || !armed ? 0 : 0.01 + Math.min(1.4, Math.max(0, thrustScale)) * 0.018;
    const now = this.ctx.currentTime;
    this.toneGain.gain.setTargetAtTime(level, now, 0.08);
    this.noiseGain.gain.setTargetAtTime(level * 0.65, now, 0.08);
    this.tone.frequency.setTargetAtTime(68 + Math.max(0, thrustScale) * 36, now, 0.12);
  }

  blip(frequency = 860): void {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.value = 0.035;
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    const now = this.ctx.currentTime;
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.start(now);
    osc.stop(now + 0.15);
  }
}
