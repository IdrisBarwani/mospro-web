import { playMaterialSound, unlockMaterialAudio } from './material-sound';
import { tactile } from '../../lib/haptics';

type Fibre = { u: number; v: number; x: number; y: number; shade: number };
const bands = 6;
const cameraAngle = -0.43;
const cosine = Math.cos(cameraAngle);
const sine = Math.sin(cameraAngle);

/** A magnified plain weave. Each crossing changes which yarn passes on top. */
export function startWeave(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const ctx = context;
  const ground = document.createElement('canvas');
  let width = 0,
    height = 0,
    pitch = 15,
    cols = 0,
    rows = 0;
  let fibres: Fibre[] = [];
  let finger: number | null = null;
  let gesture: Event | undefined;
  let lastTickX = 0, lastTickY = 0;
  let anchorX = 0,
    anchorY = 0,
    goalX = 0,
    goalY = 0,
    goalDepth = 0;
  let x = 0,
    y = 0,
    depth = 0,
    velocity = 0;
  let frame = 0,
    demoEnd = 0,
    lastFrame = 0;
  let visible = false;

  function makeGround() {
    ground.width = Math.ceil(width);
    ground.height = Math.ceil(height);
    const bg = ground.getContext('2d')!;
    const base = bg.createLinearGradient(0, height, width, 0);
    base.addColorStop(0, '#131e18');
    base.addColorStop(0.38, '#465642');
    base.addColorStop(0.68, '#243a2e');
    base.addColorStop(1, '#10251e');
    bg.fillStyle = base;
    bg.fillRect(0, 0, width, height);
    const lights = [
      [0.17, 0.7, 0.37, 'rgba(227,197,129,.31)'],
      [0.6, 0.17, 0.26, 'rgba(195,211,157,.20)'],
      [0.79, 0.82, 0.21, 'rgba(121,152,113,.27)'],
    ] as const;
    for (const [cx, cy, r, color] of lights) {
      const g = bg.createRadialGradient(
        width * cx,
        height * cy,
        0,
        width * cx,
        height * cy,
        height * r,
      );
      g.addColorStop(0, color);
      g.addColorStop(1, 'transparent');
      bg.fillStyle = g;
      bg.fillRect(0, 0, width, height);
    }
  }

  function arrange() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.65);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pitch = Math.max(14, Math.min(24, width * 0.032));
    const stepU = pitch;
    const stepV = pitch * 0.76;
    const corners = [
      [0, 0],
      [width, 0],
      [0, height],
      [width, height],
    ];
    const us = corners.map(([cx, cy]) => (cosine * cx + sine * cy) / stepU);
    const vs = corners.map(([cx, cy]) => (-sine * cx + cosine * cy) / stepV);
    const firstU = Math.floor(Math.min(...us)) - 3;
    const firstV = Math.floor(Math.min(...vs)) - 3;
    cols = Math.ceil(Math.max(...us)) - firstU + 4;
    rows = Math.ceil(Math.max(...vs)) - firstV + 4;
    fibres = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const u = (firstU + col) * stepU;
        const v = (firstV + row) * stepV;
        const sx = cosine * u - sine * v;
        const sy = sine * u + cosine * v;
        const fold = Math.sin((sx / width) * 3.8 + (sy / height) * 1.4);
        const px = sx + fold * 8;
        const py = sy + fold * 12;
        fibres.push({ u: px, v: py, x: px, y: py, shade: 0 });
      }
    }
    makeGround();
    if (visible) paint();
  }

  function updateFibrePositions() {
    const r = Math.max(72, Math.min(150, width * 0.22));
    const stretchX = (x - anchorX) * 0.63;
    const stretchY = (y - anchorY) * 0.63;
    for (const fibre of fibres) {
      const dx = fibre.u - anchorX;
      const dy = fibre.v - anchorY;
      const distance = (dx * dx + dy * dy) / (r * r);
      const dent =
        depth && distance < 7 ? depth * Math.exp(-distance * 1.55) : 0;
      fibre.x = fibre.u + dent * (stretchX + dx * 0.24 - 7);
      fibre.y = fibre.v + dent * (stretchY + dy * 0.25 + 16);
      const band = Math.exp(
        -Math.pow(
          (fibre.u / width + (0.24 * fibre.v) / height - 0.47) * 2.65,
          2,
        ),
      );
      fibre.shade = Math.max(
        0,
        Math.min(
          bands - 1,
          Math.round(band * 4.3 + dent * (dx / r - dy / r) * 3.6),
        ),
      );
    }
  }

  function coat(paths: Path2D[], warp: boolean, seal: boolean) {
    const thickness = pitch * (warp ? 0.215 : 0.19);
    ctx.lineCap = seal ? 'round' : 'butt';
    for (let n = 0; n < bands; n++) {
      const p = paths[n];
      ctx.lineWidth = thickness + 1.2;
      ctx.strokeStyle = '#15241c';
      ctx.stroke(p);
      ctx.lineWidth = thickness;
      ctx.strokeStyle = warp
        ? 'rgb(' +
          (57 + n * 10) +
          ',' +
          (68 + n * 10) +
          ',' +
          (54 + n * 9) +
          ')'
        : 'rgb(' +
          (45 + n * 10) +
          ',' +
          (54 + n * 10) +
          ',' +
          (44 + n * 8) +
          ')';
      ctx.stroke(p);
      ctx.save();
      ctx.translate(-thickness * 0.15, -thickness * 0.19);
      ctx.strokeStyle = warp
        ? 'rgba(229,224,185,' + (0.2 + n * 0.075) + ')'
        : 'rgba(193,210,182,' + (0.17 + n * 0.055) + ')';
      ctx.lineWidth = Math.max(0.65, thickness * 0.26);
      ctx.stroke(p);
      ctx.restore();
    }
  }

  function paint() {
    if (!width || !height) return;
    ctx.drawImage(ground, 0, 0, width, height);
    updateFibrePositions();
    const paths = Array.from({ length: 4 }, () =>
      Array.from({ length: bands }, () => new Path2D()),
    );
    for (let row = 0; row < rows - 1; row++) {
      for (let col = 0; col < cols - 1; col++) {
        const i = row * cols + col;
        const f = fibres[i];
        if (
          f.x < -pitch * 2 ||
          f.x > width + pitch ||
          f.y < -pitch * 2 ||
          f.y > height + pitch
        )
          continue;
        const along = fibres[i + 1],
          across = fibres[i + cols];
        const warp = paths[0][f.shade],
          weft = paths[1][f.shade];
        warp.moveTo(f.x, f.y);
        warp.lineTo(along.x, along.y);
        weft.moveTo(f.x, f.y);
        weft.lineTo(across.x, across.y);
        const over = (row + col) % 2;
        const branch = over ? across : along;
        const dx = (branch.x - f.x) * 0.23,
          dy = (branch.y - f.y) * 0.23;
        const crossing = paths[2 + over][f.shade];
        crossing.moveTo(f.x - dx, f.y - dy);
        crossing.quadraticCurveTo(f.x - 0.45, f.y - 0.45, f.x + dx, f.y + dy);
      }
    }
    ctx.save();
    ctx.translate(2.1, 3);
    ctx.strokeStyle = 'rgba(5,13,8,.37)';
    ctx.lineWidth = pitch * 0.25;
    for (const p of [...paths[0], ...paths[1]]) ctx.stroke(p);
    ctx.restore();
    coat(paths[0], true, false);
    coat(paths[1], false, false);
    coat(paths[2], true, true);
    coat(paths[3], false, true);
  }

  function step(now: number) {
    frame = 0;
    if (!visible || document.hidden) return;
    if (demoEnd && now >= demoEnd) end(true);
    const dt = Math.min(1.65, Math.max(0.45, (now - lastFrame) / 16.67));
    lastFrame = now;
    velocity =
      (velocity + (goalDepth - depth) * 0.155 * dt) * Math.pow(0.69, dt);
    depth += velocity * dt;
    const follow = 1 - Math.pow(0.64, dt);
    x += (goalX - x) * follow;
    y += (goalY - y) * follow;
    if (Math.abs(goalDepth - depth) + Math.abs(velocity) < 0.004) {
      depth = goalDepth;
      velocity = 0;
    }
    paint();
    if (
      demoEnd ||
      depth !== goalDepth ||
      Math.abs(x - goalX) + Math.abs(y - goalY) > 0.3
    )
      wake();
  }

  function wake() {
    if (visible && !frame && !document.hidden)
      frame = requestAnimationFrame(step);
  }
  function begin(cx: number, cy: number, event: Event) {
    unlockMaterialAudio();
    playMaterialSound('press');
    gesture = event;
    tactile('contact', event);
    lastTickX = cx;
    lastTickY = cy;
    anchorX = x = goalX = cx;
    anchorY = y = goalY = cy;
    goalDepth = 1;
    lastFrame = performance.now();
    wake();
  }
  function end(audible: boolean, event = gesture) {
    if (!goalDepth) return;
    goalDepth = 0;
    finger = null;
    demoEnd = 0;
    if (audible) {
      playMaterialSound('lift');
      if (event) tactile('release', event);
    }
    gesture = undefined;
    wake();
  }
  function position(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(width, e.clientX - r.left)),
      Math.max(0, Math.min(height, e.clientY - r.top)),
    ] as const;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || finger !== null) return;
    if (!width || !height) arrange();
    finger = e.pointerId;
    demoEnd = 0;
    canvas.setPointerCapture(finger);
    begin(...position(e), e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (finger !== e.pointerId) return;
    [goalX, goalY] = position(e);
    // A light tick when the finger has traversed a few visible yarns.
    if (Math.hypot(goalX - lastTickX, goalY - lastTickY) >= 3 * pitch) {
      tactile('detent', e);
      lastTickX = goalX;
      lastTickY = goalY;
    }
    wake();
  });
  canvas.addEventListener('pointerup', (e) => {
    if (finger === e.pointerId) end(true, e);
  });
  const cancel = (e: PointerEvent) => {
    if (finger === e.pointerId) end(false);
  };
  canvas.addEventListener('lostpointercapture', cancel);
  canvas.addEventListener('pointercancel', cancel);
  document
    .querySelector('[data-pull="weave"]')
    ?.addEventListener('click', (e) => {
      if (finger !== null) return;
      if (!width || !height) arrange();
      begin(width * 0.5, height * 0.55, e);
      goalX += pitch * 1.75;
      goalY -= pitch * 0.7;
      demoEnd = performance.now() + 450;
      wake();
    });
  new ResizeObserver(() => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height)
      arrange();
  }).observe(canvas);
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible) {
        if (width) paint();
        if (goalDepth || demoEnd) wake();
      } else {
        end(false);
        cancelAnimationFrame(frame);
        frame = 0;
      }
    },
    { rootMargin: '60px' },
  ).observe(canvas);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) end(false);
    else wake();
  });
}
