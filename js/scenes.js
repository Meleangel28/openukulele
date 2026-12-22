// La franja de playa que va arriba en Afinador, Canciones, Acordes y Juego, con tu personaje.
// Los movimientos están en css/playa.css.
import { me } from './islands.js';

const svg = (cls, w, h, body) => `<svg class="${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}</svg>`;
const FROND = '<path d="M0 0Q-34-30-74-6Q-38-14 0 0zM0 0Q-30-50-70-46Q-28-34 0 0zM0 0Q-6-52 16-74Q18-34 0 0zM0 0Q36-46 74-34Q34-28 0 0zM0 0Q40-16 72 12Q32-2 0 0z" fill="var(--i-leaf)"/>';
const palm = svg('pl-palm', 170, 190, `<ellipse cx="86" cy="182" rx="34" ry="6" fill="#12343b" opacity=".16"/><path d="M78 182Q74 120 92 70l9 2Q88 122 94 182z" fill="var(--i-trunk)"/><path d="M78 160l15-3M78 138l14-3M81 116l13-2M86 94l12-1" stroke="var(--i-roof)" stroke-width="3" opacity=".55"/><g transform="translate(97 74)"><g class="pl-frond">${FROND}</g><circle cx="-6" cy="5" r="7" fill="var(--i-rock)"/><circle cx="7" cy="7" r="7" fill="var(--i-rock2)"/></g>`);
const fire = svg('pl-fire', 90, 100, `<ellipse cx="45" cy="90" rx="38" ry="7" fill="#12343b" opacity=".16"/><g class="pl-flame"><path d="M45 14q24 26 22 46a22 22 0 0 1-44 0q0-14 10-22q2 10 7 12q-3-20 5-36z" fill="var(--i-lava)"/><path d="M46 42q13 13 11 25a12 12 0 0 1-24 0q1-9 6-13q1 6 4 6q-1-9 3-18z" fill="#ffd34f"/></g><path d="M14 82l60-14M16 68l60 16" stroke="var(--i-trunk)" stroke-width="10" stroke-linecap="round"/>`);
const note = '<path d="M8 24a6 5-20 1 0 6-2V6q8 2 8 9q6-10-10-17z" fill="currentColor"/>';
const notes = `<span class="pl-notes">${[1, 2, 3].map(() => svg('', 24, 30, note)).join('')}</span>`;
const crab = svg('pl-crab', 90, 60, '<g fill="none" stroke="#e0502f" stroke-width="5" stroke-linecap="round"><path class="pl-legs" d="M24 42l-10 12M32 46l-6 11M58 46l6 11M66 42l10 12"/><path d="M22 34Q8 30 10 18M68 34q14-4 12-16"/></g><path d="M4 18q0-12 10-12l-3 8l8-3q0 12-9 12zM86 18q0-12-10-12l3 8l-8-3q0 12 9 12z" fill="var(--coral)"/><ellipse cx="45" cy="36" rx="25" ry="16" fill="var(--coral)"/><path d="M38 24v-9M52 24v-9" stroke="#e0502f" stroke-width="4"/><circle cx="38" cy="13" r="6" fill="#fff"/><circle cx="52" cy="13" r="6" fill="#fff"/><circle cx="39" cy="13" r="3" fill="#24130c"/><circle cx="51" cy="13" r="3" fill="#24130c"/><path d="M39 38q6 6 12 0" fill="none" stroke="#24130c" stroke-width="2.500" stroke-linecap="round"/>');
const ball = `<span class="pl-ball">${svg('', 60, 60, '<circle cx="30" cy="30" r="28" fill="#fff"/><path d="M30 30L30 2A28 28 0 0 1 54 16zM30 30L54 44A28 28 0 0 1 30 58z" fill="var(--coral)"/><path d="M30 30L6 44A28 28 0 0 1 6 16z" fill="#2f8fd0"/><circle cx="30" cy="30" r="5" fill="#ffd34f"/>')}</span>`;
const post = `<span class="pl-post">${svg('', 120, 130, '<ellipse cx="60" cy="122" rx="30" ry="6" fill="#12343b" opacity=".16"/><path d="M53 60h14v62H53z" fill="var(--i-trunk)"/><path d="M8 14q52-6 104 0q3 28 0 56q-52 5-104 0q-3-28 0-56z" fill="var(--i-roof)"/><path d="M16 22q44-5 88 0q2 20 0 40q-44 4-88 0q-2-20 0-40z" fill="#fff4dc"/>')}<b id="plSay">♪</b></span>`;
const flag = svg('pl-flag', 60, 140, '<path d="M12 8h7v128h-7z" fill="var(--i-trunk)"/><path class="pl-cloth" d="M19 12q14-6 36 2l-10 13l10 13q-20-7-36-1z" fill="var(--flag, var(--coral))"/>');
const clouds = '<i class="pl-cloud"></i><i class="pl-cloud b"></i>';
const waves = `<span class="pl-waves">${svg('', 240, 20, '<path d="M0 10q15-12 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0" fill="none" stroke="var(--i-foam)" stroke-width="3" stroke-linecap="round" opacity=".55"/>').repeat(8)}</span>`;
const you = `<span class="pl-me">${me}</span>`;
const PROPS = { canciones: you + notes + fire, acordes: post + you, juego: ball + you + crab };

export const tabHead = (kind, title) => `<header class="playa playa-${kind}"><i class="pl-sun"></i>${clouds}<i class="pl-sea"></i>${waves}<i class="pl-sand"></i><div class="pl-in"><h2>${title}</h2><div class="pl-props">${PROPS[kind]}${palm}</div></div></header>`;
// un poco de vida en el mar del afinador: dos peces bajo el agua y, de vez en cuando, una gaviota
const swim = (cls) => `<i class="mar-fish ${cls}">${svg('', 66, 30, '<path d="M54 15C44 2 24 3 14 13L0 3Q5 15 0 27L14 17C24 27 44 28 54 15z" fill="var(--i-deep)"/><circle cx="44" cy="12" r="2" fill="var(--i-foam)"/>')}</i>`;
const gull = `<i class="mar-gull">${svg('', 60, 30, '<path d="M4 16Q16 2 30 16Q44 2 56 16" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')}</i>`;
// el afinador: tu canoa tiene que quedar justo en la bandera
export const race = (low, high) => `<div class="mar"><i class="pl-sun"></i>${clouds}${gull}<i class="pl-sea"></i>${waves}${swim('')}${swim('b')}<div class="mar-goal">${flag}${flag}</div><div class="mar-boat"><span class="pl-me sailing">${me}</span>${notes}</div>${waves.replace('pl-waves', 'pl-waves front')}<small class="mar-l">${low}</small><small class="mar-r">${high}</small></div>`;

// Tu personaje camina por la arena hasta quedar encima de «goal» (sin goal: a su sitio, a la derecha). Si estaba
// caminando, cambia de rumbo desde donde va. En pantallas angostas no hay espacio y se queda en su sitio.
export function walkTo(head, goal, walks) {
  const who = head.querySelector('.pl-me'), title = head.querySelector('h2'); let timer = 0, wide = 0;
  const go = walk => {
    if (!head.offsetWidth) return; // escondida durante la partida
    wide = head.offsetWidth;
    const box = who.getBoundingClientRect(), now = parseFloat(getComputedStyle(who).translate) || 0, home = box.left - now;
    let to = 0;
    if (goal && innerWidth >= 640) {
      const g = goal.getBoundingClientRect();
      to = Math.min(0, Math.max(g.left + g.width / 2 - box.width / 2, title.getBoundingClientRect().right + 18) - home); // sin tapar el título
    }
    const ms = walk && !matchMedia('(prefers-reduced-motion: reduce)').matches && Math.abs(to - now) > 4 ? Math.min(2400, 500 + Math.abs(to - now) * 2.2) : 0;
    clearTimeout(timer); who.classList.toggle('walking', ms > 0);
    who.style.transition = ms ? `translate ${ms}ms cubic-bezier(.35, .1, .5, 1)` : 'none'; who.style.translate = `${to}px 0`;
    if (ms) timer = setTimeout(() => who.classList.remove('walking'), ms);
  };
  go(walks);
  const seen = new ResizeObserver(() => { if (head.offsetWidth !== wide) go(false); }); seen.observe(head);
  document.fonts?.ready.then(() => { if (!walks && head.isConnected) go(false); });
  return () => { seen.disconnect(); clearTimeout(timer); };
}
