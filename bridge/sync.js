// Sincronización con código: guarda una copia del progreso de cada persona en Cloudflare D1.
//
//   GET /api/sync?code=XXXX          → { data, updated }  (404 si ese código no tiene nada)
//   GET /api/sync?code=…&copies=1      lista de copias: { copies: [{ updated, songs, lessons, days, now }] }
//   GET /api/sync?code=…&copy=FECHA    una copia anterior
//   PUT /api/sync  { code, data, base, force, keep }
//       keep: la persona tocó «Guardar»: esta versión queda también entre las copias
//       base: el `updated` que vio el equipo la última vez. Si en el servidor hay algo más nuevo
//       (otro equipo guardó entre medio), responde 409 con esa copia y el equipo decide.
//
// El código es la única llave: quien lo tiene puede leer y escribir. En la base no se guarda el
// código, sino su huella SHA-256, así que ni mirando la base se puede usar.

export const CODE = /^[A-HJ-NP-Z2-9]{12}$/; // sin I, O, 0 ni 1, que se confunden al copiarlos
const MAX = 300_000;   // el progreso normal pesa 20–60 KB; así nadie llena la base con basura
const FULL = 450_000_000;    // la base gratis es de 500 MB: de aquí en adelante no entran códigos nuevos
const NO_COPIES = 400_000_000; // y desde aquí se dejan de sumar copias anteriores
const KEEP = 8;              // copias anteriores por código (y siempre la que más progreso tiene)
const HALF_DAY = 43_200_000;

export const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export async function idOf(code) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ukulele-coach:' + code));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

let made = false; // las tablas se crean solas la primera vez
const schema = async db => { if (made) return; await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS sync (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS copias (id TEXT NOT NULL, updated INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (id, updated))'),
]); made = true; };
const sum = (f, x) => `CASE WHEN json_valid(data) THEN ${f} END AS ${x}`;
const INFO = [sum("json_array_length(data, '$.songs')", 'songs'), sum("json_array_length(data, '$.days')", 'days'), sum("(SELECT COUNT(*) FROM json_each(data, '$.course'))", 'lessons')].join(', ');

export async function handleSync(req, env, url) {
  const db = env.DB;
  if (!db) return [{ error: 'La sincronización no está configurada' }, 503];
  let code, body = null;
  if (req.method === 'PUT') {
    try { body = await req.json(); } catch { return [{ error: 'Pedido inválido' }, 400]; }
    code = String(body.code || '');
  } else if (req.method === 'GET') code = url.searchParams.get('code') || '';
  else return [{ error: 'Método no permitido' }, 405];
  code = cleanCode(code);
  if (!CODE.test(code)) return [{ error: 'Código inválido', code: 'codigo' }, 400];
  const id = await idOf(code);

  const read = () => db.prepare('SELECT data, updated FROM sync WHERE id = ?').bind(id).first();
  await schema(db);
  if (req.method === 'GET' && url.searchParams.has('copies')) { // qué hay guardado, sin los datos: fecha y resumen
    const { results } = await db.prepare(`SELECT updated, 1 AS now, ${INFO} FROM sync WHERE id = ?1 UNION SELECT updated, 0 AS now, ${INFO} FROM copias WHERE id = ?1 AND updated NOT IN (SELECT updated FROM sync WHERE id = ?1) ORDER BY updated DESC`).bind(id).all();
    return results.length ? [{ copies: results }, 200] : [{ error: 'Ese código no tiene nada guardado', code: 'vacio' }, 404];
  }
  if (req.method === 'GET' && url.searchParams.has('copy')) {
    const old = await db.prepare('SELECT data, updated FROM copias WHERE id = ? AND updated = ?').bind(id, Number(url.searchParams.get('copy')) || 0).first();
    return old ? [old, 200] : [{ error: 'Esa copia ya no está', code: 'vacio' }, 404];
  }
  const row = await read();

  if (req.method === 'GET') return row ? [{ data: row.data, updated: row.updated }, 200] : [{ error: 'Ese código no tiene nada guardado', code: 'vacio' }, 404];

  // límites por persona (wrangler.toml): pocas escrituras por minuto y pocos códigos nuevos
  const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
  const slow = [{ error: 'Muchos cambios seguidos: guardo en un minuto', code: 'pausa' }, 429];
  if (env.LIMIT_WRITE && !(await env.LIMIT_WRITE.limit({ key: ip })).success) return slow;
  if (!row && env.LIMIT_NEW && !(await env.LIMIT_NEW.limit({ key: ip })).success) return slow;
  if (!row) {
    if (await size(db) >= FULL) return [{ error: 'No hay espacio para más códigos por ahora', code: 'lleno' }, 507];
  }

  const data = body.data;
  if (typeof data !== 'string' || !data.length) return [{ error: 'No llegó nada para guardar' }, 400];
  if (data.length > MAX) return [{ error: 'Tu progreso es demasiado grande para sincronizarlo', code: 'grande' }, 413];
  const base = Number.isFinite(body.base) ? body.base : null;
  if (!row && base) return [{ error: 'Estas copias se borraron', code: 'borrado' }, 410]; // desde otro equipo: no se vuelven a subir solas
  if (row && !body.force && row.updated !== base) return [{ error: 'Hay una copia más nueva', code: 'conflicto', data: row.data, updated: row.updated }, 409];
  const updated = Math.max(Date.now(), (row?.updated || 0) + 1);
  if (row) {
    // solo si nadie escribió entre la lectura y ahora
    const r = await db.prepare('UPDATE sync SET data = ?, updated = ? WHERE id = ? AND updated = ?').bind(data, updated, id, row.updated).run();
    if (!r.meta.changes) { const now = await read(); return [{ error: 'Hay una copia más nueva', code: 'conflicto', data: now.data, updated: now.updated }, 409]; }
    await keepOld(db, id, row, { data, updated }, body);
  } else {
    const r = await db.prepare('INSERT INTO sync (id, data, updated) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING').bind(id, data, updated).run();
    if (!r.meta.changes) { const now = await read(); return [{ error: 'Hay una copia más nueva', code: 'conflicto', data: now.data, updated: now.updated }, 409]; }
  }
  return [{ updated }, 200];
}

const size = async db => (await db.prepare('SELECT 1').all()).meta?.size_after || 0;

// Lo que se reemplaza no se pierde: queda una copia por medio día, y siempre que alguien guarda a mano,
// escoge entre dos copias o lo nuevo trae mucho menos que lo anterior (un navegador recién vaciado).
async function keepOld(db, id, old, now, { keep, force }) {
  const last = await db.prepare('SELECT MAX(updated) AS u FROM copias WHERE id = ?').bind(id).first('u') || 0;
  const add = keep || force || now.data.length < old.data.length * .7 || old.updated - last > HALF_DAY;
  const same = old.data === now.data; // guardar dos veces lo mismo no hace dos copias
  if (!add || await size(db) >= NO_COPIES) return;
  const put = x => db.prepare('INSERT OR IGNORE INTO copias (id, updated, data) VALUES (?, ?, ?)').bind(id, x.updated, x.data);
  await db.batch([...(same ? [db.prepare('DELETE FROM copias WHERE id = ? AND updated = ?').bind(id, old.updated)] : [put(old)]), ...(keep ? [put(now)] : []), db.prepare(`DELETE FROM copias WHERE id = ?1
    AND updated NOT IN (SELECT updated FROM copias WHERE id = ?1 ORDER BY updated DESC LIMIT ${KEEP})
    AND updated <> (SELECT updated FROM copias WHERE id = ?1 ORDER BY LENGTH(data) DESC, updated DESC LIMIT 1)`).bind(id)]);
}
