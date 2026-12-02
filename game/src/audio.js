// audio.js — all of NEONVOID's sound is synthesised with the Web Audio API:
// no audio files, no network, just oscillators and filtered noise.
// The context is created lazily and resumed on the first user gesture
// (unlock()), which is the pattern browsers require for sound.

export function createAudio() {
  let context = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  let lastShootAt = 0;

  function unlock() {
    try {
      if (!context) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return;
        context = new AudioCtor();
        master = context.createGain();
        master.gain.value = muted ? 0 : 0.32;
        master.connect(context.destination);
        // One shared buffer of white noise, reused by every explosion.
        noiseBuffer = context.createBuffer(1, context.sampleRate * 0.5, context.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (context.state === 'suspended') void context.resume();
    } catch {
      context = null; // Sound is decoration; never let it break the game.
    }
  }

  function tone({ type = 'square', from = 440, to = from, duration = 0.12, volume = 0.2, delay = 0 }) {
    if (!context || !master) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function noise({ duration = 0.3, volume = 0.3, from = 2400, to = 120 }) {
    if (!context || !master || !noiseBuffer) return;
    const start = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), start + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMuted() {
      muted = !muted;
      if (master && context) master.gain.setTargetAtTime(muted ? 0 : 0.32, context.currentTime, 0.01);
      return muted;
    },
    shoot() {
      // Throttle: at full rapid fire this can be called 12x a second.
      const now = performance.now();
      if (now - lastShootAt < 45) return;
      lastShootAt = now;
      tone({ type: 'square', from: 880, to: 220, duration: 0.09, volume: 0.07 });
    },
    enemyHit() {
      tone({ type: 'triangle', from: 300, to: 180, duration: 0.05, volume: 0.08 });
    },
    orb() {
      tone({ type: 'sine', from: 190, to: 120, duration: 0.16, volume: 0.06 });
    },
    explosion(big = false) {
      noise({ duration: big ? 0.5 : 0.28, volume: big ? 0.4 : 0.22, from: big ? 3000 : 2200, to: 90 });
      tone({ type: 'sawtooth', from: big ? 160 : 220, to: 40, duration: big ? 0.4 : 0.22, volume: 0.12 });
    },
    playerDown() {
      noise({ duration: 0.8, volume: 0.5, from: 3600, to: 60 });
      tone({ type: 'sawtooth', from: 320, to: 30, duration: 0.8, volume: 0.2 });
    },
    powerup() {
      [523, 659, 784, 1047].forEach((freq, i) =>
        tone({ type: 'square', from: freq, to: freq, duration: 0.09, volume: 0.1, delay: i * 0.055 }),
      );
    },
    waveStart() {
      [392, 523, 659].forEach((freq, i) =>
        tone({ type: 'triangle', from: freq, to: freq, duration: 0.14, volume: 0.12, delay: i * 0.07 }),
      );
    },
    gameOver() {
      [659, 523, 392, 262].forEach((freq, i) =>
        tone({ type: 'triangle', from: freq, to: freq * 0.98, duration: 0.22, volume: 0.13, delay: i * 0.16 }),
      );
    },
  };
}
