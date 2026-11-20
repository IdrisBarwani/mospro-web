type Coordinates = { x: number; y: number };
type Position = Coordinates & { size: number };

export type FlightPose = {
  yaw: number;
  roll: number;
  pursuit: number;
  size: number;
  air: number;
  bank: number;
  time: number;
};

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, amount: number) =>
  from + (to - from) * amount;
const smoothstep = (value: number) => value * value * (3 - 2 * value);
export const chaseElevation = 0.67;
const angleTo = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));
const heroPoses = [
  { dx: 0, dy: 0, yaw: -1.03, scale: 1 },
  { dx: 0.04, dy: -0.04, yaw: -0.46, scale: 1.07 },
  { dx: -0.07, dy: 0.025, yaw: -1.4, scale: 0.85 },
  { dx: 0.02, dy: 0, yaw: -0.54, scale: 1.15 },
  { dx: 0, dy: 0, yaw: -0.97, scale: 0.91 },
];

/** One specimen changes parent when it lands. At rest its location and visibility
 * belong to the actual word, including sticky sections and text reflow. */
export function installTour(stage: HTMLElement, track: HTMLElement) {
  const stops = Array.from(
    document.querySelectorAll<HTMLElement>('[data-landing]'),
  ).map((anchor) => ({
    anchor,
    section: anchor.closest('section')!,
  }));
  const traveller = document.createElement('div');
  traveller.className = 'tour-specimen';
  traveller.setAttribute('aria-hidden', 'true');
  stage.append(traveller);
  stage.classList.add('tour-installed');
  const bait = track.querySelector<HTMLButtonElement>('.bait')!;
  const pointer = { x: innerWidth * 0.7, y: innerHeight * 0.4 };
  const delayed = { ...pointer };
  let pointerAt = -Infinity;
  let frame = 0;
  let previousTime = 0;
  let scrollAt = -Infinity;
  let phaseTime = 0;
  let smoothHero: Position | undefined;
  let transit: Position | undefined;
  let transitLeg = -1;
  let bearing = { x: 1, y: 0 };
  let air = 0,
    bank = 0,
    pursuitPose = 0,
    heading = heroPoses[0].yaw,
    tilt = -0.22;
  let previousScreen: Coordinates | undefined;
  let speed = { x: 0, y: 0 };
  let priorScroll = scrollY;
  let render: ((pose: FlightPose) => void) | undefined;
  let fallback = false,
    turnSheet: HTMLImageElement | undefined;
  let posterFrame = -1;
  let previousParent: HTMLElement | null = null;
  let lastPath = '';
  let bend = { x: 0, y: 0 };

  function host(parent: HTMLElement, state: string) {
    if (previousParent !== parent) {
      parent.append(traveller);
      previousParent = parent;
    }
    if (traveller.dataset.state !== state) traveller.dataset.state = state;
  }
  function measurePerch(anchor: HTMLElement): Position {
    const r = anchor.getBoundingClientRect();
    // The origin of each square is above its word so the feet touch the letters.
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width };
  }
  function move(p: Position) {
    // The canvas has a constant CSS box; changing its transform does not reflow the page.
    traveller.style.transform =
      'translate3d(' +
      (p.x - p.size / 2).toFixed(2) +
      'px,' +
      (p.y - p.size / 2).toFixed(2) +
      'px,0) scale(' +
      (p.size / 100).toFixed(4) +
      ')';
  }
  function queue() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(update);
  }
  function aimPoster() {
    const chasing = fallback && pursuitPose > 0.08;
    const mirror = chasing && Math.sin(heading) > 0;
    traveller.classList.toggle('poster-faces-right', mirror);
    if (chasing && !turnSheet) {
      turnSheet = new Image();
      turnSheet.onload = queue;
      turnSheet.src = '/media/home/mosquito-turns.webp';
    }
    const count = 32;
    const index = Math.round((heading * count) / (2 * Math.PI));
    const tile =
      chasing && turnSheet?.complete && turnSheet.naturalWidth
        ? ((index % count) + count) % count
        : -1;
    if (tile === posterFrame) return;
    posterFrame = tile;
    traveller.classList.toggle('poster-turning', tile >= 0);
    if (tile >= 0) {
      const column = tile % 8,
        row = Math.floor(tile / 8);
      traveller.style.setProperty(
        '--poster-position',
        (column / 7) * 100 + '% ' + (row / 3) * 100 + '%',
      );
    }
  }
  // Pointer pursuit and hovering reuse geometry until scrolling or layout moves
  // a landing. Reading layout after writing the traveller on every frame stalls
  // the compositor even when the visitor is simply watching the hero.
  function readLayout() {
    return {
      width: document.documentElement.clientWidth,
      height: innerHeight,
      hero: stage.getBoundingClientRect(),
      trackTop: track.getBoundingClientRect().top,
      trackHeight: track.offsetHeight,
      stops: stops.map(({ section, anchor }) => ({
        top: section.getBoundingClientRect().top,
        perch: measurePerch(anchor),
      })),
    };
  }
  let layout: ReturnType<typeof readLayout> | undefined;
  function invalidateLayout() {
    layout = undefined;
    queue();
  }
  function update(time: number) {
    frame = 0;
    const dt = clamp((time - previousTime) / 1000, 0.001, 0.06);
    previousTime = time;
    const geometry = (layout ??= readLayout());
    const { width: w, height: v, hero, trackTop, trackHeight } = geometry;
    const mobile = w <= 650;
    const recentPointer = time - pointerAt < 4700;
    const pointerMix = 1 - smoothstep(clamp((time - pointerAt - 3450) / 1250));
    const jumped = Math.abs(scrollY - priorScroll) > v * 0.72;
    priorScroll = scrollY;
    const oldHost = previousParent;
    const following = 1 - Math.exp(-dt * 5.4);
    delayed.x = mix(delayed.x, pointer.x, following);
    delayed.y = mix(delayed.y, pointer.y, following);
    const beat = heroPoses[clamp(Number(track.dataset.beat || 0), 0, 4)];
    const nominal = {
      x: w * ((mobile ? 0.6 : 0.745) + beat.dx),
      y: hero.top + hero.height * ((mobile ? 0.26 : 0.45) + beat.dy),
      size:
        clamp(
          Math.min(
            w * (mobile ? 0.73 : 0.355),
            hero.height * (mobile ? 0.37 : 0.55),
          ),
          125,
          515,
        ) * beat.scale,
    };
    const heroProgress = clamp(
      -trackTop / Math.max(1, trackHeight - hero.height),
    );
    let index = -1;
    let path = 1;
    const settled = v * 0.13;
    let previousTop = trackTop;
    for (let i = 0; i < stops.length; i++) {
      const top = geometry.stops[i].top;
      const distance = top - previousTop;
      const previous = i ? stops[i - 1].section.id : '';
      const isWorkbench = previous === 'two-nights' || previous === 'net-lab';
      // A short phone section can share the viewport with the next one. Give each
      // heading time to hold its landing before the next journey starts.
      const entry = Math.min(
        v * (isWorkbench ? 0.52 : 0.98),
        distance - Math.min(v * 0.34, distance * 0.34),
      );
      if (top > entry) break;
      index = i;
      path = clamp((entry - top) / Math.max(1, entry - settled));
      previousTop = top;
    }
    let yaw = beat.yaw,
      roll = -0.22;
    let size = nominal.size;
    let pursuit = 0;
    function atLanding(index: number) {
      if (!transit || transitLeg !== index || jumped) return true;
      const target = geometry.stops[index].perch;
      return Math.hypot(transit.x - target.x, transit.y - target.y) < 1.3;
    }
    let flying = false,
      easing = false;
    let screen: Coordinates | undefined;
    if (index < 0) {
      lastPath = '';
      transit = undefined;
      transitLeg = -1;
      host(stage, 'hero');
      pursuit = !recentPointer
        ? 0
        : smoothstep(clamp((heroProgress - 0.025) / 0.25)) * pointerMix;
      const dx = pointer.x - delayed.x,
        dy = pointer.y - delayed.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 3) {
        const turn = 1 - Math.exp(-dt * 7);
        bearing.x = mix(bearing.x, dx / distance, turn);
        bearing.y = mix(bearing.y, dy / distance, turn);
      }
      const chaseX = clamp(
        delayed.x - bearing.x * nominal.size * 0.2,
        nominal.size * 0.39,
        w - nominal.size * 0.39,
      );
      const chaseY = clamp(
        delayed.y - hero.top - nominal.size * (0.045 + 0.105 * bearing.y),
        nominal.size * 0.34,
        hero.height - nominal.size * 0.4,
      );
      const next = {
        x: mix(nominal.x, chaseX, pursuit),
        y: mix(nominal.y - hero.top, chaseY, pursuit),
        size: nominal.size * (1 - pursuit * 0.22),
      };
      next.x += Math.sin(phaseTime * 0.9) * 2.2;
      next.y += Math.sin(phaseTime * 1.65) * 3.3;
      if (!smoothHero) smoothHero = next;
      else {
        smoothHero.x = mix(smoothHero.x, next.x, 1 - Math.exp(-dt * 7.8));
        smoothHero.y = mix(smoothHero.y, next.y, 1 - Math.exp(-dt * 7.8));
        smoothHero.size = mix(
          smoothHero.size,
          next.size,
          1 - Math.exp(-dt * 8),
        );
      }
      size = smoothHero.size;
      move(smoothHero);
      screen = { x: smoothHero.x, y: smoothHero.y + hero.top };
      flying = true;
    } else if (path >= 1 && atLanding(index)) {
      lastPath = '';
      const landing = stops[index].anchor;
      host(landing, 'perched');
      traveller.style.removeProperty('transform');
      size = geometry.stops[index].perch.size;
      yaw = -0.83;
      roll = -0.1;
      smoothHero = undefined;
      transit = undefined;
      transitLeg = -1;
    } else {
      const earlier =
        oldHost !== document.body && oldHost?.isConnected
          ? traveller.getBoundingClientRect()
          : undefined;
      host(document.body, 'transit');
      const target = geometry.stops[index].perch;
      const start =
        index > 0
          ? geometry.stops[index - 1].perch
          : {
              x: smoothHero?.x ?? nominal.x,
              y: hero.top + (smoothHero?.y ?? nominal.y - hero.top),
              size: smoothHero?.size ?? nominal.size,
            };
      const u = smoothstep(path);
      const arc = 4 * u * (1 - u);
      // When a long section has carried the old heading offscreen, the flight
      // re-enters at its last horizontal position above the visible window.
      const sy = Math.max(start.y, -start.size);
      const wind = index % 2 === 0 ? 1 : -1;
      const pathKey = [index, w, v].join(',');
      if (pathKey !== lastPath) {
        lastPath = pathKey;
        bend.x = recentPointer
          ? clamp(delayed.x - (start.x + target.x) / 2, -w * 0.35, w * 0.35)
          : w * 0.11 * wind;
        bend.y = recentPointer
          ? clamp(delayed.y - (sy + target.y) / 2, -v * 0.23, v * 0.23)
          : -v * 0.12;
      }
      size =
        mix(start.size, target.size, smoothstep(clamp(path * 1.1))) +
        arc * Math.min(27, w * 0.04);
      const destination: Position = {
        x:
          mix(start.x, target.x, u) +
          bend.x * arc +
          Math.sin(path * Math.PI * 2) * arc * Math.min(20, w * 0.035),
        y: mix(sy, target.y, u) + bend.y * arc,
        size,
      };
      if (!transit || transitLeg !== index || jumped) {
        transit =
          earlier && !jumped
            ? {
                x: earlier.left + earlier.width / 2,
                y: earlier.top + earlier.height / 2,
                size: earlier.width,
              }
            : { ...destination };
      }
      transitLeg = index;
      const chase = 1 - Math.exp(-dt * (path >= 1 ? 26 : 18));
      transit.x = mix(transit.x, destination.x, chase);
      transit.y = mix(transit.y, destination.y, chase);
      transit.size = mix(transit.size, destination.size, chase);
      easing =
        Math.hypot(transit.x - destination.x, transit.y - destination.y) >
          0.3 ||
        Math.abs(transit.size - destination.size) > 0.15 ||
        path >= 1;
      move(transit);
      screen = transit;
      size = transit.size;
      yaw = mix(index === 0 ? beat.yaw : -0.83, -0.83, u) + arc * 0.36 * wind;
      roll = mix(-0.1, -0.1 + 0.38 * wind, arc);
      flying = path < 1 && (time - scrollAt < 120 || easing);
    }
    const previous = previousScreen;
    const velocityBlend = 1 - Math.exp(-dt * 16);
    const moving = screen && previous && !jumped && oldHost === previousParent;
    const targetX =
      moving && screen ? clamp((screen.x - previous.x) / dt, -2300, 2300) : 0;
    const targetY =
      moving && screen ? clamp((screen.y - previous.y) / dt, -2300, 2300) : 0;
    speed.x = screen ? mix(speed.x, targetX, velocityBlend) : 0;
    speed.y = screen ? mix(speed.y, targetY, velocityBlend) : 0;
    previousScreen = screen && { ...screen };
    const followingBait = pursuit > 0.015;
    if (followingBait && screen) {
      const dx = pointer.x - screen.x,
        dy = pointer.y - screen.y;
      const distance = Math.hypot(dx, dy);
      const travel = Math.hypot(speed.x, speed.y);
      // Lead through a moving turn. As the specimen arrives, face the bait
      // itself. During the release, follow the flight back to the stage.
      const travelWeight =
        smoothstep(clamp((travel - 12) / 100)) * (pointerMix < 0.98 ? 1 : 0.65);
      const aimX = distance > 4 ? dx / distance : bearing.x;
      const aimY = distance > 4 ? dy / distance : bearing.y;
      const facingX = mix(aimX, speed.x / Math.max(1, travel), travelWeight);
      const facingY = mix(aimY, speed.y / Math.max(1, travel), travelWeight);
      // The model flies along local +Z. Under the elevated view its nose
      // projects to (sin(yaw), sin(elevation) * cos(yaw)) in screen space.
      yaw =
        Math.hypot(facingX, facingY) > 0.12
          ? Math.atan2(facingX * Math.sin(chaseElevation), facingY)
          : heading;
      roll = 0;
    }
    const airTarget = flying ? 1 : 0;
    air = mix(air, airTarget, 1 - Math.exp(-dt * (airTarget ? 13 : 15)));
    if (Math.abs(airTarget - air) < 0.006) air = airTarget;
    const bankTarget =
      air * clamp(speed.x * 0.0007 + speed.y * 0.00014, -0.74, 0.74);
    bank = mix(bank, bankTarget, 1 - Math.exp(-dt * 9));
    if (Math.abs(bank) < 0.0003) bank = 0;
    const orient = 1 - Math.exp(-dt * 11);
    const pursuitTarget = followingBait ? 1 : 0;
    pursuitPose = mix(pursuitPose, pursuitTarget, orient);
    if (Math.abs(pursuitPose - pursuitTarget) < 0.001)
      pursuitPose = pursuitTarget;
    // A reversal goes round the body through the shortest continuous arc.
    // Banking is a roll around the long axis while pursuing the pointer.
    heading += angleTo(heading, yaw + (1 - pursuitPose) * bank * 0.14) * orient;
    tilt = mix(tilt, roll - bank * 0.17, orient);
    if (Math.abs(angleTo(heading, yaw)) < 0.0005 && !bank) heading = yaw;
    if (Math.abs(tilt - roll) < 0.0005 && !bank) tilt = roll;
    if (air > 0) phaseTime += dt;
    render?.({
      yaw: heading,
      roll: tilt,
      pursuit: pursuitPose,
      size,
      air,
      bank,
      time: phaseTime,
    });
    if (fallback && !traveller.classList.contains('has-model')) aimPoster();
    if (
      flying ||
      easing ||
      air !== airTarget ||
      bank !== 0 ||
      pursuitPose !== pursuitTarget ||
      heading !== yaw ||
      tilt !== roll
    )
      queue();
  }

  function aim(e: PointerEvent) {
    if (
      e.pointerType === 'touch' &&
      e.type === 'pointermove' &&
      !bait.hasPointerCapture(e.pointerId)
    )
      return;
    if (
      (e.target as Element)?.closest?.(
        'a, button:not(.bait), input, .compare, #net-lab, dialog',
      )
    )
      return;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointerAt = performance.now();
    // A resting animal never wakes merely because the cursor has moved.
    if (previousParent === stage) queue();
  }
  const story = track.closest('main')!;
  story.addEventListener('pointermove', aim, { passive: true });
  story.addEventListener('pointerdown', aim, { passive: true });
  let dragged = false;
  let pressed: Coordinates | undefined;
  function positionBait(x: number, y: number) {
    const hero = stage.getBoundingClientRect();
    bait.style.left = clamp(x - hero.left, 24, hero.width - 24) + 'px';
    bait.style.top = clamp(y - hero.top, 24, hero.height - 24) + 'px';
    pointer.x = x;
    pointer.y = y;
    pointerAt = performance.now();
    queue();
  }
  bait.addEventListener('pointerdown', (e) => {
    dragged = false;
    pressed = { x: e.clientX, y: e.clientY };
    bait.setPointerCapture(e.pointerId);
  });
  bait.addEventListener('pointermove', (e) => {
    if (!pressed || !bait.hasPointerCapture(e.pointerId)) return;
    dragged ||= Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 4;
    if (dragged) positionBait(e.clientX, e.clientY);
  });
  bait.addEventListener('lostpointercapture', () => {
    pressed = undefined;
  });
  bait.addEventListener('click', () => {
    if (dragged) {
      dragged = false;
      return;
    }
    const hero = stage.getBoundingClientRect();
    positionBait(
      hero.width * (0.45 + Math.random() * 0.35),
      hero.top + hero.height * (0.14 + Math.random() * 0.19),
    );
  });
  window.addEventListener(
    'scroll',
    () => {
      scrollAt = performance.now();
      invalidateLayout();
    },
    { passive: true },
  );
  window.addEventListener('resize', invalidateLayout);
  window.addEventListener('pageshow', invalidateLayout);
  window.addEventListener('mospro:preferences', queue);
  track.addEventListener('mospro:beat', queue);
  const bounds = new ResizeObserver(invalidateLayout);
  bounds.observe(track.closest('main')!);
  bounds.observe(stage);
  for (const { section, anchor } of stops) {
    bounds.observe(section);
    bounds.observe(anchor);
  }
  document.fonts.ready.then(invalidateLayout);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else queue();
  });
  queue();
  return {
    traveller,
    enableFallback() {
      fallback = true;
      queue();
    },
    attachRenderer(draw: (pose: FlightPose) => void) {
      render = draw;
      queue();
    },
  };
}
