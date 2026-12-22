// Prueba de alignTimes: node test/tiempos.test.mjs (letras inventadas)
globalThis.localStorage ??= { getItem: () => null, setItem() { } };
const { alignTimes } = await import('../js/sheet.js');
const V1 = ['camino despacio por la orilla azul', 'llevo en la mano una concha rota', 'nadie me espera cuando cae el sol'], C = ['canta conmigo marea del sur', 'que la noche es larga y el agua sube', 'canta conmigo hasta el amanecer'], V2 = ['guardo una carta dentro del zapato', 'la leo siempre que llueve temprano', 'tiene dibujado un barco pequeño'];
const lrc = l => l.map((text, i) => ({ t: 10 + i * 5, text })), lines = l => l.map((lyric, idx) => ({ idx, lyric }));
let bad = 0;
const check = (name, sheet, song, want) => { const r = alignTimes(lines(sheet), lrc(song)), got = sheet.map((_, i) => r[i] == null ? '-' : Math.round((r[i] - 10) / 5 * 10) / 10); const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { bad++; console.error(`✗ ${name}\n  esperaba ${want}\n  salió    ${got}`); } };
const all = [...V1, ...C, ...V2, ...C];
check('igual a la canción', all, all, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
check('el cifrado repite el coro una vez de más', [...all, ...C], all, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, '-', '-', '-']);
check('el cifrado escribe el coro una sola vez', [...V1, ...C, ...V2], all, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
check('el coro viene primero en el cifrado', [...C, ...V1], [...V1, ...C], [3, 4, 5, 0, 1, 2]);
check('una línea de la canción partida en dos', [V1[0], 'llevo en la mano', 'una concha rota', V1[2]], V1, [0, 1, 1.6, 2]);
if (bad) process.exitCode = 1; else console.log('✓ tiempos de la letra');
