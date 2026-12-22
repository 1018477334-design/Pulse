'use strict';
const PulseTheme = (() => {
  const root = document.documentElement;
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const read = (key) => { try { return localStorage.getItem('pulse.' + key); } catch { return null; } };
  const save = (key, value) => { try { localStorage.setItem('pulse.' + key, value); } catch {} };
  let choice = read('appearance');
  if (!['light', 'dark', 'system'].includes(choice)) choice = 'dark';
  function apply(mode) {
    const next = mode === 'system' ? (scheme.matches ? 'dark' : 'light') : mode;
    const changed = root.dataset.theme !== next;
    choice = mode;
    root.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]').content = next === 'dark' ? '#0d0e10' : '#f8f7f3';
    if (changed) window.dispatchEvent(new CustomEvent('tonechange',{detail:next}));
  }
  apply(choice);
  scheme.addEventListener('change', () => { if (choice === 'system') apply(choice); });
  return {read, save, reduced, get mode() {return choice;}, set(mode) { save('appearance',mode); apply(mode); }};
})();
