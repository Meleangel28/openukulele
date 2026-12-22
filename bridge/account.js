// Cuentas: un nombre de usuario que no se repite y, si la persona quiere, su cuenta de Google.
// Todo cuelga del código (sync.js). Google solo sirve para recuperar el código si se pierde:
// el correo no se guarda, y el nombre por sí solo no abre nada.
//
//   GET /api/account                          → { google: ¿está configurado? }
//   PUT /api/account { op, code, … }          'me' | 'name' | 'google' | 'unlink' | 'delete'
//   GET /auth/google?back=…&k=…               manda a Google
//   GET /auth/callback                        vuelve de Google a la app con un pase de 10 minutos
//
// Para encender Google hacen falta GOOGLE_CLIENT_ID (wrangler.toml) y dos secretos
// (wrangler secret put): GOOGLE_CLIENT_SECRET y SECRET, un texto largo al azar.
import { idOf, cleanCode, CODE } from './sync.js';

const te = new TextEncoder(), td = new TextDecoder();
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const sha = s => crypto.subtle.digest('SHA-256', te.encode(s));
const ready = env => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.SECRET);

// Textos cerrados con el secreto del puente: nadie los puede leer ni cambiar.
const key = async env => crypto.subtle.importKey('raw', await sha('cuentas:' + env.SECRET), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function lock(env, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(env), te.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64(out);
}
async function unlock(env, text, kind) {
  try {
    const b = un64(String(text)), o = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await key(env), b.slice(12))));
    return o.kind === kind && (!o.exp || o.exp > Date.now()) ? o : null;
  } catch { return null; }
}

// ---------- Ida y vuelta a Google ----------
export async function handleAuth(req, env, url, allowed) {
  const go = to => new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  const page = msg => new Response(msg, { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  if (!ready(env)) return page('Google sign-in is not set up.');
  const redirect = url.origin + '/auth/callback';
  if (url.pathname === '/auth/google') {
    let back; try { back = new URL(url.searchParams.get('back')); } catch { return page('Bad address.'); }
    const k = url.searchParams.get('k') || '';
    if (!allowed(back.origin) || !/^[\w-]{43}$/.test(k)) return page('Bad address.');
    const state = await lock(env, { kind: 'ida', back: back.origin + back.pathname, k, exp: Date.now() + 600000 });
    const q = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirect, response_type: 'code', scope: 'openid email', state, prompt: 'select_account',
      code_challenge: b64(await sha(await verifier(env, state))), code_challenge_method: 'S256',
    });
    return go('https://accounts.google.com/o/oauth2/v2/auth?' + q);
  }
  const state = url.searchParams.get('state') || '', st = await unlock(env, state, 'ida');
  if (!st) return page('This sign-in expired. Go back to OpenUkulele and try again.');
  const code = url.searchParams.get('code');
  if (!code) return go(st.back + '#g=no');
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({
      code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: await verifier(env, state) }) });
    if (!r.ok) throw new Error('google ' + r.status);
    // la respuesta viene directo de Google por https: basta revisar para quién es y que esté vigente
    const c = JSON.parse(td.decode(un64((await r.json()).id_token.split('.')[1])));
    if (!['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || c.aud !== env.GOOGLE_CLIENT_ID || !(c.exp * 1000 > Date.now()) || !c.sub) throw new Error('token');
    return go(st.back + '#g=' + await lock(env, { kind: 'pase', sub: String(c.sub), email: c.email || '', k: st.k, exp: Date.now() + 600000 }));
  } catch { return go(st.back + '#g=error'); }
}
const verifier = async (env, state) => b64(await sha(`pkce:${env.SECRET}:${state}`));

// ---------- La cuenta ----------
const TABLE = `CREATE TABLE IF NOT EXISTS cuentas (id TEXT PRIMARY KEY, name TEXT, key TEXT UNIQUE, google TEXT UNIQUE, code TEXT, updated INTEGER NOT NULL)`;
const NAME = /^[A-Za-z0-9À-ÖØ-öø-ÿ][A-Za-z0-9À-ÖØ-öø-ÿ._-]{2,19}$/;
const TAKEN = new Set(['admin', 'administrador', 'openukulele', 'ukulele', 'soporte', 'support', 'oficial', 'official', 'moderador', 'moderator', 'google', 'null', 'undefined']);
// «María.1» y «maria1» cuentan como el mismo nombre
export const nameKey = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export async function handleAccount(req, env) {
  const db = env.DB;
  if (!db) return [{ error: 'Las cuentas no están configuradas' }, 503];
  if (req.method === 'GET') return [{ google: ready(env) }, 200];
  if (req.method !== 'PUT') return [{ error: 'Método no permitido' }, 405];
  let b; try { b = await req.json(); } catch { b = null; }
  if (!b || typeof b !== 'object') return [{ error: 'Pedido inválido' }, 400];
  const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
  if (b.op !== 'me' && env.LIMIT_WRITE && !(await env.LIMIT_WRITE.limit({ key: ip })).success) return [{ error: 'Muchos cambios seguidos', code: 'pausa' }, 429];
  await db.prepare(TABLE).run();

  const code = cleanCode(b.code), id = CODE.test(code) ? await idOf(code) : null;
  const exists = id && await db.prepare('SELECT 1 AS x FROM sync WHERE id = ?').bind(id).first().catch(() => null);
  const mine = exists ? await db.prepare('SELECT * FROM cuentas WHERE id = ?').bind(id).first() : null;
  const show = a => ({ name: a?.name || '', google: !!a?.google });
  if (b.op !== 'google' && !exists) return [{ error: 'Ese código no tiene nada guardado', code: 'vacio' }, 404];

  if (b.op === 'me') return [show(mine), 200];

  if (b.op === 'name') {
    const name = String(b.name || '').trim(), k = nameKey(name);
    if (!NAME.test(name) || k.length < 3) return [{ error: 'Nombre inválido', code: 'nombre' }, 400];
    if (TAKEN.has(k)) return [{ error: 'Ese nombre ya está en uso', code: 'ocupado' }, 409];
    try {
      await db.prepare('INSERT INTO cuentas (id, name, key, updated) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, key = excluded.key, updated = excluded.updated').bind(id, name, k, Date.now()).run();
    } catch (e) { if (/unique/i.test(String(e))) return [{ error: 'Ese nombre ya está en uso', code: 'ocupado' }, 409]; throw e; }
    return [{ ...show(mine), name }, 200];
  }

  if (b.op === 'unlink') {
    await db.prepare('UPDATE cuentas SET google = NULL, code = NULL, updated = ? WHERE id = ?').bind(Date.now(), id).run();
    return [{ ...show(mine), google: false }, 200];
  }

  if (b.op === 'delete') { // todo lo de este código sale del servidor
    for (const q of ['DELETE FROM copias WHERE id = ?', 'DELETE FROM cuentas WHERE id = ?', 'DELETE FROM sync WHERE id = ?'])
      await db.prepare(q).bind(id).run().catch(e => { if (!/no such table/i.test(String(e))) throw e; });
    return [{ deleted: true }, 200];
  }

  if (b.op === 'google') {
    const pass = ready(env) && await unlock(env, b.pass, 'pase');
    if (!pass || b64(await sha(String(b.v || ''))) !== pass.k) return [{ error: 'El pase venció', code: 'pase' }, 403];
    const g = b64(await sha(`google:${env.SECRET}:${pass.sub}`)), email = pass.email;
    const theirs = await db.prepare('SELECT * FROM cuentas WHERE google = ?').bind(g).first();
    if (theirs && theirs.id !== id && !(b.move && exists)) { // esa cuenta ya tiene su progreso: se devuelve su código
      const c = await unlock(env, theirs.code, 'codigo');
      if (c) return [{ ...show(theirs), code: c.code, email }, 200];
    }
    if (!exists) return [{ error: 'Esa cuenta no tiene nada guardado', code: 'nueva', email }, 404];
    if (mine?.google && mine.google !== g) return [{ error: 'Ese código ya está con otra cuenta de Google', code: 'otra' }, 409];
    const sealed = await lock(env, { kind: 'codigo', code }), steps = [];
    const name = mine?.name || theirs?.name || null, k = mine?.key || theirs?.key || null;
    // se pasa de un código a otro en un solo paso, para que nunca quede a medias
    if (theirs && theirs.id !== id) steps.push(db.prepare(mine?.name ? 'UPDATE cuentas SET google = NULL, code = NULL WHERE id = ?' : 'DELETE FROM cuentas WHERE id = ?').bind(theirs.id));
    steps.push(db.prepare('INSERT INTO cuentas (id, name, key, google, code, updated) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, key = excluded.key, google = excluded.google, code = excluded.code, updated = excluded.updated').bind(id, name, k, g, sealed, Date.now()));
    await db.batch(steps);
    return [{ name: name || '', google: true, code, email }, 200];
  }
  return [{ error: 'Pedido inválido' }, 400];
}
