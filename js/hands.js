// Manejar una pantalla entera sin soltar el ukulele: la cuerda La (A) pasa a la opción siguiente, la Sol (G) a
// la anterior, y los dos acordes que se ven abren la que está marcada. Si no has marcado nada, la principal.
import { noteWatcher, micLevel } from './audio.js';
import { pairOf, listenPair } from './cue.js';
import { play } from './sfx.js';
import { t } from './i18n.js';

const NEXT = [69], BACK = [67], REST = 15000; // al rato sin tocar nada vuelve a quedar lista la principal
const shown = x => x?.isConnected && !x.disabled && x.checkVisibility?.({ visibilityProperty: true }) !== false && x.getClientRects().length > 0 && !x.closest('[inert]');

// items(): lo que se puede abrir, en orden; first(): la opción principal; host(): dónde va la señal
export function handsOn({ items, first, host, seed = 0, label = 'hands.open' }) {
  let sel = null, cue = null, box = null, wrap = null, live = true, raf = 0, last = 0, rest = 0, seedNow = seed;
  const up = noteWatcher(), down = noteWatcher();
  const mark = x => {
    sel?.classList.remove('marcada'); sel = x; clearTimeout(rest); if (!x) return;
    x.classList.add('marcada'); x.scrollIntoView({ block: 'nearest', inline: 'nearest' }); rest = setTimeout(() => mark(null), REST);
  };
  const move = d => {
    const l = items().filter(shown); if (!l.length) return;
    const i = l.indexOf(shown(sel) ? sel : first()); mark(l[(i + d + l.length) % l.length]); play('tick');
  };
  const open = () => {
    const x = shown(sel) ? sel : first(); if (!x) return;
    clearTimeout(rest); x.click();
    setTimeout(() => { if (live) { if (!shown(sel)) mark(null); else mark(sel); arm(); } }, 80);
  };
  function arm() {
    if (!live) return;
    const place = host(), two = pairOf({ seed: seedNow++, basic: true }); if (!place || !two) return;
    cue?.leave(); wrap?.remove();
    wrap = document.createElement('div'); wrap.className = 'manos'; box = document.createElement('button'); wrap.append(box); place.append(wrap);
    const tip = document.createElement('p'); tip.innerHTML = t('hands.tip'); wrap.append(tip);
    cue = listenPair(box, two, open, { patience: 8000, label, wait: 900, invite: true });
  }
  const loop = now => {
    raf = requestAnimationFrame(loop); if (now - last < 33) return; last = now;
    if (micLevel() == null || document.hidden || !box?.classList.contains('oye') || document.querySelector('.welcome:not(.mini), .settings-pop')) return;
    const a = up(NEXT), g = down(BACK); if (a) move(1); else if (g) move(-1);
  };
  arm(); raf = requestAnimationFrame(loop);
  return { arm, stop() { live = false; cancelAnimationFrame(raf); mark(null); cue?.stop(); } };
}
