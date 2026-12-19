// Sincronización con código: guarda una copia del progreso de cada persona en Cloudflare D1.
//
//   GET /api/sync?code=XXXX          → { data, updated }  (404 si ese código no tiene nada)
//   PUT /api/sync  { code, data, base, force }
//       base: el `updated` que vio el equipo la última vez. Si en el servidor hay algo más nuevo
//       (otro equipo guardó entre medio), responde 409 con esa copia y el equipo decide.
//
// El código es la única llave: quien lo tiene puede leer y escribir. En la base no se guarda el
// código, sino su huella SHA-256, así que ni mirando la base se puede usar.

const CODE = /^[A-HJ-NP-Z2-9]{12}$/; // sin I, O, 0 ni 1, que se confunden al copiarlos
const MAX = 300_000;   // el progreso normal pesa 20–60 KB; así nadie llena la base con basura
const MAX_ROWS = 1500; // la base gratis es de 500 MB: 1500 × 300 KB = 450 MB como mucho

async function idOf(code) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ukulele-coach:' + code));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const schema = db => db.prepare('CREATE TABLE IF NOT EXISTS sync (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL)').run();

export async function handleSync(req, env, url) {
  const db = env.DB;
  if (!db) return [{ error: 'La sincronización no está configurada' }, 503];
  let code, body = null;
  if (req.method === 'PUT') {
    try { body = await req.json(); } catch { return [{ error: 'Pedido inválido' }, 400]; }
    code = String(body.code || '');
  } else if (req.method === 'GET') code = url.searchParams.get('code') || '';
  else return [{ error: 'Método no permitido' }, 405];
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!CODE.test(code)) return [{ error: 'Código inválido', code: 'codigo' }, 400];
  const id = await idOf(code);

  const read = () => db.prepare('SELECT data, updated FROM sync WHERE id = ?').bind(id).first();
  let row;
  try { row = await read(); }
  catch (e) { if (!/no such table/i.test(String(e))) throw e; await schema(db); row = null; }

  if (req.method === 'GET') return row ? [{ data: row.data, updated: row.updated }, 200] : [{ error: 'Ese código no tiene nada guardado', code: 'vacio' }, 404];

  // límites por persona (wrangler.toml): pocas escrituras por minuto y pocos códigos nuevos
  const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
  const slow = [{ error: 'Muchos cambios seguidos: guardo en un minuto', code: 'pausa' }, 429];
  if (env.LIMIT_WRITE && !(await env.LIMIT_WRITE.limit({ key: ip })).success) return slow;
  if (!row && env.LIMIT_NEW && !(await env.LIMIT_NEW.limit({ key: ip })).success) return slow;
  if (!row) {
    const n = await db.prepare('SELECT COUNT(*) AS n FROM sync').first('n');
    if (n >= MAX_ROWS) return [{ error: 'No hay espacio para más códigos por ahora', code: 'lleno' }, 507];
  }

  const data = body.data;
  if (typeof data !== 'string' || !data.length) return [{ error: 'No llegó nada para guardar' }, 400];
  if (data.length > MAX) return [{ error: 'Tu progreso es demasiado grande para sincronizarlo', code: 'grande' }, 413];
  const base = Number.isFinite(body.base) ? body.base : null;
  if (row && !body.force && row.updated !== base) return [{ error: 'Hay una copia más nueva', code: 'conflicto', data: row.data, updated: row.updated }, 409];
  const updated = Math.max(Date.now(), (row?.updated || 0) + 1);
  if (row) {
    // solo si nadie escribió entre la lectura y ahora
    const r = await db.prepare('UPDATE sync SET data = ?, updated = ? WHERE id = ? AND updated = ?').bind(data, updated, id, row.updated).run();
    if (!r.meta.changes) { const now = await read(); return [{ error: 'Hay una copia más nueva', code: 'conflicto', data: now.data, updated: now.updated }, 409]; }
  } else {
    const r = await db.prepare('INSERT INTO sync (id, data, updated) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING').bind(id, data, updated).run();
    if (!r.meta.changes) { const now = await read(); return [{ error: 'Hay una copia más nueva', code: 'conflicto', data: now.data, updated: now.updated }, 409]; }
  }
  return [{ updated }, 200];
}
