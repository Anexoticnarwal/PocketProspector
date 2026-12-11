export class AudioEngine {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  ensure() {
    if (!this.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (Context) this.context = new Context();
    }
    if (this.context?.state === "suspended") this.context.resume();
    return this.context;
  }

  tone(frequency, duration = 0.12, type = "sine", volume = 0.08, endFrequency = null) {
    if (this.muted) return;
    const context = this.ensure();
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  play(name) {
    const sounds = {
      drill: () => this.tone(100, 0.15, "sawtooth", 0.025, 55),
      thrust: () => this.tone(90, 0.12, "triangle", 0.03, 130),
      sonar: () => this.tone(520, 0.3, "sine", 0.07, 980),
      plasma: () => this.tone(280, 0.22, "sawtooth", 0.05, 620),
      pickup: () => { this.tone(620, 0.12, "sine", 0.08); setTimeout(() => this.tone(880, 0.18), 70); },
      cash: () => { this.tone(720, 0.1, "square", 0.04); setTimeout(() => this.tone(1050, 0.18), 90); },
      explosion: () => this.tone(95, 0.65, "sawtooth", 0.13, 24),
    };
    sounds[name]?.();
  }
}
