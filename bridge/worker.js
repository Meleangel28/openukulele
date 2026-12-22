// Puente de OpenUkulele en Cloudflare Workers: hace lo mismo que serve.py, pero en internet,
// para que la app publicada (GitHub Pages, https) pueda buscar videos y cifrados sin programas.
//
//   /api/tab?url=...      cifrado de una página de ukulele-tabs.com, como texto
//   /api/tabsearch?q=...  busca canciones en ukulele-tabs.com (&lang=en: en sus páginas en inglés)
//   /api/ytsearch?q=...   busca videos en YouTube (sin clave de API)
//   /api/ytinfo?id=...    título y canal de un video (oEmbed de YouTube)
//   /api/sync             guarda y trae el progreso con un código (ver sync.js; usa D1)
//   /api/account          nombre de usuario y cuenta de Google (account.js); /auth/… va y vuelve de Google
//   /api/verified?v=...   ficha de un video: qué letra de LRCLIB le queda y con cuánto desfase (verified.js)
//   /api/opinion?id=...   qué dicen otras personas de una canción verificada (opinions.js)
//
// AVISO: lee páginas de terceros. No está afiliado a ellas; quien lo publica decide si lo usa,
// bajo su propia responsabilidad. Solo responde a las direcciones de la lista ALLOWED.

import { handleSync } from './sync.js';
import { handleVerified } from './verified.js';
import { handleOpinion } from './opinions.js';
import { handleAccount, handleAuth } from './account.js';

const STORED = { '/api/sync': handleSync, '/api/verified': handleVerified, '/api/opinion': handleOpinion, '/api/account': handleAccount };

const ALLOWED = [
  /^https:\/\/meleangel28\.github\.io$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
const SITE = 'https://www.ukulele-tabs.com';
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) OpenUkulele/1.0', 'Accept-Language': 'es' };
// error con un código que la app traduce (js/tabs.js): pausa, solo-ukulele-tabs, sin-cifrado
const coded = (code, msg) => Object.assign(new Error(msg), { code });

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const unescapeHtml = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m);
const jsonStr = s => { try { return JSON.parse('"' + s + '"'); } catch { return s; } };

async function get(url) {
  const r = await fetch(url, { headers: UA, cf: { cacheTtlByStatus: { '200-299': 3600, '300-599': 0 }, cacheEverything: true } }); // un error o un freno no se guarda
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (r.status === 429) throw coded('pausa', `${host} pidió una pausa por muchas búsquedas seguidas. Intenta en unos minutos.`);
  if (!r.ok) throw new Error('La página respondió ' + r.status);
  const text = await r.text();
  if (text.length < 20000 && /captcha|unusual traffic|tráfico inusual/i.test(text)) throw coded('pausa', `${host} pidió una pausa por muchas búsquedas seguidas. Intenta en unos minutos.`);
  return text;
}

async function tabText(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !['www.ukulele-tabs.com', 'ukulele-tabs.com'].includes(u.hostname)) throw coded('solo-ukulele-tabs', 'Solo páginas de ukulele-tabs.com');
  const page = await get(url);
  const m = page.match(/<pre[^>]*>([\s\S]*?)<\/pre>/);
  if (!m) throw coded('sin-cifrado', 'No encontré el cifrado en esa página');
  let t = m[1].replace(/<br\s*\/?>/g, '\n');
  for (let prev; prev !== t;) { prev = t; t = t.replace(/<[^>]*>/g, ''); } // hasta que no quede ninguna etiqueta
  t = unescapeHtml(t).replace(/\u00a0/g, ' ').replace(/\r/g, '');
  t = t.split('\n').map(l => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
  const title = page.match(/<title>([\s\S]*?)<\/title>/);
  return { text: t, title: title ? unescapeHtml(title[1].trim()) : '' };
}

// El sitio tiene las mismas canciones en varios idiomas; solo cambia la página alrededor del cifrado.
const SEARCH = {
  es: ['/es/busqueda-acordes-ukulele.html', /href="(\/es\/tablaturas\/[^"]+-uke-tab-\d+\.html)"[^>]*>([^<]+)/g],
  en: ['/search-uke-chords.html', /href="(\/uke-songs\/[^"]+-uke-tab-\d+\.html)"[^>]*>([^<]+)/g],
};
async function tabSearch(q, lang = 'es') {
  const [path, re] = SEARCH[lang] || SEARCH.es;
  const page = await get(`${SITE}${path}?find=` + encodeURIComponent(q).replace(/%20/g, '+'));
  const out = [], seen = new Set();
  for (const [, href, name] of page.matchAll(re)) {
    if (seen.has(href)) continue;
    seen.add(href);
    out.push({ url: SITE + href, title: unescapeHtml(name).trim(), artist: href.split('/').at(-2).replace(/-/g, ' ') });
  }
  return out;
}

// Lee los resultados sin convertir todo el JSON de la página (es enorme y el plan gratis da poco CPU).
async function ytSearch(q, lang = 'es') {
  const page = await get(`https://www.youtube.com/results?hl=${lang === 'en' ? 'en' : 'es'}&search_query=` + encodeURIComponent(q));
  const out = [];
  for (const m of page.matchAll(/"videoRenderer":\{"videoId":"([\w-]{11})"/g)) {
    const chunk = page.slice(m.index, m.index + 6000);
    const title = chunk.match(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/);
    const channel = chunk.match(/"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/);
    const li = chunk.indexOf('"lengthText":');
    const length = li >= 0 ? chunk.slice(li, li + 300).match(/"simpleText":"((?:[^"\\]|\\.)*)"/) : null;
    if (!title || !length) continue; // sin duración = transmisión en vivo
    out.push({ id: m[1], title: jsonStr(title[1]), channel: channel ? jsonStr(channel[1]) : '', length: jsonStr(length[1]) });
    if (out.length >= 10) break;
  }
  return out;
}

async function ytInfo(id) {
  const vid = id.replace(/[^\w-]/g, '').slice(0, 11);
  return JSON.parse(await get('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + vid)));
}

export default {
  async fetch(req, env = {}) {
    const auth = new URL(req.url);
    if (req.method === 'GET' && /^\/auth\/(google|callback)$/.test(auth.pathname)) { // se abre como página, no desde la app
      if (env.LIMIT_ALL && !(await env.LIMIT_ALL.limit({ key: req.headers.get('CF-Connecting-IP') || 'sin-ip' })).success) return new Response('Too many requests. Wait a minute.', { status: 429 });
      return handleAuth(req, env, auth, o => ALLOWED.some(re => re.test(o)));
    }
    const origin = req.headers.get('Origin') || '';
    const ok = ALLOWED.some(re => re.test(origin));
    const cors = ok ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, PUT', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    const send = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? 'public, max-age=3600' : 'no-store' } }); // un error no se guarda
    if (!ok) return send({ error: 'Origen no permitido' }, 403);
    const u = new URL(req.url), q = k => u.searchParams.get(k) || '';
    // Límite por persona: una sola IP no puede gastar la cuota gratis del día (100 000 pedidos)
    // ni llenar la base. Si se pasa, espera un minuto; a los demás no les pasa nada.
    const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
    if (env.LIMIT_ALL && !(await env.LIMIT_ALL.limit({ key: ip })).success) return send({ error: 'Muchos pedidos seguidos: espera un minuto', code: 'pausa' }, 429);
    try {
      if (Object.hasOwn(STORED, u.pathname)) { // nunca en caché: cambian
        const [data, status] = await STORED[u.pathname](req, env, u);
        return new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
      }
      switch (u.pathname) {
        case '/api/tab': return send(await tabText(q('url')));
        case '/api/tabsearch': return send(await tabSearch(q('q'), q('lang')));
        case '/api/ytsearch': return send(await ytSearch(q('q'), q('lang')));
        case '/api/ytinfo': return send(await ytInfo(q('id')));
        default: return send({ error: 'no existe' }, 404);
      }
    } catch (e) {
      // los errores con código son mensajes nuestros; los demás no se muestran (pueden traer detalles internos)
      return send(e.code ? { error: e.message, code: e.code } : { error: 'El puente no pudo responder' }, 502);
    }
  },
};
