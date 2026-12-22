// Prueba cómo se escoge el tempo entre varias grabaciones. node test/tempo.test.mjs (no usa internet)
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null, setItem() { } }; globalThis.document ??= { documentElement: {} };
const { pickTempo } = await import('../js/tempo.js');
assert.deepEqual(pickTempo([101.7, 101.9, 102]), { bpm: 102, raw: 102 }, 'sin doble tiempo no cambia');
assert.deepEqual(pickTempo([151, 125, 151]), { bpm: 76, raw: 151 }, 'gana la mayoría, y más de 140 va a la mitad');
assert.equal(pickTempo([90, 179, 172, 90, 91]).bpm, 90);
assert.equal(pickTempo([0, 12]), null);
console.log('✓ tempo de la canción');
