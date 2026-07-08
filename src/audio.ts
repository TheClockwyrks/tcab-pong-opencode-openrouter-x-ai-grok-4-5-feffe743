export class AudioEngine {
  private ctx: AudioContext | null = null;
  muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensure();
  }

  toggleMute(): void {
    this.muted = !this.muted;
  }

  private blip(freq: number, dur: number, type: OscillatorType, gain = 0.08): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  paddle(): void {
    this.blip(420, 0.06, "square", 0.07);
  }

  wall(): void {
    this.blip(220, 0.05, "triangle", 0.05);
  }

  score(): void {
    this.blip(180, 0.12, "sine", 0.09);
    setTimeout(() => this.blip(280, 0.14, "sine", 0.07), 60);
  }

  menu(): void {
    this.blip(520, 0.04, "square", 0.04);
  }

  confirm(): void {
    this.blip(660, 0.07, "square", 0.05);
  }
}
