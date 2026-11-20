type MaterialSound = 'tear' | 'stretch' | 'press' | 'lift' | 'paper';

let context: AudioContext | undefined;
let effectsGain: GainNode | undefined;
const samples = new Map<MaterialSound, AudioBuffer>();
const durations = {
  tear: 0.23,
  stretch: 0.21,
  press: 0.115,
  lift: 0.15,
  paper: 0.19,
};

function enabled() {
  return document.documentElement.dataset.sound === 'on' && !document.hidden;
}

function syncEffectsGain() {
  if (!context || !effectsGain) return;
  const now = context.currentTime;
  effectsGain.gain.cancelScheduledValues(now);
  effectsGain.gain.setTargetAtTime(enabled() ? 1 : 0, now, 0.004);
}

// Resume inside the initiating user gesture, before a physical tear can be
// detected by the animation frame. This also handles iOS audio interruptions.
export function unlockMaterialAudio() {
  if (!enabled()) return;
  try {
    if (!context) {
      context = new AudioContext();
      effectsGain = context.createGain();
      effectsGain.connect(context.destination);
      window.addEventListener('mospro:preferences', syncEffectsGain);
      document.addEventListener('visibilitychange', syncEffectsGain);
    }
    if (context.state !== 'running') void context.resume().catch(() => {});
  } catch {
    // The material remains interactive if the browser provides no audio output.
  }
}

function sample(ctx: AudioContext, kind: MaterialSound) {
  const cached = samples.get(kind);
  if (cached) return cached;
  const length = durations[kind];
  const buffer = ctx.createBuffer(
    1,
    Math.ceil(length * ctx.sampleRate),
    ctx.sampleRate,
  );
  const signal = buffer.getChannelData(0);
  let seed = 2173409;
  let low = 0;
  let phase = 0;
  for (let i = 0; i < signal.length; i++) {
    const t = i / ctx.sampleRate;
    const progress = t / length;
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    const noise = (seed >>> 0) / 2147483648 - 1;
    low += 0.18 * (noise - low);
    const edge = Math.min(1, t * 1100, (length - t) * 180);
    if (kind === 'tear') {
      // A short train of dry, irregular fibre snaps and a trailing rustle.
      const teeth = Math.pow(
        Math.max(0, Math.sin(2 * Math.PI * (38 * t + 71 * t * t))),
        5,
      );
      signal[i] =
        edge *
        (0.26 + teeth * 0.74) *
        (noise - low) *
        Math.exp(-3 * progress) *
        0.43;
    } else if (kind === 'paper') {
      signal[i] =
        edge *
        noise *
        (0.23 + 0.14 * Math.sin(75 * t)) *
        Math.exp(-3 * progress);
    } else {
      const spring = kind === 'stretch';
      const frequency = spring
        ? 225 - 129 * progress
        : kind === 'lift'
          ? 168 - 76 * progress
          : 101 - 39 * progress;
      phase += (2 * Math.PI * frequency) / ctx.sampleRate;
      const tone = Math.sin(phase) + 0.21 * Math.sin(2.4 * phase);
      const fibre = low * (spring ? 0.1 : 0.25);
      signal[i] =
        edge *
        (tone * (spring ? 0.16 : 0.075) + fibre) *
        Math.exp(-5 * progress);
    }
  }
  samples.set(kind, buffer);
  return buffer;
}

export function playMaterialSound(kind: MaterialSound) {
  const ctx = context;
  const output = effectsGain;
  if (!ctx || !output || !enabled()) return;
  const play = () => {
    if (!enabled() || ctx.state !== 'running') return;
    const source = ctx.createBufferSource();
    source.buffer = sample(ctx, kind);
    source.connect(output);
    source.addEventListener('ended', () => source.disconnect(), { once: true });
    source.start();
  };
  if (ctx.state === 'running') play();
  else
    void ctx
      .resume()
      .then(play)
      .catch(() => {});
}
