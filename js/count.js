// «1, 2, 3, ¡ya!»: la misma cuenta en toda la app antes de algo con tiempo. En el «¡ya!» se empieza.
import { playTone, toneClock } from './audio.js';
import { t } from './i18n.js';

let box = null, gone = 0;
export function hideBeat() { clearTimeout(gone); box?.remove(); box = null; }
// n: 1, 2, 3, o 0 para el «¡ya!»
export function showBeat(n, host = document.querySelector('.les-guide, #card') || document.body) {
  hideBeat();
  const r = host.getBoundingClientRect();
  box = document.createElement('div'); box.className = 'cuenta' + (n ? '' : ' ya'); box.setAttribute('role', 'status'); box.textContent = n || t('count.go');
  box.style.left = r.left + r.width / 2 + 'px'; box.style.top = Math.min(innerHeight - 90, Math.max(90, (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2)) + 'px';
  document.body.append(box); gone = setTimeout(hideBeat, n ? 1500 : 620);
}
export const beatSound = (n, at = 0) => playTone(n ? 900 : 1350, .09, n ? .2 : .26, at);

// para lo que no lleva compás (carrera, contrarreloj). Devuelve false si te fuiste antes de terminar
export async function countIn(alive = () => true, host) {
  toneClock();
  for (const n of [1, 2, 3, 0]) {
    if (!alive()) { hideBeat(); return false; }
    showBeat(n, host); beatSound(n); if (n) await new Promise(r => setTimeout(r, 650));
  }
  return true;
}
