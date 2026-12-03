// Keep magnetic motion inside the link so its hit area and keyboard focus stay put.
export function installControlMotion() {
  const magnetic = '.story-btn,.nav-quote,.wa-btn';
  for (const button of document.querySelectorAll<HTMLElement>(magnetic)) {
    button.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      const rect = button.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      button.style.setProperty('--lean-x', x * 10 + 'px');
      button.style.setProperty('--lean-y', y * 7 + 'px');
    }, { passive: true });
    button.addEventListener('pointerleave', () => {
      button.style.removeProperty('--lean-x');
      button.style.removeProperty('--lean-y');
    });
  }

  const rebounds = new WeakMap<HTMLElement, Animation>();
  document.addEventListener('click', event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const control = event.target.closest<HTMLElement>(
      'button, summary, [role="button"], .story-btn, .nav-quote, .cat-btn, .ed-btn',
    );
    if (!control || control.matches(':disabled,[aria-disabled="true"]')) return;
    rebounds.get(control)?.cancel();
    const rebound = control.animate([
      { scale: '0.96', offset: 0 },
      { scale: '1.014', offset: 0.48 },
      { scale: '0.998', offset: 0.79 },
      { scale: '1', offset: 1 },
    ], { duration: 215, easing: 'ease-out' });
    rebounds.set(control, rebound);
  }, { capture: true });
}
