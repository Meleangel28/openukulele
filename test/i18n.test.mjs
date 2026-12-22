// Prueba de los diccionarios: node test/i18n.test.mjs
//  1) es.js y en.js tienen exactamente las mismas claves, y ningún texto vacío;
//  2) cada {variable} de un texto aparece también en el otro idioma;
//  3) toda clave escrita en el código como t('…') o tn('…') existe en los diccionarios.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const es = (await import('../js/lang/es.js')).default;
const en = (await import('../js/lang/en.js')).default;
const errors = [];

const ke = Object.keys(es), kn = Object.keys(en);
for (const k of ke) if (!(k in en)) errors.push(`falta en en.js: ${k}`);
for (const k of kn) if (!(k in es)) errors.push(`falta en es.js: ${k}`);
const vars = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
for (const k of ke) {
  if (!(k in en)) continue;
  if (!String(es[k]).trim() || !String(en[k]).trim()) errors.push(`texto vacío: ${k}`);
  if (vars(es[k]) !== vars(en[k])) errors.push(`variables distintas en ${k}: es {${vars(es[k])}} / en {${vars(en[k])}}`);
}

// las lecciones: las mismas en los dos idiomas, con un texto por paso
globalThis.localStorage ??= { getItem: () => null, setItem() { } };
const les = (await import('../js/lang/lessons.es.js')).default, len = (await import('../js/lang/lessons.en.js')).default, { LESSONS } = await import('../js/lessons.js');
for (const id of Object.keys(LESSONS)) for (const [f, d] of [['es', les], ['en', len]]) {
  const x = d[id], N = LESSONS[id].steps.length;
  if (!x?.n || !x.k || !x.r || !x.d || !x.e || x.s?.length !== N) { errors.push(`lección ${id} en ${f}: textos ${x?.s?.length} de ${N} pasos`); continue; }
  x.s.forEach((s, i) => { const k = LESSONS[id].steps[i][0], pair = ['strum', 'tab', 'play'].includes(k); if (Array.isArray(s) !== pair || (k !== 'tune' && !String(s).trim())) errors.push(`lección ${id} en ${f}, paso ${i + 1} (${k}): forma del texto`); });
}

const files = [];
const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== 'lang') walk(p); } else if (/\.(js|html)$/.test(f)) files.push(p); } };
walk(join(root, 'js'));
for (const f of readdirSync(root)) if (f.endsWith('.html')) files.push(join(root, f));
let used = 0;
for (const f of files) {
  const src = readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, ''); // sin comentarios (traen ejemplos)
  for (const m of src.matchAll(/\b(t|tn|tr|trn)\(\s*'([\w.-]+)'/g)) {
    used++;
    const keys = m[1] === 'tn' || m[1] === 'trn' ? [m[2] + '.one', m[2] + '.other'] : [m[2]];
    for (const k of keys) if (!(k in es)) errors.push(`${f.slice(root.length + 1)} usa una clave que no existe: ${k}`);
  }
  for (const m of src.matchAll(/data-i18n(?:-title|-aria)?="([\w.-]+)"/g)) { used++; if (!(m[1] in es)) errors.push(`${f.slice(root.length + 1)} usa una clave que no existe: ${m[1]}`); }
}

if (errors.length) { console.error(errors.join('\n')); console.error(`\n✗ ${errors.length} problemas`); process.exit(1); }
console.log(`✓ es y en tienen las mismas ${ke.length} claves; ${used} usos en el código, todos existen.`);
