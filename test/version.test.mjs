// La versión de la app y la del service worker deben ser la misma: node test/version.test.mjs
import { readFileSync } from 'node:fs';
const app = readFileSync(new URL('../js/version.js', import.meta.url), 'utf8').match(/VERSION = '([\d.]+)'/)[1];
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8').match(/VERSION = '([\d.]+)'/)[1];
if (app !== sw) { console.log(`✗ js/version.js dice ${app} y sw.js dice ${sw}`); process.exit(1); }
console.log(`✓ versión ${app} en la app y en el service worker`);
