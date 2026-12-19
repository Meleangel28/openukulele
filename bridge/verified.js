// Fichas de canciones verificadas: para un video de YouTube, qué versión de la letra sincronizada
// de LRCLIB le queda, cuántos segundos hay que correrla y qué cifrado de ukulele-tabs le va.
//
// No guarda letras ni acordes (esos siguen en LRCLIB y ukulele-tabs), ni nada de quien la manda:
// solo el id del video, números y un enlace. Así la siguiente persona que agrega ese video
// la recibe ya alineada.
//
//   GET /api/verified?v=VIDEO_ID  → { v, lrc, offset, tab, votes }   (404 si nadie la ha hecho)
//   PUT /api/verified { v, lrc, offset, tab }
//       cada envío es un voto («así va bien»). Un ajuste distinto se promedia con lo que había,
//       así que una sola persona no puede descuadrar una ficha que ya confirmaron varias.

const VID = /^[\w-]{11}$/;
const TAB = /^https:\/\/www\.ukulele-tabs\.com\/[\w\/.-]{5,200}\.html$/;
const MAX_ROWS = 50_000; // ~200 bytes cada una: unos 10 MB de los 500 MB gratis
const WEIGHT = 5;        // cuánto pesa lo que ya había frente a un ajuste nuevo
const SPREAD = 3;        // con 2 votos o más, un ajuste a más de 3 s de lo confirmado no cuenta

const schema = db => db.prepare(`CREATE TABLE IF NOT EXISTS fichas (
  v TEXT PRIMARY KEY, lrc INTEGER, offset REAL NOT NULL DEFAULT 0, tab TEXT NOT NULL DEFAULT '',
  votes INTEGER NOT NULL DEFAULT 0, last TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL)`).run();

// huella del último que votó, para que una misma conexión no sume votos repetidos
async function who(ip) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ukulele-fichas:' + ip));
  return [...new Uint8Array(h)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}
const pub = r => ({ v: r.v, lrc: r.lrc, offset: r.offset, tab: r.tab, votes: r.votes });

export async function handleVerified(req, env, url) {
  const db = env.DB;
  if (!db) return [{ error: 'Las fichas no están configuradas' }, 503];
  let body = null, v;
  if (req.method === 'PUT') {
    try { body = await req.json(); } catch { return [{ error: 'Pedido inválido' }, 400]; }
    v = String(body.v || '');
  } else if (req.method === 'GET') v = url.searchParams.get('v') || '';
  else return [{ error: 'Método no permitido' }, 405];
  if (!VID.test(v)) return [{ error: 'Video inválido' }, 400];

  const read = () => db.prepare('SELECT * FROM fichas WHERE v = ?').bind(v).first();
  let row;
  try { row = await read(); }
  catch (e) { if (!/no such table/i.test(String(e))) throw e; await schema(db); row = null; }
  if (req.method === 'GET') return row ? [pub(row), 200] : [{ error: 'Sin ficha', code: 'vacio' }, 404];

  const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
  if (env.LIMIT_WRITE && !(await env.LIMIT_WRITE.limit({ key: ip })).success) return [{ error: 'Muchos cambios seguidos', code: 'pausa' }, 429];

  const lrc = Number.isInteger(body.lrc) && body.lrc > 0 ? body.lrc : null;
  const offset = Number.isFinite(body.offset) ? Math.max(-30, Math.min(30, Math.round(body.offset * 10) / 10)) : null;
  const tab = typeof body.tab === 'string' && TAB.test(body.tab) ? body.tab : '';
  if (lrc == null && !tab) return [{ error: 'No llegó nada para guardar' }, 400];
  const me = await who(ip), now = Date.now();

  if (!row) {
    const n = await db.prepare('SELECT COUNT(*) AS n FROM fichas').first('n');
    if (n >= MAX_ROWS) return [{ error: 'No hay espacio para más fichas', code: 'lleno' }, 507];
    await db.prepare('INSERT INTO fichas (v, lrc, offset, tab, votes, last, updated) VALUES (?, ?, ?, ?, 1, ?, ?) ON CONFLICT(v) DO NOTHING')
      .bind(v, lrc, lrc != null ? offset ?? 0 : 0, tab, me, now).run();
    return [pub(await read()), 200];
  }

  let { lrc: rl, offset: ro, tab: rt, votes } = row;
  const again = row.last === me; // la misma conexión: corrige lo suyo, no suma votos
  const open = votes <= 1 || rl == null; // aún nadie la confirmó: el nuevo dato la reemplaza
  let agrees = false;
  if (lrc != null && offset != null) {
    if (open) { ro = rl === lrc && !again ? Math.round((ro + offset) * 5) / 10 : offset; rl = lrc; agrees = true; } // dos que coinciden en la letra: el punto medio
    else if (rl === lrc && Math.abs(offset - ro) <= SPREAD) {
      const w = Math.min(again ? votes - 1 : votes, WEIGHT);
      ro = Math.round(((ro * w + offset) / (w + 1)) * 10) / 10;
      agrees = true;
    } // otra letra u otro desfase muy distinto de lo que confirmaron varios: no cambia nada
  }
  if (tab && (!rt || open)) rt = tab;
  if (!agrees && !(tab && rt === tab)) return [pub(row), 200]; // no suma un voto a lo que contradice
  if (!again) votes += 1;
  await db.prepare('UPDATE fichas SET lrc = ?, offset = ?, tab = ?, votes = ?, last = ?, updated = ? WHERE v = ?')
    .bind(rl, ro, rt, votes, me, now, v).run();
  return [pub(await read()), 200];
}
