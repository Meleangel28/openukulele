// Idiomas de la app: un solo código, dos diccionarios (js/lang/es.js y js/lang/en.js).
// Todo texto que ve la persona sale de t('clave'). Un texto nuevo va en los DOS diccionarios
// (test/i18n.test.mjs revisa que tengan las mismas claves).
//
//   t('songs.title')                    → «Canciones» / «Songs»
//   t('songs.played', { n: 3 })         → reemplaza {n} en el texto
//   tn('songs.times', 3)                → usa 'songs.times.one' o 'songs.times.other' según n
//   num(1.5, 1)                         → «1,5» / «1.5»
//   date(Date.now(), { month: 'long' }) → fecha en el idioma elegido
//
// Al cambiar de idioma la página se vuelve a cargar: así los textos que se arman al abrir
// la app (logros, estados, libros de acordes) también salen en el idioma nuevo.
import es from './lang/es.js';
import en from './lang/en.js';

const DICTS = { es, en };
const KEY = 'mi-ukulele-idioma';
export const LANGS = ['es', 'en'];

function detect() {
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { }
  if (DICTS[saved]) return saved;
  const nav = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || 'es';
  return /^es\b/i.test(nav) ? 'es' : 'en';
}

export const lang = detect();
const dict = DICTS[lang];
if (typeof document !== 'undefined') document.documentElement.lang = lang;

const fill = (s, vars) => vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s;

export function t(key, vars) {
  const s = dict[key] ?? es[key];
  if (s === undefined) { console.warn('i18n: falta la clave', key); return key; }
  return fill(s, vars);
}
// plural: 'clave.one' cuando n es 1, 'clave.other' en los demás casos; {n} va con el número
export const tn = (key, n, vars) => t(`${key}.${n === 1 ? 'one' : 'other'}`, { n: num(n), ...vars });

export const num = (x, digits) => Number(x).toLocaleString(lang, digits == null ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits });
// «hace 3 horas», «ayer», «hace 5 días»
export function ago(ms) {
  const r = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }), min = Math.max(0, Math.round((Date.now() - ms) / 6e4));
  if (min < 60) return min < 1 ? t('time.now') : r.format(-min, 'minute');
  const day = d => { const x = new Date(d); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5; }, days = day(Date.now()) - day(ms);
  if (days < 1) return r.format(-Math.round(min / 60), 'hour');
  return days < 14 ? r.format(-days, 'day') : days < 60 ? r.format(-Math.round(days / 7), 'week') : r.format(-Math.round(days / 30), 'month');
}
export const date = (d, opts) => new Date(d).toLocaleDateString(lang, opts);

export function setLang(l) {
  if (!DICTS[l] || l === lang) return;
  try { localStorage.setItem(KEY, l); } catch { }
  location.reload();
}

// Textos fijos del HTML: data-i18n (texto), data-i18n-title, data-i18n-aria (aria-label)
export function translateDom(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach(n => { n.title = t(n.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach(n => { n.setAttribute('aria-label', t(n.dataset.i18nAria)); });
}
