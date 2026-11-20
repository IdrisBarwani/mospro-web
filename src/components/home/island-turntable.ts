import { turns } from 'virtual:mospro-island-assets';

// These views are baked with the same perspective camera and lights as the live island.
export const turntableSettings = {
  views: 96,
  viewsPerStrip: 8,
  frameSize: 448,
  homeYaw: 0.32,
  elevations: [0.13, 0.28, 0.43],
} as const;

const { views, viewsPerStrip, frameSize, homeYaw, elevations } = turntableSettings;
const homeBand = 1;
const tau = 2 * Math.PI;

export function createIslandTurntable(host: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = frameSize;
  canvas.className = 'island-turntable-frame';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none';
  canvas.hidden = true;
  host.append(canvas);
  const ctx = canvas.getContext('2d');

  // Only the current few angles need decoded pixels. Two requests can run while
  // dragging quickly, and their completion always resolves the latest camera pose.
  const sheets = new Map<string, HTMLImageElement>();
  const loading = new Map<string, HTMLImageElement>();
  const failed = new Map<string, number>();
  let band = homeBand;
  let view = 0;
  let lastPaint = '';
  let disposed = false;

  function currentStrip() {
    return band + '-' + Math.floor(view / viewsPerStrip);
  }

  function load(key: string) {
    if (sheets.has(key) || loading.has(key) || loading.size >= 2) return;
    if (Date.now() - (failed.get(key) || 0) < 15000) return;
    const image = new Image();
    loading.set(key, image);
    image.decoding = 'async';
    image.onload = () => {
      loading.delete(key);
      if (disposed) return;
      sheets.set(key, image);
      if (sheets.size > 3) sheets.delete(sheets.keys().next().value!);
      paint();
    };
    image.onerror = () => {
      loading.delete(key);
      if (disposed) return;
      failed.set(key, Date.now());
      if (currentStrip() !== key) paint();
    };
    image.src = turns[key];
  }

  function paint() {
    if (disposed || !ctx) return;
    if (band === homeBand && view === 0) {
      canvas.hidden = true;
      host.classList.remove('turntable-ready');
      lastPaint = '';
      return;
    }
    const key = currentStrip();
    const image = sheets.get(key);
    if (!image) {
      load(key);
      return;
    }
    const id = band + ':' + view;
    if (lastPaint === id) return;
    const size = image.naturalHeight;
    ctx.clearRect(0, 0, frameSize, frameSize);
    ctx.drawImage(image, (view % viewsPerStrip) * size, 0, size, size, 0, 0, frameSize, frameSize);
    canvas.hidden = false;
    host.classList.add('turntable-ready');
    lastPaint = id;
    // Move the displayed strip to the newest end of the cache.
    sheets.delete(key);
    sheets.set(key, image);
  }

  return {
    draw(yaw: number, elevation: number) {
      const index = Math.round(((yaw - homeYaw) / tau) * views);
      view = ((index % views) + views) % views;
      band = elevations.reduce<number>((closest, angle, i) =>
        Math.abs(angle - elevation) < Math.abs(elevations[closest] - elevation) ? i : closest, homeBand);
      paint();
    },
    dispose() {
      disposed = true;
      for (const image of loading.values()) {
        image.onload = image.onerror = null;
      }
      loading.clear();
      sheets.clear();
      canvas.remove();
      host.classList.remove('turntable-ready');
    },
  };
}
