import { playMaterialSound, unlockMaterialAudio } from './material-sound';

type Point = {
  x: number;
  y: number;
  px: number;
  py: number;
  ox: number;
  oy: number;
  pin: boolean;
};
type Link = { a: number; b: number; len: number; broken: boolean };

export function netLab(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const kind = canvas.dataset.cloth || 'resilient',
    ordinary = kind === 'ordinary';
  let w = 0,
    h = 0,
    points: Point[] = [],
    links: Link[] = [],
    cols = 0,
    rows = 0,
    active = false,
    frame = 0,
    dirty = true;
  let hold = false,
    dragX = 0,
    dragY = 0,
    startX = 0,
    startY = 0,
    index = -1,
    steps = 0,
    auto = 0,
    lastRip = -Infinity,
    cutX = 0,
    cutY = 0;
  let pointer: number | null = null;
  const status = canvas
    .closest('.lab-panel')
    ?.querySelector<HTMLElement>('.cloth-status');
  function setup() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(1.6, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.min(55, Math.max(19, Math.round(w / 13)));
    rows = Math.max(11, Math.round(h / 13));
    points = [];
    links = [];
    const margin = 12,
      dx = (w - 2 * margin) / (cols - 1),
      dy = (h - 2 * margin) / (rows - 1);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = margin + i * dx,
          y = margin + j * dy,
          k = j * cols + i;
        points.push({
          x,
          y,
          px: x,
          py: y,
          ox: x,
          oy: y,
          pin: ordinary
            ? j === 0
            : j === 0 || j === rows - 1 || i === 0 || i === cols - 1,
        });
        if (i) links.push({ a: k - 1, b: k, len: dx, broken: false });
        if (j) links.push({ a: k - cols, b: k, len: dy, broken: false });
      }
    }
    lastRip = -Infinity;
    pointer = null;
    hold = false;
    index = -1;
    dirty = true;
    if (status) status.textContent = '';
    paint();
  }
  function paint() {
    ctx!.clearRect(0, 0, w, h);
    ctx!.beginPath();
    ctx!.strokeStyle = ordinary
      ? 'rgba(213,218,192,.7)'
      : 'rgba(174,204,147,.86)';
    ctx!.lineWidth = 1;
    for (const l of links) {
      if (l.broken) continue;
      const a = points[l.a],
        b = points[l.b];
      ctx!.moveTo(a.x, a.y);
      ctx!.lineTo(b.x, b.y);
    }
    ctx!.stroke();
  }
  function solver() {
    const dx = dragX - startX,
      dy = dragY - startY;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.pin) continue;
      const vx = (p.x - p.px) * (ordinary ? 0.88 : 0.8),
        vy = (p.y - p.py) * (ordinary ? 0.88 : 0.8);
      p.px = p.x;
      p.py = p.y;
      p.x += vx + (p.ox - p.x) * (ordinary ? 0.022 : 0.078);
      p.y +=
        vy + (p.oy - p.y) * (ordinary ? 0.019 : 0.078) + (ordinary ? 0.09 : 0);
      if (hold && index >= 0) {
        const dist = Math.hypot(
            p.ox - points[index].ox,
            p.oy - points[index].oy,
          ),
          weight = Math.exp(-(dist * dist) / 1250);
        p.x += (p.ox + dx * weight - p.x) * 0.38;
        p.y += (p.oy + dy * weight - p.y) * 0.38;
      }
    }
    let newTear = false;
    const distance = Math.hypot(dx, dy);
    const cut = ordinary && hold && distance > 27;
    const nextX = startX + dx * 0.72;
    const nextY = startY + dy * 0.72;
    const alongX = nextX - cutX;
    const alongY = nextY - cutY;
    const lengthSquared = alongX * alongX + alongY * alongY || 1;
    const radius = Math.min(20, distance * 0.24);
    for (let k = 0; k < 3; k++)
      for (const link of links) {
        if (link.broken) continue;
        const a = points[link.a],
          b = points[link.b];
        if (cut && k === 0) {
          const mx = (a.ox + b.ox) / 2 - cutX;
          const my = (a.oy + b.oy) / 2 - cutY;
          const u = Math.max(
            0,
            Math.min(1, (mx * alongX + my * alongY) / lengthSquared),
          );
          if ((mx - u * alongX) ** 2 + (my - u * alongY) ** 2 < radius ** 2) {
            link.broken = true;
            newTear = true;
            continue;
          }
        }
        const lx = b.x - a.x,
          ly = b.y - a.y,
          d = Math.hypot(lx, ly) || 0.01;
        const diff = ((d - link.len) / d) * (ordinary ? 0.36 : 0.25);
        if (!a.pin) {
          a.x += lx * diff;
          a.y += ly * diff;
        }
        if (!b.pin) {
          b.x -= lx * diff;
          b.y -= ly * diff;
        }
      }
    if (cut) {
      cutX = nextX;
      cutY = nextY;
    }
    if (newTear) {
      const now = performance.now();
      if (now - lastRip > 115) {
        lastRip = now;
        playMaterialSound('tear');
      }
      if (status) status.textContent = 'Mesh torn';
    }
  }
  function render(t: number) {
    frame = 0;
    if (!active || document.hidden) return;
    if (auto) {
      const z = Math.min(1, (t - auto) / 540);
      dragX = startX + w * 0.19 * Math.sin((z * Math.PI) / 2);
      dragY = startY + h * 0.24 * Math.sin((z * Math.PI) / 2);
      if (z >= 1) {
        solver();
        auto = 0;
        release();
      }
    }
    if (dirty || hold || steps > 0) {
      solver();
      paint();
      dirty = false;
      if (!hold) steps--;
    }
    if (hold || steps > 0 || auto) wake();
  }
  function wake() {
    if (!frame && active && !document.hidden)
      frame = requestAnimationFrame(render);
  }
  function grab(x: number, y: number) {
    cutX = startX = dragX = x;
    cutY = startY = dragY = y;
    let best = Infinity;
    index = -1;
    for (let i = 0; i < points.length; i++) {
      const p = points[i],
        d = Math.hypot(p.x - x, p.y - y);
      if (!p.pin && d < best) {
        best = d;
        index = i;
      }
    }
    hold = true;
    lastRip = -Infinity;
    steps = 70;
    wake();
  }
  function release(audible = true) {
    if (!hold) return;
    hold = false;
    pointer = null;
    auto = 0;
    steps = 62;
    if (!ordinary && audible) playMaterialSound('stretch');
    if (!ordinary && status) status.textContent = 'Mesh released';
    wake();
  }
  function demonstrationPoint() {
    const targetX = w * 0.45;
    const targetY = h * 0.47;
    if (!ordinary) return [targetX, targetY] as const;
    // A repeat demonstration picks the nearest strand that is still intact.
    let nearest = Infinity;
    let pos = [targetX, targetY] as const;
    for (const link of links) {
      if (link.broken) continue;
      const a = points[link.a];
      const b = points[link.b];
      if (a.pin || b.pin) continue;
      const x = (a.ox + b.ox) / 2;
      const y = (a.oy + b.oy) / 2;
      const distance = Math.hypot(x - targetX, y - targetY);
      if (distance < nearest) {
        nearest = distance;
        pos = [x, y];
      }
    }
    return pos;
  }
  function xy(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(w, e.clientX - r.left)),
      Math.max(0, Math.min(h, e.clientY - r.top)),
    ] as const;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    if (!w || !h) setup();
    unlockMaterialAudio();
    pointer = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    auto = 0;
    grab(...xy(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointer !== e.pointerId) return;
    [dragX, dragY] = xy(e);
    wake();
  });
  canvas.addEventListener('pointerup', (e) => {
    if (pointer !== e.pointerId) return;
    [dragX, dragY] = xy(e);
    solver(); // Some short touch/mouse pulls finish between consecutive frames.
    release();
  });
  const cancel = () => release(false);
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('lostpointercapture', cancel);
  document
    .querySelector('[data-pull="' + kind + '"]')
    ?.addEventListener('click', () => {
      if (!w || !h) setup();
      unlockMaterialAudio();
      grab(...demonstrationPoint());
      dragX = startX + w * 0.16;
      dragY = startY + h * 0.14;
      solver();
      paint();
      auto = performance.now();
      wake();
    });
  document
    .querySelector('[data-reset="' + kind + '"]')
    ?.addEventListener('click', () => {
      auto = 0;
      setup();
      if (status) status.textContent = 'Mesh reset';
      steps = 8;
      wake();
    });
  const ro = new ResizeObserver(() => {
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) setup();
  });
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => {
    active = e.isIntersecting;
    if (active) {
      steps = 6;
      wake();
    } else if (frame) {
      release(false);
      cancelAnimationFrame(frame);
      frame = 0;
    }
  });
  io.observe(canvas);
  document.addEventListener('visibilitychange', wake);
}
