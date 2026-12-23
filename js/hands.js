// Manejar una pantalla entera sin soltar el ukulele: la cuerda La (A) pasa a la opción siguiente, la Sol (G) a
// la anterior, y los dos acordes que se ven abren la que está marcada. Si no has marcado nada, la principal.
import { noteWatcher, micLevel } from './audio.js';
import { pairOf, listenPair, mic } from './cue.js';
import { icon } from './icons.js';
import { toast } from './ui.js';
import { play } from './sfx.js';
import { ask } from './ask.js';
import { fingerDiagram } from './course.js';
import { t } from './i18n.js';

const NEXT = [69], BACK = [67], REST = 15000; // al rato sin tocar nada vuelve a quedar lista la principal
const shown = x => x?.isConnected && !x.disabled && x.checkVisibility?.({ visibilityProperty: true }) !== false && x.getClientRects().length > 0 && !x.closest('[inert]');

// items(): lo que se puede abrir, en orden; first(): la opción principal; host(): dónde va la señal
// Encender el micrófono es lo primero de la app: un botón grande en medio del mapa que se usa una vez y se va
let later = false; // si el navegador no lo dejó, no insiste hasta la próxima vez que abras la app
function micButton(root, turnOn) {
  const panel = root.querySelector('.today-panel'); let b = null;
  const place = () => { if (!b) return; const side = panel.offsetLeft > 0, low = side ? Math.min(root.clientHeight, innerHeight - root.offsetTop) : panel.offsetTop; b.style.left = (side ? panel.offsetLeft : root.clientWidth) / 2 + 'px'; b.style.top = (60 + low) / 2 + 'px'; };
  const see = () => {
    if (!mic.known || mic.ok || later) { b?.remove(); b = null; return; }
    if (b) return;
    b = document.createElement('button'); b.type = 'button'; b.className = 'mic-mapa'; b.innerHTML = `${icon('mic')}<span>${t('hands.turnOn')}<small>${t('hands.why')}</small></span>`; root.append(b); place();
    b.onclick = async () => { b.disabled = true; await turnOn(); if (!mic.ok) { later = true; toast(t('hands.denied'), 5000); } see(); };
  };
  const size = new ResizeObserver(place); size.observe(panel); size.observe(root); addEventListener('uke-mic', see); see();
  return () => { size.disconnect(); removeEventListener('uke-mic', see); b?.remove(); };
}

// Cómo se maneja: se muestra sola la primera vez que el micrófono escucha en «Inicio», y siempre desde el enlace
const TOLD = 'mi-ukulele-manos';
export function explain(two = ['C', 'Am']) {
  localStorage.setItem(TOLD, '1');
  const row = (pic, k) => `<li><span class="como-d">${pic}</span><span>${t(k)}</span></li>`, str = n => `<b class="como-c">${n}</b>`;
  return ask(t('hands.how.title'), t('hands.how.text'), `<ul class="como">${row(str('A'), 'hands.how.next')}${row(str('G'), 'hands.how.back')}${row('<i class="como-m"></i>', 'hands.how.mark')}${row(two.map(c => `<span class="toca-c"><b>${c}</b>${fingerDiagram(c)}</span>`).join(''), 'hands.how.open')}</ul><p>${t('hands.how.lesson')}</p>`, t('hands.how.ok'));
}

export function handsOn({ items, first, host, seed = 0, label = 'hands.open', map = null }) {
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
    const tip = document.createElement('p'); tip.innerHTML = `${t('hands.tip')} <button type="button" class="linkish">${t('hands.how')}</button>`; tip.querySelector('button').onclick = () => explain(two); wrap.append(tip);
    if (map) setTimeout(() => { if (live && mic.ok && box?.classList.contains('oye') && !document.querySelector('.welcome') && !localStorage.getItem(TOLD)) explain(two); }, 2200); // la primera vez se explica solo
    cue = listenPair(box, two, open, { patience: 8000, label, cue: 'hands.cue', wait: 900, invite: true });
  }
  const loop = now => {
    raf = requestAnimationFrame(loop); if (now - last < 33) return; last = now;
    if (micLevel() == null || document.hidden || !box?.classList.contains('oye') || document.querySelector('.welcome:not(.mini), .settings-pop')) return;
    const a = up(NEXT), g = down(BACK); if (a) move(1); else if (g) move(-1);
  };
  arm(); raf = requestAnimationFrame(loop); const noButton = map && micButton(map, () => box?.onclick?.());
  return { arm, stop() { live = false; cancelAnimationFrame(raf); mark(null); cue?.stop(); noButton?.(); } };
}
