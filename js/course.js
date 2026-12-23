// El curso: seis etapas, de la playa al volcán. Aquí solo van los datos; las pantallas están en
// islands.js (el archipiélago), views/home.js y views/lesson.js (las lecciones).
// El orden sigue lo que piden los exámenes de ukulele del London College of Music (programa 2023),
// adaptado por nosotros. No es un curso oficial y no usa sus textos ni sus piezas.
import { state, save, markPracticed } from './store.js';
import { findChord, STRINGS } from './chords.js';
import { LESSONS } from './lessons.js';
import { t } from './i18n.js';

export const STAGES = [1, 2, 3, 4, 5, 6].map(id => ({ id, lessons: 6 }));
export const ids = STAGES.flatMap(s => Array.from({ length: s.lessons }, (_, i) => `${s.id}-${i + 1}`));

export const isDone = id => !!state.course?.[id];
export const doneIn = stage => ids.filter(id => id[0] === String(stage) && isDone(id)).length;
// Tu lección siguiente: la que viene después de la última que terminaste. Si antes de los candados
// saltaste a otra isla, el camino sigue desde ahí; al llegar al final vuelve a las que quedaron pendientes.
export function whereAmI() {
  const last = ids.filter(isDone).sort((a, b) => state.course[b] - state.course[a])[0];
  const from = last ? ids.indexOf(last) + 1 : 0, id = [...ids.slice(from), ...ids.slice(0, from)].find(x => !isDone(x)) || ids[ids.length - 1];
  return { stage: +id[0], lesson: +id[2], all: isDone(id) };
}
// Se puede jugar lo que ya hiciste y lo que viene justo después; el resto se ve, pero con candado
export const canOpen = id => { const i = ids.indexOf(id); return i === 0 || isDone(id) || (i > 0 && isDone(ids[i - 1])); };
export function finishLesson(id) {
  state.course = state.course || {};
  if (!state.course[id]) state.course[id] = Date.now();
  markPracticed(10, `lección ${id}`);
  save();
}

// Los acordes que enseña una lección, y los que ya aprendiste con las lecciones hechas
export const newChords = id => LESSONS[id].steps.filter(s => s[0] === 'chord').map(s => s[1]);
export const knownChords = () => new Set(ids.filter(isDone).flatMap(newChords));

// «Dm» → «Re menor». En inglés, «D minor».
export function sayChord(name) {
  const m = name.match(/^([A-G])([#b]?)(maj7|dim7|m7|m|7|sus2|sus4|aug)?( \(alto\))?$/); if (!m) return name;
  return t(`note.${m[1]}`) + (m[2] ? t(m[2] === '#' ? 'note.sharp' : 'note.flat') : '') + (m[3] ? t(`note.${m[3]}`) : '') + (m[4] ? t('note.high') : '');
}

// El nombre con su sigla al lado, para quien empieza: «Do (C)», «La menor (Am)». Si ya es la sigla, sola.
export function nameChord(name) {
  const say = sayChord(name), sym = name.replace(' (alto)', ''); return say === sym || say === name ? say : `${say} (${sym})`.replace(say.length > 12 ? / (?=\()/ : / /g, '\u00a0'); // los cortos no se parten en dos renglones
}

// Con qué dedo se pisa cada cuerda (G C E A): 1 índice, 2 medio, 3 anular, 4 meñique.
// El mismo dedo en varias cuerdas es una cejilla: el dedo acostado.
export const FINGERS = {
  C: [0, 0, 0, 3], Am: [2, 0, 0, 0], F: [2, 0, 1, 0], G: [0, 1, 3, 2], Dm: [2, 3, 1, 0], G7: [0, 2, 1, 3], C7: [0, 0, 0, 1],
  A: [2, 1, 0, 0], D: [1, 2, 3, 0], A7: [0, 1, 0, 0], E7: [1, 2, 0, 3], Gm: [0, 2, 3, 1], Em: [0, 3, 2, 1], D7: [1, 1, 1, 2], Bb: [3, 2, 1, 1],
  Cmaj7: [0, 0, 0, 2], Gm7: [0, 2, 1, 1], 'F#m': [2, 1, 3, 0], Bm: [3, 1, 1, 1], Gmaj7: [0, 1, 2, 3], Dmaj7: [1, 1, 1, 3], Em7: [0, 1, 0, 2],
  Fm: [1, 0, 2, 4], B7: [1, 2, 1, 1], B: [3, 2, 1, 1], 'C (alto)': [3, 2, 1, 1], Cm: [0, 1, 1, 1], Dm7: [2, 3, 1, 4], 'C#dim7': [0, 1, 0, 2],
  Fmaj7: [2, 4, 1, 3], Csus2: [0, 1, 2, 3], Csus4: [0, 0, 1, 3], Dsus4: [0, 1, 2, 0], Cdim7: [1, 3, 2, 4], Caug: [1, 0, 0, 4], Bb7: [1, 2, 1, 1],
  E: [2, 3, 4, 1], 'G (alto)': [3, 1, 2, 1], 'D (alto)': [3, 2, 1, 1], Eb: [0, 3, 4, 1], 'C#m': [1, 2, 0, 4], Ab: [3, 1, 2, 1], Am7: [0, 0, 0, 0],
};
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + t('list.and') + a[a.length - 1];
// «El índice va en E, traste 1. El medio va en G, traste 2.»
export function fingerText(name) {
  const c = findChord(name), d = FINGERS[name]; if (!d) return '';
  return [1, 2, 3, 4].filter(k => d.includes(k)).map(k => { const on = d.flatMap((x, i) => x === k ? [i] : []); return t(on.length > 1 ? 'finger.bar' : 'finger.one', { finger: t(`finger.${k}`), s: list(on.map(i => STRINGS[i].name)), n: c.frets[on[0]] }); }).join(' ');
}
export function fingerDiagram(name, label = sayChord(name)) {
  const c = findChord(name), d = FINGERS[name] || [], X = i => 34 + i * 44, Y = f => 40 + f * 52, base = Math.max(...c.frets) > 4 ? Math.min(...c.frets.filter(Boolean)) : 1;
  let s = `<svg class="fd" viewBox="0 0 200 292" role="img" aria-label="${label}: ${c.frets.map((f, i) => STRINGS[i].name + ' ' + f).join(', ')}">`;
  for (let f = base > 1 ? 0 : 1; f <= 4; f++) s += `<line x1="33" x2="167" y1="${Y(f)}" y2="${Y(f)}" stroke-width="3"/>`;
  for (let i = 0; i < 4; i++) s += `<line x1="${X(i)}" x2="${X(i)}" y1="40" y2="${Y(4)}" stroke-width="${[2.5, 4.5, 3.5, 2][i]}"/><text class="fd-s" x="${X(i)}" y="280">${STRINGS[i].name}</text>`;
  s += base > 1 ? `<text class="fd-s" x="9" y="${Y(1) - 18}">${base}</text>` : '<rect class="fd-nut" x="31" y="33" width="138" height="9"/>';
  const bar = k => d.filter(x => x === k).length > 1;
  for (const k of new Set(d.filter(k => k && bar(k)))) { const a = d.indexOf(k), b = d.lastIndexOf(k), y = Y(c.frets[a] - base + 1) - 26; s += `<rect class="fd-dot fd-bar" x="${X(a) - 20}" y="${y - 20}" width="${X(b) - X(a) + 40}" height="40" rx="20"/><text class="fd-n" x="${(X(a) + X(b)) / 2 + (d.slice(a, b).some(x => x !== k) ? 22 : 0)}" y="${y + 9}">${k}</text>`; }
  c.frets.forEach((f, i) => { const y = Y(f - base + 1); s += !f ? `<circle class="fd-open" cx="${X(i)}" cy="16" r="8"/>` : bar(d[i]) ? '' : `<circle class="fd-dot" cx="${X(i)}" cy="${y - 26}" r="20"/><text class="fd-n" x="${X(i)}" y="${y - 17}">${d[i] || ''}</text>`; });
  return s + '</svg>';
}

// Tablatura: un renglón por cuerda, la A arriba como en todas las tablaturas. notes = las de notesOf()
export function tabHTML(notes, per = 8) {
  const Y = [98, 72, 46, 20], rows = [];
  for (let r = 0; r < notes.length; r += per) {
    const some = notes.slice(r, r + per), X = i => 58 + i * 44;
    rows.push(`<svg class="tab" viewBox="0 0 ${40 + per * 44} 118" aria-hidden="true">${['A', 'E', 'C', 'G'].map((n, i) => `<line x1="30" x2="${36 + some.length * 44}" y1="${20 + i * 26}" y2="${20 + i * 26}"/><text class="tab-s" x="13" y="${27 + i * 26}">${n}</text>`).join('')}${some.map((n, i) => `<g data-n="${r + i}">${n.at.length > 1 ? `<path d="M${X(i)} ${Y[n.at[0][0]]}V${Y[n.at[1][0]]}"/>` : ''}${n.at.map(([s, f]) => `<circle cx="${X(i)}" cy="${Y[s]}" r="13"/><text x="${X(i)}" y="${Y[s] + 7}">${f}</text>`).join('')}</g>`).join('')}</svg>`);
  }
  return `<div class="tabs" role="img" aria-label="${t('lesson.tab.aria', { list: notes.map(n => n.at.map(([s, f]) => STRINGS[s].name + f).join('+')).join(', ') })}">${rows.join('')}</div>`;
}
