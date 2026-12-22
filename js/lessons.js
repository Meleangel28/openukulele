// Las 36 lecciones: seis por isla. Aquí van los datos; los textos están en js/lang/lessons.es.js y
// lessons.en.js (en el mismo orden que los pasos) y las pantallas en views/lesson.js.
// Las piezas son tradicionales o de dominio público, y solo van sus acordes o su melodía, sin letra.
//
//   ['tune']                         afinar
//   ['chord', 'F']                   un acorde nuevo: tres veces con el micrófono
//   ['change', ['C', 'F'], 8]        cambiar de uno a otro, en orden
//   ['race', ['C', 'F'], 10]         cuántos cambios en 40 segundos (la meta)
//   ['ear', ['C', 'Am']]             adivinar cuál sonó
//   ['strum', 'D-DU-UDU', { bpm }]   un rasgueo: se mide si cae a tiempo
//   ['tab', 'C0 E0*2 C0+A3', { u }]  notas sueltas: cuerda y traste, con + si van juntas y *2 si dura
//                                    el doble. u = segundos de la más corta; chord = acorde que se deja puesto
//   ['play', 'C Am F/G C', { bpm, strum | arp, swing }]   tocar una pieza; F/G son dos acordes en un compás
//                                    strum y arp llevan una marca por corchea: 8 en 4/4, 6 en 3/4 y 6/8
import { lang } from './i18n.js';

const ISLAND = 'D-DU-UDU', SOFT = 'D-DUD-DU', WALTZ = 'D-DUDU';
const x = (s, n) => Array(n).fill(s).join(' ');

export const LESSONS = {
  // ---------- 1. La playa ----------
  '1-1': { face: 'C', steps: [['tune'], ['chord', 'C'], ['chord', 'Am'], ['change', ['C', 'Am'], 8], ['play', 'C C Am Am C C Am C', { bpm: 72, strum: 'D-D-D-D-' }]] },
  '1-2': { face: '~D-DUD-DU', steps: [['strum', 'D-D-D-D-', { bpm: 72 }], ['strum', 'DUDUDUDU', { bpm: 66 }], ['strum', SOFT, { bpm: 72 }], ['play', 'C C Am Am C C Am C', { bpm: 76, strum: SOFT }]] },
  '1-3': { face: 'F', steps: [['chord', 'F'], ['change', ['Am', 'F'], 8], ['change', ['C', 'F'], 8], ['play', 'F F C C F Am F C', { bpm: 72, strum: 'D-D-D-D-' }]] },
  '1-4': { face: 'F', steps: [['change', ['C', 'F'], 8], ['race', ['C', 'F'], 10], ['strum', SOFT, { bpm: 80 }], ['play', 'C F C F Am F C C', { bpm: 80, strum: SOFT }]] },
  '1-5': { face: 'G', steps: [['chord', 'G'], ['change', ['C', 'G'], 8], ['change', ['F', 'G'], 8], ['play', 'C C G G F G C C', { bpm: 72, strum: 'D-D-D-D-' }]] },
  '1-6': { face: '~' + ISLAND, steps: [['change', ['C', 'Am', 'F', 'G'], 8], ['ear', ['C', 'Am', 'F', 'G']], ['strum', ISLAND, { bpm: 76 }], ['play', x('C Am F G', 3), { bpm: 84, strum: ISLAND }]] },
  // ---------- 2. El pueblito ----------
  '2-1': { face: 'Dm', steps: [['chord', 'Dm'], ['change', ['F', 'Dm'], 8], ['change', ['Dm', 'G'], 8], ['play', x('C F Dm G', 2), { bpm: 84, strum: SOFT }]] },
  '2-2': { face: 'G7', steps: [['chord', 'G7'], ['ear', ['G', 'G7']], ['change', ['C', 'G7'], 8], ['play', 'C C G7 G7 F C G7 C', { bpm: 84, strum: SOFT }]] },
  '2-3': { face: 'C7', steps: [['chord', 'C7'], ['change', ['C7', 'F'], 8], ['change', ['C', 'C7', 'F'], 9], ['play', 'C C7 F F C G7 C C', { bpm: 88, strum: ISLAND }]] },
  '2-4': { face: '~' + WALTZ, steps: [['strum', 'D-D-D-', { bpm: 96 }], ['strum', WALTZ, { bpm: 88 }], ['race', ['C', 'G7'], 12], ['play', 'C C G7 G7 G7 G7 C C F F C C G7 G7 C C', { bpm: 104, strum: WALTZ }]] },
  '2-5': { face: '#C0 E0 E3 A3', steps: [['tab', 'C0 C2 E0 E1 E3 A0 A2 A3'], ['tab', 'E0*2 E0*2 E1*2 E3*2 E3*2 E1*2 E0*2 C2*2 C0*2 C0*2 C2*2 E0*2 E0*3 C2 C2*4', { u: .26 }], ['tab', 'E0*2 E0*2 E1*2 E3*2 E3*2 E1*2 E0*2 C2*2 C0*2 C0*2 C2*2 E0*2 C2*3 C0 C0*4', { u: .26 }], ['play', 'C G7 C G7 C G7 C G7/C', { bpm: 88, strum: 'D-D-D-D-' }]] },
  '2-6': { face: 'C7', steps: [['change', ['C', 'C7', 'F', 'G7'], 8], ['tab', 'C0 E0 E1 E3*5 C0 E0 E1 E3*5 C0 E0 E1 E3*2 E0*2 C0*2 E0*2 C2*4', { u: .36 }], ['play', 'C C C C C C G7 G7 C C7 F F C G7 C C', { bpm: 104, strum: SOFT }]] },
  // ---------- 3. El faro ----------
  '3-1': { face: 'D', steps: [['chord', 'A'], ['chord', 'D'], ['change', ['A', 'D'], 8], ['play', 'D D A A D D A D', { bpm: 80, strum: SOFT }]] },
  '3-2': { face: 'E7', steps: [['chord', 'A7'], ['chord', 'E7'], ['change', ['A', 'E7'], 8], ['play', x('A D E7 A', 2), { bpm: 84, strum: ISLAND }]] },
  '3-3': { face: '~D-XUD-XU', steps: [['strum', 'D--U-UD-', { bpm: 72 }], ['strum', 'D-XUD-XU', { bpm: 72 }], ['race', ['A', 'D'], 14], ['play', x('A D A E7', 2), { bpm: 88, strum: 'D-XUD-XU' }]] },
  '3-4': { face: 'Gm', steps: [['chord', 'Gm'], ['change', ['Dm', 'Gm'], 8], ['change', ['Dm', 'Gm', 'A7'], 9], ['play', 'Dm Dm Gm Gm Dm A7 Dm Dm', { bpm: 88, strum: 'D-D-DUDU' }]] },
  '3-5': { face: 'D', steps: [['change', ['D', 'A', 'G', 'A7'], 8], ['play', x('D A G A7', 2), { bpm: 84, strum: ISLAND }], ['race', ['G', 'D'], 14], ['play', 'D/A G/A7 D/A G/A7 D/A G/A7 D/A7 D', { bpm: 76, strum: 'D-DUD-DU' }]] },
  '3-6': { face: '#C2 E0 E2 A0', steps: [['change', ['D', 'A7', 'G'], 9], ['tab', 'C2 E0 E2*2 A0*2 A0*3 A2 A0*2 E2*2 C2*3 E0 E2*2 E2*2 E0*2 C2*2 E0*6', { u: .2 }], ['play', 'D D D A7 D D D/A7 D G G D A7 D D D/A7 D', { bpm: 108, strum: SOFT }]] },
  // ---------- 4. La selva ----------
  '4-1': { face: '#G0 C0 E0 A0', steps: [['tab', 'G0 C0 E0 A0 G0 C0 E0 A0'], ['tab', 'G0 C0 E0 A3 G0 C0 E0 A3', { chord: 'C' }], ['tab', 'G2 C0 E0 A0 G2 C0 E0 A0', { chord: 'Am' }], ['play', x('C Am F G', 2), { bpm: 66, arp: '01230123' }]] },
  '4-2': { face: 'Em', steps: [['chord', 'Em'], ['chord', 'D7'], ['change', ['G', 'Em'], 8], ['play', x('G Em C D7', 2), { bpm: 84, strum: ISLAND }]] },
  '4-3': { face: 'Bb', steps: [['chord', 'Bb'], ['change', ['F', 'Bb'], 8], ['race', ['F', 'Bb'], 8], ['play', x('F Bb C7 F', 2), { bpm: 80, strum: SOFT }]] },
  '4-4': { face: 'Cmaj7', steps: [['chord', 'Cmaj7'], ['chord', 'Gm7'], ['ear', ['C', 'Cmaj7', 'C7']], ['change', ['C', 'Cmaj7', 'C7', 'F'], 8], ['play', 'C Cmaj7 C7 F Gm7 C7 F F', { bpm: 72, arp: '01230123' }]] },
  '4-5': { face: 'F#m', steps: [['chord', 'F#m'], ['change', ['A', 'F#m'], 8], ['change', ['A', 'F#m', 'D', 'E7'], 8], ['play', x('A F#m D E7', 2), { bpm: 88, strum: ISLAND }]] },
  '4-6': { face: '#G2 E0 A0 C0', steps: [['change', ['Am', 'C', 'G', 'Em'], 8], ['tab', 'G2 E0 A0 C0 E0 A0 G2 E0 A0 C0 E0 A0', { chord: 'Am' }], ['play', 'Am C G Em Am F E7 E7 Am C G Em Am E7 Am Am', { bpm: 92, arp: '023123' }]] },
  // ---------- 5. La cascada ----------
  '5-1': { face: '~D-UD-U', steps: [['strum', 'D--D--', { bpm: 84, six: true }], ['strum', 'D-UD-U', { bpm: 84, six: true }], ['change', ['Am', 'Dm', 'E7'], 9], ['play', 'Am Am Dm Dm E7 E7 Am Am', { bpm: 92, strum: 'D-UD-U', six: true }]] },
  '5-2': { face: 'Bm', steps: [['chord', 'Bm'], ['change', ['G', 'Bm'], 8], ['change', ['D', 'Bm', 'G', 'A'], 8], ['play', x('D Bm G A', 2), { bpm: 84, strum: ISLAND }]] },
  '5-3': { face: '#G2 C0 E0 A0', steps: [['tab', 'G2 C0 E0 A0 E0 C0 G2 C0 E0 A0 E0 C0', { chord: 'Am' }], ['tab', 'G1 C2 E0 A2 E0 C2 G1 C2 E0 A2 E0 C2', { chord: 'E7' }], ['play', 'Am Am E7 E7 Am Dm E7 Am', { bpm: 88, arp: '012321', six: true }]] },
  '5-4': { face: 'Dmaj7', steps: [['chord', 'Gmaj7'], ['chord', 'Dmaj7'], ['chord', 'Em7'], ['play', 'Gmaj7 Gmaj7 Dmaj7 Dmaj7 Em7 A7 Dmaj7 Dmaj7', { bpm: 84, strum: 'D--U-UD-' }]] },
  '5-5': { face: 'Fm', steps: [['chord', 'Fm'], ['change', ['F', 'Fm', 'C'], 9], ['chord', 'B7'], ['change', ['Em', 'B7'], 8], ['play', 'C C F Fm Em B7 Em G7 C C F Fm C G7 C C', { bpm: 84, strum: SOFT }]] },
  '5-6': { face: '#G2 C0 E0 A0', steps: [['change', ['Am', 'C', 'D', 'F'], 8], ['change', ['Am', 'E7'], 8], ['play', 'Am C D F Am C E7 E7 Am C D F Am E7 Am E7', { bpm: 96, arp: '012321', six: true }]] },
  // ---------- 6. El volcán ----------
  '6-1': { face: 'B', steps: [['chord', 'B'], ['chord', 'C (alto)'], ['change', ['Bb', 'B', 'C (alto)'], 9], ['chord', 'Cm'], ['play', ['F', 'Bb', 'C (alto)', 'Bb', 'F', 'Bb', 'C (alto)', 'F'], { bpm: 88, strum: 'D-XUD-XU' }]] },
  '6-2': { face: '~DUDUDUDU', steps: [['strum', 'DUDUDUDU', { bpm: 84, swing: true }], ['change', ['A7', 'D7', 'E7'], 9], ['tab', 'E0 E3 A0 A3 A0 E3 E0 C3 C2 C0 E3 A0'], ['play', 'A7 A7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7', { bpm: 96, strum: 'DUDUDUDU', swing: true }]] },
  '6-3': { face: 'D7', steps: [['strum', 'D-DUDUDU', { bpm: 92 }], ['play', x('D7 G7 C C', 2), { bpm: 96, strum: 'D-DUDUDU' }], ['race', ['D7', 'G7'], 12], ['play', 'F F C C G7 G7 C C7 F F C C G7 G7 C C', { bpm: 88, strum: 'D-DUDUDU' }]] },
  '6-4': { face: 'Dm7', steps: [['chord', 'Dm7'], ['chord', 'C#dim7'], ['change', ['Dm7', 'G7', 'Cmaj7'], 9], ['play', x('Cmaj7 C#dim7 Dm7 G7', 2), { bpm: 88, strum: 'D-X-D-X-', swing: true }]] },
  '6-5': { face: '#C0+A3 A5 A7 A8', steps: [['tab', 'A0*2 A3*4 A5*2 A7*3 A8 A7*2 A5*4 A2*2 E3*3 A0 A2*2 A3*4 A0*2 A0*3 E4 A0*2 A2*4 E4*2 E0*4', { u: .2 }], ['tab', 'A0*2 A3*4 A5*2 A7*3 A8 A7*2 A5*4 A2*2 E3*3 A0 A2*2 A3*3 A2 A0*2 E4*3 E2 E4*2 A0*6', { u: .2 }], ['tab', 'A0*2 C0+A3*4 A5*2 C0+A7*3 A8 A7*2 C2+A5*4 A2*2 C2+E3*3 A0 A2*2 C0+A3*3 A2 A0*2 E4*3 E2 E4*2 C0+A0*6', { u: .24 }], ['play', 'Am C G Em Am F E7 E7 Am C G Em Am E7 Am Am', { bpm: 100, arp: '012321' }]] },
  '6-6': { face: '~' + ISLAND, steps: [['change', ['C', 'Am', 'F', 'Fm'], 8], ['tab', 'E3 A0 A2 A3 A2 A0 E3 E1 E0 E1 E3 E0 C0'], ['strum', ISLAND, { bpm: 100 }], ['play', 'C Am F G C Am F G F Fm C A7 D7 G7 C C', { bpm: 104, strum: ISLAND }]] },
};

// un acorde por compás, o dos: 'F/G' → ['F', 'G']
export const barsOf = p => (Array.isArray(p) ? p : p.split(' ')).map(b => b.split('/'));
// 'C0+A3*2' → { at: [[1, 0], [3, 3]], len: 2 }: [cuerda, traste], con las cuerdas en el orden G C E A
export const notesOf = p => p.split(' ').map(n => { const [a, len] = n.split('*'); return { at: a.split('+').map(q => ['GCEA'.indexOf(q[0]), +q.slice(1)]), len: +len || 1 }; });

export const TEXTS = (await import(`./lang/lessons.${lang}.js`)).default;
export const lessonName = id => TEXTS[id].n;
