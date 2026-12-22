// Opiniones sobre las canciones verificadas: otra persona la toca y dice «está bien» o qué no cuadra.
//
// No guarda nombres, letras ni acordes: solo la canción, la respuesta y una huella de la conexión
// (distinta en cada canción) para que una misma conexión no vote dos veces.
//
//   GET /api/opinion?id=riptide&fp=HUELLA  → { yes, no, bad: { time, lyrics, chords, strum, video } }
//   PUT /api/opinion { id, fp, ok: true }            «está bien»
//   PUT /api/opinion { id, fp, bad: ['time', …] }    «esto no cuadra»
//   PUT /api/opinion { id, fp }                      retira la respuesta
// «fp» es la huella de los datos revisados: si la canción cambia, se empieza a contar de nuevo.

const ID = /^[a-z0-9-]{1,60}$/, FP = /^[a-z0-9]{1,10}$/, PARTS = ['time', 'lyrics', 'chords', 'strum', 'video'];
const MAX_ROWS = 50_000;

const schema = db => db.prepare(`CREATE TABLE IF NOT EXISTS opiniones (
  id TEXT NOT NULL, fp TEXT NOT NULL, who TEXT NOT NULL, bad TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL,
  PRIMARY KEY (id, fp, who))`).run();
async function who(ip, id) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ukulele-opiniones:${id}:${ip}`));
  return [...new Uint8Array(h)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function handleOpinion(req, env, url) {
  const db = env.DB;
  if (!db) return [{ error: 'Las opiniones no están configuradas' }, 503];
  let body = {};
  if (req.method === 'PUT') { try { body = await req.json() || {}; } catch { return [{ error: 'Pedido inválido' }, 400]; } }
  else if (req.method === 'GET') body = { id: url.searchParams.get('id'), fp: url.searchParams.get('fp') };
  else return [{ error: 'Método no permitido' }, 405];
  const id = String(body.id || ''), fp = String(body.fp || '');
  if (!ID.test(id) || !FP.test(fp)) return [{ error: 'Canción inválida' }, 400];

  const count = async () => {
    const { results } = await db.prepare('SELECT bad, COUNT(*) AS n FROM opiniones WHERE id = ? AND fp = ? GROUP BY bad').bind(id, fp).all();
    const out = { yes: 0, no: 0, bad: {} };
    for (const r of results) {
      if (!r.bad) { out.yes += r.n; continue; }
      out.no += r.n; for (const p of r.bad.split(',')) out.bad[p] = (out.bad[p] || 0) + r.n;
    }
    return out;
  };
  let now;
  try { now = await count(); }
  catch (e) { if (!/no such table/i.test(String(e))) throw e; await schema(db); now = await count(); }
  if (req.method === 'GET') return [now, 200];

  const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
  if (env.LIMIT_WRITE && !(await env.LIMIT_WRITE.limit({ key: ip })).success) return [{ error: 'Muchos cambios seguidos', code: 'pausa' }, 429];
  const me = await who(ip, id), bad = Array.isArray(body.bad) ? PARTS.filter(p => body.bad.includes(p)) : [];
  if (body.ok !== true && !bad.length) await db.prepare('DELETE FROM opiniones WHERE id = ? AND fp = ? AND who = ?').bind(id, fp, me).run();
  else {
    if (await db.prepare('SELECT COUNT(*) AS n FROM opiniones').first('n') >= MAX_ROWS) return [{ error: 'No hay espacio', code: 'lleno' }, 507];
    await db.prepare('INSERT INTO opiniones (id, fp, who, bad, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id, fp, who) DO UPDATE SET bad = excluded.bad, updated = excluded.updated')
      .bind(id, fp, me, body.ok === true ? '' : bad.join(','), Date.now()).run();
  }
  return [await count(), 200];
}
