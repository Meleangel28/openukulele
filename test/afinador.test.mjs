// El afinador pide una cuerda a la vez y no se confunde aunque el ukulele esté muy flojo.
import assert from 'node:assert/strict';
const store = {}; globalThis.localStorage ??= { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
const { createEar, advice, place, tuningStrings, lowG, saveLowG } = await import('../js/tune.js');
const hz = (m, c) => 440 * 2 ** ((m - 69 + c / 100) / 12), G = 67;
const pluck = (ear, t, midi, cents, ms = 1200, wob = 0) => { let r = null, ready = false; for (let k = 0; k < ms; k += 16) { const x = ear.feed({ freq: hz(midi, cents + 8 * Math.exp(-k / 180) + wob * Math.sin(k / 23)), level: .2 * Math.exp(-k / 500) }, t + k); if (x) { r = x; ready ||= x.ready; } } for (let k = 0; k < 400; k += 16) ear.feed({ level: .0004 }, t + ms + k); return { ...r, ready }; };
let e = createEar(), r = pluck(e, 0, G, -300);
assert.equal(r.i, 0); assert.equal(r.ready, false); assert.equal(advice(r)[0], 'tuner.maybeUp'); // suena igual que una E, pero se pidió la G
assert.equal(pluck(e, 2000, G, -100).ready, false); assert.equal(advice(pluck(e, 4000, G, -40))[0], 'tuner.up');
assert.equal(advice(pluck(e, 6000, G, 15))[0], 'tuner.downNear'); assert.equal(pluck(e, 8000, G, 14).ready, false);
r = pluck(e, 10000, G, 3, 1200, 4); assert.ok(r.ready); assert.equal(e.at, 1); // tiembla un poco y aun así la da por buena
e.pick(3); assert.equal(e.at, 3); assert.ok(pluck(e, 12000, 69, -4).ready); assert.equal(e.at, 1);
assert.equal(pluck(e, 14000, 72, 0).ready, true); // la C oída una octava arriba
assert.ok(place(5) < .12 && place(-250) === -1);
console.log('✓ el afinador');

// Low G is a separate tuner target, without changing chord pitch classes.
assert.equal(lowG(), false);
assert.deepEqual(tuningStrings().map(s => s.midi), [67, 60, 64, 69]);
saveLowG(true);
assert.equal(lowG(), true);
const low = tuningStrings();
assert.deepEqual(low.map(s => s.midi), [55, 60, 64, 69]);
assert.equal(low[0].octave, 3);
assert.equal(tuningStrings(false)[0].midi, 67);
e = createEar(low);
r = pluck(e, 0, 55, -250);
assert.equal(r.ready, false);
assert.equal(advice(r)[0], 'tuner.upFar');
assert.ok(pluck(e, 2000, 55, 0).ready);
assert.equal(e.at, 1);
assert.ok(pluck(e, 4000, 60, 0).ready);
assert.ok(pluck(e, 6000, 64, 0).ready);
assert.ok(pluck(e, 8000, 69, 0).ready);
assert.equal(e.done.size, 4);
saveLowG(false);
assert.equal(tuningStrings()[0].midi, 67);
assert.equal(pluck(createEar(), 0, 55, 0).ready, false);
console.log('✓ low G tuning and saved preference');
