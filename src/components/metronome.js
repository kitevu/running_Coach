/**
 * Web Audio API Metronome (168-175 bpm range) with visual beat callback.
 */
export class Metronome {
  constructor() {
    this.audioCtx = null;
    this.timerId = null;
    this.bpm = 170;
    this.isPlaying = false;
    this.onBeat = null;
  }

  setBpm(bpm) {
    this.bpm = Math.min(185, Math.max(150, Number(bpm) || 170));
    if (this.isPlaying) {
      this.stop();
      this.start(this.onBeat);
    }
  }

  _tick() {
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1000, this.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.25, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.04);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.045);
    }
    if (typeof this.onBeat === 'function') this.onBeat();
  }

  start(onBeat) {
    this.onBeat = onBeat;
    if (this.isPlaying) return;
    this.isPlaying = true;
    const intervalMs = (60 / this.bpm) * 1000;
    this._tick();
    this.timerId = setInterval(() => this._tick(), intervalMs);
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}

export const metronome = new Metronome();
