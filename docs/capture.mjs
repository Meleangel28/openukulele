// Takes the README pictures in both languages, with the sample data from demo.html.
//   1. serve this folder:  python serve.py 8792
//   2. node docs/capture.mjs [http://localhost:8792] [map,home] [en|es]      (Node 22 or newer)
// Writes docs/en/*.png (README.md), docs/es/*.png (README.es.md) and docs/social-preview.png
// (upload it by hand: GitHub → Settings → General → Social preview). Needs Google Chrome.
// demo.html replaces the app's data in that browser profile, so this uses a fresh, throwaway profile.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] || 'http://localhost:8792', only = process.argv[3], LANGS = process.argv[4] ? [process.argv[4]] : ['en', 'es'];
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
if (!CHROME) throw new Error('Google Chrome not found: set CHROME=/path/to/chrome');

// name, demo hash, width, height, extra query
const SHOTS = [
  ['phones', '#telefonos:inicio:cancion/cafe', 1100, 960, ''],
  ['lesson', '#leccion:1-3:1', 1280, 760, ''],
  ['map', '#mapa', 1280, 760, ''],
  ['song', '#/cancion/cafe', 1280, 800, ''],
  ['chords', '#/acordes', 1280, 860, ''],
  ['tuner', '#telefonos:afinador:acordes/Am', 1100, 960, ''],
  ['game', '#/juego/reloj', 1280, 860, ''],
  ['home', '#/inicio', 1280, 760, ''],
  ['phones-dark', '#telefonos:inicio:canciones', 1100, 960, '&modo=oscuro'],
].filter(s => !only || only.split(',').includes(s[0]));

if (!(await fetch(BASE + '/demo.html').catch(() => null))?.ok) throw new Error(`Nothing is being served at ${BASE}: run python serve.py 8792 first`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'uke-shot-'));
const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--mute-audio', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--use-fake-device-for-media-stream=device-count=1', '--use-fake-ui-for-media-stream', 'about:blank'], { stdio: 'ignore' });
try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; !existsSync(portFile) && i < 100; i++) await sleep(100);
  await sleep(300);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const wait = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); wait.get(m.id)?.(m); wait.delete(m.id); };
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, m => m.error ? no(new Error(m.error.message)) : ok(m.result)); ws.send(JSON.stringify({ id, method, params })); });
  const shoot = async (url, w, h, out, ms) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'about:blank' }); await sleep(150);
    await send('Page.navigate', { url }); await sleep(ms); // real time: the island and the panel are animated
    writeFileSync(out, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    console.log('✓', out.slice(import.meta.dirname.length + 1));
  };
  for (const lang of LANGS) {
    mkdirSync(join(import.meta.dirname, lang), { recursive: true });
    for (const [name, hash, w, h, extra] of SHOTS) await shoot(`${BASE}/demo.html?lang=${lang}${extra}${hash}`, w, h, join(import.meta.dirname, lang, name + '.png'), 5500);
  }
  // the repository's social preview, built from docs/social-preview.html and the English phones picture
  if (!only || only.includes('social')) await shoot(`${BASE}/docs/social-preview.html`, 1280, 640, join(import.meta.dirname, 'social-preview.png'), 2000);
  ws.close();
} finally {
  chrome.kill(); await sleep(800);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Windows may still hold it */ }
}
