// Guardar el progreso fuera de este navegador, con un código (UKE-XXXX-XXXX-XXXX) y, si la persona
// quiere, con su cuenta de Google y un nombre de usuario. La copia vive en el puente de Cloudflare
// (bridge/sync.js y account.js); el navegador sigue guardando todo como siempre.
//
//  - «Guardar» manda lo de este equipo ahora y lo deja entre las copias. «Cargar» muestra las
//    copias con su fecha y lo que traen: nada se reemplaza sin que la persona lo escoja.
//  - Además se guarda solo: cada cambio se manda a los 15 s (o al salir de la app).
//  - Al abrir la app, y al volver a ella, se pregunta si otro equipo guardó algo más nuevo: si este
//    no tenía cambios, se usa esa copia; si los dos cambiaron, o esa copia trae mucho menos, se pregunta.
//  - Antes de reemplazar lo de este equipo queda una copia aquí mismo (las últimas 3).
import { BRIDGE } from './config.js';
import { t } from './i18n.js';
import { merge } from './merge.js';

const K = 'mi-ukulele-sync', OLD = 'mi-ukulele-v1-antes-de-sincronizar', LOCAL = 'mi-ukulele-copias', PASS = 'mi-ukulele-google';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin I, O, 0 ni 1
const PUSH_MS = 15000, PULL_EVERY = 30000;

let cfg = read();
let hooks = null, timer = 0, lastPull = 0, busy = null, applying = false, asking = false, later = false;
const subs = new Set();

function read() { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } }
function write() { localStorage.setItem(K, JSON.stringify(cfg)); emit(); }
function emit(extra = {}) { const s = status(extra); subs.forEach(f => f(s)); }

export const available = () => !!BRIDGE;
export const status = (extra = {}) => ({ code: cfg.code ? fmt(cfg.code) : '', last: cfg.last || 0, pending: !!cfg.dirty, name: cfg.name || '', google: !!cfg.google, email: cfg.email || '', ...extra });
export const onStatus = f => { subs.add(f); return () => subs.delete(f); };
export const fmt = c => c.replace(/(.{4})(.{4})(.{4})/, 'UKE-$1-$2-$3');
const clean = c => String(c || '').toUpperCase().replace(/^UKE/, '').replace(/[^A-Z0-9]/g, '');
export const validCode = c => new RegExp(`^[${ALPHA}]{12}$`).test(clean(c));

// Lo que trae una copia, para reconocerla de un vistazo.
export function info(data) {
  try { const d = typeof data === 'string' ? JSON.parse(data) : data; return { songs: d.songs?.length || 0, lessons: Object.keys(d.course || {}).length, days: d.days?.length || 0, lastDay: [...(d.days || [])].sort().pop() || '' }; }
  catch { return { songs: 0, lessons: 0, days: 0 }; }
}
export const here = () => info(hooks.get());
const weight = i => (i.lessons || 0) * 3 + (i.days || 0) * 2 + (i.songs || 0);
const poorer = (a, b) => weight(b) >= 6 && weight(a) < weight(b) * .6;

function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return [...b].map(x => ALPHA[x & 31]).join(''); // ALPHA tiene 32 letras: 256 / 32 exacto, sin sesgo
}

async function call(path, method, body) {
  const r = await fetch(BRIDGE + path, method === 'GET' ? { cache: 'no-store' } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: (body.data?.length || 0) < 20000 });
  const j = await r.json().catch(() => ({}));
  return { ...j, status: r.status };
}
const get = (code, more = '') => call('/api/sync?code=' + encodeURIComponent(code) + more, 'GET');

// La app le pasa cómo leer su estado (texto), cómo reemplazarlo y cómo preguntar entre dos copias.
export function initSync({ get, apply, choose }) {
  hooks = { get, apply, choose };
  if (!available()) return;
  if (cfg.code) pull();
  addEventListener('online', () => { if (cfg.dirty) push(); });
  document.addEventListener('visibilitychange', () => {
    if (!cfg.code) return;
    if (document.visibilityState === 'hidden') { if (cfg.dirty) push(); }
    else if (Date.now() - lastPull > PULL_EVERY) pull();
  });
}

// La app avisa cada vez que guarda algo distinto.
export function changed() {
  if (!cfg.code || applying) return;
  if (!cfg.dirty) { cfg.dirty = true; write(); }
  clearTimeout(timer); timer = setTimeout(push, PUSH_MS);
}

const problem = r => r.status === 413 ? t('sync.tooBig') : r.status === 507 ? t('sync.full') : r.status === 429 ? t('sync.slow') : t('sync.failed');

async function push({ force = false, keep = false } = {}) {
  if (!cfg.code || !hooks || (later && !force && !keep)) return false;
  if (busy) { const r = await busy; if (!force && !keep) return r; }
  clearTimeout(timer);
  busy = (async () => {
    const data = hooks.get();
    try {
      const r = await call('/api/sync', 'PUT', { code: cfg.code, data, base: cfg.base ?? null, force, keep: keep || !!cfg.keep });
      if (r.status === 200) { Object.assign(cfg, { base: r.updated, last: Date.now(), dirty: hooks.get() !== data, keep: false }); write(); if (cfg.dirty) timer = setTimeout(push, PUSH_MS); return true; }
      if (r.status === 409) return { conflict: r };
      if (r.status === 410) return forget(), false;
      if (r.status === 429) timer = setTimeout(() => push(), 65000);
      emit({ error: problem(r) });
    } catch { emit({ error: t('sync.offline') }); }
    return false;
  })();
  let res; try { res = await busy; } finally { busy = null; }
  return res?.conflict ? conflict(res.conflict) : res;
}

async function pull() {
  if (!cfg.code || !hooks || busy || later) return;
  lastPull = Date.now();
  const code = cfg.code;
  try {
    const r = await get(code);
    if (cfg.code !== code) return;
    if (r.status === 404) return cfg.base ? forget() : push(); // se borró desde otro equipo, o nunca llegó a subirse
    if (r.status !== 200) return emit({ error: problem(r) });
    if (r.updated === cfg.base) { if (cfg.dirty) push(); return; }
    if (!cfg.dirty && !poorer(info(r.data), here())) return useCopy(r); // solo cambió el otro equipo
    return conflict(r);
  } catch { emit({ error: t('sync.offline') }); }
}

// ¿Traen lo mismo, aunque esté escrito en otro orden?
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
const equal = (a, b) => { try { return a === b || JSON.stringify(sorted(JSON.parse(a))) === JSON.stringify(sorted(JSON.parse(b))); } catch { return false; } };

// Dos copias distintas: la persona ve qué trae cada una y escoge. La otra no se pierde.
async function conflict(r) {
  if (asking) return false;
  if (equal(r.data, hooks.get())) { Object.assign(cfg, { base: r.updated, dirty: false, last: Date.now() }); write(); return true; } // son iguales: no hay nada que escoger
  asking = true;
  let pick; try { pick = await hooks.choose({ mine: here(), theirs: { ...info(r.data), updated: r.updated } }); } finally { asking = false; }
  if (pick === 'theirs') return useCopy(r);
  if (pick === 'mine') { later = false; return push({ force: true }); }
  if (pick === 'both') return useBoth(r);
  later = true; // «Decidir después»: no se manda ni se trae nada hasta que abra la app otra vez o toque Guardar
  emit({ error: t('sync.undecided') });
  return false;
}

// ---- Copias en este equipo ----
const locals = () => { try { return JSON.parse(localStorage.getItem(LOCAL)) || []; } catch { return []; } };
export function keepHere() {
  let list = [{ at: Date.now(), data: hooks.get() }, ...locals()].slice(0, 3);
  while (list.length) try { localStorage.setItem(LOCAL, JSON.stringify(list)); localStorage.removeItem(OLD); return; } catch { list = list.slice(0, -1); } // sin espacio: se queda la más nueva
}
function localCopies() {
  const list = locals().map(x => ({ updated: x.at, data: x.data, local: true, ...info(x.data) })), old = localStorage.getItem(OLD);
  if (old) list.push({ updated: 0, data: old, local: true, ...info(old) });
  return list;
}

function useCopy(r, { old = false } = {}) {
  keepHere();
  applying = true; // también durante la recarga: lo que llegó no es un cambio de este equipo
  hooks.apply(r.data);
  if (old) Object.assign(cfg, { dirty: !!cfg.code, keep: true }); // una copia anterior pasa a ser la actual: se manda al abrir
  else Object.assign(cfg, { base: r.updated, dirty: false, last: Date.now() });
  write();
  location.reload(); // así todas las pantallas muestran lo que llegó
  return true;
}

// ---- Lo que usa la pantalla «Mi progreso guardado» ----

// «Guardar»: la primera vez crea el código.
export async function saveCopy() {
  const first = !cfg.code;
  if (first) { cfg = { code: newCode(), base: null, dirty: true }; write(); }
  const ok = await push({ keep: true });
  if (!ok && first && !cfg.base) { const e = new Error(t('sync.failed')); cfg = {}; write(); throw e; }
  return ok;
}

// «Cargar»: todas las copias, de la más nueva a la más vieja.
export async function copies() {
  let list = [], error = '';
  if (cfg.code) try {
    const r = await get(cfg.code, '&copies=1');
    if (r.copies) list = r.copies;
    else if (r.data) list = [{ updated: r.updated, now: 1, ...info(r.data) }]; // puente sin historial
    else if (r.status !== 404) error = problem(r);
  } catch { error = t('sync.offline'); }
  return { list: [...list, ...localCopies()].sort((a, b) => b.updated - a.updated), error };
}
export async function loadCopy(c) {
  if (c.local) return useCopy(c, { old: true });
  const r = await get(cfg.code, c.now ? '' : '&copy=' + c.updated);
  if (r.status !== 200) throw new Error(problem(r));
  if (c.now) return useCopy(r);
  const now = await get(cfg.code); if (now.status !== 200) throw new Error(problem(now));
  cfg.base = now.updated; return useCopy(r, { old: true });
}

// Mira qué hay guardado con un código, sin tocar nada todavía.
// Las dos juntas: queda aquí y se manda a internet. La copia de antes sigue en Cargar, por si acaso.
function useBoth(r) {
  const all = JSON.stringify(merge(r.data, hooks.get()));
  keepHere(); applying = true; hooks.apply(all); later = false;
  Object.assign(cfg, { base: r.updated, dirty: true, keep: true }); write();
  location.reload(); // al abrir otra vez se manda sola
  return true;
}
export function joinBoth(p, extra = {}) { cfg = { code: p.code, base: null, dirty: false, ...extra }; return useBoth(p); }

export async function peek(code) {
  const c = clean(code);
  if (!validCode(c)) throw new Error(t('sync.badCode'));
  let r; try { r = await get(c); } catch { throw new Error(t('sync.offline')); }
  if (r.status === 404) throw new Error(t('sync.emptyCode'));
  if (r.status !== 200) throw new Error(problem(r));
  return { code: c, updated: r.updated, data: r.data, ...info(r.data) };
}
// Une este equipo a ese código: lo de aquí se reemplaza por la copia (queda una copia local).
export function join(p, extra = {}) { later = false; cfg = { code: p.code, base: null, dirty: false, ...extra }; return useCopy(p); }

// Este equipo deja de guardar en internet (la copia y los otros equipos siguen igual).
export function forget() { clearTimeout(timer); later = false; cfg = {}; write(); }
export const syncNow = () => cfg.dirty ? push() : pull();

// ---- Nombre de usuario y Google ----
const account = async body => { let r; try { r = await call('/api/account', 'PUT', { code: cfg.code, ...body }); } catch { throw new Error(t('sync.offline')); } return r; };
// Qué permite este puente. Uno sin cuentas responde 404: no se muestra ni el nombre ni Google.
let can = null;
export const abilities = () => can ||= call('/api/account', 'GET').then(r => r.status === 200 ? { names: true, google: !!r.google } : { names: false, google: false }, () => { can = null; return { names: false, google: false }; });
export async function loadAccount() {
  if (!cfg.code) return;
  const r = await account({ op: 'me' }).catch(() => ({}));
  if (r.status === 200 && (r.name !== (cfg.name || '') || r.google !== !!cfg.google)) { cfg.name = r.name; cfg.google = r.google; if (!r.google) delete cfg.email; write(); }
}
export async function setName(name) {
  const r = await account({ op: 'name', name });
  if (r.status !== 200) throw new Error(r.code === 'ocupado' ? t('sync.name.taken') : r.code === 'nombre' ? t('sync.name.bad') : problem(r));
  cfg.name = r.name; write();
}
export async function unlinkGoogle() { const r = await account({ op: 'unlink' }); if (r.status !== 200) throw new Error(problem(r)); cfg.google = false; delete cfg.email; write(); }
export async function deleteOnline() { const r = await account({ op: 'delete' }); if (r.status !== 200) throw new Error(problem(r)); forget(); }

const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function goGoogle() {
  const v = b64(crypto.getRandomValues(new Uint8Array(32)));
  localStorage.setItem(PASS, JSON.stringify({ v, at: Date.now() }));
  const k = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  location.href = `${BRIDGE}/auth/google?` + new URLSearchParams({ back: location.origin + location.pathname, k });
}
// Al volver de Google la dirección trae #g=pase. Se saca de ahí enseguida y se usa en la pantalla de datos.
let pass = '';
export function catchGoogle() {
  const m = location.hash.match(/^#g=([\w-]+)$/); if (!m) return;
  pass = m[1]; history.replaceState(null, '', location.pathname + '#/datos');
}
// Termina el ingreso. Devuelve '' (nada que hacer), 'linked', 'joined' o 'cancel'.
export async function finishGoogle(ask) {
  const p = pass; pass = ''; if (!p) return '';
  const mem = JSON.parse(localStorage.getItem(PASS) || 'null'); localStorage.removeItem(PASS);
  if (p === 'no') return 'cancel';
  if (p === 'error' || !mem) throw new Error(t('sync.google.failed'));
  const enter = more => account({ op: 'google', pass: p, v: mem.v, ...more });
  let r = await enter();
  if (r.status === 404 && r.code === 'nueva') { // primera vez con esa cuenta: se guarda lo de este equipo
    if (!await saveCopy()) return 'cancel';
    r = await enter();
  }
  if (r.status !== 200) throw new Error(r.code === 'otra' ? t('sync.google.other') : r.code === 'pase' ? t('sync.google.failed') : problem(r));
  const extra = { name: r.name, google: true, email: r.email };
  if (r.code !== cfg.code) { // esa cuenta ya tenía progreso guardado con otro código
    const their = await peek(r.code), mine = here();
    const pick = !mine.lessons && !mine.days ? 'theirs' : await ask({ mine, theirs: { ...their, data: undefined } });
    if (pick === 'theirs') { join(their, extra); return 'joined'; }
    if (pick === 'both') { joinBoth(their, extra); return 'joined'; }
    if (pick !== 'mine') return 'cancel';
    if (!cfg.code && !await saveCopy()) return 'cancel';
    r = await enter({ move: true }); if (r.status !== 200) throw new Error(problem(r));
    extra.name = r.name;
  }
  Object.assign(cfg, extra); write();
  return 'linked';
}
