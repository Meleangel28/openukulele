// Grupos de acordes que usan los juegos (contrarreloj, oído y reto del día).
import { findChord } from './chords.js';
import { state, songChords, hardChanges } from './store.js';

export const PACKS = [
  { id: 'primeros', name: 'Primeros pasos', chords: ['C', 'Am', 'F', 'G'] },
  { id: 'do', name: 'Tonalidad de Do', chords: ['C', 'G', 'Am', 'F', 'Em', 'Dm'] },
  { id: 'sol', name: 'Tonalidad de Sol', chords: ['G', 'C', 'D', 'Em', 'Am'] },
  { id: 'fa', name: 'Tonalidad de Fa', chords: ['F', 'Bb', 'C', 'Dm', 'Gm'] },
  { id: 're', name: 'Tonalidad de Re', chords: ['D', 'G', 'A', 'Bm', 'Em', 'A7'] },
  { id: 'la', name: 'Tonalidad de La', chords: ['A', 'D', 'E7', 'F#m', 'Bm'] },
  { id: 'menores', name: 'Menores', chords: ['Am', 'Dm', 'Em', 'Gm', 'Bm'] },
  { id: 'septimas', name: 'Séptimas', chords: ['C7', 'G7', 'D7', 'A7', 'E7'] },
];

// tus canciones en proceso o puliendo que ya tienen cifrado: cada una es un grupo con sus acordes
export function songPacks() {
  return state.songs.filter(s => (s.status === 'en-proceso' || s.status === 'puliendo') && s.sheet)
    .sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0))
    .map(s => ({ id: 'song-' + s.id, name: s.title, chords: [...new Set(songChords(s))].filter(n => findChord(n)).slice(0, 8), song: true }))
    .filter(p => p.chords.length >= 2);
}

// tus 5 cambios más lentos (los mide el contrarreloj): el juego te los pone en ese orden
export function hardPack() {
  const pairs = hardChanges(5);
  if (!pairs.length) return null;
  return { id: 'dificiles', name: 'Tus cambios difíciles', chords: [...new Set(pairs.flatMap(p => [p.from, p.to]))], pairs, hard: true };
}

export const allPacks = () => [...PACKS, ...songPacks(), ...(hardPack() ? [hardPack()] : [])];
export const findPack = id => allPacks().find(p => p.id === id) || (id?.startsWith('song-') ? null : null);

// Reto del día: el mismo grupo para todos ese día (cambia cada día)
export function dailyPack(day) {
  let h = 0; for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PACKS[h % PACKS.length];
}

export const levelOf = r => r ? (r.level || 1 + Math.floor((r.chords || r.correct || 0) / 8)) : 0;

export const packCard = (p, on, badge = '') => `<button class="rush-pack ${on ? 'on' : ''}" data-pack="${p.id}">
  <em class="rush-lvl" data-lvl="${p.id}">${badge}</em><b>${esc(p.name)}</b><span>${p.chords.map(c => `<i>${esc(c)}</i>`).join('')}</span></button>`;
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
