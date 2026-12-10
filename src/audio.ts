export class Synth {
  context?: AudioContext;
  muted = false;
  unlock() {
    if (!this.context) this.context = new AudioContext();
    void this.context.resume();
  }
  play(type: string, combo = 1) {
    if (this.muted || !this.context) return;
    const ctx = this.context,
      now = ctx.currentTime,
      osc = ctx.createOscillator(),
      gain = ctx.createGain();
    const death = type === "die",
      boost = type === "boost";
    osc.type = death ? "sawtooth" : boost ? "triangle" : "sine";
    const freq = death
      ? 180
      : boost
        ? 90
        : type === "power" || type === "shield"
          ? 880
          : 330 * Math.pow(1.26, combo);
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(
      death ? 25 : boost ? 150 : freq * 2,
      now + 0.17,
    );
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(death ? 0.09 : 0.045, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (death ? 0.55 : 0.22));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.6);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }
}
