type SoundName = 'drag' | 'connect';

/**
 * Minimal Web Audio scaffolding for mellow interaction feedback. Music stays a
 * toggleable placeholder for now, but the manager keeps the surface area small
 * so future audio work can slot in without touching gameplay code.
 */
export class AudioManager {
  private context: AudioContext | null = null;

  private enabled = true;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') {
      return null;
    }

    if (!this.context) {
      const AudioContextImpl = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextImpl) {
        return null;
      }
      this.context = new AudioContextImpl();
    }

    if (this.context.state === 'suspended') {
      void this.context.resume();
    }

    return this.context;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  play(sound: SoundName): void {
    if (!this.enabled) {
      return;
    }

    const context = this.ensureContext();
    if (!context) {
      return;
    }

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.connect(gain);
    gain.connect(context.destination);

    const now = context.currentTime;
    const frequency = sound === 'drag' ? 420 : 660;
    const duration = sound === 'drag' ? 0.08 : 0.12;

    oscillator.type = sound === 'drag' ? 'sine' : 'triangle';
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.82, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    oscillator.start(now);
    oscillator.stop(now + duration);
  }
}
