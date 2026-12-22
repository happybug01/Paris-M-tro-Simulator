import type { ViewMode } from '../types';

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

export class MetroSound {
  private context?: AudioContext;
  private master?: GainNode;
  private rollingGain?: GainNode;
  private rollingFilter?: BiquadFilterNode;
  private motorGain?: GainNode;
  private motor?: OscillatorNode;
  private enabled = false;
  private lastAnnouncement = '';

  async setEnabled(enabled: boolean): Promise<void> {
    this.enabled = enabled;
    if (enabled) this.ensureContext();
    if (!this.context || !this.master) return;
    if (enabled) await this.context.resume();
    this.master.gain.setTargetAtTime(enabled ? 0.72 : 0, this.context.currentTime, 0.04);
    if (!enabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  update(speed: number, mode: ViewMode): void {
    if (!this.enabled || !this.context || !this.rollingGain || !this.rollingFilter || !this.motorGain || !this.motor) return;
    const ratio = clamp(speed / 20, 0, 1);
    const interior = mode === 'passenger' || mode === 'driver';
    const audible = mode !== 'map';
    const now = this.context.currentTime;
    this.rollingGain.gain.setTargetAtTime(audible ? (interior ? 0.12 : 0.075) * (0.12 + ratio) : 0, now, 0.12);
    this.rollingFilter.frequency.setTargetAtTime((interior ? 520 : 900) + ratio * 1500, now, 0.15);
    this.motorGain.gain.setTargetAtTime(audible ? (interior ? 0.035 : 0.018) * (0.18 + ratio) : 0, now, 0.15);
    this.motor.frequency.setTargetAtTime(38 + ratio * 62, now, 0.12);
  }

  doors(open: boolean): void {
    if (!this.enabled || !this.context || !this.master) return;
    const now = this.context.currentTime;
    this.tone(open ? 659 : 523, now, 0.13, 0.07);
    this.tone(open ? 880 : 392, now + 0.16, 0.2, 0.055);
    this.noiseBurst(now + 0.03, 0.28, open ? 0.035 : 0.025);
  }

  announce(stopName: string, mode: ViewMode): void {
    if (!this.enabled || (mode !== 'passenger' && mode !== 'driver') || this.lastAnnouncement === stopName) return;
    this.lastAnnouncement = stopName;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(`Prochain arrêt : ${stopName}`);
      utterance.lang = 'fr-FR';
      utterance.rate = 1.04;
      utterance.pitch = 1;
      utterance.volume = 0.72;
      window.speechSynthesis.speak(utterance);
    } else if (this.context) {
      this.tone(740, this.context.currentTime, 0.18, 0.045);
    }
  }

  resetAnnouncement(): void {
    this.lastAnnouncement = '';
  }

  dispose(): void {
    this.enabled = false;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (this.context && this.context.state !== 'closed') void this.context.close();
    this.context = undefined;
  }

  private ensureContext(): void {
    if (this.context) return;
    const context = new AudioContext();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);

    const rollingGain = context.createGain();
    rollingGain.gain.value = 0;
    const rollingFilter = context.createBiquadFilter();
    rollingFilter.type = 'lowpass';
    rollingFilter.frequency.value = 700;
    rollingFilter.Q.value = 0.65;
    const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const channel = noise.getChannelData(0);
    let previous = 0;
    for (let index = 0; index < channel.length; index += 1) {
      const white = Math.random() * 2 - 1;
      previous = (previous + 0.025 * white) / 1.025;
      channel[index] = previous * 3.2;
    }
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.connect(rollingFilter);
    rollingFilter.connect(rollingGain);
    rollingGain.connect(master);
    source.start();

    const motorGain = context.createGain();
    motorGain.gain.value = 0;
    const motor = context.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.value = 42;
    const motorFilter = context.createBiquadFilter();
    motorFilter.type = 'lowpass';
    motorFilter.frequency.value = 180;
    motor.connect(motorFilter);
    motorFilter.connect(motorGain);
    motorGain.connect(master);
    motor.start();

    this.context = context;
    this.master = master;
    this.rollingGain = rollingGain;
    this.rollingFilter = rollingFilter;
    this.motorGain = motorGain;
    this.motor = motor;
  }

  private tone(frequency: number, start: number, duration: number, volume: number): void {
    if (!this.context || !this.master) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  private noiseBurst(start: number, duration: number, volume: number): void {
    if (!this.context || !this.master) return;
    const length = Math.ceil(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) channel[index] = (Math.random() * 2 - 1) * (1 - index / length);
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.7;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.buffer = buffer;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(start);
  }
}
