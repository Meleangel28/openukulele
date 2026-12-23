// El archipiélago de «Hoy»: seis islitas, una por etapa, en un mundo de 3600 × 2700. La cámara mira
// un pedazo de 1200 × 900 (una islita) o el mundo entero (el mapa). Tu personaje camina de lección
// en lección y va en canoa a la isla siguiente. Los colores salen de css/curso.css (día y noche).
import { play, getSound, setSound, LEVELS } from './sfx.js';
import { toast } from './ui.js';
import { icon } from './icons.js';
import { t } from './i18n.js';

const W = 3600, H = 2700;
export const ISLES = [[950, 2250], [2450, 2350], [1050, 1450], [2550, 1560], [1000, 650], [2450, 770]];
const CAM_Y = [-24, -30, -34, -44, -26, -84]; // centro de cada dibujo (con sus palmeras) respecto a la isla
const CAM_Z = [1, 1, 1, .97, 1, .86]; // el volcán es el más grande: la cámara se aleja un poco
// dónde queda cada lección en su isla (desde el centro). El tercer número es hacia qué lado y a qué
// distancia se para tu personaje (si no está, a la izquierda)
const SPOTS = [
  [[-200, 72], [-70, 128], [85, 132], [228, 78], [98, 18], [-62, 2]],
  [[-300, 40], [-165, 78], [20, 88], [100, 130], [205, 0, 74], [15, -92]],
  [[-300, 60], [-190, 105, 74], [-85, 62], [25, 66], [205, 40], [120, -30]],
  [[-270, 70], [-160, 110], [-140, 0], [90, 95, 74], [200, 10], [120, -80]],
  [[-300, 120], [-130, 150], [10, 135], [130, 90, 74], [290, 90], [260, -30]],
  [[-300, 40], [-240, 120], [-50, 165], [130, 155], [260, 80], [230, -20]],
];
const TRAIL = i => l(`M${SPOTS[i].map(p => p.slice(0, 2).join(' ')).join('L')}`, 'step', 9, 'stroke-dasharray="1 20"');

// ---------- lo que se mueve ----------
// Cada cosa viva es un <svg> chiquito aparte: el CSS solo lo desplaza, lo gira, lo estira o lo
// desvanece (eso lo hace la tarjeta gráfica, sin volver a dibujar la isla). Las animaciones están en
// css/curso.css y solo corren en la isla que se está mirando (.live). Medidas: --u = 1 del mundo.
const BOX = [-620, -680, 1240, 1120]; // el recuadro de una isla, desde su centro
let box, over, under;
const n2 = v => +v.toFixed(3);
// todas las clases llevan v- para no chocar con las del resto de la app
const names = c => ['vivo', ...c.split(' ').filter(Boolean).map(x => x.startsWith('i-') ? x : 'v-' + x)].join(' ');
// una pieza: ancla (x, y), su recuadro [izq, arriba, der, abajo] desde el ancla y el dibujo
const geo = (x, y, [a, b, c, d]) => `left:${n2((x + a - box[0]) / box[2] * 100)}%;top:${n2((y + b - box[1]) / box[3] * 100)}%;width:${n2((c - a) / box[2] * 100)}%;height:${n2((d - b) / box[3] * 100)}%;transform-origin:${n2(-a / (c - a) * 100)}% ${n2(-b / (d - b) * 100)}%;`;
const pic = ([a, b, c, d], art) => art && `<svg viewBox="${a} ${b} ${c - a} ${d - b}">${art}</svg>`;
// (va en un <div> porque el navegador no acelera estos movimientos si se aplican al <svg> mismo)
const bit = (cls, x, y, b, art, st = '') => `<div class="${names(cls)}" style="${geo(x, y, b)}${st}">${pic(b, art)}</div>`;
const act = (...a) => { over.push(bit(...a)); return ''; };
const deep = (...a) => { under.push(bit(...a)); return ''; };
// algo que se mueve y además lleva dentro piezas que se mueven (un pájaro que vuela y aletea)
const ride = (cls, st, ...kids) => `<div class="${names('w ' + cls)}" style="${st}">${kids.join('')}</div>`;
const halo = c => `background:radial-gradient(closest-side,var(--i-${c}) 10%,transparent);`;
const T = (d, w = 0) => `--d:${d}s;--w:${-w}s;`;

// ---------- piezas ----------
const g = (x, y, e, s, r = 0) => `<g transform="translate(${x} ${y})${r ? ` rotate(${r})` : ''}${e === 1 ? '' : ` scale(${Array.isArray(e) ? e.join(' ') : e})`}">${s}</g>`;
const f = (d, c, x = '') => `<path d="${d}" fill="var(--i-${c})" ${x}/>`;
const l = (d, c, w, x = '') => `<path d="${d}" fill="none" stroke="var(--i-${c})" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const o = (x, y, r, c, ry = r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="var(--i-${c})"/>`;
// contorno suave que pasa por varios puntos alrededor del centro
function blob(rx, ry, m) {
  const P = m.map((k, i) => { const a = i / m.length * Math.PI * 2; return [rx * k * Math.cos(a), ry * k * Math.sin(a)]; }), n = P.length, q = v => v.toFixed(1);
  return `M${P[0].map(q)}` + P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], c = P[(i + 2) % n]; return `C${q(p[0] + (b[0] - a[0]) / 6)} ${q(p[1] + (b[1] - a[1]) / 6)} ${q(b[0] - (c[0] - p[0]) / 6)} ${q(b[1] - (c[1] - p[1]) / 6)} ${q(b[0])} ${q(b[1])}`; }).join('') + 'z';
}
const base = (m, gx, gy, grx, gry, gm = m) => f(blob(500, 292, m), 'wave', 'opacity=".28"') + f(blob(458, 256, m), 'shallow') + g(0, 16, 1, f(blob(416, 226, m), 'foam'))
  + g(0, 16, 1, f(blob(400, 212, m), 'sand2')) + f(blob(400, 210, m), 'sand') + g(gx, gy + 9, 1, f(blob(grx, gry, gm), 'wood')) + g(gx, gy, 1, f(blob(grx, gry, gm), 'grass'));
const sh = (x, y, r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * .3}" fill="#12343b" opacity=".16"/>`;
const palm = (x, y, e = 1, flip = 1) => sh(x + 8 * flip, y, 34 * e) + g(x, y, [e * flip, e], f('M-8 0Q10-62-6-128L6-130Q28-62 10 0z', 'trunk') + l('M-3-26l11-3M1-52l11-2M1-78l10-2M-1-102l9-2', 'rock', 3))
  + act('sway k', x, y - 128 * e, [-115 * e, -115 * e, 115 * e, 115 * e], g(0, 0, [e * flip, e], g(0, 128, 1, [[-172, 1], [-140, .95], [-98, .85], [-48, .95], [-8, 1.05], [28, .9], [158, .85]].map(([a, k]) => `<g transform="translate(0 -128) rotate(${a}) scale(${k})">${f('M0 0C24-30 66-28 92 10C64-4 30-2 0 0z', 'leaf')}${l('M8-4Q44-18 78 2', 'wood', 2.5)}</g>`).join('') + o(-6, -119, 7, 'trunk') + o(8, -117, 7, 'rock') + o(1, -112, 6, 'trunk'))), T(4 + Math.abs(x) % 5 * .5, Math.abs(x * 7) % 9));
const hut = (x, y, e = 1, door = 'trunk') => sh(x, y, 62 * e) + g(x, y, e, f('M-38 0v-48h76V0z', 'sand2') + l('M-26 0v-46M-14 0v-46M26 0v-46', 'roof', 2.5) + f('M-9 0v-32q9-8 18 0V0z', door) + f('M17-34h15v14H17z', 'shallow') + l('M17-27h15M24-34v14', 'foam', 2)
  + f('M-58-38Q-22-58 0-104Q22-58 58-38Q0-54-58-38z', 'roof') + l('M-40-47Q-14-64-3-92M40-47Q14-64 3-92M0-50V-94', 'trunk', 2, 'opacity=".45"') + l('M-6-100L8-112M6-100L-8-112', 'trunk', 4));
const board = (x, y, a, c, e = 1) => g(x, y, e, f('M0-62C20-34 20 30 0 58C-20 30-20-34 0-62z', c) + l('M0-52V48', 'foam', 4) + l('M-14-14Q0-6 14-14M-15 0Q0 8 15 0', 'foam', 4), a);
const flower = (x, y, c, e = 1) => act('nod', x, y + 9 * e, [-17 * e, -26 * e, 17 * e, 8 * e], g(0, -9 * e, e, l('M0 2V14', 'leaf', 4) + [0, 72, 144, 216, 288].map(a => `<ellipse cy="-7" rx="4.500" ry="7" fill="var(--i-${c})" transform="rotate(${a})"/>`).join('') + o(0, 0, 3.5, c === 'sun' ? 'lava' : 'sun')), T(2.6 + Math.abs(x) % 4 * .4, Math.abs(x) % 5));
const flame = (x, y, e = 1) => act('flame k', x, y, [-18 * e, -52 * e, 18 * e, 6 * e], g(0, 0, e, f('M0-46C18-24 15-4 0 0C-15-4-18-20 0-46z', 'lava') + f('M0-26C8-14 8-3 0-1C-8-3-8-14 0-26z', 'sun')), T(.7 + Math.abs(x) % 3 * .12, Math.abs(x) % 2));
const fish = (e = 1, c = 'deep') => g(0, 0, e, f('M22 0C12-13-8-12-18-2L-32-12Q-27 0-32 12L-18 2C-8 12 12 13 22 0z', c) + o(12, -3, 2, 'foam'));
const school = (y, e, d, w, c) => { under.push(ride('swim', T(d, w), ...[[0, 0], [-52, -20], [-64, 18], [-112, 2]].map(([a, b], i) => bit('wag', -560 + a * e, y + b * e, [-34 * e, -14 * e, 24 * e, 14 * e], fish(e, c), T(.5, i * .17))))); return ''; };
const SPLASH = 'M-26 4q8-9 16 0M10 4q8-9 16 0M-9-4l-6-13M8-4l7-12M0-6v-13';
// salta del agua: gira alrededor de un punto hundido y salpica al salir y al caer
const leap = (x, y, d, w, art, R = 74) => { deep('leap', x, y + R * .5, [-60, -R - 50, 60, 10], g(0, -R, 1, art), T(d, w)); [-1, 1].forEach(k => deep('plop', x + k * R * .87, y, [-32, -24, 32, 10], l(SPLASH, 'foam', 5), T(d, w - (k > 0 ? d * .15 : 0)))); return ''; };
const flap = (x, y, e, st) => bit('flap', x, y, [-26 * e, -18 * e, 26 * e, 6 * e], g(0, 0, e, l('M-22-2q11-14 22 0q11-14 22 0', 'foam', 5)), st);
const flock = (y, d, w) => { over.push(ride('fly', T(d, w), flap(-640, y, 1.1, T(.6)), flap(-700, y - 26, .8, T(.55, .2)), flap(-712, y + 24, .85, T(.65, .4)))); return ''; };
const puff = (x, y, e, d, w) => act('puff', x, y, [-32 * e, -30 * e, 32 * e, 30 * e], o(0, 0, 28 * e, 'cloud', 22 * e) + o(-12 * e, 6 * e, 16 * e, 'cloud'), T(d, w));
const NOTE = [f('M-9 8a9 7-20 1 0 10-3V-20q10 4 10 14q8-16-14-28V3Q-6 1-9 8z', 'foam'), f('M-14 10a8 6-20 1 0 9-3V-14L11-18V0Q4-2 3 4a8 6-20 1 0 12-3V-30L-9-24V4Q-14 4-14 10z', 'sun')];
const notes = (x, y, w = 0, d = 4.5) => { [0, 1].forEach(i => act('note', x + i * 16, y, [-18, -40, 18, 18], NOTE[i], T(d, w + i * d / 2))); return ''; };
const butterfly = (x, y, c, w) => { over.push(ride('roam', T(9, w), bit('wings', x, y, [-26, -22, 26, 22], g(0, 0, .85, f('M0 0C-24-26-34-2-4 4C-26 10-16 26 0 6C16 26 26 10 4 4C34-2 24-26 0 0z', c) + l('M0-6V12', 'rock2', 4)), T(.36, w)))); return ''; };
// el oleaje que llega a la orilla, dos o tres cardúmenes y un pez que salta: lo tienen todas
const sea = (side, w, star = fish(1.2, 'lava'), R = 74) => { [0, 1].forEach(i => deep('lap', 0, 10, [-470, -266, 470, 266], l(blob(452, 250, [1, .99, 1.01, 1, .98, 1.01]), 'foam', 6), T(7, i * 3.5 + w))); school(330, 1, 26, w * 3, 'deep'); school(-300, .7, 38, w * 5 + 9, 'deep'); leap(side > 0 ? 330 : -330, 318, 9, w * 2 + 3, star, R); return ''; };
// cada isla tiene su gente en el agua: pececitos, delfines, ballena, mantas e hipopótamo, tortugas, y un tiburón y un pulpo de fiesta
const DOLPHIN = f('M-44 6C-34-26 10-38 40-12L56-10L42 0C30-10 0-12-14 10z', 'deep') + f('M-6-26L2-44L14-24z', 'deep') + f('M-40 4L-62-4L-54 12L-62 24z', 'deep') + '<circle cx="34" cy="-12" r="2" fill="#fff"/>';
const SWORD = f('M44-4L92-8L44 2C30 14-20 14-44 2L-66 18Q-58 0-66-20L-44-6C-20-20 26-20 44-4z', 'deep') + f('M-12-14Q0-44 14-42Q8-26 22-13z', 'lava') + f('M40 0C20 10-14 10-38 2C-10 4 20 4 40 0z', 'foam') + '<circle cx="32" cy="-6" r="2.500" fill="#fff"/>';
const SHARK = f('M66-4C46-28-14-32-52-6L-86-32Q-76-4-88 24L-52 4C-20 26 44 22 66-4z', 'rock3') + f('M62 0C40 18-14 20-46 4C-10 8 30 8 62 0z', 'foam') + f('M-10-24Q-2-56 20-58Q14-38 24-22z', 'rock3') + f('M4 12L-14 36L-20 10z', 'rock3') + '<path d="M38 5Q50 13 58 2" fill="none" stroke="#12343b" stroke-width="3" stroke-linecap="round"/><path d="M14-18L60-13Q60 1 50 0Q43-1 41-10Q37 0 29-2Q19-4 22-17z" fill="#12343b"/>';
// los amigos del mar: todos sonríen
const EYE = (x, y, r = 5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + r * .2}" cy="${y}" r="${r * .6}" fill="#12343b"/><circle cx="${x + r * .45}" cy="${y - r * .25}" r="${r * .2}" fill="#fff"/>`;
const smile = (x, y, r) => `<path d="M${x - r} ${y}Q${x} ${y + r * 1.3} ${x + r} ${y}" fill="none" stroke="#12343b" stroke-width="${r * .32}" stroke-linecap="round"/>`;
const swell = (x, n) => l(`M${x} 6q8-8 16 0` + 't16 0'.repeat(n), 'foam', 4);
const turtle = (x, y, e, w = 0) => bit('float', x, y, [-70 * e, -46 * e, 70 * e, 34 * e], g(0, 0, e, f('M16 2Q26 26 6 30Q2 16 0 2z', 'grass') + f('M-22 2Q-20 20-36 22Q-38 10-34 0z', 'grass') + f('M-38 4L-52 8L-40-6z', 'grass') + o(46, -10, 14, 'grass', 13) + f('M28-2h12v10H24z', 'grass') + f('M-40 5C-38-38 32-40 36 5z', 'leaf') + l('M-16-28L-10-10L-26 3M-10-10L10-10L20 3M10-10L16-27', 'grass', 4) + EYE(50, -14, 4) + smile(52, -6, 4) + swell(-56, 6)), T(3.4, w));
const bigWhale = (x, y, e, w = 0) => bit('float', x, y, [-156 * e, -140 * e, 110 * e, 40 * e], g(0, 0, e, f('M-92 6C-112-4-118-24-112-40C-130-38-144-46-148-58C-132-64-112-58-104-46C-100-60-86-70-70-68C-72-52-84-40-98-36C-92-20-84-14-70-12z', 'deep') + f('M-100 6C-96-62 10-76 60-42C86-24 92 2 82 16H-70C-90 16-98 14-100 6z', 'deep') + f('M-62 16C-20 0 50 2 82 16z', 'foam') + EYE(50, -18, 7) + smile(68, -8, 7) + o(40, -5, 8, 'jelly', 5) + l('M4-64V-88Q2-112-20-110M4-88Q6-112 28-110', 'foam', 7) + g(0, 10, 1, swell(-104, 11))), T(5, w));
const octopus = (x, y, e) => ride('float', T(3.1), ...[-1, 1].map(k => bit('maraca', x + k * 34 * e, y - 26 * e, [-50 * e, -74 * e, 50 * e, 12 * e], g(0, 0, [e * k, e], l('M0 0Q26-4 22-30', 'kraken', 13) + l('M22-32L28-46', 'trunk', 5) + o(31, -56, 12, 'sun', 14) + l('M21-56h20', 'lava', 4)), T(.62, k > 0 ? 0 : .31))),
  bit('', x, y, [-80 * e, -116 * e, 80 * e, 20 * e], g(0, 0, e, l('M-24-22Q-32 0-52-4M-9-18Q-10 4-24 6M9-18Q10 4 24 6M24-22Q32 0 52-4', 'kraken', 14) + o(0, -50, 38, 'kraken', 36) + o(-22, -38, 7, 'jelly', 4.5) + o(22, -38, 7, 'jelly', 4.5) + EYE(-13, -52, 8) + EYE(13, -52, 8) + smile(0, -38, 8) + f('M-20-80L4-112L22-78Q2-88-20-80z', 'lava') + o(5, -110, 6, 'sun') + swell(-60, 7))));
const HIPPO = o(66, 0, 36, 'kraken', 15) + o(12, -20, 28, 'kraken', 22) + o(24, -42, 7, 'kraken') + o(3, -44, 7, 'kraken') + o(-20, -8, 28, 'kraken', 18) + '<circle cx="-34" cy="-15" r="2.500"/><circle cx="-24" cy="-17" r="2.500"/>' + EYE(4, -29, 6) + smile(-26, -4, 8) + o(2, -10, 7, 'jelly', 4.5) + l('M-62 8q12-8 24 0t24 0t24 0t24 0t24 0t24 0t24 0', 'foam', 5);
const boom = (x, y, e, c, w) => act('boom k', x, y, [-80 * e, -80 * e, 80 * e, 80 * e], g(0, 0, e, Array.from({ length: 12 }, (_, i) => `<g transform="rotate(${i * 30})">${l(`M0-${i % 2 ? 26 : 34}V-${i % 2 ? 46 : 62}`, i % 2 ? 'sun' : c, 5)}${o(0, i % 2 ? -57 : -74, 3.5, i % 2 ? c : 'sun')}</g>`).join('')), T(5.4, w));
// el avión ukulele del mapa: la caja es la cabina, el mástil es la cola y lo maneja tu personaje. Lleva un letrero con notas
const pilot = `<g transform="translate(36 -44) scale(1.05)"><path class="ella" d="M-14-6Q-24 14-14 24Q-2 22 0 8z" fill="var(--yo-pelo)"/><circle r="15" fill="var(--yo-piel)"/><circle cx="2" cy="1" r="2" fill="#24130c"/><circle cx="10" cy="1" r="2" fill="#24130c"/><path d="M1 7q5 5 10 0" fill="none" stroke="#24130c" stroke-width="2" stroke-linecap="round"/><path d="M-22-7q23-9 46 0q-5 5-23 4t-23-4z" fill="var(--yo-gorro2)"/><path d="M-12-9q1-14 13-14t13 14q-13-4-26 0z" fill="var(--yo-gorro)"/><path d="M-12-9q13-4 26 0v-4q-13-4-26 0z" fill="var(--yo-camisa)"/></g>`;
const plane = (x, y, e) => ride('plane', T(38),
  bit('', x - 60 * e, y + 250, [-190 * e, -16 * e, 190 * e, 16 * e], `<ellipse rx="${170 * e}" ry="${12 * e}" fill="#12343b" opacity=".13"/>`),
  ride('float', T(3.4),
    bit('ondea', x - 150 * e, y, [-300 * e, -42 * e, 26 * e, 44 * e], g(0, 0, e, l('M22 2L0-19M22 2L0 19', 'trunk', 2) + f('M0-24q-50-14-100 0t-100 0-88 0l19 24-19 24q38 14 88 0t100 0 100 0z', 'foam') + f('M0-24v48h-6v-47z', 'sun')
      + [[-46, 'lava'], [-104, 'deep'], [-160, 'jelly'], [-222, 'lava']].map(([a, c], i) => i % 2 ? o(a - 9, 10, 6.5, c, 5) + o(a + 11, 7, 6.5, c, 5) + l(`M${a - 4} 10V-13L${a + 16}-16V7`, c, 4) : o(a - 3, 10, 7.5, c, 6) + l(`M${a + 3} 9V-15q11 3 9 13`, c, 4)).join('')), T(1.8)),
    bit('', x, y, [-145 * e, -72 * e, 96 * e, 42 * e], g(0, 0, e, pilot + f('M-100-8H12V8H-100z', 'trunk') + l('M-94-7V7M-78-7V7M-62-7V7M-46-7V7', 'roof', 2.5)
      + [[-134, -31], [-129, -15], [-101, -35], [-97, -20]].map(([a, b]) => o(a, b, 5.5, 'sun')).join('') + f('M-86 8H-106Q-122 6-127-8L-134-42Q-119-50-104-46L-96-10L-86-8z', 'trunk')
      + f('M-34 0C-36-24-16-32 0-26C10-22 18-25 28-30C56-40 84-26 84 0C84 26 56 40 28 30C18 25 10 22 0 26C-16 32-36 24-34 0z', 'lava') + '<path d="M-32 9C-26 28-10 29 0 26C10 22 18 25 28 30C52 38 78 28 83 6C60 20 20 14-32 9z" fill="#12343b" opacity=".16"/>'
      + l('M-90-4H26M-90 0H26M-90 4H26', 'foam', 1.5) + '<circle cx="16" r="12" fill="#12343b"/>' + f('M46-13h6v26h-6z', 'trunk') + f('M-6 13h52q9 0 9 8t-9 8H-22q-8 0-4-7z', 'sun') + o(88, 0, 6, 'trunk'))),
    bit('prop', x + 91 * e, y, [-8 * e, -36 * e, 8 * e, 36 * e], g(0, 0, e, o(0, 0, 4.5, 'foam', 32)), T(.16))));
const bush = (x, y, e = 1) => sh(x, y + 2, 34 * e) + g(x, y, e, f('M-36 0C-46-18-28-34-16-28C-10-46 16-46 20-28C38-32 46-12 36 0z', 'leaf') + f('M-20-12C-22-24-8-28-4-20C4-30 16-22 14-12z', 'wood'));
const tuft = (x, y, e = 1) => g(x, y, e, l('M0 0Q-2-10-9-14M0 0V-17M0 0Q2-10 9-14', 'leaf', 4));
const rock = (x, y, e = 1) => sh(x, y, 32 * e) + g(x, y, e, f('M-32 0C-34-18-20-34-4-32C18-36 34-16 32 0z', 'rock') + f('M4-32C22-34 34-16 32 0H8C14-12 12-24 4-32z', 'rock2'));
const torch = (x, y, e = 1) => g(x, y, e, l('M0 0V-52', 'trunk', 6) + f('M-8-50H8L5-64H-5z', 'roof')) + act('glow', x, y - 80 * e, [-60 * e, -60 * e, 60 * e, 60 * e], '', halo('sun') + T(1.4, Math.abs(x) % 3)) + flame(x, y - 61 * e, e * .8);
// solo de noche: luciérnagas (cada una con su paseo y su parpadeo) y el brillo de una ventana encendida
const lucis = (n, seed, [x0, y0, x1, y1]) => { let s = seed; const r = () => (s = s * 16807 % 2147483647) / 2147483647; r(); for (let i = 0; i < n; i++) { const e = .75 + r() * .6; over.push(`<div class="${names('w noche vuelo' + i % 3)}" style="${T((9 + r() * 6).toFixed(1), (r() * 14).toFixed(1))}">${bit('luci', Math.round(x0 + r() * (x1 - x0)), Math.round(y0 + r() * (y1 - y0)), [-13 * e, -13 * e, 13 * e, 13 * e], '', T((2.4 + r() * 2.6).toFixed(1), (r() * 5).toFixed(1)))}</div>`); } return ''; };
const lit = (x, y, r) => act('glow noche', x, y, [-r, -r, r, r], '', halo('sun') + T(3.4, Math.abs(x) % 3));
const boat = (x, y, e = 1) => g(x, y, e, f('M-60 6Q0 40 62 6Q50 44 0 44T-60 6z', 'wave', 'opacity=".5"') + f('M-46 0H46Q34 24 0 24T-46 0z', 'lava') + l('M-41 8H41', 'foam', 4) + f('M-4-6V-84L-44-6z', 'foam') + f('M6-6V-68L38-6z', 'sun') + l('M1 0V-90', 'trunk', 4));
const wave = (x, y, w = 60) => l(`M${x} ${y}q${w / 4}-12 ${w / 2} 0t${w / 2} 0`, 'wave', 5);
const gull = (x, y, e = 1) => g(x, y, e, l('M-20 0q10-13 20 0q10-13 20 0', 'foam', 5));
const cloud = (x, y, e = 1) => g(x, y, e, f('M4 60C-8 38 14 24 34 32C38 2 82-6 98 20C118 4 150 14 152 38C176 36 184 60 170 60z', 'cloud'));
const dots = d => l(d, 'path', 11, 'stroke-dasharray="1 27"');
const stars = () => { let s = 11, z = ''; const r = () => (s = s * 16807 % 2147483647) / 2147483647; r(); for (let i = 0; i < 120; i++) z += `<circle cx="${(r() * W).toFixed()}" cy="${(r() * 300).toFixed()}" r="${(r() * 3 + 1.5).toFixed(1)}"/>`; return `<g class="i-stars" fill="#fff">${z}</g>`; };
const flags = (x1, y1, x2, y2, n = 7) => { const c = [(x1 + x2) / 2, Math.max(y1, y2) + 34], p = k => [(1 - k) ** 2 * x1 + 2 * k * (1 - k) * c[0] + k * k * x2, (1 - k) ** 2 * y1 + 2 * k * (1 - k) * c[1] + k * k * y2]; const m = Math.min(y1, y2); return act('flags k', x1, m, [-6, -6, x2 - x1 + 6, Math.max(y1, y2) - m + 60], g(-x1, -m, 1, l(`M${x1} ${y1}Q${c.join(' ')} ${x2} ${y2}`, 'trunk', 3) + Array.from({ length: n }, (_, i) => { const [x, y] = p((i + .7) / (n + .4)); return g(x.toFixed(), y.toFixed(), 1, f('M-9 0H9L0 18z', ['lava', 'sun', 'foam', 'shallow'][i % 4])); }).join('')), T(3, Math.abs(x1) % 3)); };

// ---------- 1. La playa ----------
// Cuatro cocos cuelgan de la mata. Caen de a uno en la cesta y en su lugar crece otro; cuando la
// cesta se llena, los cocos se acomodan hacia el fondo. Todo comparte un ciclo de 32 segundos.
const NUT = o(0, 11, 11, 'trunk') + o(-3, 7, 4.5, 'rock') + '<circle cx="3" cy="8" r="1.400"/><circle cx="6" cy="12" r="1.400"/><circle cx="1" cy="13" r="1.400"/>';
function coconuts() {
  const X = 122, Y = -50, P = 32, FALL = [3, 9, 15, 21], AT = [[103, -240], [116, -230], [130, -228], [143, -238]];
  over.push(bit('', 0, 0, [90, -266, 160, -220], l('M148-256Q124-262 103-240M148-256Q128-252 116-230M148-256Q136-248 130-228M148-256L143-238', 'leaf', 4)));
  const back = sh(X, Y + 2, 34) + g(X, Y, 1, o(0, -27, 30, 'rock2', 8));
  AT.forEach(([x, y], i) => act('nut', x, y, [-13, -2, 13, 24], NUT, T(P, P - FALL[i]) + `--f:${Y - 48 - y};`));
  [[-14, -46], [13, -46], [-1, -51], [1, -62]].forEach(([x, y], i) => act(`pile pile${i + 1}`, X + x, Y + y, [-13, -2, 13, 24], NUT, T(P)));
  act('basket', X, Y, [-34, -34, 34, 6], f('M-31-28Q0-16 31-28L23 0Q0 7-23 0z', 'roof') + l('M-29-20Q0-9 29-20M-26-11Q0-1 26-11M-19-23L-14 2M-7-20L-5 4M7-20L5 4M19-23L14 2', 'trunk', 2.5) + l('M-31-28Q0-16 31-28', 'sand2', 5), T(P));
  return back;
}
const playa = () => base([1, 1.02, .97, 1.01, 1.03, .98, .96, 1.02, .99, 1.01], 0, -78, 300, 92, [1, .95, 1.05, 1, .94, 1.04, 1, .96, 1.03])
  + TRAIL(0)
  + palm(-232, -92, 1.35, -1) + bush(-160, -108, .9) + hut(-52, -78, 1.75) + torch(48, -70, .9) + bush(232, -112, .8)
  + palm(150, -72, 1.45) + coconuts() + palm(322, -30, 1.5, -1) + act('hammock', 238, -124, [-82, -4, 82, 76], g(-238, 124, 1, f('M163-118Q240-52 312-88Q240-14 163-118z', 'lava') + l('M160-122Q240-46 314-92', 'foam', 5) + l('M184-100Q240-52 296-82', 'sun', 5)), T(3.4))
  + palm(-318, -8, 1.75) + tuft(-180, -40) + tuft(30, -24, .9) + flower(-128, -48, 'lava') + flower(-112, -38, 'sun', .9) + flower(120, -36, 'foam') + flower(206, -52, 'lava', .9) + tuft(256, -30)
  + g(330, 62, 1, sh(0, 0, 40) + f('M-34 6L18-2L34 14L-20 24z', 'foam') + f('M-21 4L-10 2.500L5 20L-6 21.500zM4 0L14-1.500L30 15L20 16.500z', 'lava')) + act('tilt', 328, 62, [-80, -124, 56, 4], l('M-2 0L-10-92', 'foam', 5) + f('M-74-70C-62-116 10-128 48-88Q26-88 14-80Q-2-92-20-82Q-40-88-50-74Q-62-80-74-70z', 'lava') + f('M-50-74C-46-98-26-112-9-112C-14-102-20-94-20-82Q-40-88-50-74zM14-80C14-96 6-108-9-112C18-114 38-102 48-88Q26-88 14-80z', 'foam'), T(4.4))
  + board(-352, 52, -8, 'sun', .95) + board(-318, 66, 7, 'shallow', .95)
  + g(158, 182, 1, sh(0, 2, 40) + f('M-36 0V-20H-28V-28H-20V-20H-12V-42H-4V-50H4V-42H12V-20H20V-28H28V-20H36V0z', 'sand2') + f('M-5 0v-13q5-5 10 0V0z', 'trunk') + l('M0-50V-68', 'trunk', 3)) + act('wave-flag', 158, 120, [0, -8, 20, 8], f('M0-6L18 0L0 6z', 'lava'), T(.8))
  + (over.push(ride('scuttle', T(16), ...[0, 1].map(k => bit('legs', -186, 170, [-42, -14, 42, 16], [-1, 1].map(v => l(k ? `M${v * 14} 4l${v * 16}-5l${v * 8} 11` : `M${v * 15} 0l${v * 17}-9l${v * 9} 9M${v * 10} 7l${v * 10} 2l${v * 5} 7`, 'lava', 4)).join(''), T(.26, k * .13))), ...[-1, 1].map(v => bit(v > 0 ? 'claw' : 'claw2', -186 + v * 16, 166, [-20, -26, 20, 6], l(`M0 0l${v * 9}-9`, 'lava', 5) + o(v * 11, -15, 7, 'lava') + l(`M${v * 11}-15l${v * 3}-6`, 'sand', 2.5), T(1.1, v))),
    bit('bob', -186, 168, [-20, -22, 20, 13], o(0, 0, 17, 'lava', 11) + l('M-5-9V-13M5-9V-13', 'lava', 3) + '<circle cx="-5" cy="-14" r="4" fill="#fff"/><circle cx="5" cy="-14" r="4" fill="#fff"/><circle cx="-4" cy="-14" r="1.800"/><circle cx="6" cy="-14" r="1.800"/><path d="M-5 2q5 4 10 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>', T(.3)))), '')
  + flock(-330, 24, 4) + sea(1, 0)
  + g(10, 176, .9, f('M0-14L4-4L14-4L6 3L9 13L0 7L-9 13L-6 3L-14-4L-4-4z', 'lava'));

// ---------- 2. El pueblito ----------
const drum = (x, y, c, e = 1) => sh(x, y, 20 * e) + act('beat', x, y, [-22 * e, -46 * e, 22 * e, 3 * e], g(0, 0, e, f('M-18-36L-12 0H12L18-36z', c) + l('M-17-30L-6-4L0-30L6-4L17-30', 'foam', 3) + o(0, -36, 19, 'foam', 7) + o(0, -36, 15, 'sand', 5)), T(.55, x % 3 * .18));
const pueblo = () => base([1.02, .98, 1.03, 1, .97, 1.02, 1, .97, 1.02], -20, -52, 322, 118)
  + palm(-300, -70, 1.4) + hut(-190, -92, 1.7) + bush(-92, -120, .9) + hut(8, -112, 2.05, 'lava') + hut(208, -84, 1.7) + palm(318, -66, 1.3, -1)
  + flags(-190, -262, 8, -322) + flags(8, -322, 208, -254) + torch(-104, -48) + torch(116, -50)
  + g(-140, 22, 1, sh(0, 0, 64) + f('M-58 0V-34H58V0z', 'roof') + l('M-58-17H58', 'trunk', 3) + f('M-68-66H68L58-88H-58z', 'foam') + f('M-68-66L-58-88H-35L-41-66zM-14-66L-12-88H12L14-66zM41-66L35-88H58L68-66z', 'lava') + l('M-58-34V-66M58-34V-66', 'trunk', 5) + o(-38, -40, 10, 'lava') + o(-20, -40, 10, 'sun') + o(0, -39, 8, 'wood') + o(20, -40, 10, 'sun') + o(38, -40, 10, 'lava'))
  + drum(70, 30, 'lava', 1.15) + drum(118, 40, 'shallow', 1) + drum(94, 68, 'sun', .9) + notes(78, -30) + notes(120, -14, 1.6)
  + g(300, 96, 1, l('M-60-18V26M0-4V44M60 10V62', 'trunk', 9) + f('M-86-34L-66-52L112-8L92 12z', 'roof') + l('M-62-36L-46-48M-36-29L-20-41M-10-22L6-34M16-15L32-27M42-8L58-20M68-1L84-13', 'trunk', 3)) + act('float', 388, 176, [-48, -26, 48, 26], f('M-44 0Q0 14 44 0Q34 22 0 22T-44 0z', 'trunk') + l('M-20 6L20-22', 'roof', 5), T(3))
  + tuft(-250, 20) + tuft(20, 0) + flower(-10, 24, 'sun') + flower(-230, 48, 'lava') + flower(230, 14, 'foam') + g(-60, 128, 1, l('M-26 6L26-8M-26-8L26 6', 'trunk', 9)) + act('glow', -60, 104, [-86, -70, 86, 70], '', halo('sun') + T(1.2)) + flame(-60, 124, 1.25) + flame(-72, 125, .8) + flame(-47, 125, .85) + [0, 1, 2].map(i => puff(-58, 70, .6, 5.4, i * 1.8)).join('') + [0, 1, 2].map(i => act('spark', -66 + i * 8, 84, [-4, -4, 4, 4], o(0, 0, 3.4, 'sun'), T(2.1, i * .7))).join('')
  + (over.push(ride('strut', T(14), bit('peck', 150, 98, [-26, -40, 34, 24], l('M-4 10V20M5 10V20', 'sun', 3) + f('M-22-16C-26-6-20 12 0 12C18 12 22-2 18-14C14-6-8-2-22-16z', 'foam') + f('M8-10C6-28 24-32 26-20C26-10 20-2 16 0z', 'foam') + f('M12-26q1-8 5-4q4-7 6 0q5-2 3 5z', 'lava') + f('M26-20l9 4l-9 3z', 'sun') + '<circle cx="20" cy="-20" r="2"/>', T(1.6)))), '') + flock(-350, 28, 13) + sea(-1, 1, DOLPHIN, 110) + rock(-128, 134, .5) + g(10, 142, 1, f('M-26 0Q-26-14-18-14H18Q26-14 26 0z', 'trunk')) + g(-250, 118, .9, f('M0-14L4-4L14-4L6 3L9 13L0 7L-9 13L-6 3L-14-4L-4-4z', 'lava'));

// ---------- 3. El faro ----------
const crate = (x, y, e = 1) => sh(x, y, 24 * e) + g(x, y, e, f('M-22 0V-32H22V0z', 'roof') + l('M-22-32H22V0H-22zM-22-21H22M-22-10H22', 'trunk', 3));
const barrel = (x, y, e = 1) => sh(x, y, 20 * e) + g(x, y, e, f('M-15 0Q-21-19-15-38H15Q21-19 15 0z', 'rock') + l('M-18-11H18M-18-27H18', 'rock2', 3.5) + o(0, -38, 15, 'trunk', 5));
const cloth = (x, y, art, w) => act('nod', x, y, [-18, -2, 18, 40], art, T(2.4, w));
const PATHS = ['M-152-66C-156-14-92-12-52 14S-8 26 4 34', 'M116-2C118 34 56 20 4 34C-44 48-22 96-22 152'];
const COBBLES = [[-150, -46], [-140, -24], [-114, -8], [-84, 1], [-56, 13], [-26, 27], [8, 35], [40, 29], [72, 28], [102, 16], [-22, 52], [-29, 76], [-24, 101], [-22, 126]];
const faro = () => base([1, .97, 1.03, .99, 1.02, .98, 1.02, .98], 0, -48, 336, 132, [1, .97, 1.04, 1, .96, 1.03, 1, .98])
  // el camino de piedras: de la casa al faro y al muelle
  + PATHS.map(d => l(d, 'wood', 40)).join('') + PATHS.map(d => l(d, 'sand2', 33)).join('') + PATHS.map(d => l(d, 'sand', 26)).join('')
  + COBBLES.map(([x, y], i) => g(x, y, 1, o(0, 2, 12 - i % 3, 'roof', 6) + o(0, 0, 12 - i % 3, i % 2 ? 'cloud' : 'foam', 6), i % 2 ? 8 : -10)).join('')
  // el peñasco con su escalera
  + f('M36-50C52-134 260-142 304-46C262 12 66 10 36-50z', 'rock') + f('M214-116C262-104 292-80 304-46C276 0 196 10 132 4C200-18 234-60 214-116z', 'rock2') + f('M58-78C92-132 246-134 282-70C232-42 108-42 58-78z', 'grass') + l('M64-26l20 8M250-22l-22 12M150-14l26 4', 'rock2', 5)
  + [0, 1, 2, 3, 4, 5].map(i => f(`M${100 - i * 1.5}-${52 - i * 9}h${32 + i * 3}v9h-${32 + i * 3}z`, i % 2 ? 'sand2' : 'foam')).join('') + l('M96-56L86-6M136-56L148-6', 'trunk', 4)
  // el faro
  + g(172, -78, 1.05, sh(0, 0, 60) + f('M-44 0L-27-214H27L44 0z', 'foam') + f('M-41-42L-37.500-84H37.500L41-42zM-34-126L-30.500-168H30.500L34-126z', 'lava') + f('M12-214H27L44 0H22z', 'rock2', 'opacity=".18"') + f('M-12 0v-32q12-11 24 0V0z', 'trunk') + o(6, -14, 2, 'sun') + o(0, -108, 7, 'deep', 10) + o(0, -192, 6, 'deep', 8) + f('M-38-214H38V-226H-38z', 'rock2') + l('M-38-226V-242H38V-226M-25-226V-242M25-226V-242', 'rock2', 3) + f('M-20-226V-262H20V-226z', 'sun') + l('M-20-226V-262M0-226V-262M20-226V-262', 'rock2', 4) + f('M-28-260Q0-306 28-260z', 'lava') + l('M0-284V-300', 'rock2', 5))
  // la casa del farero
  + g(-152, -70, 1.5, sh(0, 0, 60) + f('M-46 0V-46H46V0z', 'foam') + f('M-46-8H46V0H-46z', 'rock') + f('M-58-44L-35-84H35L58-44z', 'lava') + l('M-48-56H48M-41-68H41', 'wine', 2.5, 'opacity=".5"') + f('M18-82V-102H32V-82z', 'rock2') + f('M-10 0V-32q10-8 20 0V0z', 'deep') + o(5, -14, 1.8, 'sun') + f('M-38-34H-20V-16H-38zM20-34H38V-16H20z', 'sun') + l('M-29-34V-16M29-34V-16M-38-25H-20M20-25H38', 'foam', 2.5) + f('M-40-15H-18V-10H-40zM18-15H40V-10H18z', 'trunk') + o(-34, -17, 3, 'lava') + o(-27, -18, 3, 'sun') + o(24, -17, 3, 'sun') + o(33, -18, 3, 'lava') + f('M-18-34L0-46L18-34z', 'roof'))
  // la huerta y el tendedero
  + g(-26, -84, 1, f('M-40-16H40L48 16H-48z', 'trunk') + [-9, 4, 15].map((y, k) => l(`M-${38 + k * 4} ${y}H${38 + k * 4}`, 'rock', 3)).join('') + [-28, -9, 10, 29].map((x, k) => tuft(x, -7, .6) + tuft(x * 1.1, 6, .7) + o(x * 1.15, 13, 5, k % 2 ? 'lava' : 'sun', 4)).join('') + l('M44-12V-46M34-38H54', 'trunk', 4) + o(44, -52, 8, 'sand2') + f('M34-56H54L48-62L46-72H42L40-62z', 'roof') + f('M34-40H54L52-22H36z', 'lava'))
  + l('M-312-2V-58M-222 6V-50', 'trunk', 6) + l('M-312-52Q-266-38-222-44', 'foam', 3)
  + cloth(-294, -48, f('M-15 0L-6-1Q0 5 6-1L15 0L18 12L10 14V32H-10V14L-18 12z', 'lava'), 0) + cloth(-266, -44, f('M-11 0H11L13 34H3L0 14L-3 34H-13z', 'deep'), .8) + cloth(-239, -44, f('M-11 0H11V28H-11z', 'sun') + l('M-11 8H11M-11 18H11', 'foam', 3), 1.5)
  + bush(-318, -58, 1) + bush(-60, -50, .7) + bush(44, 6, .8) + bush(298, -40, .9) + tuft(-190, 18) + tuft(180, 26) + tuft(230, 20) + flower(-104, 24, 'lava', 1.2) + flower(-76, 34, 'sun', 1.1) + flower(-120, 40, 'foam') + flower(48, 58, 'sun', 1.2) + flower(152, 34, 'lava', 1.2) + flower(206, 30, 'foam', 1.1) + flower(-206, 44, 'sun')
  + l('M-262 42H-160M-262 56H-160M-254 34V64M-228 36V66M-202 38V68M-176 38V68', 'foam', 5)
  // manga de viento y buzón
  + l('M268-66V-158', 'trunk', 5) + act('sock', 268, -152, [-4, -14, 66, 16], f('M0-11L58-3V9L0 11z', 'lava') + f('M15-9L29-7V10L15 10.500zM43-5L58-3V9L43 9.700z', 'foam'), T(2.2))
  + l('M-196-34V-8', 'trunk', 5) + f('M-212-34V-48Q-204-58-196-56H-184Q-178-54-178-46V-34z', 'deep') + f('M-184-52V-64H-174V-57H-181V-52z', 'lava')
  + rock(-352, 0, 1.3) + rock(-322, 28, .8)
  // el muelle, el farero pescando y su bote
  + l('M-52 168V196M8 168V196M-52 204V238M8 204V238M-52 244V278M8 244V278', 'trunk', 9) + f('M-54 142H10V262H-54z', 'roof') + l('M-54 157H10M-54 172H10M-54 187H10M-54 202H10M-54 217H10M-54 232H10M-54 247H10', 'trunk', 3) + f('M-54 262H10V269H-54z', 'trunk')
  // antorchas: dos en el muelle y dos en el camino; de noche también brilla la casa
  + torch(-60, 254, .95) + torch(16, 254, .95) + torch(-92, 2, .75) + torch(152, 22, .75) + lit(-195, -108, 34) + lit(-109, -108, 34)
  + act('tilt', -24, 262, [-36, -70, 34, 24], f('M-14 0C-18-30 16-30 16 0z', 'sun') + '<circle cx="1" cy="-33" r="12" fill="#b97a4f"/>' + f('M-18-36Q1-66 20-36Q1-44-18-36z', 'sun') + f('M-9 0V18H0V0zM4 0V18H13V0z', 'deep') + '<circle cx="-4" cy="-32" r="1.600"/><circle cx="4" cy="-32" r="1.600"/><path d="M-9-27q9 13 18 0z" fill="#fff"/>', T(4))
  + act('rod', -32, 246, [-92, -52, 8, 60], l('M0 0L-78-44', 'trunk', 4) + l('M-78-44V44', 'foam', 1.8) + o(-78, 48, 6, 'lava') + o(-78, 45, 5, 'foam', 3), T(3.2))
  + act('float', 84, 236, [-66, -72, 66, 40], f('M-56-4H58Q48 30 4 30T-56-4z', 'deep') + l('M-50 4H52', 'foam', 4) + f('M-20-4V-34H22V-4z', 'foam') + f('M-26-34H28V-41H-26z', 'lava') + f('M-12-27H0V-14H-12zM6-27H16V-14H6z', 'shallow') + l('M34-4V-60M34-56L52-8', 'trunk', 4) + l('M-60 26q12-8 24 0t24 0t24 0t24 0t24 0', 'foam', 4), T(3.4))
  + crate(66, 128, 1) + crate(108, 134, .9) + crate(88, 102, .85) + barrel(146, 128, 1) + g(-96, 134, 1, l('M0-40V6M-20-6Q-18 12 0 12T20-6M-12-26H12', 'rock2', 7) + '<circle cy="-46" r="7" fill="none" stroke="var(--i-rock2)" stroke-width="5"/>') + g(-146, 150, 1, sh(0, 4, 24) + o(0, 0, 22, 'roof', 10) + o(0, -4, 17, 'sand2', 7) + o(0, -5, 8, 'roof', 3.5))
  + g(32, 164, 1, l('M0 0V-52', 'trunk', 6) + '<circle cy="-40" r="13" fill="none" stroke="var(--i-foam)" stroke-width="8"/><circle cy="-40" r="13" fill="none" stroke="var(--i-lava)" stroke-width="8" stroke-dasharray="10.200 10.200"/>')
  // charquito de marea, conchas y la foca
  + g(214, 108, 1, o(0, 0, 46, 'foam', 19) + o(0, 1, 39, 'shallow', 14) + f('M-10-7L-7-1L0-1L-6 3L-4 9L-10 5L-16 9L-14 3L-20-1L-13-1z', 'lava') + o(16, 3, 6, 'rock', 4)) + g(-230, 116, 1, f('M-14 6Q-16-14 0-14T14 6Q0 12-14 6z', 'lava') + l('M0 6V-10M-6 6L-9-7M6 6L9-7', 'foam', 2.5)) + g(-270, 90, .8, f('M0-14L4-4L14-4L6 3L9 13L0 7L-9 13L-6 3L-14-4L-4-4z', 'lava')) + g(-196, 140, .7, f('M-14 6Q-16-14 0-14T14 6Q0 12-14 6z', 'sun') + l('M0 6V-10M-6 6L-9-7M6 6L9-7', 'foam', 2.5))
  + rock(306, 62, 1.5) + rock(352, 40, 1) + act('sing', 304, 20, [-46, -64, 46, 14], f('M-34 8C-30-14-6-12 2-30C4-50 34-52 36-32C38-20 26-18 24-4C22 12-10 14-34 8z', 'rock3') + f('M-30 6L-46-6L-44 10z', 'rock3') + f('M8 6L22 14L26 4z', 'deep') + '<circle cx="22" cy="-36" r="2.500"/><circle cx="37" cy="-31" r="3"/>' + l('M32-28l10 4M32-26l8 7', 'foam', 1.5), T(1.9))
  + (over.push(bit('peck', -46, 150, [-30, -44, 38, 8], l('M-3-4V4M5-4V4', 'lava', 3) + f('M-26-14C-24 2 14 2 14-14C14-20 0-22-26-14z', 'foam') + f('M4-14C2-32 16-44 22-34C24-28 14-24 14-10z', 'foam') + f('M20-37L38-26Q28-20 19-28z', 'sun') + '<circle cx="18" cy="-34" r="1.800"/>', T(4.2))), '')
  + act('beam k', 172, -332, [-10, -96, 440, 96], '<defs><linearGradient id="haz"><stop stop-color="#ffe37a" stop-opacity=".75"/><stop offset="1" stop-color="#ffe37a" stop-opacity="0"/></linearGradient></defs><path d="M0-10L430-92V92L0 10z" fill="url(#haz)"/>', T(9)) + act('lamp', 172, -332, [-64, -64, 64, 64], '', halo('sun') + T(4.5))
  + [0, 1, 2].map(i => puff(-114, -224, .6, 5, i * 1.67)).join('')
  + (over.push(ride('circle', T(16), ...[[0, 0], [70, 40], [-40, 70]].map(([a, b], i) => bit('flap', -150 + a, -330 + b, [-26, -18, 26, 6], l('M-22-2q11-14 22 0q11-14 22 0', 'foam', 5), T(.6, i * .2))))), '')
  + act('float', 340, 180, [-40, -60, 40, 20], f('M-16 0L-8-40H8L16 0z', 'lava') + f('M-12.500-16L-10.500-28H10.500L12.500-16z', 'foam') + l('M0-40V-54', 'rock2', 4) + wave(-34, 4, 66), T(2.6)) + act('blink', 340, 124, [-12, -12, 12, 12], o(0, 0, 9, 'sun'), T(1.6))
  + act('spray', 390, 0, [-30, -36, 30, 8], l('M-20 2q-6-18-14-20M-4 0V-30M12 2q6-18 16-20', 'foam', 5), T(3.4)) + act('spray', -392, 4, [-30, -36, 30, 8], l('M-20 2q-6-18-14-20M-4 0V-30M12 2q6-18 16-20', 'foam', 5), T(3.4, 1.7))
  + deep('whale', -330, 318, [-90, -84, 90, 14], f('M-78 14C-84-30-40-46 0-44C44-42 62-22 64-6C74-8 74-20 66-34C82-34 90-22 82 14z', 'deep') + '<circle cx="-52" cy="-8" r="4" fill="#fff"/>' + l('M-22-48V-62Q-24-78-38-76M-22-62Q-20-78-6-76', 'foam', 6), T(13)) + sea(1, 2);

// ---------- 4. La selva ----------
const leafy = (x, y, e = 1, r = 0) => g(x, y, e, [-64, -32, 0, 32, 64].map(a => `<g transform="rotate(${a})">${f('M0 0C-20-26-16-58 0-78C16-58 20-26 0 0z', a % 64 ? 'leaf' : 'wood')}${l('M0-6V-64', 'grass', 2.5)}</g>`).join(''), r);
const parrot = (x, y, e = 1, d = 1.1) => act('sing', x, y + 14 * e, [-32 * e, -66 * e, 42 * e, 54 * e], g(0, -14 * e, e, f('M-10-4C-26 20-30 44-24 62C-12 50-4 30 2 14z', 'shallow') + f('M-12 0C-16-26 0-46 16-40C30-34 28-6 12 12C0 20-10 14-12 0z', 'lava') + f('M-10-2C-8-16 6-18 10-6C8 8-2 14-8 10z', 'sun') + f('M26-34Q40-32 34-18Q30-24 24-24z', 'rock2') + '<circle cx="17" cy="-30" r="5" fill="#fff"/><circle cx="18" cy="-30" r="2.500"/>'), T(d)) + act('beak', x + 25 * e, y - 24 * e, [-3 * e, -2 * e, 12 * e, 12 * e], g(0, 0, e, f('M0 0L9 5L2 9z', 'rock2')), T(d / 2)) + notes(x + 48 * e, y - 40 * e, Math.abs(x) % 4, 3.6);
const macaw = (y, d, w) => { over.push(ride('fly k', T(d, w), bit('', -650, y, [-70, -26, 46, 26], f('M-14 2C-40 0-58 6-68 16C-48 18-26 14-10 8z', 'shallow') + f('M-22 4C-16-12 14-18 30-10C40-6 34 6 20 8C4 12-14 12-22 4z', 'lava') + f('M34-10Q46-8 40 5Q36-1 31 0z', 'rock2') + '<circle cx="26" cy="-6" r="4" fill="#fff"/><circle cx="27" cy="-6" r="2"/>'), bit('flap', -650, y - 2, [-30, -58, 24, 6], f('M-16 2C-28-22-26-44-14-56C0-44 14-22 14 2z', 'sun') + f('M-16 2C-24-14-22-26-16-34C-4-24 14-14 14 2z', 'lava'), T(.5)))); return ''; };
const selva = () => base([1, 1.02, .98, 1.02, .97, 1.02, 1, .98, 1.01], 0, -40, 350, 142)
  + palm(-250, -122, 1.5) + palm(-120, -146, 1.75, -1) + palm(40, -150, 1.6) + palm(180, -138, 1.8, -1) + palm(290, -106, 1.45)
  + leafy(-300, -56, 1) + leafy(-190, -96, 1.15) + leafy(-40, -112, 1.1) + leafy(110, -104, 1.2) + leafy(240, -72, 1.1)
  + l('M-14-96C-50-50 60-30 30 20S-10 110 30 196', 'shallow', 50) + [0, 1, 2, 3, 4, 5, 6].map(i => act('rio k', -8 + i % 3 * 9 - 6, -84, [-3, -12, 3, 12], l('M0-9V9', 'foam', 4.5), T(4.9, i * .7))).join('')
  + act('', 0, 0, [-86, -54, 128, 54], l('M-66-6Q28-62 108-4', 'trunk', 7) + l('M-66 26Q28-24 108 28', 'roof', 26) + l('M-50 12L-46 36M-24 2L-20 24M2-4L4 18M28-6V16M54-3L52 19M80 5L76 28', 'trunk', 4) + l('M-66 34V-14M108 36V-14', 'trunk', 9))
  + palm(-330, 20, 1.55) + palm(338, 10, 1.6, -1) + bush(-250, 24, 1.15) + bush(252, 34, 1.1) + leafy(-150, 34, .75) + leafy(190, 34, .8)
  + [[-290, 4, 'lava', 1.6], [-222, -18, 'sun', 1.4], [-120, 48, 'lava', 1.7], [-92, 66, 'foam', 1.3], [150, 56, 'lava', 1.5], [214, 62, 'sun', 1.4], [276, 10, 'foam', 1.5], [-180, 70, 'sun', 1.2], [120, -40, 'lava', 1.3], [-96, -46, 'foam', 1.2]].map(a => flower(...a)).join('')
  + parrot(-196, -214, 1) + parrot(226, 118, .85) + rock(-60, 110, .6) + rock(96, 108, .7) + tuft(-230, 96) + tuft(170, 112)
  + butterfly(40, -200, 'sun', 0) + butterfly(-110, 20, 'foam', 4) + butterfly(200, -20, 'shallow', 7) + macaw(-300, 21, 5)
  + act('hang k', -34, -352, [-52, -6, 60, 196], l('M0 0Q8 60 0 118', 'leaf', 6) + l('M6 150Q40 160 34 132Q28 120 20 130', 'trunk', 6) + l('M-8 128Q-20 100 0 92M10 128Q24 104 2 78', 'trunk', 8) + l('M-8 160L-20 182M8 160L18 182', 'trunk', 8) + o(0, 146, 17, 'trunk', 21) + o(0, 149, 10, 'sand2', 14) + o(-19, 116, 7, 'sand2') + o(19, 116, 7, 'sand2') + o(0, 116, 19, 'trunk', 18) + o(0, 120, 13, 'sand2', 12) + '<circle cx="-5" cy="114" r="2.600"/><circle cx="5" cy="114" r="2.600"/><path d="M-5 123q5 5 10 0" fill="none" stroke="#24130c" stroke-width="2.500" stroke-linecap="round"/>', T(2.6))
  + lucis(16, 7, [-310, -190, 300, 110]) + sea(-1, 3) + (under.push(...[[300, 24, 2, .9], [348, 30, 17, .65]].map(([y, d, w, e]) => ride('swim', T(d, w), bit('manta', -560, y, [-100 * e, -84 * e, 60 * e, 84 * e], g(0, 0, e, f('M52-10L40-8C34-13 28-15 20-16C8-40-14-66-36-78C-30-50-32-26-40-8L-92 0L-40 8C-32 26-30 50-36 78C-14 66 8 40 20 16C28 15 34 13 40 8L52 10Q46 0 52-10z', 'deep')), T(2.4))))), '') + deep('prowl', 300, 306, [-70, -56, 112, 24], HIPPO, T(16));

// ---------- 5. La cascada ----------
const cascada = () => base([1.01, .97, 1.02, 1, .97, 1.03, .98, 1.02], 0, -44, 330, 128)
  + palm(-300, -70, 1.4) + palm(312, -76, 1.4, -1)
  + f('M-246-30C-262-120-220-190-150-196C-140-262-70-300-10-286C40-320 128-300 146-236C214-226 252-130 240-30C140 8-150 8-246-30z', 'rock')
  + f('M146-236C214-226 252-130 240-30C210-18 170-10 130-6C160-70 164-150 118-200C140-206 148-220 146-236z', 'rock2') + f('M-246-30C-256-90-240-140-206-172C-214-120-206-60-180-14C-206-18-230-24-246-30z', 'rock2', 'opacity=".5"')
  + f('M-160-192C-140-262-70-300-10-286C40-320 128-300 148-234C110-250 90-224 62-236C40-216 20-230 6-236H-54C-80-214-110-232-160-192z', 'grass')
  + f('M-54-250H6C22-250 30-240 32-226L46-10H-88L-76-226C-74-240-68-250-54-250z', 'shallow') + (() => { const b = [-74, -248, 32, 0]; over.push(`<div class="${names('clip')}" style="${geo(0, 0, b)}">` + [['M-62-400V20M-6-460V20', 1.5], ['M-40-440V20M20-400V20', 1.25], ['M-24-420V20M6-440V20', 1.75]].map(([d, t]) => `<div class="${names('w cae k')}" style="${T(t)}">${pic(b, l(d, 'foam', 5.5, 'stroke-dasharray="58 22 24 26"'))}</div>`).join('') + '</div>'); return ''; })()
  + f(blob(170, 62, [1, .96, 1.05, 1, .95, 1.04, 1]), 'foam', 'transform="translate(-20 16)"') + f(blob(160, 54, [1, .96, 1.05, 1, .95, 1.04, 1]), 'shallow', 'transform="translate(-20 16)"')
  + l('M40 52C110 80 100 130 170 176', 'shallow', 46) + [-86, -58, -28, 4, 34].map((x, i) => act('churn', x, -8 + i % 2 * 5, [-22, -15, 22, 15], o(0, 0, 20, 'foam', 13), T(.9, i * .23))).join('') + [0, 1, 2].map(i => act('mist', -70 + i * 44, -14, [-36, -26, 36, 26], o(0, 0, 34, 'foam', 22), T(3.6, i * 1.2))).join('') + act('glint', -20, 34, [-96, -20, 100, 16], g(20, -34, 1, l('M-110 30h44M-10 44h52M40 20h34', 'foam', 4)), T(3)) + [0, 1, 2, 3, 4].map(i => act('rio5', 36 - i % 2 * 12, 58 + i % 2 * 8, [-3, -10, 3, 10], l('M0-7V7', 'foam', 4.5), T(4, i * .8))).join('')
  + act('rainbow', -13, 10, [-150, -156, 150, 4], `<g transform="translate(13 -10)" fill="none" stroke-width="11"><path d="M-150 10A140 150 0 0 1 124 0" stroke="var(--i-lava)"/><path d="M-139 10A129 139 0 0 1 113 0" stroke="var(--i-sun)"/><path d="M-128 10A118 128 0 0 1 102 0" stroke="var(--i-wood)"/></g>`, T(7)) + (over.push(ride('paddle', T(15), bit('duck', -20, 26, [-32, -40, 34, 14], f('M-28-8C-24 12 18 14 22-4C24-14 10-12 4-10C-6-6-18-4-28-8z', 'sun') + o(14, -20, 11, 'sun') + f('M23-22l11 4l-11 4z', 'lava') + '<circle cx="17" cy="-23" r="2"/>' + l('M-30 8q8-5 16 0t16 0t16 0', 'foam', 3), T(15)))), '')
  + rock(-206, 38, 1.2) + rock(-168, 62, .7) + rock(168, 36, 1) + act('', 100, 116, [-60, -42, 60, 42], o(-34, -28, 20, 'rock', 9) + o(0, 0, 19, 'rock', 9) + o(28, 30, 18, 'rock', 8))
  + bush(-262, 20, 1) + bush(240, 24, 1) + leafy(-120, 84, .7) + flower(-236, 60, 'lava', 1.4) + flower(-90, 98, 'sun', 1.3) + flower(206, 66, 'lava', 1.4) + flower(262, 48, 'foam', 1.3) + tuft(-190, 100) + tuft(220, 100)
  + (over.push(ride('crawl', T(34), bit('legs', -210, 138, [-42, -4, 42, 20], l('M-22 4L-32 13M18 4L10 13', 'wood', 9), T(1.2)), bit('legs', -210, 138, [-42, -4, 42, 20], l('M-10 5L-16 14M26 4L36 12', 'wood', 9), T(1.2, .6)), bit('', -210, 138, [-34, -20, 50, 12], f('M26 4C30-10 48-8 46 2C44 8 34 8 26 6z', 'wood') + f('M-30 6C-28-22 24-24 28 6z', 'leaf') + l('M-14-10L-4 4M4-14L12 4', 'grass', 3) + '<circle cx="39" cy="-1" r="2.200"/>'))), '')
  + palm(-338, 34, 1.3, -1) + flock(-330, 26, 11) + butterfly(200, 40, 'sun', 2) + butterfly(-240, 30, 'foam', 6) + lucis(13, 23, [-290, -40, 280, 120]) + sea(1, 4, SWORD, 120) + (under.push(ride('patrol', T(22), turtle(-270, 316, .95), turtle(-392, 330, .55, 1.4))), '');

// ---------- 6. El volcán ----------
const volcan = () => base([1.02, .98, 1.02, .98, 1.02, .99, 1.01, .98], 0, -30, 350, 138)
  + f('M-300-58C-190-150-140-270-108-372Q-86-404-52-392Q-6-416 30-392Q72-402 92-366C124-262 190-140 300-58C180 6-180 6-300-58z', 'rock') + f('M92-366C124-262 190-140 300-58C240-26 160-10 90-6C130-120 60-250 74-392Q88-384 92-366z', 'rock2')
  + f('M-114-354Q-86-404-52-392Q-6-416 30-392Q72-402 98-346C108-286 74-280 70-316C62-330 46-320 48-280C50-222 14-224 14-272C10-300-10-302-16-270C-20-214-58-222-54-280C-56-306-70-304-76-290C-88-268-122-290-114-354z', 'lava') + f('M-84-366Q-6-398 68-366Q-6-348-84-366z', 'sun') + act('glow', -8, -376, [-150, -90, 150, 90], '', halo('lava') + T(2.4)) + [0, 1, 2].map(i => act('leap', -8 + (i - 1) * 34, -330, [-14, -110, 14, 4], o(0, -92 - i * 8, 9 - i * 2, i === 1 ? 'sun' : 'lava'), T(4.2, i * 1.5))).join('')
  + [0, 1, 2, 3, 4].map(i => puff(-20 + i % 3 * 12, -412, 1.35, 7.5, i * 1.5)).join('') + l('M-150-150l14 24M176-150l-12 26M-60-160l6 22', 'rock2', 6, 'opacity=".6"')
  + palm(-318, -52, 1.4) + palm(-240, -30, 1.2, -1) + palm(322, -48, 1.4, -1) + palm(248, -28, 1.1)
  // el concierto al pie del volcán
  + g(0, 26, 1, sh(0, 8, 150) + f('M-142 6V-24H142V6z', 'trunk') + f('M-150-24L-122-46H122L150-24z', 'roof') + l('M-90-24L-74-46M-30-24L-24-46M30-24L24-46M90-24L74-46', 'trunk', 3) + l('M-128-32V-158M128-32V-158M-128-158H128', 'rock2', 9)
    + f('M-124-154H124V-132Q104-116 83-132Q62-116 41-132Q20-116 0-132Q-20-116-41-132Q-62-116-83-132Q-104-116-124-132z', 'lava') + [-96, -48, 0, 48, 96].map((x, i) => act('blink', x, -138, [-10, -10, 10, 10], o(0, 0, 9, 'sun'), T(1.2, i * .24))).join('') + [-96, 0, 96].map((x, i) => act('spot-light', x, -118, [-36, 0, 36, 102], f('M0 0L32 98H-32z', 'sun', 'opacity=".32"'), T(3, i * 1.1))).join('') + f('M-116-44V-88H-84V-44zM84-44V-88H116V-44z', 'rock2') + [-100, 100].map(x => o(x, -74, 7, 'rock') + o(x, -57, 10, 'rock')).join('') + l('M0-40V-84L10-92', 'rock2', 4) + o(12, -94, 6, 'rock2'))
  + torch(-186, 40, 1.1) + torch(186, 40, 1.1) + flags(-186, -40, -128, -128, 3) + flags(128, -128, 186, -40, 3)
  + [[-110, 96, 'shallow'], [-66, 112, 'lava'], [-20, 100, 'sun'], [28, 116, 'shallow'], [74, 98, 'lava'], [120, 112, 'sun'], [-150, 122, 'sun'], [0, 140, 'lava'], [-88, 146, 'foam'], [92, 146, 'foam']].map(([x, y, c], i) => sh(x, y, 18) + act('hop k', x, y, [-18, -42, 18, 2], f('M-15 0C-16-22 16-22 15 0z', c) + `<circle cy="-24" r="11" fill="${['#8a5a3a', '#c98a5b', '#e8b98a', '#6b4229'][i % 4]}"/>` + f('M-12-26C-12-42 12-42 12-26Q0-32-12-26z', i % 3 ? 'rock2' : 'trunk') + (i % 3 ? '' : l('M-13-6L-15-32M13-6L15-32', 'rock', 5)), T(.62, i * .13))).join('') + notes(-104, -70) + notes(96, -70, 2.2) + flock(-250, 30, 8) + sea(1, 5, SHARK, 130) + (under.push(octopus(-372, 330, 1.05)), '') + boom(-250, -330, 1, 'lava', 0) + boom(236, -350, 1.15, 'jelly', 1.9) + boom(-120, -420, .8, 'shallow', 3.6);

const E = ISLES, mid = (i, dx, dy) => `M${E[i].join(' ')}Q${(E[i][0] + E[i + 1][0]) / 2 + dx} ${(E[i][1] + E[i + 1][1]) / 2 + dy} ${E[i + 1].join(' ')}`;
const SVG = (b, art) => `<svg class="ground" viewBox="${b.join(' ')}">${art}</svg>`;
function buildWorld() {
  box = [0, 0, W, H]; over = []; under = [];
  const water = `<path d="M-900-600H${W + 900}V300H-900z" fill="var(--i-sky)"/>${stars()}<circle cx="1550" cy="150" r="96" fill="var(--i-sun)"/>${f(`M-900 300H${W + 900}V340H-900z`, 'deep', 'opacity=".35"')}
    ${dots(mid(0, 0, 210))}${dots(mid(1, 0, -160))}${dots(mid(2, 0, 170))}${dots(mid(3, 0, -160))}${dots(mid(4, 0, 170))}`;
  [[500, 90, 1.7], [1950, 60, 1.4], [3050, 170, 1.5], [150, 180, 1.2], [1100, 60, 1.1], [2600, 40, 1.2]].forEach(([x, y, e], i) => act('i-clouds drift', x, y, [-4 * e, -2 * e, 178 * e, 62 * e], cloud(0, 0, e), T(40 + i * 7, i * 13)));
  for (let i = 0; i < 16; i++) act('i-stars blink', 120 + i * 223, 30 + i * 97 % 230, [-9, -9, 9, 9], '<path fill="#fff" d="M0-9L2-2L9 0L2 2L0 9L-2 2L-9 0L-2-2z"/>', T(2.4 + i % 3, i * .7));
  [[1700, 2250], [330, 1900], [1750, 1850], [430, 1130], [1780, 1500], [1650, 1150], [1650, 760], [3150, 1150], [3180, 1950], [1500, 480], [3050, 520], [1650, 2560], [3060, 2100], [420, 2560], [1480, 2020], [480, 1960], [1880, 2420], [2050, 1130], [3120, 1290], [1530, 940], [520, 1780], [1900, 520], [470, 980], [3080, 2590]].forEach(([x, y], i) => act('ripple', x, y, [-4, -12, 90, 12], wave(0, 0, 66 + i % 3 * 8), T(4 + i % 4, i * 1.3)));
  [[1720, 2010, 1.1, 46], [3150, 1130, 1, 60], [1700, 560, .8, 52]].forEach(([x, y, e, d], i) => over.push(ride('sail', T(d, i * 9), bit('float', x, y, [-64 * e, -94 * e, 66 * e, 48 * e], boat(0, 0, e), T(3.2, i)))));
  leap(1730, 2520, 8, 2, DOLPHIN, 120); leap(1800, 1290, 10, 6, DOLPHIN, 120);
  leap(330, 2600, 9, 5, DOLPHIN, 120);
  // alrededor de las islas, solo en «Ver mapa»
  const friends = [ride('patrol', T(24), bigWhale(320, 1900, 1.35)), ride('patrol', T(30, 9), turtle(3270, 2010, 2), turtle(3110, 2070, 1.1, 1.2)), ride('patrol', T(28, 15), turtle(250, 1150, 1.6)),
    ...[[1700, 2600, 1.5, 0], [1880, 2510, 1.1, 1.6], [3250, 2560, 1.7, 2.4], [3140, 2660, 1.1, .7]].map(([x, y, e, w]) => bit('jelly', x, y, [-50 * e, -56 * e, 50 * e, 80 * e], g(0, 0, e, '<g opacity=".85">' + l('M-26 0Q-34 26-24 44T-28 74M-8 2Q-14 30-4 48T-8 78M10 2Q4 28 14 46T10 76M28 0Q22 24 32 42T28 70', 'kraken', 5) + f('M-40 4C-42-60 42-60 40 4Q30-6 20 4T0 4T-20 4T-40 4z', 'jelly') + o(-20, -28, 6, 'foam', 8) + '</g>' + EYE(-11, -16, 5) + EYE(13, -16, 5) + smile(1, -9, 5)), T(4.6, w)))];
  let html = SVG(box, water) + `<div class="isl lejos" style="inset:0"><i class="hondo"></i>${friends.join('')}</div><div class="isl sea live">${under.join('')}${over.join('')}</div>`;
  [playa, pueblo, faro, selva, cascada, volcan].map((make, i) => {
    box = BOX; over = []; under = []; const art = make() + (i ? TRAIL(i) : ''), [x, y] = E[i];
    return [y, `<div class="isl" data-isl="${i + 1}" style="left:${pct(x + BOX[0], W)};top:${pct(y + BOX[1], H)};width:${pct(BOX[2], W)};height:${pct(BOX[3], H)}">${under.join('')}${SVG(BOX, art)}${over.join('')}</div>`];
  }).sort((a, b) => a[0] - b[0]).forEach(a => { html += a[1]; });
  box = [0, 0, W, H];
  return html + `<div class="isl lejos" style="inset:0">${plane(0, 620, 2.3)}</div>`;
}
let world = '';

// ---------- Tú ----------
export const me = `<svg viewBox="0 0 130 176" aria-hidden="true"><ellipse class="me-shade" cx="65" cy="169" rx="34" ry="7" fill="#12343b" opacity=".22"/>
<g class="me-body"><path class="ella" d="M41 40Q31 74 36 96Q48 104 56 90L58 66H72L76 90Q84 104 95 96Q99 74 89 40Q65 20 41 40z" fill="var(--yo-pelo2)"/><g class="me-legs" fill="var(--yo-piel2)"><path d="M46 124h15v40q-9 5-20 3q0-6 5-8zM69 124h15v35q5 2 5 8q-11 2-20-3z"/></g>
<path class="el" d="M42 108h46l2 32H69l-4-12l-4 12H40z" fill="var(--yo-short)"/><path class="ella" d="M43 106h44l11 36q-33 9-66 0z" fill="var(--yo-short)"/><path d="M38 84Q42 70 58 70h14q16 0 20 14l-3 32H41z" fill="var(--yo-camisa)"/><path d="M56 70q9 10 18 0l-3-6H59z" fill="var(--yo-piel2)"/>
<path d="M40 78q-14 14-9 30l22 4" fill="none" stroke="var(--yo-piel2)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="65" cy="46" r="23" fill="var(--yo-piel)"/><path d="M42 48q-3-26 23-26t23 26q-4-10-10-12q-14 4-28 0q-5 4-8 12z" fill="var(--yo-pelo)"/><circle cx="57" cy="49" r="2.800" fill="#24130c"/><circle cx="74" cy="49" r="2.800" fill="#24130c"/><path class="me-smile" d="M58 57q8 8 15 0" fill="none" stroke="#24130c" stroke-width="3" stroke-linecap="round"/><g class="ella"><path d="M43 40Q37 62 42 84Q50 80 49 62Q48 50 50 40zM87 40Q93 62 88 84Q80 80 81 62Q82 50 80 40z" fill="var(--yo-pelo)"/><path d="M53.500 46.500l-3.500-2.500M54.500 45l-2-3.500M77.500 46.500l3.500-2.500M76.500 45l2-3.500" stroke="#24130c" stroke-width="1.700" stroke-linecap="round"/><circle cx="52" cy="56" r="3.200" fill="#f2613f" opacity=".35"/><circle cx="79" cy="56" r="3.200" fill="#f2613f" opacity=".35"/></g><g class="me-mouth"><ellipse cx="65.500" cy="60" rx="5.800" ry="6.200" fill="#24130c"/><path d="M61.500 63.500q4-3.500 8 0q-4 4.500-8 0z" fill="#ee6a5a"/></g>
<path d="M27 36q38-16 76 0q-6 8-38 6t-38-6z" fill="var(--yo-gorro2)"/><path d="M44 33q2-24 21-24t21 24q-21-7-42 0z" fill="var(--yo-gorro)"/><path d="M44 33q21-7 42 0l1-6q-22-7-44 0z" fill="var(--yo-camisa)"/>
<g transform="rotate(-24 60 104)"><path d="M70 99h46v9H70z" fill="var(--yo-uke2)"/><path d="M114 95h13l3 8.500l-3 8.500h-13z" fill="var(--yo-uke2)"/><path d="M28 103.500c0-14 13-19 24-14c5 2 8 1 12-1c10-4 17 4 17 15s-7 19-17 15c-4-2-7-3-12-1c-11 5-24 0-24-14z" fill="var(--yo-uke)" stroke="var(--yo-uke2)" stroke-width="2"/><circle cx="62" cy="103.500" r="6.500" fill="var(--yo-uke2)"/><path d="M37 97v13" stroke="var(--yo-uke2)" stroke-width="4"/><path d="M38 101.500h86M38 105.500h86" stroke="#fff" stroke-width="1.200"/></g>
<path d="M90 80q14 6 8 16l-6 2" fill="none" stroke="var(--yo-piel2)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><g class="me-hand"><path d="M34 106l22 2" stroke="var(--yo-piel2)" stroke-width="11" stroke-linecap="round"/><circle cx="58" cy="107" r="7" fill="var(--yo-piel)"/></g></g>
<g class="me-notes" fill="#fff" stroke="#12343b" stroke-width="1.500"><path d="M112 74a6 5-20 1 0 7-2V52q7 3 7 10q6-11-10-19V69Q114 69 112 74z"/><path d="M112 74a6 5-20 1 0 7-2V52q7 3 7 10q6-11-10-19V69Q114 69 112 74z"/></g><g class="me-canoe"><path d="M-8 128q73 26 146 0q-8 40-73 40T-8 128z" fill="var(--i-trunk)"/><path d="M-3 138q68 22 136 0" fill="none" stroke="var(--i-roof)" stroke-width="6"/><path d="M-14 170q14-9 28 0t28 0t28 0t28 0t28 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/></g></svg>`;
// solo la cara, para el botón de arriba
export const face = me.replace('0 0 130 176', '22 3 86 86');

// ---------- la cámara ----------
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pct = (v, all) => (v / all * 100).toFixed(3) + '%';
const shot = (x, y, z = 1) => `translate(${pct(600 - x * z, W)}, ${pct(450 - y * z, H)}) scale(${z})`;
// dónde se para tu personaje: junto a su lección
const place = ({ stage, lesson }) => { const [x, y] = E[stage - 1], p = SPOTS[stage - 1][lesson - 1]; return [x + p[0] + (p[2] || -74), y + p[1] + 14]; };
const SEEN = 'mi-ukulele-isla';

const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

// El mundo se monta una vez y se queda: home() muestra las islas; close() acerca la cámara al
// personaje y walk(k) lo lleva de una lección a la siguiente. seen() = [x, y, ancho, alto] de lo que
// queda a la vista: la cámara encuadra ahí la isla completa, con cualquier forma de ventana.
export function mountWorld(box, seen, panel) {
  box.innerHTML = `<div class="island-in"><div class="world"><div class="scene" aria-hidden="true">${world ||= buildWorld()}</div><div class="spots"></div>
    <div class="me">${me}<a class="me-edit" href="#/personaje" aria-label="${t('me.change')}" title="${t('me.change')}"></a></div>
    ${E.map(([x, y], i) => `<button class="stop isle" data-stage="${i + 1}" style="left:${pct(x, W)};top:${pct(y + 120, H)}" aria-label="${t('course.isle', { n: i + 1, name: t(`course.isle.${i + 1}`) })}"><span>${i + 1}</span></button>`).join('')}</div></div>
    <div class="isle-nav"><button data-go="-1" aria-label="${t('course.prevIsle')}">${icon('volver')}</button><b></b><button data-go="1" aria-label="${t('course.nextIsle')}">${icon('flecha')}</button><button class="isle-map" data-map></button><button class="isle-son" data-sonido></button></div>`;
  const $ = q => box.querySelector(q), w = $('.world'), who = $('.me'), nav = $('.isle-nav');
  let cur = 1, map = false, busy = false, near = false, at = null, onStage = () => { }, onMap = () => { }, drawn = '', pos = null, posStage = 1, trek = 0, shotNow = 0, last = '';
  // solo vive la isla que se mira (al navegar, la de salida y la de llegada); en el mapa, lo esencial
  const wake = (...n) => box.querySelectorAll('[data-isl]').forEach(b => b.classList.toggle('live', n.includes(+b.dataset.isl)));
  const paint = () => {
    box.classList.toggle('is-map', map); box.classList.toggle('is-near', near); box.dataset.isle = cur; wake(map ? 0 : cur); nav.inert = near;
    $('.isle-nav b').textContent = map ? t('course.map') : t('course.isle', { n: cur, name: t(`course.isle.${cur}`) });
    $('[data-go="-1"]').disabled = map || cur === 1; $('[data-go="1"]').disabled = map || cur === 6;
    $('[data-map]').textContent = map ? t('course.closeMap') : t('course.openMap');
    box.querySelectorAll('.isle').forEach(b => { b.tabIndex = map ? 0 : -1; b.classList.toggle('here', +b.dataset.stage === at?.stage); });
    $('.me-edit').tabIndex = map || near ? -1 : 0;
    box.querySelectorAll('a.spot').forEach(b => { b.tabIndex = !map && !near && cur === +b.dataset.in ? 0 : -1; });
  };
  // cabe entero un recuadro de ancho × alto (en unidades del mundo) centrado en x, y
  const frame = (x, y, wide, high, k = 1, max = 1.35) => {
    const [x0, y0, sw, sh] = seen(near), u = w.offsetWidth / W, z = Math.min(sw / wide / u, sh / high / u, max) * k;
    return shot(x - (x0 + sw / 2 - box.clientWidth / 2) / u / z, y - (y0 + sh / 2 - box.clientHeight / 2) / u / z, z);
  };
  const view = (n, k) => frame(E[n - 1][0], E[n - 1][1] + CAM_Y[n - 1], 1030 / CAM_Z[n - 1], 690 / CAM_Z[n - 1], k);
  const all = () => frame(1750, 1420, 3080, 2640);
  // mover la cámara. Al llegar se suelta la capa para que el dibujo quede nítido a su nuevo tamaño
  const shoot = (frames, ms, easing = 'cubic-bezier(.45,.05,.25,1)') => {
    const k = ++shotNow, from = getComputedStyle(w).transform; w.style.transform = last = frames[frames.length - 1].transform;
    w.getAnimations().filter(a => !(a instanceof CSSTransition)).forEach(a => a.cancel());
    if (!ms || calm()) { w.classList.remove('moving'); return Promise.resolve(); }
    w.classList.add('moving');
    return w.animate([{ transform: from }, ...frames], { duration: ms, easing }).finished.catch(() => { }).then(() => { if (k === shotNow) w.classList.remove('moving'); });
  };
  const fly = (to, ms) => shoot([{ transform: to }], ms);
  const stand = p => { who.style.left = pct(p[0], W); who.style.top = pct(p[1], H); };
  // el personaje va a otro punto: en la arena camina, y la canoa solo aparece en el agua
  const travel = async (to, stage, ms) => {
    const k = ++trek; pos = to; posStage = stage;
    if (calm() || !ms) { who.style.transition = 'none'; stand(to); who.classList.remove('walking', 'sailing'); return true; }
    const dry = () => { const c = getComputedStyle(who), x = parseFloat(c.left) / w.offsetWidth * W, y = parseFloat(c.top) / w.offsetHeight * H; return E.some(([a, b]) => ((x - a) / 430) ** 2 + ((y - b) / 250) ** 2 < 1); };
    const watch = () => { if (k !== trek || !box.isConnected) return; const d = dry(); who.classList.toggle('walking', d); who.classList.toggle('sailing', !d); requestAnimationFrame(watch); };
    who.classList.add('walking'); if (ms > 2500) requestAnimationFrame(watch);
    who.style.transition = `left ${ms}ms ease-in-out, top ${ms}ms ease-in-out`; stand(to);
    await new Promise(r => setTimeout(r, ms));
    if (k !== trek) return false;
    trek++; who.classList.remove('sailing', 'walking'); who.style.transition = ''; return true;
  };
  // el nombre de cada lección va donde no tape otra parada, otro nombre ni a tu personaje; si no cabe, se
  // queda guardado (sale al pasar el mouse y siempre está en el pensum)
  const tags = () => {
    const u = w.offsetWidth / W, hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], who0 = place(at);
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const [ex, ey] = E[n - 1], S = [...box.querySelectorAll(`a.spot[data-in="${n}"]`)].map((a, i) => { const [x, y] = SPOTS[n - 1][i], tag = a.lastElementChild; return { a, tag, now: a.classList.contains('now'), x: (ex + x) * u, y: (ey + y) * u, r: a.firstElementChild.offsetWidth / 2 + 2, w: tag.offsetWidth, h: tag.offsetHeight }; });
      const taken = S.map(s => [s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r]), edge = [(ex - 505) * u, (ey - 330) * u, (ex + 505) * u, (ey + 296) * u];
      if (at.stage === n) taken.push([(who0[0] - 52) * u, (who0[1] - 178) * u, (who0[0] + 52) * u, (who0[1] + 4) * u]);
      // cada nombre tiene varios lugares posibles, del mejor al peor; se queda la combinación más clara
      const spots = S.map((s, i) => {
        const g = s.r + 4, W2 = s.w / 2, H2 = s.h / 2, d = g * .7, k = W2 * .55, feet = at.stage === n ? (who0[1] + 9) * u - s.y + H2 : 0; // si tu personaje tapa la parada, el nombre va bajo sus pies o a su lado
        const under = at.stage === n && Math.abs(who0[0] * u - s.x) < 56 * u + s.r && s.y > (who0[1] - 178) * u - s.r && s.y < who0[1] * u + s.r, lx = (who0[0] - 58) * u - s.x - W2, rx = (who0[0] + 58) * u - s.x + W2;
        return [[0, g + H2], [k, g + H2], [-k, g + H2], [0, -g - H2], [g + W2, 0], [-g - W2, 0], [k, -g - H2], [-k, -g - H2], [d + W2, d + H2], [-d - W2, d + H2], [d + W2, -d - H2], [-d - W2, -d - H2], ...(feet > g && feet < g + 60 * u ? [[0, feet], [-k, feet], [k, feet], [-W2, feet], [W2, feet]] : []), [-g - W2, -H2], [-g - W2, H2], [g + W2, -H2], [g + W2, H2], ...(under ? [0, -H2, H2, -H2 * 3, H2 * 3].flatMap(y => [[lx, y], [rx, y]]) : [])].map(([dx, dy], c) => {
          const q = [s.x + dx - W2 - 2, s.y + dy - H2 - 2, s.x + dx + W2 + 2, s.y + dy + H2 + 2], wide = [q[0] - 9, q[1] - 9, q[2] + 9, q[3] + 9];
          return { dx, dy, q, cost: c + (taken.some((t, j) => j < S.length && j !== i && hit(wide, t)) ? 12 : 0) }; // pegado a otra parada confunde
        }).filter(({ q }) => q[0] > edge[0] && q[2] < edge[2] && q[1] > edge[1] && q[3] < edge[3] && !taken.some(t => hit(q, t))).sort((a, b) => a.cost - b.cost);
      });
      let win = null, least = Infinity, tries = 0;
      const pick = (i, got, cost) => {
        if (cost >= least || ++tries > 30000) return;
        if (i === S.length) { win = got; least = cost; return; }
        for (const c of spots[i]) if (!got.some(o => o && hit(o.q, c.q))) pick(i + 1, [...got, c], cost + c.cost);
        pick(i + 1, [...got, null], cost + (S[i].now ? 900 : 300));
      };
      pick(0, [], 0);
      S.forEach((s, i) => { const c = win[i]; s.ok = !!c; s.tag.style.translate = `calc(-50% + ${(c ? c.dx : 0).toFixed(1)}px) calc(-50% + ${(c ? c.dy : s.r + 4 + s.h / 2).toFixed(1)}px)`; s.a.classList.toggle('mudo', !c); });
      if (S.filter(s => !s.ok).length > 1) S.forEach(s => s.a.classList.add('mudo')); // todos o ninguno: en el teléfono se leen en «Lecciones» y en el pensum
    }
  };
  const go = (n, ms = 900) => { play('whoosh'); const dir = n < cur ? -1 : 1; cur = n; if (map) onMap(false); map = false; paint(); onStage(n, dir); return fly(view(n), ms); };
  box.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (!busy) go(Math.min(6, Math.max(1, cur + +b.dataset.go))); });
  // un toque: música y sonidos, solo sonidos, silencio
  const SAY = { todo: ['nota', 'settings.soundAll'], toques: ['parlante', 'settings.soundTaps'], nada: ['mudo', 'settings.soundOff'] };
  const ears = () => { const b = $('[data-sonido]'); if (!box.isConnected) return removeEventListener('uke-sonido', ears); const [i, k] = SAY[getSound()]; b.innerHTML = icon(i); b.title = b.ariaLabel = `${t('settings.sound')}: ${t(k)}`; };
  $('[data-sonido]').onclick = () => { setSound(LEVELS[(LEVELS.indexOf(getSound()) + 1) % LEVELS.length]); toast(t(SAY[getSound()][1]), 1600); }; ears(); addEventListener('uke-sonido', ears);
  $('[data-map]').onclick = () => { if (busy) return; if (map) return go(cur, 700); play('whoosh'); map = true; paint(); onMap(true); fly(all(), 700); };
  box.querySelectorAll('.isle').forEach(b => b.onclick = () => go(+b.dataset.stage, 700));

  // deslizar con el dedo (o arrastrar con el mouse) cambia de isla
  let drag = null, slid = false;
  box.addEventListener('dragstart', e => e.preventDefault());
  box.addEventListener('pointerdown', e => { slid = false; if (!map && !busy && !near && e.isPrimary && !e.target.closest('.isle-nav')) drag = { x: e.clientX, y: e.clientY, on: false }; });
  box.addEventListener('pointermove', e => {
    if (!drag || !e.isPrimary) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) { if (Math.hypot(dx, dy) < 10) return; if (Math.abs(dx) < Math.abs(dy)) { drag = null; return; } drag.on = slid = true; box.setPointerCapture(e.pointerId); w.classList.add('moving'); w.style.transition = 'none'; }
    const wall = dx > 0 ? cur === 1 : cur === 6; w.style.translate = `${dx * (wall ? .2 : .85)}px 0`;
  });
  const drop = e => {
    if (!drag?.on) { drag = null; return; }
    const dx = e.clientX - drag.x; drag = null; w.style.transition = calm() ? 'none' : 'translate .6s cubic-bezier(.3,.7,.3,1)'; w.style.translate = '0px 0';
    if (e.type === 'pointerup' && Math.abs(dx) > Math.min(70, box.clientWidth * .16)) { const n = cur + (dx < 0 ? 1 : -1); if (n >= 1 && n <= 6) return void go(n, 800); }
    fly(view(cur), 600);
  };
  box.addEventListener('pointerup', drop); box.addEventListener('pointercancel', drop);
  box.addEventListener('click', e => { if (slid) { e.preventDefault(); e.stopPropagation(); slid = false; } }, true);

  // la cámara de cerca: el personaje queda en el centro de lo que deja ver el panel
  const portrait = () => {
    const [x0, y0, sw, sh] = seen(near), u = w.offsetWidth / W, tall = sh > 300;
    const z = Math.min(4, (tall ? .4 : .8) * sh / (185 * u), .5 * sw / (137 * u));
    return shot(pos[0] - (x0 + sw / 2 - box.clientWidth / 2) / u / z, pos[1] - (tall ? 100 : 82) - (y0 + sh / 2 - box.clientHeight / 2) / u / z, z);
  };
  // cambió la ventana o el panel: se vuelve a encuadrar (si ya se está moviendo, al terminar)
  let size = 0;
  const refit = () => {
    if (!pos || !box.isConnected) return;
    if (!near) tags();
    if (busy || drag || w.classList.contains('moving')) { clearTimeout(size); size = setTimeout(refit, 250); return; }
    const to = near ? portrait() : map ? all() : view(cur); if (to !== last) fly(to, 350);
  };
  const eye = new ResizeObserver(refit); eye.observe(box); eye.observe(panel);
  // si la isla no está a la vista, no se gasta nada
  new IntersectionObserver(([v]) => box.classList.toggle('asleep', !v.isIntersecting)).observe(box);

  return {
    // at {stage, lesson} = dónde vas; spots = [{stage, n, state, href (sin href: con candado), label}]; onStage(n, dir) al cambiar de isla
    async home(o) {
      const first = !pos, was = near; ({ at, onStage, onMap = () => { } } = o); near = map = false;
      const old = drawn;
      $('.spots').innerHTML = drawn = o.spots.map(p => { const [a, b] = E[p.stage - 1], [x, y] = SPOTS[p.stage - 1][p.n - 1]; return `<a class="stop spot ${p.state}" data-in="${p.stage}" style="left:${pct(a + x, W)};top:${pct(b + y, H)}" data-id="${p.stage}-${p.n}" ${p.href ? `href="${p.href}"` : 'role="button"'} aria-label="${p.label}"><span>${p.state === 'done' ? icon('check') : p.href ? p.n : icon('candado')}</span><em class="tag">${p.tag}</em></a>`; }).join('');
      tags(); document.fonts?.ready.then(() => { if (box.isConnected) tags(); });
      // si avanzaste desde la última vez, el personaje hace el camino delante de ti
      let seenAt = null; try { const m = (localStorage.getItem(SEEN) || '').match(/^([1-6])-([1-6])$/); if (m) seenAt = { stage: +m[1], lesson: +m[2] }; } catch { }
      try { localStorage.setItem(SEEN, `${at.stage}-${at.lesson}`); } catch { }
      if (first) { const p = seenAt && (seenAt.stage < at.stage || (seenAt.stage === at.stage && seenAt.lesson < at.lesson)) ? seenAt : at; posStage = p.stage; stand(pos = place(p)); }
      if (old && old !== drawn) box.querySelectorAll('.spot.done').forEach(x => x.classList.add('fresh'));
      const from = posStage, to = place(at), far = Math.hypot(to[0] - pos[0], to[1] - pos[1]);
      cur = from; paint(); onStage(at.stage, 0);
      if (first) { w.style.transform = view(from, .8); fly(view(from), 1300); }
      else fly(view(from), was ? 950 : 0);
      if (far < 2) return;
      busy = true; const k = ++trek;
      await new Promise(r => setTimeout(r, calm() ? 0 : first || was ? 800 : 400));
      if (k !== trek || near) { busy = false; return; }
      if (from !== at.stage) {
        wake(from, at.stage); const [x1, y1] = E[from - 1], [x2, y2] = E[at.stage - 1];
        shoot([{ transform: frame((x1 + x2) / 2, (y1 + y2) / 2 - 40, 1030, 690, .62) }, { transform: view(at.stage) }], 4200, 'ease-in-out');
      }
      const ok = await travel(to, at.stage, from !== at.stage ? 4200 : Math.min(1300, 400 + far * 6));
      busy = false; if (ok && !near) { cur = at.stage; paint(); }
    },
    back: () => go(at.stage), look: n => { if (!busy) go(n || cur, 700); },
    // de cerca, en la lección que toca (sin lección: donde esté)
    close(p) {
      const first = !pos; if (first) { posStage = p?.stage || 1; pos = place(p || { stage: 1, lesson: 1 }); stand(pos); }
      near = true; map = busy = false; cur = p?.stage || posStage; at ||= p; w.style.translate = '';
      const to = p ? place(p) : pos, d = Math.hypot(to[0] - pos[0], to[1] - pos[1]);
      if (d > 2) travel(to, cur, 800); else { trek++; who.classList.remove('walking', 'sailing'); }
      paint(); fly(portrait(), first ? 0 : 950);
    },
    // k de 0 a 1: cuánto avanzó hacia la lección siguiente
    walk(p, k) {
      const to = mix(place(p), p.lesson < 6 ? place({ ...p, lesson: p.lesson + 1 }) : place(p), k);
      if (Math.hypot(to[0] - pos[0], to[1] - pos[1]) < 2) return;
      travel(to, p.stage, 900); fly(portrait(), 1100);
    },
    // el micrófono va al lado de tu personaje y lo sigue
    mic(el) {
      if (el.parentNode !== box) box.append(el);
      const a = who.getBoundingClientRect(), b = box.getBoundingClientRect(), [x0, y0, sw, sh] = seen(true), W = el.offsetWidth, H = el.offsetHeight, fits = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
      const left = a.left - b.left - W + a.width * .06, narrow = left < x0 + 6 && sh > 300; // si a su lado no cabe, va debajo de los pies
      const x = fits(narrow ? a.left - b.left + (a.width - W) / 2 : left, x0 + 6, x0 + sw - W - 6), y = fits(a.top - b.top + (narrow ? a.height + 4 : a.height * .28), y0 + 5, y0 + sh - H - 5);
      el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    },
    // en una lección con micrófono, toca solo cuando tú tocas (null: vuelve a tocar por su cuenta)
    hears(on) { who.classList.toggle('oyendo', on != null); who.classList.toggle('suena', !!on); },
    cheer(big) { if (calm()) return; who.classList.remove('cheer', 'party'); void who.offsetWidth; who.classList.add(big ? 'party' : 'cheer'); setTimeout(() => who.classList.remove('cheer', 'party'), big ? 3600 : 800); },
  };
}
