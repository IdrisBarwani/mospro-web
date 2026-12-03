// Durations are milliseconds. The device chooses the motor strength and waveform.
const patterns = {
  contact: 40, tension: 50, load: 72, limit: 96, tear: [85, 26, 55], release: 52,
  paper: [55, 25, 40], detent: 30, latch: [58, 24, 24], grain: 18, chapter: [32, 24, 48],
};
type Cue = keyof typeof patterns;
let touch: { id: number; target: EventTarget | null; start: number; end?: number } | undefined;
let nextTick = 0;
let protectedUntil = 0;
function clear() {
  touch = undefined;
  nextTick = protectedUntil = 0;
}
// Native page scrolling cancels the pointer stream. Track finger contact separately
// so momentum scrolling, mouse wheels and scripted jumps stay quiet.
let draggingPage = false;
let lastTouchMove = -Infinity;
let tickY = 0;
let lastScrollCue = -Infinity;
export function scrollCue(kind: 'grain' | 'chapter') {
  const now = performance.now();
  if (!draggingPage || document.hidden || now - lastTouchMove > 150 ||
      navigator.userActivation?.hasBeenActive === false || now < protectedUntil) return;
  const isChapter = kind === 'chapter';
  if (now - lastScrollCue < (isChapter ? 60 : 185)) return;
  if (!isChapter && Math.abs(scrollY - tickY) < 120) return;
  if (navigator.vibrate(patterns[kind])) {
    tickY = scrollY;
    lastScrollCue = now;
    if (isChapter) protectedUntil = now + 104;
  }
}
if (typeof document !== 'undefined' && typeof navigator.vibrate === 'function') {
  const passive = { passive: true, capture: true };
  document.addEventListener('touchstart', e => {
    draggingPage = e.isTrusted && e.touches.length === 1;
    tickY = scrollY;
    lastTouchMove = -Infinity;
  }, passive);
  document.addEventListener('touchmove', e => {
    if (draggingPage && e.isTrusted) lastTouchMove = performance.now();
  }, passive);
  const endScroll = () => { draggingPage = false; };
  document.addEventListener('touchend', endScroll, passive);
  document.addEventListener('touchcancel', endScroll, passive);
  window.addEventListener('pagehide', endScroll);
  document.addEventListener('visibilitychange', endScroll);
  window.addEventListener('scroll', () => scrollCue('grain'), { passive: true });
  document.addEventListener('pointerdown', (e) => {
    if (!e.isTrusted) return;
    clear();
    if (e.pointerType === 'touch' && e.isPrimary)
      touch = { id: e.pointerId, target: e.target, start: e.timeStamp };
  }, { capture: true, passive: true });
  document.addEventListener('pointerup', e => {
    if (touch?.id === e.pointerId && e.isTrusted) touch.end = performance.now();
  }, { capture: true, passive: true });
  document.addEventListener('pointercancel', clear, true);
  document.addEventListener('keydown', clear, true);
  document.addEventListener('visibilitychange', clear);
  window.addEventListener('pagehide', clear);
}
export function tactile(kind: Cue, event?: Event) {
  if (!event?.isTrusted || !touch || document.hidden ||
      event.timeStamp < touch.start || navigator.userActivation?.hasBeenActive === false) return;
  const now = performance.now();
  if (touch.end !== undefined && now - touch.end > 800) return;
  if ('pointerType' in event && event.pointerType && event.pointerType !== 'touch') return;
  const source = touch.target;
  const control = event.target;
  if (!(source instanceof Element && control instanceof Element)) return;
  const label = source.closest('label');
  if (!control.contains(source) && label?.control !== control) return;
  if (now < protectedUntil || (kind === 'detent' || kind === 'tension') && now < nextTick) return;
  const pattern = patterns[kind];
  if (navigator.vibrate(pattern)) {
    nextTick = now + 75;
    protectedUntil = now + (Array.isArray(pattern) ? pattern.reduce((a, b) => a + b, 0) : 0);
  }
}
