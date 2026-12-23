// «Tu personaje»: se ve de cerca en su isla mientras lo vistes. Arriba escoges la prenda y abajo
// salen sus colores, cada uno dibujado como la prenda (la piel, con círculos).
import { LOOK, look, wear } from '../character.js';
import { show } from '../shell.js';
import { handsOn } from '../hands.js';
import { whereAmI } from '../course.js';
import { face } from '../islands.js';
import { t } from '../i18n.js';

const name = k => t({ quien: 'me.quien', pelo: 'me.pelo', piel: 'me.piel', camisa: 'me.camisa', short: look().quien ? 'me.falda' : 'me.short', gorro: 'me.gorro', uke: 'me.uke' }[k]);
const svg = (box, x) => `<svg viewBox="${box}" aria-hidden="true"><g class="borde">${x}</g></svg>`;
const DRAW = {
  camisa: ([c]) => svg('4 7 56 52', `<path d="M22 9L5 19l7 15l7-3v24q13 3 26 0V31l7 3l7-15L42 9q-10 9-20 0z" fill="${c}"/><path d="M22 9q10 9 20 0l4 2.500q-14 13-28 0z" fill="#12343b" opacity=".16"/>`),
  short: ([c]) => svg('9 10 46 43', `<path d="M14 12h36l6 38q-10 4-21 1l-3-19l-3 19q-11 3-21-1z" fill="${c}"/><path d="M14 12h36l1.200 7H12.800z" fill="#12343b" opacity=".18"/><path d="M32 19v13" stroke="#12343b" stroke-opacity=".25" stroke-width="2"/>`),
  falda: ([c]) => svg('9 10 46 43', `<path d="M19 12h26l9 37q-22 6-44 0z" fill="${c}"/><path d="M19 12h26l1.500 7h-29z" fill="#12343b" opacity=".18"/>`),
  pelo: ([c, d]) => svg('8 6 48 50', `<path d="M14 30Q10 48 15 54Q24 52 23 34h18Q40 52 49 54Q54 48 50 30Q48 8 32 8T14 30z" fill="${d}"/><path d="M14 32Q14 8 32 8t18 24Q44 22 32 22T14 32z" fill="${c}"/>`),
  gorro: ([c, d]) => svg('1 11 62 42', `<path d="M2 42q30-13 60 0q-5 9-30 8T2 42z" fill="${d}"/><path d="M15 40q1-27 17-27t17 27q-17-6-34 0z" fill="${c}"/><path d="M15 40q17-6 34 0l.4-6q-17.400-6-34.800 0z" fill="var(--yo-camisa)"/>`),
  uke: ([c, d]) => svg('5 5 54 54', `<g transform="rotate(40 32 32)"><path d="M28.500 6h7v28h-7z" fill="${d}"/><path d="M26-5h12l-1.500 12h-9z" fill="${d}"/><path d="M32 27c8-2 13 3 12 9c-.7 4 .3 5.500 2.500 9c5 9-2 20-14.500 20S12.500 54 17.500 45c2.200-3.500 3.200-5 2.500-9c-1-6 4-11 12-9z" fill="${c}" stroke="${d}" stroke-width="2"/><circle cx="32" cy="43" r="5" fill="${d}"/><path d="M26.500 56h11" stroke="${d}" stroke-width="3" stroke-linecap="round"/></g>`),
};
const person = i => `<span class="me-who" data-yo="${LOOK.quien[i][0]}">${face}</span>`;
const art = (k, i) => k === 'quien' ? person(i) : k === 'short' && look().quien ? DRAW.falda(LOOK.short[i]) : k === 'piel' ? `<i style="--c:${LOOK.piel[i][0]}"></i>` : DRAW[k](LOOK[k][i]);

export function renderMe(el) {
  let part = 'quien';
  return show(el, { close: true, tall: true, parts: p => p.querySelectorAll('.me-panel > *'), draw: (panel, world) => {
    world.close(whereAmI());
    panel.innerHTML = `<div class="me-panel"><h2>${t('me.title')}</h2>
      <div class="me-parts" role="tablist" aria-label="${t('me.parts')}">${Object.keys(LOOK).map(k => `<button role="tab" data-part="${k}"><span></span><em>${name(k)}</em></button>`).join('')}</div>
      <div class="me-cols" role="radiogroup"></div>
      <div class="me-foot"><a class="go-btn" href="#/inicio">${t('me.done')}</a><button class="les-skip" id="dice">${t('me.random')}</button></div></div>`;
    const cols = panel.querySelector('.me-cols');
    const paint = () => {
      const n = look();
      panel.querySelectorAll('[data-part]').forEach(b => { const k = b.dataset.part; b.setAttribute('aria-selected', k === part); b.querySelector('em').textContent = name(k); b.firstChild.innerHTML = art(k, n[k]); });
      cols.querySelectorAll('[data-i]').forEach(b => b.setAttribute('aria-checked', n[part] === +b.dataset.i));
    };
    const open = k => {
      part = k; cols.dataset.k = k; cols.setAttribute('aria-label', name(k));
      cols.innerHTML = LOOK[k].map((_, i) => `<button role="radio" data-i="${i}" aria-label="${k === 'quien' ? t(i ? 'me.ella' : 'me.el') : t('me.color', { what: name(k), n: i + 1 })}">${art(k, i)}${k === 'quien' ? `<b>${t(i ? 'me.ella' : 'me.el')}</b>` : ''}</button>`).join('');
      cols.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { wear({ [part]: +b.dataset.i }); paint(); world.cheer(); });
      paint();
    };
    panel.querySelectorAll('[data-part]').forEach(b => b.onclick = () => open(b.dataset.part));
    panel.querySelector('#dice').onclick = () => { const l = look(); wear(Object.fromEntries(Object.keys(LOOK).filter(k => k !== 'quien').map(k => { let i; do i = Math.floor(Math.random() * LOOK[k].length); while (i === l[k]); return [k, i]; }))); paint(); world.cheer(); };
    open(part);
    const hands = handsOn({ host: () => panel.querySelector('.me-panel'), first: () => panel.querySelector('.go-btn'), items: () => [...panel.querySelectorAll('.me-foot > *, .me-parts button, .me-cols button')] });
    return () => hands.stop();
  } });
}
