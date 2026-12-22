// Juntar dos copias no pierde nada: node test/juntar.test.mjs
import assert from 'node:assert/strict';
import { merge } from '../js/merge.js';
const s = (id, title, more = {}) => ({ id, title, artists: ['X'], status: 'por-comenzar', youtube: '', tabUrl: '', sheet: '', times: {}, notes: '', lastPlayed: null, playCount: 0, ...more });
const A = { songs: [s('a', 'Uno', { status: 'aprendida', playCount: 7, playDays: ['2026-12-01'] }), s('b', 'Dos', { notes: 'mía' })], days: ['2026-12-01', '2026-12-02'], course: { '1-1': 5 }, chords: { C: { good: 3, detected: 9, last: 5, bestMs: 900 } }, log: [{ at: 1, what: 'x' }], achievements: { q: 9 }, freezes: 1, frozen: ['2026-12-03'], seedVersion: 3, look: 'viejo' };
const B = { songs: [s('a', 'Uno', { sheet: 'C\nhola', times: { 0: 1 }, offset: 2, playCount: 2, playDays: ['2026-12-03'] }), s('b', 'Otra'), s('c', 'Tres')], days: ['2026-12-02', '2026-12-03'], course: { '1-1': 9, '1-2': 9 }, chords: { C: { good: 1, detected: 20, last: 8, bestMs: null }, F: { good: 1 } }, log: [{ at: 1, what: 'x' }, { at: 2, what: 'y' }], achievements: { q: 3 }, freezes: 0, frozen: [], look: 'nuevo' };
for (const [x, y] of [[A, B], [B, A]]) {
  const before = JSON.stringify([x, y]), m = merge(JSON.stringify(x), y), uno = m.songs.find(z => z.title === 'Uno');
  assert.equal(JSON.stringify([x, y]), before, 'no cambia las copias originales');
  assert.deepEqual(m.songs.map(z => z.title).sort(), ['Dos', 'Otra', 'Tres', 'Uno']);
  assert.equal(new Set(m.songs.map(z => z.id)).size, 4, 'ningún id repetido');
  assert.deepEqual([uno.status, uno.playCount, uno.sheet, uno.offset, uno.playDays.length], ['aprendida', 7, 'C\nhola', 2, 2]);
  assert.deepEqual(m.days, ['2026-12-01', '2026-12-02', '2026-12-03']); assert.deepEqual(m.frozen, []);
  assert.deepEqual(m.course, { '1-1': 5, '1-2': 9 }); assert.equal(m.achievements.q, 3); assert.equal(m.log.length, 2);
  assert.deepEqual([m.chords.C.good, m.chords.C.detected, m.chords.C.bestMs, m.chords.F.good], [3, 20, 900, 1]); assert.equal(m.look, 'nuevo'); assert.equal(m.freezes, 1);
  const twice = merge(m, y); assert.equal(twice.songs.length, 4); assert.deepEqual(twice.days, m.days);
}
console.log('✓ juntar dos copias');
