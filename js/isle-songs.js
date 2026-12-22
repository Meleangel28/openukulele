// La canción de cada isla: en la última lección se elige una para tocarla con lo aprendido hasta ahí.
// La primera del idioma de la app es la que se recomienda. Aquí solo hay acordes, en versión sencilla y con
// un rasgueo sugerido (no hay letras). «own» = la pieza tradicional que ya traía la isla, con su melodía.
import { lang } from './i18n.js';
import { state, save } from './store.js';

const ISLAND = 'D-DU-UDU', SOFT = 'D-DUD-DU', WALTZ = 'D-DUDU';
const x = (s, n) => Array(n).fill(s).join(' ');
const s = (id, title, artist, l, chords, play, o, more = {}) => ({ id, title, artist, lang: l, steps: [['change', chords, 8], ['play', play, o]], ...more });
const own = (title, l, steps) => ({ id: 'propia', title, artist: '', lang: l, own: true, steps });

export const ISLE_SONGS = {
  1: [
    s('la-bamba', 'La Bamba', 'Ritchie Valens', 'es', ['C', 'F', 'G'], x('C/F G', 6), { bpm: 92, strum: SOFT }),
    s('riptide', 'Riptide', 'Vance Joy', 'en', ['Am', 'G', 'C'], x('Am G C C', 3), { bpm: 92, strum: 'D-DU-UDU' }, { verified: 'riptide' }),
    s('stand-by-me', 'Stand By Me', 'Ben E. King', 'en', ['C', 'Am', 'F', 'G'], x('C C Am Am F G C C', 2), { bpm: 96, strum: SOFT }),
  ],
  2: [
    s('cielito-lindo', 'Cielito lindo', 'Quirino Mendoza', 'es', ['C', 'C7', 'F', 'G7'], 'C C7 F F G7 G7 C C C C Dm Dm G7 G7 C C', { bpm: 112, strum: WALTZ }),
    s('sunshine', 'You Are My Sunshine', 'Jimmie Davis', 'en', ['C', 'C7', 'F', 'G7'], 'C C C C7 F F C C7 F F C C C G7 C C', { bpm: 104, strum: SOFT }),
    own('When the Saints Go Marching In', 'en', [['change', ['C', 'C7', 'F', 'G7'], 8], ['tab', 'C0 E0 E1 E3*5 C0 E0 E1 E3*5 C0 E0 E1 E3*2 E0*2 C0*2 E0*2 C2*4', { u: .36 }], ['play', 'C C C C C C G7 G7 C C7 F F C G7 C C', { bpm: 104, strum: SOFT }]]),
  ],
  3: [
    s('guantanamera', 'Guantanamera', 'Joseíto Fernández', 'es', ['D', 'G', 'A7'], x('D/G A7', 6), { bpm: 92, strum: SOFT }),
    s('twist-and-shout', 'Twist and Shout', 'The Beatles', 'en', ['D', 'G', 'A'], x('D/G A', 6), { bpm: 104, strum: ISLAND }),
    own('Oh! Susanna', 'en', [['change', ['D', 'A7', 'G'], 9], ['tab', 'C2 E0 E2*2 A0*2 A0*3 A2 A0*2 E2*2 C2*3 E0 E2*2 E2*2 E0*2 C2*2 E0*6', { u: .2 }], ['play', 'D D D A7 D D D/A7 D G G D A7 D D D/A7 D', { bpm: 108, strum: SOFT }]]),
  ],
  4: [
    s('besame-mucho', 'Bésame mucho', 'Consuelo Velázquez', 'es', ['Dm', 'Gm', 'A7', 'D7'], 'Dm Dm Gm Gm A7 A7 Dm Dm D7 D7 Gm Gm Dm A7 Dm Dm', { bpm: 92, strum: 'D-D-DUDU' }),
    s('over-the-rainbow', 'Over the Rainbow', 'Israel Kamakawiwoʻole', 'en', ['C', 'Em', 'F', 'G', 'Am'], x('C Em F C F C G Am/F', 2), { bpm: 84, strum: ISLAND }),
    own('Greensleeves', 'en', [['change', ['Am', 'C', 'G', 'Em'], 8], ['tab', 'G2 E0 A0 C0 E0 A0 G2 E0 A0 C0 E0 A0', { chord: 'Am' }], ['play', 'Am C G Em Am F E7 E7 Am C G Em Am E7 Am Am', { bpm: 92, arp: '023123' }]]),
  ],
  5: [
    s('de-musica-ligera', 'De música ligera', 'Soda Stereo', 'es', ['Bm', 'G', 'D', 'A'], x('Bm G D A', 4), { bpm: 112, strum: 'DUDUDUDU' }),
    s('cant-help-falling', 'Can’t Help Falling in Love', 'Elvis Presley', 'en', ['C', 'Em', 'Am', 'F', 'G'], 'C Em Am Am F C G G F G Am F C G C C', { bpm: 84, strum: 'D-UD-U', six: true }),
    own(lang === 'es' ? 'La casa del sol naciente' : 'The House of the Rising Sun', 'en', [['change', ['Am', 'C', 'D', 'F'], 8], ['change', ['Am', 'E7'], 8], ['play', 'Am C D F Am C E7 E7 Am C D F Am E7 Am E7', { bpm: 96, arp: '012321', six: true }]]),
  ],
  6: [
    s('sabor-a-mi', 'Sabor a mí', 'Álvaro Carrillo', 'es', ['Cmaj7', 'C#dim7', 'Dm7', 'G7'], 'Cmaj7 C#dim7 Dm7 G7 Cmaj7 C#dim7 Dm7 G7 F Fm Cmaj7 A7 Dm7 G7 C C', { bpm: 88, strum: 'D-DUD-DU' }),
    s('i-will-survive', 'I Will Survive', 'Gloria Gaynor', 'en', ['Am', 'Dm', 'G', 'Cmaj7'], x('Am Dm G Cmaj7 F Dm E7 E7', 2), { bpm: 104, strum: ISLAND }),
    own(lang === 'es' ? 'El concierto' : 'The concert', '', [['play', 'C Am F G C Am F G F Fm C A7 D7 G7 C C', { bpm: 104, strum: ISLAND }]]),
  ],
};

// La recomendada va primero
export const songsOf = isle => [...ISLE_SONGS[isle]].sort((a, b) => (b.lang === lang) - (a.lang === lang));
export const chosen = isle => ISLE_SONGS[isle].find(q => q.id === state.isleSongs?.[isle]) || songsOf(isle)[0];
export function choose(isle, id) { state.isleSongs = { ...state.isleSongs, [isle]: id }; save(); }
