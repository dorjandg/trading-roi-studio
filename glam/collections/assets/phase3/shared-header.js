/* Shared compact controls. No network, catalogue, or staff mutation calls. */
(() => {
  'use strict';
  const root = document.documentElement;
  const get = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const set = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const theme = document.getElementById('glamCompactTheme');
  if (theme) {
    const apply = (mode) => {
      root.dataset.glamAppearance = mode;
      root.style.colorScheme = mode;
      theme.textContent = mode === 'dark' ? '☀' : '☾';
      theme.setAttribute('aria-label', mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      theme.title = mode === 'dark' ? 'Light mode' : 'Dark mode';
      theme.setAttribute('aria-pressed', String(mode === 'light'));
    };
    apply(get('glam-theme') === 'light' ? 'light' : 'dark');
    theme.addEventListener('click', () => {
      const mode = root.dataset.glamAppearance === 'dark' ? 'light' : 'dark';
      set('glam-theme', mode);
      apply(mode);
    });
    window.addEventListener('storage', e => { if (e.key === 'glam-theme') apply(e.newValue === 'light' ? 'light' : 'dark'); });
  }
  const trigger = document.getElementById('glamCompactLanguage');
  if (!trigger) return;
  const menu = document.getElementById('glamCompactOptions');
  const select = document.getElementById('catalogLanguage');
  const choices = Array.from(menu.querySelectorAll('[data-glam-language]'));
  const normal = lang => ['en','sq','it'].includes(lang) ? lang : 'en';
  const display = lang => {
    lang = normal(lang);
    trigger.textContent = (lang === 'sq' ? 'AL' : lang.toUpperCase()) + ' ▾';
    choices.forEach(b => b.setAttribute('aria-current', String(b.dataset.glamLanguage === lang)));
  };
  const applyLanguage = (lang, persist) => {
    lang = normal(lang);
    if (select) {
      if (select.value !== lang) {
        select.value = lang;
        select.dispatchEvent(new Event('change', {bubbles:true}));
      }
    } else {
      root.lang = lang;
      document.dispatchEvent(new CustomEvent('glam:public-language', {detail:lang}));
    }
    if (persist) set('glam-language', lang);
    display(lang);
  };
  const open = state => { menu.hidden = !state; trigger.setAttribute('aria-expanded', String(state)); };
  applyLanguage(select ? select.value : get('glam-language'), false);
  select?.addEventListener('change', () => display(select.value));
  trigger.addEventListener('click', () => open(menu.hidden));
  choices.forEach(b => b.addEventListener('click', () => { applyLanguage(b.dataset.glamLanguage, true); open(false); trigger.focus(); }));
  document.addEventListener('click', e => { if (!e.target.closest('.glam-compact-picker')) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { open(false); trigger.focus(); } });
})();
