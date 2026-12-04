let audioCtx: AudioContext | null = null;
let output: AudioNode | null = null;
let isUnlocked = false;

// Loud enough to cut through gym noise: near full-scale level, harmonic-rich
// waveforms and pitches in the 1–4 kHz range where hearing is most sensitive.
const PEAK = 0.9;

type Note = {
  type: OscillatorType;
  frequencies: number[];
  start: number;
  duration: number;
};

export function useSound() {
  const getAudioContext = () => {
    if (!audioCtx) {
      // @ts-expect-error
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    return audioCtx;
  };

  // Limiter on the master bus so overlapping notes stay loud without clipping.
  const getOutput = (ctx: AudioContext) => {
    if (!output) {
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -3;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.1;
      limiter.connect(ctx.destination);
      output = limiter;
    }
    return output;
  };

  const getRunningContext = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  };

  const playNote = (ctx: AudioContext, { type, frequencies, start, duration }: Note) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    if (frequencies.length === 1) {
      osc.frequency.value = frequencies[0]!;
    } else {
      const step = duration / frequencies.length;
      frequencies.forEach((f, i) => osc.frequency.setValueAtTime(f, start + i * step));
    }

    // Hold at full level, then a short fade to avoid a click at the end.
    gain.gain.setValueAtTime(PEAK, start);
    gain.gain.setValueAtTime(PEAK, start + duration * 0.75);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    osc.connect(gain);
    gain.connect(getOutput(ctx));

    osc.start(start);
    osc.stop(start + duration);
  };

  const unlock = () => {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      if (ctx.state !== 'running') ctx.resume().catch(() => {});

      if (!isUnlocked) {
        const source = ctx.createBufferSource();
        source.buffer = ctx.createBuffer(1, 1, 22050);
        source.connect(ctx.destination);
        source.start(0);
        isUnlocked = true;
      }
    } catch (e) {
      console.error('Błąd inicjalizacji dźwięku:', e);
    }
  };

  const playBeep = (frequency = 1320, duration = 0.2) => {
    try {
      const ctx = getRunningContext();
      if (!ctx) return;
      playNote(ctx, { type: 'square', frequencies: [frequency], start: ctx.currentTime, duration });
    } catch (e) {
      console.error('Błąd odtwarzania dźwięku:', e);
    }
  };

  const playChangeSound = () => {
    try {
      const ctx = getRunningContext();
      if (!ctx) return;
      playNote(ctx, {
        type: 'square',
        frequencies: [1174.66, 1760, 1174.66, 1760], // D6 / A6, two-tone alert
        start: ctx.currentTime,
        duration: 0.6,
      });
    } catch (e) {
      console.error('Błąd odtwarzania dźwięku zmiany:', e);
    }
  };

  const playFinishSound = () => {
    try {
      const ctx = getRunningContext();
      if (!ctx) return;
      [1046.5, 1318.5, 1568].forEach((frequency, i) => {
        playNote(ctx, {
          type: 'sawtooth',
          frequencies: [frequency], // C6, E6, G6
          start: ctx.currentTime + i * 0.2,
          duration: i === 2 ? 0.6 : 0.2,
        });
      });
    } catch (e) {
      console.error('Błąd odtwarzania dźwięku zakończenia:', e);
    }
  };

  return {
    unlock,
    playBeep,
    playChangeSound,
    playFinishSound,
  };
}
