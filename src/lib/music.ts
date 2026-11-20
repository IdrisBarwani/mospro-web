// The score is mastered as a circular arrangement, including the reverb tails.
// BufferSource looping avoids a media-element seek between the final and first bars.
const score = '/media/audio/garden-at-dawn.m4a';
const scoreSeconds = 38.4;
const positionKey = 'mospro:garden-at-dawn:position';
let installed = false;

export function installMusic() {
  if (installed || typeof AudioContext === 'undefined') return;
  installed = true;

  let context: AudioContext | undefined;
  let gain: GainNode | undefined;
  let buffer: AudioBuffer | undefined;
  let loading: Promise<void> | undefined;
  let source: AudioBufferSourceNode | undefined;
  let fadeTimer: number | undefined;
  let unlocked = false;
  let departed = false;
  let startTime = 0;
  let position = readPosition();

  function readPosition() {
    try {
      const seconds = Number(sessionStorage.getItem(positionKey));
      if (Number.isFinite(seconds) && seconds >= 0) return seconds % scoreSeconds;
    } catch {}
    return 0;
  }

  const wanted = () =>
    document.documentElement.dataset.music === 'on' &&
    !document.hidden &&
    !departed;

  function silence() {
    window.clearTimeout(fadeTimer);
    fadeTimer = undefined;
    if (!context || !source) return;
    position = (position + context.currentTime - startTime) % source.loopEnd;
    try {
      sessionStorage.setItem(positionKey, String(position));
    } catch {}
    source.stop();
    source.disconnect();
    source = undefined;
  }

  // A short gain ramp avoids clicks. Reversing the switch during a fade uses
  // the same playing source and keeps its exact musical position.
  function fadeTo(value: number, seconds: number) {
    if (!gain || !context) return;
    const volume = gain.gain;
    const now = context.currentTime;
    if (typeof volume.cancelAndHoldAtTime === 'function') {
      volume.cancelAndHoldAtTime(now);
    } else {
      const current = volume.value;
      volume.cancelScheduledValues(now);
      volume.setValueAtTime(current, now);
    }
    volume.linearRampToValueAtTime(value, now + seconds);
  }

  function playBuffer() {
    if (!wanted() || !buffer || !context || !gain || context.state !== 'running') return;
    if (source) return;
    source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopEnd = Math.min(scoreSeconds, buffer.duration);
    source.connect(gain);
    gain.gain.cancelScheduledValues(context.currentTime);
    gain.gain.setValueAtTime(0, context.currentTime);
    startTime = context.currentTime;
    position %= source.loopEnd;
    source.start(startTime, position);
    fadeTo(0.92, 0.55);
  }

  function loadWhenRunning() {
    const audio = context;
    if (!wanted() || audio?.state !== 'running') return;
    unlocked = true;
    if (buffer) {
      playBuffer();
      return;
    }
    loading ??= fetch(score)
      .then((response) => {
        if (!response.ok) throw new Error('Soundtrack unavailable');
        return response.arrayBuffer();
      })
      .then((bytes) => audio.decodeAudioData(bytes))
      .then((decoded) => {
        buffer = decoded;
        playBuffer();
      })
      .catch(() => {})
      .finally(() => { loading = undefined; });
  }

  function sync(gesture = false) {
    if (!wanted()) {
      if (document.hidden || departed) {
        silence();
        return;
      }
      if (source && fadeTimer === undefined) {
        fadeTo(0, 0.085);
        fadeTimer = window.setTimeout(silence, 95);
      }
      return;
    }

    if (fadeTimer !== undefined) {
      window.clearTimeout(fadeTimer);
      fadeTimer = undefined;
      fadeTo(0.92, 0.2);
    }
    if (!context) {
      try {
        context = new AudioContext({ latencyHint: 'playback' });
        gain = context.createGain();
        gain.connect(context.destination);
        context.addEventListener('statechange', loadWhenRunning);
      } catch {
        return;
      }
    }
    if (context.state === 'running') {
      loadWhenRunning();
    } else if (gesture || unlocked || navigator.userActivation?.isActive) {
      // resume() must be called synchronously in the originating key/touch event.
      void context.resume().then(loadWhenRunning).catch(() => {});
    }
  }

  const gesture = (event: Event) => {
    // Let the music switch apply its own state before attempting playback.
    if ((event.target as Element | null)?.closest?.('[data-audio-toggle="music"]')) return;
    if (event.isTrusted && (!source || context?.state !== 'running')) sync(true);
  };
  document.addEventListener('pointerdown', gesture, { passive: true });
  document.addEventListener('pointerup', gesture, { passive: true });
  document.addEventListener('keydown', gesture);
  window.addEventListener('mospro:preferences', () => sync());
  document.addEventListener('visibilitychange', () => sync());
  window.addEventListener('pagehide', (event) => {
    departed = true;
    silence();
    if (!event.persisted && context) void context.close().catch(() => {});
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    departed = false;
    position = readPosition();
    sync();
  });
  sync();
}
