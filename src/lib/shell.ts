import { tactile } from './haptics';
import { installControlMotion } from './control-motion';
import { installMusic } from './music';

const header = document.querySelector<HTMLElement>('.site-header')!;
const updateHeader = () => header.classList.toggle('scrolled', scrollY > 32);
updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });
const mobile = document.querySelector<HTMLDialogElement>('#mobile-menu')!;
const mobileTrigger =
  document.querySelector<HTMLButtonElement>('#mobile-trigger')!;
mobileTrigger.addEventListener('click', () => {
  mobile.showModal();
  mobileTrigger.setAttribute('aria-expanded', 'true');
});
document
  .querySelector('#close-mobile')
  ?.addEventListener('click', () => mobile.close());
mobile.addEventListener('close', () => {
  mobileTrigger.setAttribute('aria-expanded', 'false');
  mobileTrigger.focus();
});
const categoriesButton = document.querySelector<HTMLButtonElement>('#categories-trigger')!;
const categoriesMenu = document.querySelector<HTMLElement>('#category-menu')!;
function setCategoriesOpen(open: boolean) {
  categoriesMenu.hidden = !open;
  categoriesButton.setAttribute('aria-expanded', String(open));
}
categoriesButton.addEventListener('click', () => setCategoriesOpen(categoriesMenu.hidden));
document.addEventListener('pointerdown', (event) => {
  if (!(event.target as Element).closest('.nav-products')) setCategoriesOpen(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !categoriesMenu.hidden) {
    setCategoriesOpen(false);
    categoriesButton.focus();
  }
});

const root = document.documentElement;
const audioButtons = document.querySelectorAll<HTMLButtonElement>('[data-audio-toggle]');
function refreshAudioButtons() {
  for (const button of audioButtons) {
    const key = button.dataset.audioToggle!;
    const on = root.dataset[key] === 'on';
    const label = key === 'music' ? 'background music' : 'sound effects';
    button.setAttribute('aria-pressed', String(on));
    button.title = (on ? 'Mute ' : 'Unmute ') + label;
  }
}
function notifyAudioChange() {
  refreshAudioButtons();
  window.dispatchEvent(new Event('mospro:preferences'));
}
for (const button of audioButtons) {
  const key = button.dataset.audioToggle!;
  button.addEventListener('click', () => {
    const next = root.dataset[key] === 'on' ? 'off' : 'on';
    root.dataset[key] = next;
    try {
      localStorage.setItem('mospro:' + key, next);
    } catch {}
    notifyAudioChange();
  });
}
function readSavedAudio() {
  try {
    for (const key of ['sound', 'music']) {
      root.dataset[key] = localStorage.getItem('mospro:' + key) === 'off' ? 'off' : 'on';
    }
  } catch {}
  notifyAudioChange();
}
window.addEventListener('storage', (event) => {
  if (!event.key || event.key === 'mospro:sound' || event.key === 'mospro:music') readSavedAudio();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) readSavedAudio();
});
refreshAudioButtons();
installMusic();
installControlMotion();

if (document.querySelector('main')) {
  import('./cursor').then(({ installSwarm }) => installSwarm());
}


// Let material demonstrations supply feedback at their own physical milestones.
document.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return;
  const control = event.target.closest('button, a[href], summary, [role="button"]');
  if (!control || control.matches(':disabled, [aria-disabled="true"], [data-pull], [data-reset], [data-compare], #tear-receipt, [data-orbit-surface]')) return;
  tactile('latch', event);
}, {capture: true});
