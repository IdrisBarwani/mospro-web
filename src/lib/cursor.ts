import mosquitoProfile from '../assets/mosquito-profile.webp?inline';

type Point = { x: number; y: number };
type Sample = Point & { time: number };
const TAU = Math.PI * 2;

function bloodDrop() {
  const stamp = document.createElement('canvas');
  stamp.width = 30;
  stamp.height = 37;
  const c = stamp.getContext('2d')!;
  const glass = c.createLinearGradient(6, 9, 22, 30);
  glass.addColorStop(0, '#ffded4');
  glass.addColorStop(0.23, '#f88483');
  glass.addColorStop(0.48, '#c43d4c');
  glass.addColorStop(0.76, '#8c243e');
  glass.addColorStop(1, '#4d0f26');
  c.shadowColor = '#290519a0';
  c.shadowBlur = 2;
  c.shadowOffsetY = 1;
  c.fillStyle = glass;
  c.strokeStyle = '#ffebd9';
  c.lineWidth = 1.25;
  c.beginPath();
  c.moveTo(14.5, 2);
  c.bezierCurveTo(14, 9, 4, 15, 4, 22);
  c.bezierCurveTo(3, 35, 24, 37, 25, 23);
  c.bezierCurveTo(26, 15, 18, 12, 14.5, 2);
  c.fill();
  c.stroke();
  c.shadowBlur = 0;
  c.shadowOffsetY = 0;
  c.strokeStyle = '#fff6eb';
  c.lineWidth = 1.6;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(11, 14);
  c.quadraticCurveTo(7, 18, 7, 21);
  c.stroke();
  c.fillStyle = '#ffacaa';
  c.beginPath();
  c.ellipse(16, 29.4, 3.4, 0.85, -0.2, 0, TAU);
  c.fill();
  return stamp;
}

// Each column is a different view of the textured specimen. The top row
// contains its body and legs. The other rows contain only the visible wing
// membranes, rendered with the body's depth so the far wing stays behind it.
const headings = 24;
const tile = 80;
const atlasPath = '/media/home/mosquito-flight-atlas.webp';

function flightArtwork() {
  const profile = new Image();
  profile.src = mosquitoProfile;
  let atlas: HTMLImageElement | undefined;
  let ready = false;
  return {
    load() {
      if (atlas) return;
      atlas = new Image();
      atlas.decoding = 'async';
      atlas.src = atlasPath;
      atlas
        .decode()
        .then(() => {
          ready = true;
        })
        .catch(() => {
          // Keep the embedded side profile available if the sheet fails.
        });
    },
    draw(
      c: CanvasRenderingContext2D,
      x: number,
      y: number,
      angle: number,
      size: number,
      beat: number,
    ) {
      const step = TAU / headings;
      const nearest = Math.round(angle / step);
      const column = ((nearest % headings) + headings) % headings;
      c.save();
      c.translate(x, y);
      if (ready && atlas) {
        // Carry the residual rotation between sampled views through the turn.
        c.rotate(angle - nearest * step);
        const wingRow = 1 + Math.round(2 + 2 * Math.sin(beat));
        for (const row of [0, wingRow]) {
          c.drawImage(
            atlas,
            column * tile,
            row * tile,
            tile,
            tile,
            -size / 2,
            -size / 2,
            size,
            size,
          );
        }
      } else if (profile.complete && profile.naturalWidth) {
        const left = Math.cos(angle) < 0;
        const pitch = Math.asin(Math.sin(angle)) * (left ? -1 : 1);
        c.rotate(Math.max(-0.62, Math.min(0.62, pitch)));
        if (left) c.scale(-1, 1);
        c.drawImage(profile, -size / 2, -size / 2, size, size);
      }
      c.restore();
    },
  };
}

// Interpolate event positions in time. Irregular input delivery otherwise
// leaves a visible staircase in the wake, especially while the pointer turns.
function positionAt(samples: Sample[], time: number): Point {
  if (time <= samples[0].time) return samples[0];
  for (let i = samples.length - 1; i >= 1; i--) {
    const a = samples[i - 1],
      b = samples[i];
    if (time >= b.time) return b;
    if (time > a.time) {
      const u = (time - a.time) / (b.time - a.time);
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }
  }
  return samples[0];
}

const wrapAngle = (angle: number) =>
  Math.atan2(Math.sin(angle), Math.cos(angle));

export function installSwarm() {
  const story = document.querySelector<HTMLElement>('main');
  if (!story) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'flight-trail';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  document.body.append(canvas);
  story.classList.add('has-bait');
  const stamp = bloodDrop();
  story.style.setProperty('--bait-image', 'url(' + stamp.toDataURL() + ')');
  const protectedArea =
    'a, button, input, select, textarea, summary, dialog, #two-nights, #net-lab, .opening-picker, #estimate, .island-picture, .ed-island, .location-map, [data-landing]';
  const artwork = flightArtwork();
  const flies = Array.from({ length: 5 }, (_, i) => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    heading: 0,
    tangent: 0,
    side: i % 2 === 0 ? 1 : -1,
    phase: i * 2.1,
  }));
  const history: Sample[] = [];
  let last = 0,
    started = 0,
    handle = 0,
    touch = false;
  let previousBounds:
    { left: number; top: number; right: number; bottom: number } | undefined;

  function resize() {
    const ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(innerWidth * ratio);
    canvas.height = Math.round(innerHeight * ratio);
    ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx!.imageSmoothingQuality = 'high';
    previousBounds = undefined;
  }
  let needsResize = true;
  window.addEventListener('resize', () => {
    if (canvas.hidden) needsResize = true;
    else resize();
  });
  function clear() {
    if (previousBounds) {
      const { left, top, right, bottom } = previousBounds;
      ctx!.clearRect(left, top, right - left, bottom - top);
      previousBounds = undefined;
    }
  }
  function stop() {
    cancelAnimationFrame(handle);
    handle = 0;
    history.length = 0;
    clear();
    canvas.hidden = true;
  }
  function draw(now: number) {
    const head = history.at(-1);
    const lifetime = 850;
    if (!head || document.hidden || now - head.time >= lifetime) {
      stop();
      return;
    }
    const dt = Math.max(0, Math.min(0.064, (now - last) / 1000));
    last = now;
    const c = ctx!;
    clear();
    const fadeIn = Math.min(1, (now - started) / 125);
    const fadeOut = Math.min(1, (lifetime - (now - head.time)) / 430);
    const fade = Math.max(0, fadeIn * fadeOut);
    // Track a padded ink rectangle to avoid clearing the entire screen in flight.
    const bounds = {
      left: head.x - 16,
      top: head.y - 6,
      right: head.x + 16,
      bottom: head.y + 34,
    };
    if (touch) {
      c.globalAlpha = fade;
      c.drawImage(stamp, head.x - 12, head.y - 1, 24, 30);
      c.globalAlpha = 1;
    }
    const count = touch ? 3 : flies.length;
    for (let i = 0; i < count; i++) {
      const f = flies[i];
      const when = now - 52 - i * 42;
      const p = positionAt(history, when);
      const ahead = positionAt(history, when + 25),
        behind = positionAt(history, when - 28);
      const dx = ahead.x - behind.x,
        dy = ahead.y - behind.y;
      if (Math.hypot(dx, dy) > 1.5) {
        f.tangent +=
          wrapAngle(Math.atan2(dy, dx) - f.tangent) * (1 - Math.exp(-10 * dt));
      }
      const sine = Math.sin(f.tangent),
        cosine = Math.cos(f.tangent);
      const gap = 30 + i * 7 + 4 * Math.sin(now * 0.0022 + f.phase);
      const side =
        f.side * (15 + i * 3.7) + 5 * Math.sin(now * 0.0031 + f.phase);
      const targetX = p.x - cosine * gap - sine * side;
      const targetY = p.y - sine * gap + cosine * side;
      // Exact critically damped spring over the frame interval. Velocity carries
      // through reversals, so the insect banks into each change of direction.
      const omega = 20 - i * 0.8,
        decay = Math.exp(-omega * dt);
      const ox = f.x - targetX,
        oy = f.y - targetY;
      const mx = (f.vx + omega * ox) * dt,
        my = (f.vy + omega * oy) * dt;
      f.x = targetX + (ox + mx) * decay;
      f.y = targetY + (oy + my) * decay;
      f.vx = (f.vx - omega * mx) * decay;
      f.vy = (f.vy - omega * my) * decay;
      const speed = Math.hypot(f.vx, f.vy);
      const aim =
        speed > 18
          ? Math.atan2(f.vy, f.vx)
          : Math.atan2(head.y - f.y, head.x - f.x);
      f.heading += wrapAngle(aim - f.heading) * (1 - Math.exp(-9 * dt));

      const size = (touch ? 41 : 52) - i * 3.2;
      c.globalAlpha = fade * (1 - i * 0.037);
      artwork.draw(
        c,
        f.x,
        f.y,
        f.heading,
        size,
        now * (0.059 + i * 0.0023) + f.phase,
      );
      c.globalAlpha = 1;
      const reach = size * 0.64;
      bounds.left = Math.min(bounds.left, f.x - reach);
      bounds.top = Math.min(bounds.top, f.y - reach);
      bounds.right = Math.max(bounds.right, f.x + reach);
      bounds.bottom = Math.max(bounds.bottom, f.y + reach);
    }
    previousBounds = bounds;
    handle = requestAnimationFrame(draw);
  }
  function target(e: PointerEvent) {
    if (
      !(e.target instanceof Element) ||
      e.target.closest(protectedArea)
    ) {
      stop();
      return;
    }
    if (!e.isPrimary) return;
    if (needsResize) {
      resize();
      needsResize = false;
    }
    artwork.load();
    touch = e.pointerType === 'touch';
    const now = performance.now();
    const samples = e.getCoalescedEvents?.() || [];
    for (const sample of [...samples, e]) {
      // Convert from event time to the animation clock, including coalesced
      // samples from high polling-rate mice. Keep both time and order monotonic.
      const time = now - Math.max(0, e.timeStamp - sample.timeStamp);
      const prev = history.at(-1);
      if (prev && time <= prev.time) {
        prev.x = sample.clientX;
        prev.y = sample.clientY;
      } else {
        history.push({ x: sample.clientX, y: sample.clientY, time });
      }
    }
    while (
      history.length > 2 &&
      (history.length > 400 || now - history[1].time > 380)
    ) {
      history.shift();
    }
    if (!handle) {
      flies.forEach((f, i) => {
        const gap = 30 + i * 7,
          side = f.side * (15 + i * 3.7);
        f.x =
          e.clientX - Math.cos(f.tangent) * gap - Math.sin(f.tangent) * side;
        f.y =
          e.clientY - Math.sin(f.tangent) * gap + Math.cos(f.tangent) * side;
        f.heading = f.tangent;
        f.vx = f.vy = 0;
      });
      canvas.hidden = false;
      last = started = now;
      handle = requestAnimationFrame(draw);
    }
  }
  story.addEventListener('pointermove', target, { passive: true });
  story.addEventListener('pointerdown', target, { passive: true });
  story.addEventListener('pointerleave', stop);
  story.addEventListener('pointercancel', stop);
  window.addEventListener('scroll', stop, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  // Move the contents only. The anchor's tap and focus target stays fixed.
  for (const button of document.querySelectorAll<HTMLElement>(
    '.story-btn,.nav-quote,.wa-btn',
  )) {
    button.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const rect = button.getBoundingClientRect();
      button.style.setProperty(
        '--lean-x',
        ((e.clientX - rect.left) / rect.width - 0.5) * 6 + 'px',
      );
      button.style.setProperty(
        '--lean-y',
        ((e.clientY - rect.top) / rect.height - 0.5) * 5 + 'px',
      );
    });
    button.addEventListener('pointerleave', () => {
      button.style.removeProperty('--lean-x');
      button.style.removeProperty('--lean-y');
    });
  }
}
