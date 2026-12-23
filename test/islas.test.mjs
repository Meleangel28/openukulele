// La canción de cada isla solo usa acordes ya enseñados y sus pasos tienen texto: node test/islas.test.mjs
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() { } };
const G = globalThis; G.addEventListener ??= () => { }; G.document ??= { addEventListener() { }, documentElement: {} }; G.window ??= G; G.location ??= { search: '', hostname: '' };
G.dispatchEvent ??= () => true;
const { LESSONS, barsOf } = await import('../js/lessons.js'), { ISLE_SONGS, hearOf } = await import('../js/isle-songs.js');
const ES = (await import('../js/lang/es.js')).default, EN = (await import('../js/lang/en.js')).default;
const T = { es: (await import('../js/lang/lessons.es.js')).default, en: (await import('../js/lang/lessons.en.js')).default }, known = new Set();
for (let k = 1; k <= 6; k++) {
  for (let n = 1; n <= 6; n++) for (const s of LESSONS[`${k}-${n}`].steps) if (s[0] === 'chord') known.add(s[1]);
  assert.equal(LESSONS[`${k}-6`].steps.at(-1)[0], 'song');
  const list = ISLE_SONGS[k]; assert.equal(list.length, 3); assert.equal(new Set(list.map(q => q.id)).size, 3);
  for (const l of ['es', 'en']) assert.ok(list.some(q => q.lang === l), `isla ${k}: ninguna recomendada en ${l}`);
  for (const q of list) {
    const h = hearOf(q); assert.ok(h || q.title === 'The concert' || q.title === 'El concierto', `${q.title}: sin grabación para oírla`);
    if (h) for (const L of [ES, EN]) assert.ok(L[`lesson.about.${h.key}`], `${h.key}: falta contar de quién es`);
    const play = q.steps.at(-1); assert.equal(play[0], 'play');
    for (const c of barsOf(play[1]).flat()) assert.ok(known.has(c), `isla ${k}, ${q.title}: ${c} no se ha enseñado`);
    for (const s of q.steps) if (s[0] === 'change') for (const c of s[1]) assert.ok(known.has(c), `isla ${k}, ${q.title}: ${c}`);
    if (q.own) for (const l of ['es', 'en']) { const x = T[l][`${k}-6`].own; assert.equal(x.length, q.steps.length); x.forEach((w, i) => assert.equal(Array.isArray(w), q.steps[i][0] !== 'change')); }
  }
}
console.log('✓ la canción de cada isla');
process.exit(0); // store.js deja un temporizador
