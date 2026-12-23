// La mano izquierda vista por ti (la palma hacia tu cara), con el número de cada dedo como en los diagramas:
// 1 índice, 2 medio, 3 anular, 4 meñique. El pulgar no lleva número: va detrás del mástil.
import { t } from './i18n.js';

const FINGER = [[104, 150, 92, 72], [140, 146, 138, 46], [176, 150, 184, 64], [208, 166, 228, 104]]; // de la palma a la punta
export function handHTML() {
  const cap = s => s[0].toUpperCase() + s.slice(1), names = [1, 2, 3, 4].map(k => cap(t(`finger.${k}`).split(' ')[0]));
  return `<svg class="mano" viewBox="0 0 300 290" role="img" aria-label="${t('lesson.hand.aria')}">
    <g fill="none" stroke="var(--yo-piel2)" stroke-linecap="round"><path d="M96 226Q58 206 40 172" stroke-width="40"/></g>
    <path d="M84 158Q84 134 108 134H204Q230 136 228 172Q226 232 196 252V290H116V256Q82 232 84 158z" fill="var(--yo-piel)"/>
    <g fill="none" stroke="var(--yo-piel)" stroke-width="33" stroke-linecap="round">${FINGER.map(([a, b, c, d]) => `<path d="M${a} ${b}L${c} ${d}"/>`).join('')}<path d="M100 222Q62 202 44 170" stroke-width="33"/></g>
    <path d="M112 172Q130 214 120 246M104 178Q150 160 206 184" fill="none" stroke="var(--yo-piel2)" stroke-width="4" stroke-linecap="round"/>
    ${FINGER.map(([, , x, y], i) => `<circle class="fd-dot" cx="${x}" cy="${y}" r="17"/><text class="mano-n" x="${x}" y="${y + 8}">${i + 1}</text><text class="mano-t" x="${x + [-14, 0, 14, 24][i]}" y="${y - 27}">${names[i]}</text>`).join('')}
    <text class="mano-t" x="34" y="138">${cap(t('finger.0'))}</text></svg>`;
}
