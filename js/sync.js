// Sincronizar el progreso entre equipos con un código (UKE-XXXX-XXXX-XXXX).
// La copia vive en el puente de Cloudflare (bridge/sync.js, base D1); el navegador sigue
// guardando todo como siempre, esto solo manda y trae una copia.
//
//  - Cada cambio guardado marca "pendiente" y se manda a los 15 s (o al salir de la app).
//  - Al abrir la app, y al volver a ella, se pregunta si otro equipo guardó algo más nuevo:
//    si este equipo no tenía cambios pendientes, se usa esa copia; si los dos cambiaron,
//    se le pregunta a la persona con cuál quedarse.
//  - Antes de reemplazar lo de este equipo se guarda una copia local, por si acaso.
import { BRIDGE } from './config.js';
import { t } from './i18n.js';

const K = 'mi-ukulele-sync';
const BACKUP = 'mi-ukulele-v1-antes-de-sincronizar';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin I, O, 0 ni 1
const PUSH_MS = 15000, PULL_EVERY = 30000;

let cfg = read();
let hooks = null, timer = 0, lastPull = 0, busy = null, applying = false;
const subs = new Set();

function read() { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } }
function write() { localStorage.setItem(K, JSON.stringify(cfg)); emit(); }
function emit(extra = {}) { const s = status(extra); subs.forEach(f => f(s)); }

export const available = () => !!BRIDGE;
export const status = (extra = {}) => ({ code: cfg.code ? fmt(cfg.code) : '', last: cfg.last || 0, pending: !!cfg.dirty, ...extra });
export const onStatus = f => { subs.add(f); return () => subs.delete(f); };
export const fmt = c => c.replace(/(.{4})(.{4})(.{4})/, 'UKE-$1-$2-$3');
const clean = c => String(c || '').toUpperCase().replace(/^UKE/, '').replace(/[^A-Z0-9]/g, '');
export const validCode = c => new RegExp(`^[${ALPHA}]{12}$`).test(clean(c));

function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return [...b].map(x => ALPHA[x & 31]).join(''); // ALPHA tiene 32 letras: 256 / 32 exacto, sin sesgo
}

async function api(method, body, code) {
  const url = BRIDGE + '/api/sync' + (method === 'GET' ? '?code=' + encodeURIComponent(code) : '');
  const r = await fetch(url, method === 'GET' ? { cache: 'no-store' } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: body.data.length < 60000 });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ...j };
}

// La app le pasa cómo leer su estado (texto) y cómo reemplazarlo.
export function initSync({ get, apply }) {
  hooks = { get, apply };
  if (!cfg.code || !available()) return;
  pull();
  addEventListener('online', () => { if (cfg.dirty) push(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (cfg.dirty) push(); }
    else if (Date.now() - lastPull > PULL_EVERY) pull();
  });
}

// La app avisa cada vez que guarda.
export function changed() {
  if (!cfg.code || applying) return;
  if (!cfg.dirty) { cfg.dirty = true; write(); }
  clearTimeout(timer); timer = setTimeout(push, PUSH_MS);
}

async function push(force = false) {
  if (!cfg.code || !hooks) return;
  if (busy) return busy;
  clearTimeout(timer);
  busy = (async () => {
    try {
      const r = await api('PUT', { code: cfg.code, data: hooks.get(), base: cfg.base ?? null, force });
      if (r.status === 200) { cfg.base = r.updated; cfg.dirty = false; cfg.last = Date.now(); write(); return true; }
      if (r.status === 409) return conflict(r);
      if (r.status === 429) { clearTimeout(timer); timer = setTimeout(() => push(), 65000); return emit({ error: t('sync.slow') }), false; }
      emit({ error: r.code === 'grande' ? t('sync.tooBig') : r.code === 'lleno' ? t('sync.full') : t('sync.failed') });
    } catch { emit({ error: t('sync.offline') }); }
    return false;
  })();
  try { return await busy; } finally { busy = null; }
}

async function pull() {
  if (!cfg.code || !hooks || busy) return;
  lastPull = Date.now();
  try {
    const r = await api('GET', null, cfg.code);
    if (r.status === 404) return push();               // el código existe aquí pero allá no hay nada
    if (r.status !== 200) return emit({ error: t('sync.failed') });
    if (r.updated === cfg.base) { if (cfg.dirty) push(); return; }
    if (!cfg.dirty) return useRemote(r);                // solo cambió el otro equipo
    return conflict(r);                                 // cambiaron los dos
  } catch { emit({ error: t('sync.offline') }); }
}

function conflict(r) {
  // Aceptar = usar la copia del otro equipo; Cancelar = quedarse con lo de este y subirlo
  if (confirm(t('sync.conflict', { when: new Date(r.updated).toLocaleString() }))) return useRemote(r);
  return push(true);
}

function useRemote(r) {
  try { localStorage.setItem(BACKUP, hooks.get()); } catch { }
  applying = true;
  try { hooks.apply(r.data); } finally { applying = false; }
  cfg.base = r.updated; cfg.dirty = false; cfg.last = Date.now(); write();
  location.reload(); // así todas las pantallas muestran lo que llegó
  return true;
}

// ---- Lo que usa la pantalla de sincronizar ----

// Crea un código nuevo y sube lo de este equipo.
export async function createCode() {
  cfg = { code: newCode(), base: null, dirty: true }; write();
  const ok = await push();
  if (!ok) throw new Error(t('sync.failed'));
  return fmt(cfg.code);
}

// Mira qué hay guardado con un código, sin tocar nada todavía.
export async function peek(code) {
  const c = clean(code);
  if (!validCode(c)) throw new Error(t('sync.badCode'));
  const r = await api('GET', null, c);
  if (r.status === 404) throw new Error(t('sync.emptyCode'));
  if (r.status !== 200) throw new Error(t('sync.failed'));
  let songs = 0; try { songs = JSON.parse(r.data).songs?.length || 0; } catch { }
  return { code: c, updated: r.updated, songs, data: r.data };
}

// Une este equipo a ese código: lo de aquí se reemplaza por la copia (queda un respaldo local).
export function join(p) {
  cfg = { code: p.code, base: null, dirty: false }; write();
  useRemote({ data: p.data, updated: p.updated });
}

// Este equipo deja de sincronizar (la copia en internet y los otros equipos siguen igual).
export function forget() { clearTimeout(timer); cfg = {}; write(); }

export const syncNow = () => cfg.dirty ? push() : pull();
