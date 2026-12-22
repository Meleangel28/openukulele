// «Mi progreso guardado» (#/datos): guardar, cargar, cuenta y respaldo en un archivo.
import { exportJSON, importJSON, saveNow, state } from '../store.js';
import * as S from '../sync.js';
import { esc, toast } from '../ui.js';
import { icon } from '../icons.js';
import { t, tn, date } from '../i18n.js';

const G = '<svg viewBox="0 0 48 48" class="g-logo" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.150-3.090-.380-4.550H24v9.020h12.940c-.580 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590c-.480-1.450-.760-2.990-.760-4.590s.270-3.140.760-4.590l-7.980-6.190C.920 16.460 0 20.120 0 24s.920 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>';
const when = ms => {
  if (!ms) return t('sync.when.old');
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 1 ? t('sync.justNow') : m < 60 ? t('sync.minAgo', { n: m }) : date(ms, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
};
const what = i => [i.lessons && tn('sync.lessons', i.lessons), i.songs && tn('sync.songs', i.songs), i.days && tn('sync.days', i.days)].filter(Boolean).join(', ') || tn('sync.lessons', 0);

// Ventana con dos o más opciones. Se cierra con Escape o tocando afuera; devuelve lo escogido.
function ask(title, text, body, close = t('sync.cancel')) {
  return new Promise(done => {
    const back = document.activeElement, box = document.createElement('div');
    box.className = 'welcome data-ask'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    box.innerHTML = `<div class="welcome-card"><h3>${title}</h3>${text ? `<p>${text}</p>` : ''}${body}<button class="linkish" data-pick="">${close}</button></div>`;
    const end = v => { removeEventListener('keydown', key, true); box.remove(); back?.focus?.(); done(v); };
    const key = e => {
      if (e.key === 'Escape') { e.stopPropagation(); return end(''); }
      if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll('button')], i = f.indexOf(document.activeElement); // el foco no sale de la ventana
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    addEventListener('keydown', key, true);
    box.onclick = e => { const b = e.target.closest('[data-pick]'); if (b) end(b.dataset.pick); else if (e.target === box) end(''); };
    document.body.appendChild(box); box.querySelector('button').focus();
  });
}
const option = (id, title, i, note = '') => `<button class="copy" data-pick="${id}"><b>${title}</b><span>${what(i)}</span>${note ? `<small>${note}</small>` : ''}</button>`;

// Dos copias distintas: ¿con cuál sigues? La otra no se pierde.
export const chooseCopy = ({ mine, theirs }) => ask(t('sync.choose.title'), t('sync.choose.text'),
  `<div class="copies">${option('mine', t('sync.choose.mine'), mine)}${option('theirs', t('sync.choose.theirs'), theirs, t('sync.savedAt', { when: when(theirs.updated) }))}</div>`, t('sync.choose.later'));

export function download() {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([exportJSON()], { type: 'application/json' }));
  a.href = url; a.download = `mi-ukulele-respaldo-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---- Recordatorio: quien ya avanzó y no tiene copia lo sabe antes de perderlo ----
const REMIND = 'mi-ukulele-recordar-copia', DAY = 86400000;
export async function remind() {
  if (!S.available() || S.status().code || document.querySelector('.welcome')) return;
  const lessons = Object.keys(state.course || {}).length;
  if (!lessons && state.days.length < 2) return;
  let r = {}; try { r = JSON.parse(localStorage.getItem(REMIND)) || {}; } catch { }
  if ((r.n || 0) >= 4 || Date.now() - (r.at || 0) < [0, 2, 5, 14][r.n || 0] * DAY) return;
  localStorage.setItem(REMIND, JSON.stringify({ n: (r.n || 0) + 1, at: Date.now() }));
  const go = await ask(t('sync.remind.title'), t('sync.remind.text', { what: what(S.info(state)) }), `<button class="btn primary big" data-pick="go">${t('sync.remind.btn')}</button>`, t('sync.remind.later'));
  if (go) location.hash = '#/datos';
}

export function renderData(el) {
  let can = { names: false, google: false }, joining = false, naming = false, error = '', working = '';
  const draw = () => {
    if (!el.querySelector('.datos')) el.innerHTML = '<div class="datos"></div>';
    const st = S.status(), on = !!st.code, box = el.querySelector('.datos'), typed = box.querySelector('input[type="text"]')?.value;
    const state1 = working || error || (!on ? t('sync.none') : st.pending ? t('sync.pending') : t('sync.same', { when: when(st.last) }));
    const google = can.google && !st.google ? `<button class="btn g-btn" data-google>${G}<span>${t('sync.google.btn')}</span></button>` : '';
    box.innerHTML = `<h2>${t('sync.page')}</h2>
      ${S.available() ? `<section class="data-now" data-ok="${on && !st.pending && !error}">
        <p class="data-state" role="status">${on && !st.pending && !error && !working ? icon('check') : ''}<span>${state1}</span></p>
        <p class="data-here">${t('sync.here', { what: what(S.here()) })}</p>
        <div class="data-btns"><button class="btn primary big" data-save ${working ? 'disabled' : ''}>${icon('subir')} ${t('sync.save')}</button><button class="btn big" data-load ${working ? 'disabled' : ''}>${icon('bajar')} ${t('sync.load')}</button></div>
        <p class="small muted">${on ? t('sync.auto') : t('sync.why')}</p>
        ${!on ? `${google}${joining ? '' : `<button class="linkish" data-have>${t('sync.have')}</button>`}` : ''}
        ${joining && !on ? `<form class="data-form" data-join><label for="syncIn">${t('sync.typeCode')}</label><div><input type="text" id="syncIn" placeholder="UKE-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn primary">${t('sync.join')}</button></div></form>` : ''}
      </section>
      ${on ? `<section><h3>${t('sync.account')}</h3>
        <dl class="data-acc">
          ${can.names ? `<div><dt>${t('sync.name.label')}</dt><dd>${naming ? `<form class="data-form" data-nameform><div><input type="text" id="nameIn" maxlength="20" value="${esc(st.name)}" autocomplete="username" autocapitalize="off" spellcheck="false" aria-label="${t('sync.name.label')}"><button class="btn primary">${t('sync.name.save')}</button></div><small>${t('sync.name.rule')}</small></form>` : `${st.name ? `<b>${esc(st.name)}</b>` : ''}<button class="linkish" data-name>${st.name ? t('sync.change') : t('sync.name.pick')}</button>`}</dd></div>` : ''}
          <div><dt>${t('sync.code')}</dt><dd><code>${st.code}</code><button class="linkish" data-copy>${t('sync.copy')}</button></dd></div>
          ${st.google || can.google ? `<div><dt>Google</dt><dd>${st.google ? `<b>${esc(st.email) || t('sync.google.on')}</b><button class="linkish" data-unlink>${t('sync.google.off')}</button>` : google}</dd></div>` : ''}
        </dl>
        <p class="small muted">${st.google ? t('sync.google.safe') : t('sync.keepCode')}</p></section>` : ''}` : ''}
      <section><h3>${t('songs.backup.title')}</h3><p class="small muted">${t('songs.backup.text')}</p>
        <div class="data-btns"><button class="btn" data-exp>${icon('bajar')} ${t('songs.backup.download')}</button><label class="btn">${icon('subir')} ${t('songs.backup.restore')}<input type="file" id="imp" accept=".json" class="visually-hidden"></label></div></section>
      ${on ? `<section class="data-end"><button class="linkish small" data-forget>${t('sync.forget')}</button>${can.names ? `<button class="linkish small" data-delete>${t('sync.delete')}</button>` : ''}</section>` : ''}
      <a class="small data-priv" href="privacy.html">${t('sync.privacy')}</a>`;
    const $ = s => box.querySelector(s), on2 = (s, f) => $(s)?.addEventListener('click', f);
    if (typed && $('input[type="text"]')) $('input[type="text"]').value = typed;
    const run = async (msg, f) => { error = ''; working = msg; draw(); try { await f(); } catch (e) { error = e.message; } finally { working = ''; if (box.isConnected) draw(); } };
    on2('[data-save]', () => { saveNow(); const first = !S.status().code; run(t('sync.saving'), async () => { if (await S.saveCopy()) toast(first ? t('sync.created') : t('sync.saved'), first ? 7000 : 3200); }); });
    on2('[data-load]', load);
    on2('[data-have]', () => { joining = true; draw(); $('#syncIn'); el.querySelector('#syncIn').focus(); });
    $('[data-join]')?.addEventListener('submit', e => { e.preventDefault(); const v = $('#syncIn').value; run(t('sync.looking'), async () => {
      const p = await S.peek(v);
      const ok = await ask(t('sync.loadThis'), t('sync.replaces'), `<div class="copies">${option('ok', t('sync.savedAt', { when: when(p.updated) }), p)}</div>`);
      if (ok) S.join(p);
    }); });
    on2('[data-name]', () => { naming = true; draw(); el.querySelector('#nameIn').focus(); });
    $('[data-nameform]')?.addEventListener('submit', e => { e.preventDefault(); const v = $('#nameIn').value.trim(); run(t('sync.saving'), async () => { await S.setName(v); naming = false; toast(t('sync.name.done', { name: v })); }); });
    on2('[data-copy]', async () => { try { await navigator.clipboard.writeText(st.code); toast(t('sync.copied')); } catch { toast(st.code); } });
    box.querySelectorAll('[data-google]').forEach(b => b.onclick = () => { saveNow(); run(t('sync.google.going'), S.goGoogle); });
    on2('[data-unlink]', async () => { if (await ask(t('sync.google.off'), t('sync.google.offText'), `<button class="btn primary" data-pick="1">${t('sync.google.off')}</button>`)) run(t('sync.saving'), S.unlinkGoogle); });
    on2('[data-forget]', async () => { if (await ask(t('sync.forget'), t('sync.forgetConfirm'), `<button class="btn primary" data-pick="1">${t('sync.forget')}</button>`)) { S.forget(); joining = naming = false; draw(); } });
    on2('[data-delete]', async () => { if (await ask(t('sync.delete'), t('sync.deleteText'), `<button class="btn primary" data-pick="1">${t('sync.deleteYes')}</button>`)) run(t('sync.saving'), async () => { await S.deleteOnline(); toast(t('sync.deleted')); }); });
    on2('[data-exp]', () => { saveNow(); download(); });
    $('#imp').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const text = await f.text(), d = JSON.parse(text);
        if (!Array.isArray(d.songs)) throw new Error(t('store.importError'));
        if (!await ask(t('sync.loadThis'), t('sync.replaces'), `<div class="copies">${option('ok', esc(f.name), S.info(d))}</div>`)) { e.target.value = ''; return; }
        S.keepHere(); importJSON(text); toast(t('songs.backup.restored')); draw();
      } catch (err) { toast(t('songs.backup.readError', { msg: err.message })); }
    };
  };
  async function load() {
    saveNow();
    let r; error = ''; working = t('sync.looking'); draw();
    try { r = await S.copies(); } finally { working = ''; if (el.isConnected) draw(); }
    if (r.error) { error = r.error; draw(); }
    if (!r.list.length) { if (r.error) return; if (S.status().code) return toast(t('sync.noCopies')); joining = true; draw(); toast(t('sync.noneYet'), 5000); return el.querySelector('#syncIn')?.focus(); }
    const pick = await ask(t('sync.loadTitle'), t('sync.replaces'), `<div class="copies">${r.list.map((c, i) => option(i, when(c.updated), c, c.now ? t('sync.copy.now') : c.local ? t('sync.copy.local') : '')).join('')}</div>`);
    if (pick === '') return;
    working = t('sync.loading'); draw();
    try { await S.loadCopy(r.list[pick]); } catch (e) { working = ''; error = e.message; draw(); }
  }
  draw();
  if (S.available()) {
    S.abilities().then(async c => { can = c; if (el.querySelector('.datos')) draw(); if (c.names) S.loadAccount(); });
    (async () => {
      try { const r = await S.finishGoogle(chooseCopy); if (r === 'linked') toast(t('sync.google.done'), 5000); if (r === 'cancel') toast(t('sync.google.cancel')); }
      catch (e) { error = e.message; }
      if (el.querySelector('.datos')) draw();
    })();
  }
  return S.onStatus(s => { if (s.error) error = s.error; if (!el.querySelector('.datos') || working) return; if (!s.error) error = ''; if (!el.querySelector('.datos input:focus')) draw(); });
}
