export class AudioManager {
  private context: AudioContext | null = null;

  unlock(): void {
    if (!this.context) {
      this.context = new AudioContext();
    }
    void this.context.resume();
  }

  private tone(frequency: number, duration: number, volume: number, type: OscillatorType = 'square'): void {
    if (!this.context) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, this.context.currentTime);
    gain.gain.setValueAtTime(volume, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start();
    oscillator.stop(this.context.currentTime + duration);
  }

  private noise(duration: number, volume: number, frequency: number): void {
    if (!this.context) return;
    const length = Math.floor(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.context.destination);
    source.start();
  }

  shoot(): void {
    this.noise(0.09, 0.32, 1800);
    this.tone(110, 0.08, 0.16, 'sawtooth');
  }

  enemyShoot(): void {
    this.noise(0.12, 0.16, 900);
    this.tone(75, 0.12, 0.08, 'sawtooth');
  }

  reload(): void {
    this.tone(420, 0.05, 0.08);
    window.setTimeout(() => this.tone(620, 0.06, 0.08), 180);
    window.setTimeout(() => this.tone(360, 0.07, 0.08), 420);
  }

  hit(headshot = false): void {
    this.tone(headshot ? 1250 : 880, 0.05, 0.1, 'sine');
  }

  empty(): void {
    this.tone(180, 0.04, 0.08);
  }

  damage(): void {
    this.tone(65, 0.18, 0.14, 'sawtooth');
  }

  wave(): void {
    this.tone(440, 0.12, 0.08, 'sine');
    window.setTimeout(() => this.tone(660, 0.16, 0.08, 'sine'), 140);
  }
}
