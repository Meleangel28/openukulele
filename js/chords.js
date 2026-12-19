// Acordes de ukulele en afinación estándar G-C-E-A (G aguda, "reentrante").
// frets: traste de cada cuerda en orden G, C, E, A (0 = al aire).

export const STRINGS = [
  { name: 'G', octave: 4, midi: 67 },
  { name: 'C', octave: 4, midi: 60 },
  { name: 'E', octave: 4, midi: 64 },
  { name: 'A', octave: 4, midi: 69 },
];

export const BOOKS = [
  { id: 1, title: 'Libro 1 · Básicos', desc: 'Los acordes con los que se tocan cientos de canciones.' },
  { id: 2, title: 'Libro 2 · Intermedio I', desc: 'Séptimas, menores y tu primera cejilla (B♭).' },
  { id: 3, title: 'Libro 3 · Intermedio II', desc: 'Colores nuevos: maj7, sus, disminuidos y aumentados.' },
  { id: 4, title: 'Libro 4 · Avanzado', desc: 'Posiciones altas y acordes con cejilla.' },
];

const C = (name, frets, book, alias = []) => ({ name, frets, book, alias });

export const CHORDS = [
  // Libro 1
  C('C', [0, 0, 0, 3], 1),
  C('Am', [2, 0, 0, 0], 1),
  C('F', [2, 0, 1, 0], 1),
  C('G', [0, 2, 3, 2], 1),
  C('Em', [0, 4, 3, 2], 1),
  C('Dm', [2, 2, 1, 0], 1),
  C('A', [2, 1, 0, 0], 1),
  C('D', [2, 2, 2, 0], 1),
  C('G7', [0, 2, 1, 2], 1),
  C('C7', [0, 0, 0, 1], 1),
  C('A7', [0, 1, 0, 0], 1),
  // Libro 2
  C('E7', [1, 2, 0, 2], 2),
  C('D7', [2, 2, 2, 3], 2),
  C('Am7', [0, 0, 0, 0], 2),
  C('Dm7', [2, 2, 1, 3], 2),
  C('Em7', [0, 2, 0, 2], 2),
  C('Bm', [4, 2, 2, 2], 2),
  C('Bb', [3, 2, 1, 1], 2, ['A#']),
  C('Gm', [0, 2, 3, 1], 2),
  C('Cm', [0, 3, 3, 3], 2),
  C('Fm', [1, 0, 1, 3], 2),
  // Libro 3
  C('Cmaj7', [0, 0, 0, 2], 3),
  C('Fmaj7', [2, 4, 1, 3], 3),
  C('Gmaj7', [0, 2, 2, 2], 3),
  C('Dmaj7', [2, 2, 2, 4], 3),
  C('Csus2', [0, 2, 3, 3], 3),
  C('Csus4', [0, 0, 1, 3], 3),
  C('Dsus4', [0, 2, 3, 0], 3),
  C('Cdim7', [2, 3, 2, 3], 3, ['Cdim']),
  C('Caug', [1, 0, 0, 3], 3, ['C+']),
  C('Bb7', [1, 2, 1, 1], 3, ['A#7']),
  C('E', [4, 4, 4, 2], 3),
  // Libro 4
  C('C (alto)', [5, 4, 3, 3], 4),
  C('G (alto)', [4, 2, 3, 2], 4),
  C('D (alto)', [7, 6, 5, 5], 4),
  C('Eb', [0, 3, 3, 1], 4, ['D#']),
  C('B', [4, 3, 2, 2], 4),
  C('F#m', [2, 1, 2, 0], 4, ['Gbm']),
  C('C#m', [1, 1, 0, 4], 4, ['Dbm']),
  C('Ab', [5, 3, 4, 3], 4, ['G#']),
];

const byName = new Map();
for (const c of CHORDS) {
  byName.set(c.name, c);
  for (const a of c.alias) byName.set(a, c);
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };

// Normaliza nombres como "Sol", "Bb", "Em7" -> objeto acorde (o null si no lo conocemos).
export function findChord(raw) {
  if (!raw) return null;
  let n = raw.trim().replace('♭', 'b').replace('♯', '#');
  if (byName.has(n)) return byName.get(n);
  // Equivalencias enarmónicas para la raíz
  const m = n.match(/^([A-G])(#|b)?(.*)$/);
  if (!m) return null;
  let root = m[1] + (m[2] || '');
  const alt = FLAT[root] ? FLAT[root] : Object.keys(FLAT).find(k => FLAT[k] === root);
  if (alt && byName.has(alt + m[3])) return byName.get(alt + m[3]);
  if (byName.has(m[1] + (m[2] || '') + m[3].replace('min', 'm'))) return byName.get(m[1] + (m[2] || '') + m[3].replace('min', 'm'));
  return buildChord(n);
}

// ---------- Acordes que no están en los libros (Gsus4, Fadd9, C#m7b5…) ----------
// Se arma el diagrama a partir de sus notas: busca la posición más cómoda en los primeros trastes.
const QUALITY = {
  '': [0, 4, 7], 'M': [0, 4, 7], 'maj': [0, 4, 7], 'm': [0, 3, 7], 'min': [0, 3, 7], '5': [0, 7],
  '7': [0, 4, 7, 10], 'm7': [0, 3, 7, 10], 'min7': [0, 3, 7, 10], 'maj7': [0, 4, 7, 11], 'M7': [0, 4, 7, 11], 'mmaj7': [0, 3, 7, 11],
  '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9], 'sus2': [0, 2, 7], 'sus4': [0, 5, 7], 'sus': [0, 5, 7], '7sus4': [0, 5, 7, 10], '7sus': [0, 5, 7, 10],
  'add9': [0, 4, 7, 2], 'add2': [0, 4, 7, 2], 'madd9': [0, 3, 7, 2], 'add4': [0, 4, 7, 5], '9': [0, 4, 7, 10, 2], 'm9': [0, 3, 7, 10, 2], 'maj9': [0, 4, 7, 11, 2],
  '11': [0, 4, 7, 10, 5], '13': [0, 4, 7, 10, 9], 'dim': [0, 3, 6], 'o': [0, 3, 6], 'dim7': [0, 3, 6, 9], 'o7': [0, 3, 6, 9], 'm7b5': [0, 3, 6, 10],
  'aug': [0, 4, 8], '+': [0, 4, 8], '7#5': [0, 4, 8, 10], '7b9': [0, 4, 7, 10, 1], '6/9': [0, 4, 7, 9, 2],
};
const built = new Map();
export function buildChord(name) {
  if (built.has(name)) return built.get(name);
  let res = null;
  const m = name.match(/^([A-G])(#|b)?([^/]*)(?:\/([A-G])(#|b)?)?$/);
  if (m && QUALITY[m[3]] !== undefined) {
    const root = NOTE_NAMES.indexOf(FLAT[m[1] + (m[2] || '')] || (m[1] + (m[2] || '')));
    const iv = QUALITY[m[3]];
    const pcs = iv.map(i => (root + i) % 12);
    const must = new Set(iv.length >= 5 ? pcs.filter((_, i) => iv[i] !== 7) : pcs); // con 5 notas se puede omitir la quinta
    if (m[4]) { const b = NOTE_NAMES.indexOf(FLAT[m[4] + (m[5] || '')] || (m[4] + (m[5] || ''))); pcs.push(b); }
    const ok = new Set(pcs);
    const opts = STRINGS.map(s => { const o = []; for (let f = 0; f <= 9; f++) if (ok.has((s.midi + f) % 12)) o.push(f); return o; });
    let best = null, bestCost = Infinity;
    for (const a of opts[0]) for (const b of opts[1]) for (const c of opts[2]) for (const d of opts[3]) {
      const fr = [a, b, c, d];
      if (!must.size || ![...must].every(pc => fr.some((f, i) => (STRINGS[i].midi + f) % 12 === pc))) continue;
      const pressed = fr.filter(f => f > 0);
      const span = pressed.length ? Math.max(...pressed) - Math.min(...pressed) : 0;
      if (span > 3 || pressed.length > 4) continue;
      const cost = fr.reduce((x, y) => x + y, 0) + span * 2 + (Math.min(...pressed, 9) > 4 ? 4 : 0);
      if (cost < bestCost) { bestCost = cost; best = fr; }
    }
    if (best) res = { name, frets: best, book: 0, generated: true };
  }
  built.set(name, res);
  return res;
}

export const CHORD_TOKEN = /^\(?([A-G](#|b)?(m|maj|min|dim|aug|sus|add|\+)?\d*(\/[A-G](#|b)?)?)\)?$/;
export function isChordToken(t) { return CHORD_TOKEN.test(t); }

// Clases de altura (0..11) que suenan en el acorde, con repeticiones.
export function pitchClasses(chord) {
  return chord.frets.map((f, i) => (STRINGS[i].midi + f) % 12);
}
export function noteNames(chord) {
  return [...new Set(pitchClasses(chord))].map(p => NOTE_NAMES[p]);
}

// ---------- Diagrama SVG ----------
export function diagramSVG(chord, size = 96) {
  if (!chord) return '';
  const w = size, h = size * 1.25;
  const padX = w * 0.18, padTop = h * 0.2, padBottom = h * 0.11;
  const gridW = w - padX * 2, nFrets = 5;
  const gridH = h - padTop - padBottom;
  const sx = gridW / 3, fy = gridH / nFrets;
  const played = chord.frets.filter(f => f > 0);
  const maxF = Math.max(0, ...played);
  const minF = played.length ? Math.min(...played) : 0;
  const base = maxF > nFrets ? minF : 1; // traste inicial mostrado
  let s = `<svg class="diagram" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">`;
  // cejuela o número de traste
  if (base === 1) s += `<rect x="${padX - 1}" y="${padTop - 4}" width="${gridW + 2}" height="4" class="dg-nut"/>`;
  else s += `<text x="${padX - 6}" y="${padTop + fy * 0.65}" font-size="${size * 0.12}" class="dg-lbl" text-anchor="end">${base}</text>`;
  for (let i = 0; i <= nFrets; i++) s += `<line x1="${padX}" y1="${padTop + i * fy}" x2="${padX + gridW}" y2="${padTop + i * fy}" class="dg-fret" stroke-width="1.2"/>`;
  for (let i = 0; i < 4; i++) s += `<line x1="${padX + i * sx}" y1="${padTop}" x2="${padX + i * sx}" y2="${padTop + gridH}" class="dg-str" stroke-width="1.4"/>`;
  chord.frets.forEach((f, i) => {
    const x = padX + i * sx;
    if (f === 0) s += `<circle cx="${x}" cy="${padTop - 10}" r="${size * 0.035}" class="dg-open" stroke-width="1.4"/>`;
    else {
      const y = padTop + (f - base + 0.5) * fy;
      s += `<circle cx="${x}" cy="${y}" r="${size * 0.075}" class="dg-dot"/>`;
    }
  });
  ['G', 'C', 'E', 'A'].forEach((n, i) => {
    s += `<text x="${padX + i * sx}" y="${h - 1}" font-size="${size * 0.09}" class="dg-lbl" text-anchor="middle">${n}</text>`;
  });
  return s + '</svg>';
}
