// Prueba el puente de verdad (guardar, copias, nombres y Google) con una base en memoria y un Google simulado.
// node test/cuentas.test.mjs            (Node 22.5 o más nuevo; no usa internet)
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';

export function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const wrap = (sql, args = []) => {
    const st = () => db.prepare(sql.replace(/\?(\d+)/g, (_, n) => '?' + n));
    return {
      bind: (...a) => wrap(sql, a),
      first: async c => { const r = st().get(...args); return r ? (c ? r[c] : { ...r }) : null; },
      all: async () => ({ results: st().all(...args).map(r => ({ ...r })), meta: { size_after: fakeD1.size || 0 } }),
      run: async () => ({ meta: { changes: Number(st().run(...args).changes) } }),
    };
  };
  return { prepare: s => wrap(s), batch: async l => { db.exec('BEGIN'); try { const r = []; for (const x of l) r.push(await x.run()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
export const people = { ana: { sub: '111', email: 'ana@example.com' }, beto: { sub: '222', email: 'beto@example.com' } };
export function fakeGoogle(env) {
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    if (!String(u).startsWith('https://oauth2.googleapis.com/token')) return real(u, o);
    const p = people[o.body.get('code')]; if (!p) return new Response('{}', { status: 400 });
    const c = { iss: 'https://accounts.google.com', aud: p.aud || env.GOOGLE_CLIENT_ID, exp: Date.now() / 1000 + 3600, ...p };
    return Response.json({ id_token: 'x.' + Buffer.from(JSON.stringify(c)).toString('base64url') + '.x' });
  };
}

if (process.argv[1]?.endsWith('cuentas.test.mjs')) {
  const w = (await import('../bridge/worker.js')).default;
  const env = { DB: fakeD1(), GOOGLE_CLIENT_ID: 'app', GOOGLE_CLIENT_SECRET: 's', SECRET: 'x'.repeat(40) }; fakeGoogle(env);
  const O = 'http://localhost:8790', B = 'https://puente.test';
  const call = async (m, p, body) => { const r = await w.fetch(new Request(B + p, { method: m, headers: { Origin: O }, body: body && JSON.stringify(body) }), env); return { s: r.status, ...await r.json() }; };
  const A = 'ABCDEFGHJKLM', C = 'NPQRSTUVWXYZ', data = (n, l = 0) => JSON.stringify({ songs: Array.from({ length: n }, (_, i) => ({ id: 's' + i, sheet: 'x'.repeat(50) })), days: ['a'], course: Object.fromEntries(Array.from({ length: l }, (_, i) => ['1-' + i, 1])) });
  const put = (code, d, base, x = {}) => call('PUT', '/api/sync', { code, data: d, base, ...x });

  // guardar, conflicto y copias
  const a1 = await put(A, data(20, 5), null); assert.equal(a1.s, 200);
  assert.equal((await put(A, data(1), 1)).s, 409, 'con una base vieja no se pisa nada');
  const a2 = await put(A, data(0), null, { force: true }); assert.equal(a2.s, 200);
  let list = (await call('GET', `/api/sync?code=${A}&copies=1`)).copies;
  assert.deepEqual([list.length, list[0].now, list[1].songs, list[1].lessons], [2, 1, 20, 5], 'un navegador vacío no borra la copia buena');
  assert.equal(JSON.parse((await call('GET', `/api/sync?code=${A}&copy=${list[1].updated}`)).data).songs.length, 20);
  let base = a2.updated; for (let i = 0; i < 14; i++) base = (await put(A, data(1 + i % 3), base, { keep: true })).updated;
  list = (await call('GET', `/api/sync?code=${A}&copies=1`)).copies;
  assert.ok(list.length <= 10 && list.some(c => c.songs === 20), 'se quedan pocas copias, y siempre la más completa');
  assert.equal((await call('GET', `/api/sync?code=${C}&copy=${list[1].updated}`)).s, 404, 'nadie ve las copias de otro código');
  const auto = (await put(A, data(4), base)).updated; const n0 = list.length;
  assert.equal((await put(A, data(4, 1), auto)).s, 200); assert.ok((await call('GET', `/api/sync?code=${A}&copies=1`)).copies.length <= n0 + 1, 'guardar solo no llena la lista');

  // nombres
  const name = (code, n) => call('PUT', '/api/account', { op: 'name', code, name: n });
  await put(C, data(2), null);
  assert.equal((await name(A, 'María.1')).s, 200);
  for (const n of ['maria1', 'MARÍA_1', 'admin']) assert.equal((await name(C, n)).code, 'ocupado', n);
  for (const n of ['ab', 'con espacio', '<b>hola</b>', 'маria', 'x'.repeat(21)]) assert.equal((await name(C, n)).code, 'nombre', n);
  assert.equal((await name(A, 'Lola')).s, 200); assert.equal((await name(C, 'maria1')).s, 200, 'al cambiarlo, el anterior queda libre');
  assert.equal((await name('ZZZZZZZZZZZZ', 'nadie')).s, 404);

  // Google
  const b64 = b => Buffer.from(b).toString('base64url'), sha = async s => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const visit = async p => { const r = await w.fetch(new Request(B + p), env); return { s: r.status, to: r.headers.get('Location') }; };
  const login = async who => {
    const v = 'v'.repeat(43), g = await visit('/auth/google?' + new URLSearchParams({ back: O + '/', k: await sha(v) }));
    const q = new URL(g.to).searchParams; assert.equal(q.get('scope'), 'openid email');
    const back = await visit('/auth/callback?' + new URLSearchParams({ state: q.get('state'), ...(who ? { code: who } : { error: 'access_denied' }) }));
    return { v, pass: back.to.split('#g=')[1], state: q.get('state') };
  };
  const enter = (l, code, x = {}) => call('PUT', '/api/account', { op: 'google', pass: l.pass, v: l.v, code, ...x });
  assert.equal((await visit('/auth/google?' + new URLSearchParams({ back: 'https://malo.com/', k: await sha('v') }))).s, 400, 'no devuelve el pase a otro sitio');
  assert.equal((await login('')).pass, 'no'); assert.equal((await login('nadie')).pass, 'error');
  people.falso = { sub: '9', aud: 'otra-app' }; assert.equal((await login('falso')).pass, 'error', 'un ingreso hecho para otra app no sirve');
  const ana = await login('ana');
  assert.equal((await enter({ ...ana, v: 'otro' }, A)).s, 403, 'el pase solo sirve en el navegador que lo pidió');
  assert.equal((await enter({ ...ana, pass: ana.state }, A)).s, 403);
  assert.equal((await enter(ana)).code, 'nueva');
  assert.equal((await enter(ana, A)).google, true);
  const lost = await enter(await login('ana')); assert.deepEqual([lost.code, lost.name], [A, 'Lola'], 'sin código, Google lo devuelve');
  assert.equal((await enter(await login('beto'), A)).code, 'otra', 'otra cuenta no se queda con este código');
  const moved = await enter(await login('ana'), C, { move: true }); assert.deepEqual([moved.code, moved.name], [C, 'maria1']);
  assert.equal((await call('PUT', '/api/account', { op: 'me', code: A })).google, false);
  assert.equal((await call('PUT', '/api/account', { op: 'me', code: A })).name, 'Lola', 'el otro código conserva su nombre');
  assert.equal((await call('PUT', '/api/account', { op: 'unlink', code: C })).google, false); assert.equal((await enter(await login('ana'))).code, 'nueva');
  await call('PUT', '/api/account', { op: 'delete', code: A });
  assert.equal((await put(A, data(3), 123)).s, 410, 'otro equipo no vuelve a subir lo borrado');
  assert.equal((await call('GET', `/api/sync?code=${A}`)).s, 404); assert.equal((await name(C, 'Lola')).s, 200, 'al borrar, el nombre queda libre');
  assert.equal((await w.fetch(new Request(B + '/api/account', { headers: { Origin: 'https://malo.com' } }), env)).status, 403);
  console.log('✓ guardar, copias, nombres y Google en el puente');
}
