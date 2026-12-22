// Dirección del «puente» en internet (bridge/worker.js publicado en Cloudflare Workers).
// Sirve cuando la app no corre con serve.py, por ejemplo publicada en GitHub Pages:
// con él puede buscar videos y cifrados. Vacío = sin puente (se pegan a mano).
export const BRIDGE = 'https://ukulele-coach-puente.miukulele.workers.dev';
// Página para colaborar (Ko-fi u otra), al final de Ajustes. Vacío = no se muestra.
export const SUPPORT = '';
