import savings from '../../data/savings.json';
import { scrollCue, tactile } from '../../lib/haptics';
import { whatsappUrl } from '../../lib/wa';
import { netLab } from './cloth';
import { installTour } from './tour';
import { loadFlightAssets } from './flight-assets';
import { startWeave } from './weave';
import { playMaterialSound, unlockMaterialAudio } from './material-sound';

const story = document.querySelector<HTMLElement>('.mos-story')!;
const $ = <T extends HTMLElement = HTMLElement>(
  q: string,
  scope: ParentNode = story,
) => scope.querySelector<T>(q)!;
const $$ = <T extends HTMLElement = HTMLElement>(
  q: string,
  scope: ParentNode = story,
) => Array.from(scope.querySelectorAll<T>(q));
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const flight = $('.flight-track'),
  sticky = $('.flight-sticky'),
  beats = JSON.parse($('#flight-beats').textContent || '[]') as string[][];
const beatButtons = $$<HTMLButtonElement>('[data-beat]');
let currentBeat = -1;
function setBeat(i: number) {
  if (i === currentBeat) return;
  if (currentBeat >= 0) scrollCue('chapter');
  currentBeat = i;
  const [label, first, second, description] = beats[i];
  $('[data-hero-label]').textContent = label;
  $('[data-hero-first]').textContent = first;
  $('[data-hero-second]').textContent = second;
  $('[data-hero-desc]').textContent = description;
  flight.dataset.beat = String(i);
  flight.classList.toggle('chase', i === 4);
  $('[data-feeding-open]').hidden = i !== 3;
  beatButtons.forEach((b, j) =>
    b.setAttribute('aria-pressed', String(j === i)),
  );
  flight.dispatchEvent(new Event('mospro:beat'));
}
setBeat(0);
function withinScene(el: HTMLElement, stage: HTMLElement) {
  const rect = el.getBoundingClientRect();
  return clamp(-rect.top / Math.max(1, rect.height - stage.offsetHeight));
}
function jumpState(el: HTMLElement, stage: HTMLElement, p: number) {
  const top =
    scrollY +
    el.getBoundingClientRect().top +
    Math.max(0, el.offsetHeight - stage.offsetHeight) * p;
  window.scrollTo({ top, behavior: 'instant' });
}
beatButtons.forEach((b, i) =>
  b.addEventListener('click', () => {
    jumpState(flight, sticky, i / 4);
    setBeat(i);
  }),
);
const specimenStage = $('#flight-stage');
const tour = installTour(specimenStage, flight);
let flightStarted = false;
function startSpecimen() {
  if (flightStarted) return;
  flightStarted = true;
  const assets = loadFlightAssets();
  void import('./flight')
    .then((m) => m.startFlight(specimenStage, tour, assets))
    .catch(() => tour.enableFallback());
}
const flightSections = [flight, ...$$('[data-landing]').map(el => el.closest('section')!)];
const flightEye = new IntersectionObserver(entries => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  flightEye.disconnect();
  startSpecimen();
}, {rootMargin: '240px'});
function observeFlight() {
  if (!location.hash && flight.getBoundingClientRect().bottom > 0 && flight.getBoundingClientRect().top < innerHeight) {
    startSpecimen();
    return;
  }
  flightSections.forEach(section => flightEye.observe(section));
}
// Fragment navigation settles after layout. A link straight to the journal
// or footer should only request the specimen when the visitor scrolls back.
if (location.hash && document.readyState !== 'complete')
  window.addEventListener('load', observeFlight, {once: true});
else observeFlight();

const sceneArt = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    sceneArt.unobserve(entry.target);
    for (const template of $$<HTMLTemplateElement>('template[data-scene-art]', entry.target))
      template.replaceWith(template.content);
  }
}, {rootMargin: '500px 0px'});
for (const template of $$('template[data-scene-art]'))
  sceneArt.observe(template.closest('section')!);
const chapter = $<HTMLDialogElement>('#chapter-dialog'),
  feeding = $<HTMLDialogElement>('#feeding-dialog');
$$('.chapter-open').forEach((b) =>
  b.addEventListener('click', () => chapter.showModal()),
);
$$('#chapter-dialog nav a').forEach((a) =>
  a.addEventListener('click', () => chapter.close()),
);
$('[data-feeding-open]').addEventListener('click', () => {
  feeding.showModal();
  const video = $<HTMLVideoElement>('video', feeding);
  video.poster = video.dataset.poster!;
  void video.play().catch(() => {});
});
feeding.addEventListener('close', () =>
  $<HTMLVideoElement>('video', feeding).pause(),
);
$$<HTMLDialogElement>('dialog').forEach((d) =>
  d.addEventListener('click', (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      d.close();
  }),
);
const railDock = $('.story-dock');
const sceneAnchors = $$('section[id]'),
  dockLabel = $('.dock-current');
const chapEye = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const index = sceneAnchors.indexOf(e.target as HTMLElement);
      if (index >= 0) {
        scrollCue('chapter');
        dockLabel.textContent =
          (index + 1).toString().padStart(2, '0') + ' / 12';
      }
    }
  },
  { rootMargin: '-30% 0px -50% 0px' },
);
sceneAnchors.forEach((el) => chapEye.observe(el));
function syncDock() {
  railDock.hidden =
    flight.getBoundingClientRect().bottom > innerHeight * 0.6 ||
    $('#home-at-rest').getBoundingClientRect().bottom < 100;
}
const jungle = $('#jungle'),
  room = $('.jungle-scene'),
  threshold = $('#threshold'),
  turn = $('.threshold-inner'),
  film = $<HTMLVideoElement>('[data-discovery]'),
  life = $('.life'),
  lifePane = $('.life-sticky');
let filmReplay = false,
  filmVisible = false,
  lifeVisible = false,
  lastMood = -1,
  lifePause = false;
function scrollScenes() {
  const v = innerHeight;
  syncDock();
  const f = flight.getBoundingClientRect();
  if (f.top < v && f.bottom >= 0)
    setBeat(clamp(Math.round(withinScene(flight, sticky) * 4), 0, 4));
  const j = jungle.getBoundingClientRect();
  if (j.top < v && j.bottom > 0) {
    const p = withinScene(jungle, room);
    room.style.setProperty('--dolly', String(p));
    room.style.setProperty('--jtext', String(1 - clamp(p * 1.8)));
    const note = clamp((p - 0.25) * 1.6);
    room.style.setProperty('--jnote', String(note));
    $('.jungle-note').classList.toggle('active', note > 0.55);
  }
  const th = threshold.getBoundingClientRect();
  if (th.top < v && th.bottom > 0 && !filmReplay) {
    const p = withinScene(threshold, turn);
    turn.style.setProperty('--th', String(clamp((p - 0.32) / 0.6)));
    if (film.readyState >= 2 && Number.isFinite(film.duration)) {
      const tt = Math.min(
        film.duration - 0.05,
        clamp(p / 0.47) * film.duration,
      );
      if (Math.abs(tt - film.currentTime) > 0.08 && !film.seeking)
        film.currentTime = tt;
    }
  }
  const l = life.getBoundingClientRect();
  if (l.top <= 1 && l.bottom >= v) {
    const i = Math.round(withinScene(life, lifePane) * 3);
    if (i !== lastMood) {
      lastMood = i;
      setMood(i);
    }
  }
}
let scrollTick = false;
function onScroll() {
  if (!scrollTick) {
    scrollTick = true;
    requestAnimationFrame(() => {
      scrollTick = false;
      scrollScenes();
    });
  }
}
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll);
window.addEventListener('mospro:preferences', onScroll);
const orientationButton = $<HTMLButtonElement>('.look-btn');
const look = (x: number, y: number) => {
  room.style.setProperty('--jx', String(clamp(x,-1,1)));
  room.style.setProperty('--jy', String(clamp(y,-1,1)));
};
room.addEventListener('pointermove', (e) => {
  const r = room.getBoundingClientRect();
  look(
    (e.clientX / r.width - 0.5) * 2,
    ((e.clientY - r.top) / r.height - 0.5) * 2,
  );
});
room.addEventListener('pointerleave', () => look(0, 0));
orientationButton.addEventListener('click', async () => {
  const orient = (
    window as unknown as {
      DeviceOrientationEvent?: { requestPermission?: () => Promise<string> };
    }
  ).DeviceOrientationEvent;
  if (!orient) {
    orientationButton.textContent = 'Drag to look';
    return;
  }
  try {
    if (
      orient.requestPermission &&
      (await orient.requestPermission()) !== 'granted'
    ) {
      orientationButton.textContent = 'Drag to look';
      return;
    }
    window.addEventListener('deviceorientation', (e) =>
      look((e.gamma || 0) / 25, ((e.beta || 0) - 45) / 30),
    );
    orientationButton.textContent = 'Tilt enabled';
    orientationButton.disabled = true;
  } catch {
    orientationButton.textContent = 'Drag to look';
  }
});
const compare = $('.compare'),
  range = $<HTMLInputElement>('#compare-range');
function setCompare(n: number) {
  compare.style.setProperty('--reveal', n + '%');
  range.value = String(n);
  range.setAttribute('aria-valuetext', n + ' percent without a screen');
}
let comparisonStop = Math.round(Number(range.value) / 25);
range.addEventListener('input', event => {
  const value = Number(range.value);
  const stop = Math.round(value / 25);
  // Give the reveal five tactile landmarks, with room to move between them.
  if (Math.abs(value - comparisonStop * 25) >= 23 && stop !== comparisonStop) {
    tactile('detent', event);
    comparisonStop = stop;
  }
  setCompare(value);
});
$$('[data-compare]').forEach((b) =>
  b.addEventListener('click', event => {
    const value = Number(b.dataset.compare);
    if (Number(range.value) !== value) tactile('latch', event);
    comparisonStop = value / 25;
    setCompare(value);
  }),
);
new IntersectionObserver(
  ([e]) => {
    filmVisible = e.isIntersecting;
    if (filmVisible && film.readyState === 0) {
      film.poster = film.dataset.poster!;
      film.preload = 'auto';
      film.load();
    }
    if (!filmVisible) {
      film.pause();
      filmReplay = false;
    }
  },
  { rootMargin: '100px' },
).observe(turn);
$('[data-discovery-play]').addEventListener('click', () => {
  if (filmReplay && !film.paused) {
    film.pause();
    filmReplay = false;
    $('[data-discovery-play]').lastChild!.textContent = ' Replay the moment';
    return;
  }
  filmReplay = true;
  turn.style.setProperty('--th', '0');
  film.currentTime = 0;
  void film.play().catch(() => {});
  $('[data-discovery-play]').lastChild!.textContent = ' Pause film';
});
film.addEventListener('ended', () => {
  filmReplay = false;
  turn.style.setProperty('--th', '1');
  $('[data-discovery-play]').lastChild!.textContent = ' Replay the moment';
});
const lab = $('#net-lab');
const labEvents = new AbortController();
function activateLab() {
  if (labEvents.signal.aborted) return;
  labEvents.abort();
  labEye.disconnect();
  for (const canvas of $$<HTMLCanvasElement>('.lab-panel canvas[data-cloth]', lab))
    netLab(canvas);
  startWeave($<HTMLCanvasElement>('[data-cloth="weave"]', lab));
}
const labEye = new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting)) activateLab();
}, {rootMargin: '500px 0px'});
labEye.observe(lab);
for (const event of ['pointerdown', 'focusin', 'click'])
  lab.addEventListener(event, activateLab, {capture: true, signal: labEvents.signal});
$$('[data-rail]').forEach((b) =>
  b.addEventListener('click', () => {
    const r = $('#' + b.dataset.rail);
    r.scrollBy({
      left:
        Number(b.dataset.way) *
        (r.firstElementChild!.getBoundingClientRect().width + 15),
      behavior: 'smooth',
    });
  }),
);
const moodButtons = $$<HTMLButtonElement>('[data-mood-id]'),
  morning = $<HTMLVideoElement>('.mood-scene video');
let mood = 0;
function syncLandscape() {
  const play =
    lifeVisible && !document.hidden && !lifePause && mood === 0;
  if (play) {
    void morning
      .play()
      .then(() => morning.classList.add('playing'))
      .catch(() => morning.classList.remove('playing'));
  } else {
    morning.pause();
  }
  life.classList.toggle('is-paused', lifePause);
}
function setMood(i: number) {
  if (mood !== (i + 4) % 4) scrollCue('chapter');
  mood = (i + 4) % 4;
  const b = moodButtons[mood];
  life.dataset.mood = b.dataset.moodId || 'morning';
  $('[data-mood-title]').textContent = b.dataset.title!;
  $('[data-mood-desc]').textContent = b.dataset.desc!;
  $('.golden-links').hidden = mood !== 2;
  moodButtons.forEach((t, j) =>
    t.setAttribute('aria-pressed', String(j === mood)),
  );
  $$('[data-mood-scene]').forEach((s, j) =>
    s.classList.toggle('selected', j === mood),
  );
  syncLandscape();
}
function chooseMood(i: number) {
  const val = (i + 4) % 4;
  jumpState(life, lifePane, val / 3);
  lastMood = val;
  setMood(val);
}
moodButtons.forEach((b, i) => b.addEventListener('click', () => chooseMood(i)));
$('[data-mood-prev]').addEventListener('click', () => chooseMood(mood - 1));
$('[data-mood-next]').addEventListener('click', () => chooseMood(mood + 1));
$('.life-pause').addEventListener('click', () => {
  lifePause = !lifePause;
  const b = $('.life-pause');
  b.setAttribute(
    'aria-label',
    lifePause ? 'Play landscape motion' : 'Pause landscape motion',
  );
  b.textContent = lifePause ? '▶' : 'Ⅱ';
  syncLandscape();
});
new IntersectionObserver(([e]) => {
  lifeVisible = e.isIntersecting;
  syncLandscape();
}).observe(lifePane);
window.addEventListener('mospro:preferences', syncLandscape);
document.addEventListener('visibilitychange', syncLandscape);
lifePane.addEventListener('pointermove', (e) => {
  const r = lifePane.getBoundingClientRect();
  $('.mood-particles').style.transform =
    'translate(' +
    (e.clientX / r.width - 0.5) * 24 +
    'px,' +
    ((e.clientY - r.top) / r.height - 0.5) * 18 +
    'px)';
});
$$('[data-house]').forEach((b) =>
  b.addEventListener('click', () => {
    const id = b.dataset.house;
    $$('[data-house]').forEach((x) =>
      x.setAttribute('aria-pressed', String(x.dataset.house === id)),
    );
    $$('[data-opening]').forEach((x) => (x.hidden = x.dataset.opening !== id));
  }),
);
const currency = (n: number) =>
  'KSh ' +
  new Intl.NumberFormat('en-KE', { maximumFractionDigits: 2 }).format(n);
const monthly = $<HTMLInputElement>('#monthly-spend'),
  quote = $<HTMLInputElement>('#screen-quote'),
  keep = $<HTMLInputElement>('#retained-spend'),
  tear = $<HTMLButtonElement>('#tear-receipt'),
  share = $<HTMLAnchorElement>('#share-receipt'),
  receipt = $('[data-receipt]');
let months = savings.horizonsInMonths[0],
  tearTimer = 0;
let exampleSpend = false;
const exampleButton = $<HTMLButtonElement>('[data-example-spend]');
exampleButton.addEventListener('click', () => {
  exampleSpend = true;
  monthly.value = exampleButton.dataset.exampleSpend || '';
  receiptState();
});
monthly.addEventListener('input', () => {
  exampleSpend = false;
});
function receiptState() {
  $('.receipt-sub').textContent = exampleSpend
    ? 'ILLUSTRATIVE SPENDING'
    : 'RECURRING SPEND';

  const spending = clamp(Number(monthly.value) || 0, 0, 10000000),
    spend = spending * months,
    hasQuote = quote.value !== '' && quote.validity.valid,
    hasRetained = keep.value !== '' && keep.validity.valid,
    hasSpend = monthly.value !== '' && monthly.validity.valid;
  let result = '',
    assumption = '';
  if (hasQuote && hasRetained && hasSpend) {
    const difference =
      spend - (Number(quote.value) + Number(keep.value) * months);
    result =
      difference >= 0
        ? 'Potential saving over this period: ' + currency(difference) + '.'
        : 'Additional cost over this period: ' + currency(-difference) + '.';
    assumption =
      'Screen quote: ' +
      currency(Number(quote.value)) +
      '; retained monthly spend including upkeep: ' +
      currency(Number(keep.value)) +
      '. ' +
      result;
  } else if (hasSpend)
    result =
      'Recurring spend over ' + months + ' months: ' + currency(spend) + '.';
  else if (monthly.value !== '')
    result = 'Enter monthly spending from KSh 0 to KSh 10,000,000.';
  if (hasQuote && hasRetained && hasSpend) {
    const monthlyReduction = spending - Number(keep.value);
    if (monthlyReduction > 0) {
      const breakEven = Math.ceil(Number(quote.value) / monthlyReduction);
      result +=
        ' Break-even at these amounts: ' +
        breakEven +
        ' month' +
        (breakEven === 1 ? '' : 's') +
        '.';
    }
  }
  if (exampleSpend) result = 'Example monthly spending. ' + result;
  $('#savings-result').textContent = result;
  $('[data-slip-month]').textContent = currency(spending);
  $('[data-slip-total]').textContent = currency(spend);
  $('[data-slip-main]').textContent = currency(spend);
  $('[data-printer-total]').textContent = currency(spend);
  $('[data-slip-period]').textContent = months + ' months';
  $('[data-receipt]').closest<HTMLElement>('.printer-stage')!.dataset.sky =
    String(months);
  share.href = whatsappUrl(
    'Hello MOSPRO, I would like to compare a fitted screen quote with my recurring spend. ' +
      (hasSpend
        ? (exampleSpend ? 'Example monthly products: ' : 'Monthly products: ') +
          currency(spending) +
          '. Over ' +
          months +
          ' months: ' +
          currency(spend) +
          '. '
        : 'Please help me estimate costs. ') +
      (assumption || 'Please confirm the fitted cost.') +
      ' My area: ',
  );
  if (!hasSpend) share.hidden = true;
  tear.hidden = false;
}
[monthly, quote, keep].forEach((input) =>
  input.addEventListener('input', () => {
    share.hidden = true;
    tear.hidden = false;
    receiptState();
  }),
);
$$('[data-months]').forEach((b) =>
  b.addEventListener('click', () => {
    months = Number(b.dataset.months);
    $$('[data-months]').forEach((x) =>
      x.setAttribute('aria-pressed', String(x === b)),
    );
    share.hidden = true;
    receiptState();
  }),
);
function tearOff(event: Event) {
  if (tearTimer) return;
  if (monthly.value === '' || !monthly.validity.valid) {
    monthly.focus();
    $('#savings-result').textContent =
      'Enter your monthly spending to print your comparison.';
    return;
  }
  unlockMaterialAudio();
  playMaterialSound('paper');
  tactile('paper', event);
  receipt.style.transform = '';
  receipt.classList.add('falling');
  tearTimer = window.setTimeout(
    () => {
      receipt.classList.remove('falling');
      receipt.classList.add('reprinting');
      tear.hidden = true;
      share.hidden = false;
      tearTimer = 0;
      window.setTimeout(() => receipt.classList.remove('reprinting'), 600);
    },
    420,
  );
}
tear.addEventListener('click', tearOff);
let pullY = 0;
receipt.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  receipt.setPointerCapture(e.pointerId);
  pullY = e.clientY;
});
receipt.addEventListener('pointermove', (e) => {
  if (receipt.hasPointerCapture(e.pointerId)) {
    const dy = clamp(e.clientY - pullY, 0, 85);
    receipt.style.transform =
      'translateY(' + dy * 0.48 + 'px) rotate(' + dy * 0.08 + 'deg)';
  }
});
receipt.addEventListener('pointerup', (e) => {
  if (!receipt.hasPointerCapture(e.pointerId)) return;
  if (e.clientY - pullY > 28) tearOff(e);
  receipt.style.transform = '';
});
receipt.addEventListener('pointercancel', () => (receipt.style.transform = ''));
receiptState();
const gallery = $<HTMLDialogElement>('#gallery-dialog'),
  shots = $$<HTMLButtonElement>('[data-gallery-index]');
let photo = 0;
function openGallery(i: number) {
  photo = (i + shots.length) % shots.length;
  const b = shots[photo],
    img = $<HTMLImageElement>('img', gallery);
  img.src = b.dataset.src!;
  img.alt = b.dataset.title!;
  $('p', gallery).textContent = b.dataset.title + ' · ' + b.dataset.status;
  if (!gallery.open) gallery.showModal();
}
shots.forEach((b, i) => b.addEventListener('click', () => openGallery(i)));
$$('[data-lightbox-way]').forEach((b) =>
  b.addEventListener('click', () =>
    openGallery(photo + Number(b.dataset.lightboxWay)),
  ),
);
gallery.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') openGallery(photo + 1);
  if (e.key === 'ArrowLeft') openGallery(photo - 1);
});
$$('[data-review-button]').forEach((b) =>
  b.addEventListener('click', () => {
    $$('[data-review]').forEach(
      (q) => (q.hidden = q.dataset.review !== b.dataset.reviewButton),
    );
    $$('[data-review-button]').forEach((x) =>
      x.setAttribute('aria-pressed', String(x === b)),
    );
  }),
);
const island = $('.island-picture'),
  habFacts: Record<string,string> = {
    garden: 'Look along leaves for small garden insects. The Nairobi fly is a beetle.',
    water: 'Standing water can provide a breeding place for mosquitoes. Check containers around the garden.',
    light: 'Moths often gather around outdoor lights. A screened opening lets you keep the room open.',
  };
$$('[data-habitat]').forEach((b) =>
  b.addEventListener('click', () => {
    const fact = habFacts[b.dataset.habitat!];
    island.dispatchEvent(new CustomEvent('habitat:focus', {detail: b.dataset.habitat}));
    $('.habitat-fact').textContent = fact;
    $('.hab-reset').hidden = false;
    $$('[data-habitat]').forEach((x) =>
      x.setAttribute('aria-pressed', String(x === b)),
    );
  }),
);
$('.hab-reset').addEventListener('click', () => {
  island.dispatchEvent(new CustomEvent('habitat:focus', {detail:'all'}));
  $('.habitat-fact').textContent = '';
  $('.hab-reset').hidden = true;
  $$('[data-habitat]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
});
const sceneVisibility = new IntersectionObserver((entries) => {
  for (const entry of entries)
    entry.target.classList.toggle('in-frame', entry.isIntersecting);
});
[$('#home-at-rest'), lifePane, room].forEach((el) =>
  sceneVisibility.observe(el),
);
scrollScenes();

// Only settle a nearly aligned landscape after a deliberate desktop scroll.
let lastWheel = 0;
window.addEventListener(
  'wheel',
  () => {
    lastWheel = performance.now();
  },
  { passive: true },
);
window.addEventListener('scrollend', () => {
  if (
    !matchMedia('(pointer:fine)').matches ||
    performance.now() - lastWheel > 450
  )
    return;
  const r = life.getBoundingClientRect();
  if (r.top > 0 || r.bottom < innerHeight) return;
  const value = withinScene(life, lifePane),
    stop = Math.round(value * 3) / 3;
  if (Math.abs(value - stop) > 0.004 && Math.abs(value - stop) < 0.026) {
    lastWheel = 0;
    window.scrollTo({
      top: scrollY + r.top + (life.offsetHeight - lifePane.offsetHeight) * stop,
      behavior: 'smooth',
    });
  }
});
const revealTiming = { duration: 650, easing: 'cubic-bezier(.333333,1,.666667,1)' };
const headingReveal = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    headingReveal.unobserve(entry.target);
    entry.target.animate([
      { transform: 'translateY(18px)', opacity: 0.35 },
      { transform: 'translateY(0)', opacity: 1 },
    ], revealTiming);
  }
}, {threshold: 0.1});
for (const el of $$('.section-lead,.journal-top,.reviews,.island-layout > div:first-child'))
  headingReveal.observe(el);

const photoReveal = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    photoReveal.unobserve(entry.target);
    entry.target.animate([
      { clipPath: 'inset(0 13% 0 0 round 8px)' },
      { clipPath: 'inset(0 0% 0 0 round 8px)' },
    ], { ...revealTiming, fill: 'forwards' });
  }
});
for (const el of $$('.gallery-rail img')) photoReveal.observe(el);
