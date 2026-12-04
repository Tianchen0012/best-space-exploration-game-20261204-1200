// Synthesised sound: no audio files, everything is an oscillator the browser
// builds. Created lazily on the first user gesture; silent until then.
export function createAudio() {
  let context = null;
  let master = null;
  let thrustOsc = null;
  let thrustGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.3;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** Call from a key or click handler so the browser allows sound. */
  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.3;
      return muted;
    },
    /** A low engine hum while thrusting; call every frame with true/false. */
    thrust(on) {
      if (!ensure() || muted) {
        if (thrustGain) thrustGain.gain.value = 0;
        return;
      }
      if (!thrustOsc) {
        thrustOsc = context.createOscillator();
        thrustOsc.type = 'sawtooth';
        thrustOsc.frequency.value = 55;
        thrustGain = context.createGain();
        thrustGain.gain.value = 0;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 220;
        thrustOsc.connect(filter);
        filter.connect(thrustGain);
        thrustGain.connect(master);
        thrustOsc.start();
      }
      thrustGain.gain.setTargetAtTime(on ? 0.12 : 0, context.currentTime, 0.08);
    },
    scanTick() {
      tone(880, 0.09, 'sine', 0.12);
    },
    discovered() {
      tone(523, 0.16, 'sine', 0.2);
      tone(659, 0.16, 'sine', 0.2, 0.1);
      tone(784, 0.3, 'sine', 0.22, 0.2);
    },
    hit() {
      tone(90, 0.25, 'square', 0.25, 0, 45);
    },
    docked() {
      tone(392, 0.14, 'triangle', 0.2);
      tone(587, 0.22, 'triangle', 0.2, 0.12);
    },
    complete() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'sine', 0.2, i * 0.13));
    },
  };
}

// A soft two-note cue when a scan finishes charging — the surveyor's answer.
export function scanReadyCue(audio) {
  audio.discovered();
}
