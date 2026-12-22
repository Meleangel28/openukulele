// El escenario de «Hoy»: la isla y el panel no se borran al pasar de «Hoy» a una lección o a «Mi
// progreso». La cámara se mueve, el panel se desliza y solo cambia lo que hay adentro.
import { mountWorld, face } from './islands.js';
import { icon } from './icons.js';
import { play } from './sfx.js';
import { t } from './i18n.js';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.3, .75, .25, 1)';

// deja una copia de lo que había, que se va mientras entra lo nuevo
export function ghost(node, dir = 1) {
  if (!node || calm()) return;
  const r = node.getBoundingClientRect(), g = node.cloneNode(true);
  if (!r.width || r.bottom < 0) return;
  g.removeAttribute('id'); g.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); g.querySelectorAll('[role=status], [aria-live]').forEach(x => { x.removeAttribute('role'); x.removeAttribute('aria-live'); });
  g.inert = true; g.setAttribute('aria-hidden', 'true'); g.classList.add('saliendo');
  g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  document.body.append(g);
  g.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `${-46 * dir}px 0` }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished.finally(() => g.remove());
}

// entran una tras otra, desde el lado hacia el que se avanza
export function enter(nodes, dir = 1, wait = 60) {
  if (calm()) return;
  [...nodes].filter(Boolean).forEach((n, i) => n.animate([{ opacity: 0, translate: `${54 * dir}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 460, delay: wait + Math.min(i, 8) * 55, easing: EASE, fill: 'backwards' }));
}

// pétalos de fiesta al terminar una lección
export function petals() {
  play('party', { after: .9 });
  if (calm()) return;
  const box = document.createElement('div'); box.className = 'petals'; box.setAttribute('aria-hidden', 'true');
  const C = ['var(--coral)', '#ffd34f', '#fff', 'var(--i-shallow)', 'var(--i-grass)'];
  for (let i = 0; i < 36; i++) {
    const p = document.createElement('i'), x = Math.random() * 100; p.style.cssText = `left:${x}%;background:${C[i % 5]}`; box.append(p);
    p.animate([{ translate: '0 -8vh', rotate: '0deg' }, { translate: `${(Math.random() - .5) * 26}vw 108vh`, rotate: `${(Math.random() - .5) * 1400}deg` }], { duration: 2200 + Math.random() * 1900, delay: Math.random() * 700, easing: 'cubic-bezier(.3,.2,.6,1)', fill: 'both' });
  }
  document.body.append(box); setTimeout(() => box.remove(), 5000);
}

function open(el) {
  if (el.shell?.root.isConnected) return el.shell;
  el.innerHTML = `<div class="today"><div class="island-map" id="isles"></div><a class="tuyo tuyo-mapa" href="#/personaje" title="${t('me.change')}" aria-label="${t('me.change')}"><i>${face}</i><b>${icon('lapiz')}</b></a><div class="today-panel"></div></div>`;
  const root = el.firstElementChild, map = root.firstElementChild, panel = root.lastElementChild;
  // qué parte de la isla deja ver el panel: al lado o arriba de él, y sin los botones de la isla
  const seen = near => { const side = panel.offsetLeft > 0, top = near ? 0 : side ? 66 : 54; return side ? [0, top, panel.offsetLeft + 14, Math.min(root.clientHeight, innerHeight - root.offsetTop) - top - 8] : [0, top, root.clientWidth, Math.max(60, panel.offsetTop + 8 - top)]; };
  return el.shell = { root, map, panel, world: mountWorld(map, seen, panel), fresh: true };
}

// cambia lo que hay dentro del panel y lo desliza hasta su nuevo tamaño
export function swap(panel, change, parts, dir = 1) {
  const a = panel.getBoundingClientRect(); ghost(panel, dir); change(); const b = panel.getBoundingClientRect();
  if (!calm() && a.top !== b.top) panel.animate([{ translate: `0 ${a.top - b.top}px` }, { translate: '0 0' }], { duration: 420, easing: EASE });
  enter(parts(), dir, 90);
}

// close: la isla queda chica al lado (lección, progreso); con tall, no tanto (tu personaje). draw(panel, world) pone el contenido nuevo
export function show(el, { close = false, lesson = false, tall = false, dir = 1, parts = p => p.children, draw }) {
  const s = open(el), { root, map, panel, world } = s, first = s.fresh; s.fresh = false;
  const p0 = panel.getBoundingClientRect(), m0 = map.getBoundingClientRect();
  if (!first) ghost(panel, dir);
  // en el teléfono la lección esconde las barras: se mide antes y después para moverlo todo junto
  document.documentElement.toggleAttribute('data-leccion', lesson); root.classList.remove('pensum'); root.classList.toggle('close', close); root.classList.toggle('alto', tall);
  scrollTo(0, 0);
  document.querySelector('.petals')?.remove();
  const out = draw(panel, world);
  if (first) {
    if (!calm()) panel.animate([{ opacity: 0, translate: panel.offsetLeft > 0 ? '70px 0' : '0 60px' }, { opacity: 1, translate: '0 0' }], { duration: 600, easing: EASE });
    enter(parts(panel), 1, 160);
  } else if (!calm()) {
    const p1 = panel.getBoundingClientRect(), m1 = map.getBoundingClientRect(), o = { duration: 760, easing: 'cubic-bezier(.45, .05, .2, 1)' };
    panel.animate([{ translate: `${p0.left - p1.left}px ${p0.top - p1.top}px` }, { translate: '0 0' }], o);
    if (Math.abs(m0.top - m1.top) < 90 && m0.top !== m1.top) map.animate([{ translate: `0 ${m0.top - m1.top}px` }, { translate: '0 0' }], o);
    enter(parts(panel), dir, 190);
  }
  return out;
}
