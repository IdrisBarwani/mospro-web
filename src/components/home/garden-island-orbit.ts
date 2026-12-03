import { tactile } from '../../lib/haptics';
type IslandView = {
  draw(yaw: number, elevation: number): void;
  dispose(): void;
};
type Angle = { yaw: number; elevation: number };

const home: Angle = { yaw: 0.32, elevation: 0.28 };
const viewpoints: Record<string, Angle> = {
  garden: { yaw: -0.68, elevation: 0.32 },
  water: { yaw: 0.04, elevation: 0.46 },
  light: { yaw: 0.99, elevation: 0.21 },
};
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
const angleTo = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function observeGardenIsland(host: HTMLElement) {
  const surface = host.querySelector<HTMLElement>('[data-orbit-surface]')!;
  const canvas = surface.querySelector<HTMLCanvasElement>('.island-render')!;
  const alternatives = surface.querySelector<HTMLElement>('.island-turntable')!;
  const reset = host.querySelector<HTMLButtonElement>('.hab-reset')!;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let primary: IslandView | undefined;
  let backup: IslandView | undefined;
  let started = false,
    lost = false,
    disposed = false,
    intersecting = false;
  let fallbackLoading = false,
    frame = 0,
    lastFrame = 0;
  let yaw = home.yaw,
    elevation = home.elevation;
  let base = { ...home },
    hoverYaw = 0,
    hoverPitch = 0;
  let drag:
    | { id: number; x: number; y: number; base: Angle; moved: boolean }
    | undefined;
  let discardClick = false;

  function schedule() {
    if (!frame && !disposed && intersecting && !document.hidden)
      frame = requestAnimationFrame(render);
  }
  function render(now: number) {
    frame = 0;
    if (!intersecting || document.hidden) return;
    const view = lost ? backup : (primary ?? backup);
    if (!view) return;
    const goalYaw = base.yaw + hoverYaw;
    const goalPitch = clamp(base.elevation + hoverPitch, 0.1, 0.48);
    const damping =
      1 -
      Math.exp(
        -Math.min((now - lastFrame) / 1000, 0.06) * (drag?.moved ? 24 : 10),
      );
    lastFrame = now;
    const remainingYaw = angleTo(yaw, goalYaw),
      remainingPitch = goalPitch - elevation;
    const settled =
      Math.max(Math.abs(remainingYaw), Math.abs(remainingPitch)) < 0.0005;
    yaw += remainingYaw * (settled ? 1 : damping);
    elevation += remainingPitch * (settled ? 1 : damping);
    view.draw(yaw, elevation);
    surface.classList.toggle('is-live', view === primary && !lost);
    if (!settled) schedule();
  }
  async function useFallback() {
    if (disposed || backup || fallbackLoading) return;
    fallbackLoading = true;
    try {
      const { createIslandTurntable } = await import('./island-turntable');
      if (!disposed) backup = createIslandTurntable(alternatives);
    } catch {
      // The server-rendered front view stays visible if both renderers fail.
    } finally {
      fallbackLoading = false;
      schedule();
    }
  }
  async function start() {
    if (started || disposed) return;
    started = true;
    try {
      const { createIslandRenderer } = await import('./garden-island-view');
      if (disposed) return;
      const view = createIslandRenderer(canvas);
      await view.ready;
      if (disposed) {
        view.dispose();
        return;
      }
      primary = view;
      schedule();
    } catch {
      await useFallback();
    }
  }
  function clearHover() {
    hoverYaw = 0;
    hoverPitch = 0;
    schedule();
  }
  function aim(next: Angle) {
    base = { ...next };
    clearHover();
  }
  host.addEventListener(
    'habitat:focus',
    (event) => {
      const name = (event as CustomEvent<string>).detail;
      aim(viewpoints[name] ?? home);
    },
    options,
  );
  reset.addEventListener(
    'click',
    () => surface.focus({ preventScroll: true }),
    options,
  );
  function turn(amount: number) {
    aim({ yaw: base.yaw + amount, elevation: base.elevation });
    reset.hidden = false;
  }
  surface.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      discardClick = false;
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        base: { yaw, elevation },
        moved: false,
      };
    },
    options,
  );
  surface.addEventListener(
    'pointermove',
    (e) => {
      if (!e.isPrimary) return;
      const rect = surface.getBoundingClientRect();
      if (drag && drag.id === e.pointerId) {
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (!drag.moved) {
          if (Math.hypot(dx, dy) < 6) return;
          // Let a vertical touch swipe continue scrolling the page.
          if (e.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx) * 1.2)
            return;
          drag.moved = true;
          tactile('contact', e);
          discardClick = true;
          surface.setPointerCapture(e.pointerId);
          reset.hidden = false;
        }
        aim({
          yaw: drag.base.yaw - (dx * 4) / rect.width,
          elevation: clamp(
            drag.base.elevation + (dy * 0.8) / rect.height,
            0.1,
            0.48,
          ),
        });
      } else if (e.pointerType !== 'touch') {
        hoverYaw = ((e.clientX - rect.left) / rect.width - 0.5) * 0.66;
        hoverPitch = (0.5 - (e.clientY - rect.top) / rect.height) * 0.2;
        schedule();
      }
    },
    options,
  );
  function endDrag(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return;
    if (e.type === 'pointercancel') discardClick = true;
    drag = undefined;
    if (surface.hasPointerCapture(e.pointerId))
      surface.releasePointerCapture(e.pointerId);
  }
  for (const type of [
    'pointerup',
    'pointercancel',
    'lostpointercapture',
  ] as const) {
    surface.addEventListener(type, endDrag, options);
  }
  surface.addEventListener(
    'pointerleave',
    () => {
      if (!drag?.moved) {
        drag = undefined;
        clearHover();
      }
    },
    options,
  );
  surface.addEventListener(
    'click',
    (e) => {
      if (discardClick) {
        discardClick = false;
        return;
      }
      const rect = surface.getBoundingClientRect();
      tactile('detent', e);
      turn(
        e.detail && e.clientX < rect.left + rect.width / 2
          ? -Math.PI / 5
          : Math.PI / 5,
      );
    },
    options,
  );
  surface.addEventListener(
    'keydown',
    (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      switch (e.key) {
        case 'Home':
          reset.click();
          break;
        case 'ArrowLeft':
          turn(-Math.PI / 12);
          break;
        case 'ArrowRight':
        case 'Enter':
        case ' ':
          turn(Math.PI / 12);
          break;
        case 'ArrowUp':
        case 'ArrowDown':
          aim({
            yaw: base.yaw,
            elevation: clamp(
              base.elevation + (e.key === 'ArrowUp' ? 0.08 : -0.08),
              0.1,
              0.48,
            ),
          });
          reset.hidden = false;
          break;
        default:
          return;
      }
      e.preventDefault();
    },
    options,
  );
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      lost = true;
      surface.classList.remove('is-live');
      void useFallback();
      schedule();
    },
    options,
  );
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false;
      schedule();
    },
    options,
  );
  const observer = new IntersectionObserver(
    ([entry]) => {
      intersecting = entry.isIntersecting;
      if (intersecting) {
        void start();
        schedule();
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    },
    { rootMargin: '120px' },
  );
  observer.observe(surface);
  const resize = new ResizeObserver(schedule);
  resize.observe(surface);
  window.addEventListener('pageshow', schedule, options);
  document.addEventListener('visibilitychange', schedule, options);
  window.addEventListener(
    'pagehide',
    (event) => {
      if (event.persisted) return;
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      listeners.abort();
      primary?.dispose();
      backup?.dispose();
    },
    options,
  );
}
