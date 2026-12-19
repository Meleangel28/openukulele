// Takes the README screenshots in both languages, with the sample data from demo.html.
//   1. serve this folder:  python serve.py 8792
//   2. node docs/capture.mjs [http://localhost:8792]
// Writes docs/en/*.png (README.md), docs/es/*.png (README.es.md) and docs/social-preview.png
// (upload it by hand: GitHub → Settings → General → Social preview). Needs Google Chrome.
// demo.html replaces the app's data in that browser profile, so this uses a fresh, throwaway profile.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] || 'http://localhost:8792';
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
if (!CHROME) throw new Error('Google Chrome not found: set CHROME=/path/to/chrome');

// name, demo hash, width, height, extra query
const SHOTS = [
  ['phones', '#telefonos:cancion/cafe:inicio', 1100, 960, ''],
  ['song', '#/cancion/cafe', 1280, 900, ''],
  ['chords', '#/acordes', 1280, 860, ''],
  ['tuner', '#telefonos:afinador:acordes/Am', 1100, 960, ''],
  ['game', '#/juego/reloj', 1280, 860, ''],
  ['home', '#/inicio', 1280, 860, ''],
  ['phones-light', '#telefonos:canciones:juego/oido', 1100, 960, '&modo=claro'],
];

for (const lang of ['en', 'es']) {
  const dir = join(import.meta.dirname, lang);
  mkdirSync(dir, { recursive: true });
  for (const [name, hash, w, h, extra] of SHOTS) {
    const profile = mkdtempSync(join(tmpdir(), 'uke-shot-'));
    const out = join(dir, name + '.png');
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--mute-audio',
      `--user-data-dir=${profile}`, `--window-size=${w},${h}`,
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--virtual-time-budget=9000', `--screenshot=${out}`, `${BASE}/demo.html?lang=${lang}${extra}${hash}`], { stdio: 'ignore', timeout: 90000 });
    rmSync(profile, { recursive: true, force: true });
    console.log('✓', lang, name);
  }
}

// the repository's social preview, built from docs/social-preview.html and the English phones picture
{
  const profile = mkdtempSync(join(tmpdir(), 'uke-shot-'));
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--user-data-dir=${profile}`, '--window-size=1280,640',
    '--virtual-time-budget=5000', `--screenshot=${join(import.meta.dirname, 'social-preview.png')}`, `${BASE}/docs/social-preview.html`], { stdio: 'ignore', timeout: 90000 });
  rmSync(profile, { recursive: true, force: true });
  console.log('✓ social preview');
}
