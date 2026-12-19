// Estilo visual (4 propuestas) y modo claro/oscuro.
// ?estilo=x&modo=oscuro en la dirección sirve para previsualizar sin guardar.
export const ESTILOS = {
  koa: { nombre: 'Koa', fonts: 'family=Baloo+2:wght@600;800&family=Nunito:wght@400;600;700;800' },
  lavanda: { nombre: 'Lavanda', fonts: 'family=Fredoka:wght@500;600&family=Quicksand:wght@500;600;700' },
  marea: { nombre: 'Marea', fonts: 'family=Lexend:wght@600;700&family=Plus+Jakarta+Sans:wght@400;600;700;800' },
  cuaderno: { nombre: 'Cuaderno', fonts: 'family=Caveat+Brush&family=Atkinson+Hyperlegible:wght@400;700' },
  original: { nombre: 'Original', fonts: '' },
};
// Diseños de la página de cada canción (dónde va el video, la letra, los acordes y el rasgueo)
export const DISENOS = {
  actual: { nombre: 'Actual', desc: 'Todo apilado, como hasta ahora (con el rasgueo compacto).' },
  estudio: { nombre: 'Estudio', desc: 'La letra justo debajo del video; acordes, rasgueo y notas en una columna fija a la derecha.' },
  lado: { nombre: 'Lado a lado', desc: 'Video fijo a la izquierda y letra a la derecha; acordes y rasgueo en una franja arriba.' },
  foco: { nombre: 'Tres columnas', desc: 'La letra al centro; video y rasgueo a la izquierda, acordes a la derecha.' },
  dock: { nombre: 'Barra fija', desc: 'Video y letra a todo lo ancho; acordes y rasgueo siempre visibles en una barra abajo.' },
};
const KE = 'mi-ukulele-estilo', KM = 'mi-ukulele-modo';
const q = new URLSearchParams(location.search);
const preview = q.has('estilo') || q.has('modo');

export function applyTheme() {
  const estilo = ESTILOS[q.get('estilo')] ? q.get('estilo') : (localStorage.getItem(KE) || 'koa');
  const modo = q.get('modo') || localStorage.getItem(KM) || 'claro';
  const root = document.documentElement;
  root.dataset.estilo = ESTILOS[estilo] ? estilo : 'koa';
  root.dataset.modo = modo;
  root.dataset.diseno = DISENOS[q.get('diseno')] ? q.get('diseno') : (DISENOS[localStorage.getItem('mi-ukulele-diseno')] ? localStorage.getItem('mi-ukulele-diseno') : 'estudio');
  let link = document.getElementById('fonts');
  if (!link) { link = document.createElement('link'); link.id = 'fonts'; link.rel = 'stylesheet'; document.head.appendChild(link); }
  const f = ESTILOS[root.dataset.estilo].fonts;
  if (f) link.href = `https://fonts.googleapis.com/css2?${f}&display=swap`; else link.removeAttribute('href');
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
}

export function toggleMode() {
  const root = document.documentElement;
  const next = root.dataset.modo === 'oscuro' ? 'claro' : 'oscuro';
  if (!preview) localStorage.setItem(KM, next);
  root.dataset.modo = next;
  applyMetaColor();
  return next;
}
export function setEstilo(e) { localStorage.setItem(KE, e); }
function applyMetaColor() {
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
}
