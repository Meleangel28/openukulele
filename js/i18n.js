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
