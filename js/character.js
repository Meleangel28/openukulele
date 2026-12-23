// Tu personaje: qué colores lleva. Se guardan con tus datos (state.me) y se ponen como variables de
// CSS en la página, así cambia en todas partes a la vez.
import { state, save } from './store.js';

// piel y sombrero llevan dos tonos: el de luz y el de sombra. El ukulele también: la madera, y el
// mástil, la boca y el borde, siempre en un tono que se distinga
export const LOOK = {
  quien: [['el'], ['ella']],
  piel: [['#f6d2b1', '#e7ba94'], ['#e6b587', '#d39f70'], ['#d09a6a', '#bb8454'], ['#b97a4f', '#a86a43'], ['#8d5a3b', '#7a4b30'], ['#69422c', '#583522']],
  pelo: [['#3b2418', '#2a180f'], ['#1f1a1d', '#120e10'], ['#7a4a26', '#5f3719'], ['#b5562c', '#94421f'], ['#e0b04e', '#c4933a'], ['#a9a7ab', '#8b898e']],
  camisa: [['#f2613f'], ['#ffd34f'], ['#3f9f58'], ['#2f8fd0'], ['#8a5fc0'], ['#ee7fa8'], ['#ffffff'], ['#2b3350']],
  short: [['#1f6f86'], ['#2b3350'], ['#b5482f'], ['#3f8a5a'], ['#d9a63a'], ['#7a5aa6'], ['#8a8f98'], ['#f3efe6']],
  gorro: [['#f7d57c', '#f0c25a'], ['#fff4dc', '#ead9b4'], ['#c98a52', '#b07440'], ['#ff8f70', '#e8714f'], ['#7fd0c4', '#5fb8ab'], ['#7d8bd0', '#6473bd'], ['#f4a6c0', '#e388a8'], ['#4a4f63', '#383d50']],
  uke: [['#e6a443', '#6b3d22'], ['#c07238', '#43200f'], ['#6b3f2a', '#e3b67c'], ['#f2613f', '#5c1f12'], ['#2fa9bf', '#123f4b'], ['#7fbf5a', '#2a5227'], ['#f08fb0', '#7d2a4b'], ['#f7ecd2', '#8a5230']],
};
const START = { quien: 0, pelo: 0, piel: 3, camisa: 0, short: 0, gorro: 0, uke: 0 };
export const look = () => Object.fromEntries(Object.keys(LOOK).map(k => [k, LOOK[k][state.me?.[k]] ? state.me[k] : START[k]]));
export function wear(change) {
  if (change) { state.me = { ...look(), ...change }; save(); }
  const now = look(), css = document.documentElement.style;
  document.documentElement.dataset.yo = LOOK.quien[now.quien][0];
  for (const k in LOOK) if (k !== 'quien') LOOK[k][now[k]].forEach((c, i) => css.setProperty(`--yo-${k}${i ? 2 : ''}`, c));
}
