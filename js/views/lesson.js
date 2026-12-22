// Las lecciones del curso. Los datos están en js/lessons.js; aquí hay una pantalla por tipo de paso.
// Se avanza cuando el micrófono oye lo que se pide, y siempre hay cómo seguir sin micrófono.
import { findChord, STRINGS, CHORDS } from '../chords.js';
import { createListener } from '../listen.js';
import { startMic, stopMic, micName, micLevel, readPitch, freqToNote, playTone, midiToFreq, playChord, playFanfare, hush, sameSound, toneClock, noteWatcher, hitWatcher } from '../audio.js';
import { fingerDiagram, fingerText, tabHTML, sayChord, nameChord, finishLesson, newChords, knownChords, isDone } from '../course.js';
import { LESSONS, TEXTS, barsOf, notesOf } from '../lessons.js';
import { parseStrum, strumHTML } from '../strum.js';
import { state, recordDetection, songChords, markTuned } from '../store.js';
import { show, ghost, enter, petals } from '../shell.js';
import { icon } from '../icons.js';
import { esc, toast } from '../ui.js';
import { PACKS } from '../packs.js';
import { songsOf, chosen, choose } from '../isle-songs.js';
import { openVerified } from '../verified.js';
import { t, tn } from '../i18n.js';

// Todos los acordes que enseña el curso, más los del libro: el micrófono compara contra estos
const EAR = [...new Set([...CHORDS, ...Object.keys(LESSONS).flatMap(newChords).map(findChord)])];
let micOk = false; // ya diste el permiso: los pasos que siguen empiezan a escuchar solos

// La lección pasa dentro de la isla: la cámara se queda con tu personaje, que camina un tramo hacia
// la parada siguiente con cada paso y salta cuando el micrófono te reconoce.
// si saliste a entrenar el oído, al volver sigues en el mismo paso
export const PAUSED = 'mi-ukulele-leccion';
export function renderLesson(root, id) {
  if (!LESSONS[id]) { location.hash = '#/inicio'; return; }
  const [stage, lesson] = id.split('-').map(Number);
  return show(root, { close: true, lesson: true, parts: p => pieces(p), draw: (panel, world) => { world.close({ stage, lesson }); return lessonIn(panel, world, id, k => world.walk({ stage, lesson }, k)); } });
}
const pieces = p => p.querySelectorAll('.les-guide > *, .les-show > *, .les-foot > *');

function lessonIn(el, world, id, walk) {
  const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
  const base = LESSONS[id].steps, isle = base.at(-1)[0] === 'song' ? id[0] : '';
  let steps = base, words = TEXTS[id], N = steps.length, tune = null;
  // la última lección sigue con los pasos de la canción que se elija
  function setTune() {
    if (!isle) return;
    tune = chosen(isle); steps = [...base, ...tune.steps]; N = steps.length; const title = esc(tune.title), own = TEXTS[id].own;
    words = { ...TEXTS[id], s: [...TEXTS[id].s, ...(tune.own ? own : [t('lesson.song.change', { title }), [title, t('lesson.song.play')]])] };
  }
  setTune();
  let clean = () => { }, was = -1;

  // El micrófono al lado del mensaje: aparece cuando está encendido y se mueve con tu sonido. Tu personaje
  // también: toca cuando tú tocas.
  function meter(mic) {
    if (!mic) return;
    let floor = .002, bar = 0, until = 0;
    const bars = [...mic.querySelectorAll('s')], loop = () => {
      if (!mic.isConnected) return world.hears(null);
      requestAnimationFrame(loop);
      const v = micLevel(); mic.hidden = v == null; if (v == null) return world.hears(null);
      floor = Math.min(v || floor, floor * 1.003 + 1e-7); const now = performance.now(), loud = v > Math.max(.004, floor * 3); if (loud) until = now + 260;
      bar = Math.max(Math.min(1, Math.max(0, (Math.log10(v + 1e-6) + 2.7) / 1.8)), bar * .9);
      bars.forEach((b, i) => b.style.scale = `1 ${Math.max(.16, Math.min(1, bar * [.75, 1.15, 1, .6][i])).toFixed(2)}`);
      mic.classList.toggle('suena', now < until); world.hears(now < until);
    }; loop();
  }

  function step(p) {
    clean(); clean = () => { };
    const [kind, what, o = {}] = steps[p] || ['end'], own = words.s[p], tip = Array.isArray(own) ? own[1] : own;
    const next = () => step(p + 1), dir = p < was ? -1 : 1, moved = was >= 0; was = p;
    if (moved) { walk(p / N); if (kind !== 'end') document.querySelector('.petals')?.remove(); }
    const frame = (title, paras, body, foot) => {
      if (moved) { ghost($('.les-body'), dir); ghost($('.les-foot'), dir); }
      el.innerHTML = `<div class="lesson" data-paso="${kind}"><header class="les-bar"><a class="les-ic" href="#/inicio" aria-label="${t('lesson.exit')}">${icon('cerrar')}</a>
        <div class="les-steps" role="img" aria-label="${t('lesson.step', { n: Math.min(p + 1, N), total: N })}">${steps.map((_, i) => `<i class="${i <= p ? 'on' : ''} ${i === p && dir > 0 ? 'fill' : ''}"></i>`).join('')}</div>
        ${p && p < N ? `<button class="les-ic" id="back" aria-label="${t('lesson.back')}">${icon('volver')}</button>` : ''}</header>
        <div class="les-body"><div class="les-guide"><h2 tabindex="-1">${title}</h2>${paras.filter(Boolean).map(x => `<p>${x}</p>`).join('')}</div><div class="les-show">${body}</div></div>
        <footer class="les-foot">${foot}</footer></div>`;
      if ($('#back')) $('#back').onclick = () => step(p - 1);
      if ($('#next')) $('#next').onclick = next;
      meter($('.les-mic'));
      if (moved) enter(pieces(el), dir, 190);
      scrollTo(0, 0); $('h2').focus({ preventScroll: true });
    };
    const say = x => { const h = $('.les-heard'); if (h && h.textContent !== x) h.textContent = x; };
    const SAY = '<p class="les-heard" role="status"></p>', HEARD = `<div class="les-oido"><span class="les-mic" role="img" aria-label="${t('lesson.micOn')}" title="${t('lesson.micOn')}" hidden>${icon('mic')}<s></s><s></s><s></s><s></s></span>${SAY}</div>`;
    const count = n => `<div class="les-count" aria-hidden="true">${'<i></i>'.repeat(n)}</div>`;
    const go = (label, ic = 'mic') => `<button class="go-btn" id="mic">${icon(ic)}${label}</button>`;
    const skip = `<button class="les-skip" id="next">${t('lesson.gotIt')}</button>`;
    const MIC = go(t('lesson.listen')) + skip;
    const DEMO = `<button class="les-skip" id="demo">${icon('parlante')}${t('lesson.demo')}</button>`;
    // el sonido de muestra: el mismo botón dice «Parar» mientras suena
    const demoing = on => { const b = $('#demo'); if (!b) return; b.classList.toggle('on', on); b.innerHTML = icon(on ? 'pausa' : 'parlante') + t(on ? 'lesson.demoStop' : 'lesson.demo'); };
    const noMic = () => say(t('lesson.noMic'));
    // «Seguir» también tocando: dos acordes que ya sabes, en ese orden. El primero no es el del ejercicio,
    // para no pasar de paso sin querer si sigues practicando.
    const pair = () => {
      const now = [what].flat().filter(x => typeof x === 'string' && findChord(x)), all = [...new Set([...knownChords(), ...steps.slice(0, p + 1).filter(s => s[0] === 'chord').map(s => s[1])])].filter(c => !c.includes('('));
      const pick = (list, no) => { const l = list.filter(c => !no || !sameSound(findChord(c), findChord(no))); return l.length ? l[(p * 3 + Number(id[2]) * 5 + Number(id[0])) % l.length] : null; };
      const a = pick(all.filter(c => !now.includes(c))) || pick(all), b = a && ((kind === 'chord' && pick(now.filter(c => all.includes(c)), a)) || pick(all, a));
      return b ? [a, b] : null;
    };
    const byChords = go => {
      const two = pair(), btn = $('.les-foot .go-btn'); if (!two) return;
      const row = document.createElement('div'), box = document.createElement('button'); row.className = 'les-sig'; btn.replaceWith(row); row.append(btn, box); btn.focus({ preventScroll: true });
      box.type = 'button'; box.className = 'les-toca'; box.setAttribute('aria-label', t('lesson.byChords', { a: nameChord(two[0]), b: nameChord(two[1]) }));
      box.innerHTML = `<small>${icon('mic')}<span>${t('lesson.orPlay')}</span></small>${two.map(c => `<span class="toca-c"><b>${c}</b>${fingerDiagram(c)}</span>`).join('')}${$('.les-mic') ? '' : '<span class="les-mic oculto" hidden><s></s><s></s><s></s><s></s></span>'}`;
      if (box.querySelector('.les-mic')) meter(box.querySelector('.les-mic'));
      let k = 0, live = true, timer = 0;
      const l = createListener({ again: true, candidates: EAR, expect: () => findChord(two[Math.min(k, 1)]), onChord: c => {
        if (k > 1 || !sameSound(c, findChord(two[k]))) return;
        recordDetection(two[k]); box.querySelectorAll('.toca-c')[k++].classList.add('ok'); world.cheer(); if (k === 2) timer = setTimeout(go, 450);
      } });
      const open = async () => { try { await l.start(); if (!live) return; micOk = true; box.classList.add('oye'); } catch { micOk = false; if (live) box.remove(); } };
      const old = clean; clean = () => { live = false; clearTimeout(timer); l.stop(); old(); };
      box.onclick = () => { if (!l.running) open(); };
      if (micOk) timer = setTimeout(open, 700); // que se apague lo último que sonó
    };
    // paso logrado: «Seguir» y, si tiene sentido, «Otra vez»
    const ready = (txt, again) => {
      say(txt); $('.les-foot').innerHTML = `<button class="go-btn ready" id="next">${t('lesson.next')}</button>${again ? `<button class="les-skip" id="again">${t('lesson.redo')}</button>` : ''}`;
      $('#next').onclick = next; $('#next').focus({ preventScroll: true }); if (again) $('#again').onclick = () => step(p);
      byChords(next); world.cheer();
    };
    // escucha acordes; si ya diste permiso en un paso anterior, empieza sola
    const hear = (onChord, onOpen, expect) => {
      let told = false, live = true, sound = 0, deaf = 0, seen = [], seenOf = null;
      // qué cuerda está fallando en este rasgueo (si es una sola): '' si no se sabe
      const why = (c, soft) => {
        if (seen.length < 5 || seenOf !== c) return '';
        const mid = a => a.sort((x, y) => x - y)[a.length >> 1], bad = [];
        STRINGS.forEach((s, i) => {
          const hits = seen.map(f => f[i]).filter(x => x.cents != null), wrong = seen.filter(f => f[i].bad).length > seen.length / 2, cents = hits.length > seen.length / 2 ? mid(hits.map(x => x.cents)) : null;
          if (soft ? !wrong && Math.abs(cents) > 30 : wrong) bad.push({ s: s.name, open: !c.frets[i], cents });
        });
        if (bad.length !== 1) return '';
        const { s, open, cents } = bad[0];
        if (cents == null) return t(open ? 'lesson.mute' : 'lesson.press', { s });
        return open ? t(cents > 0 ? 'lesson.sharp' : 'lesson.flat', { s }) : soft ? '' : t('lesson.fret', { s });
      };
      const l = createListener({ again: true, candidates: EAR, expect, onChord: c => { told = true; sound = -1; onChord(c, l, why); }, onFrame: f => {
        const now = performance.now();
        if (f.muted) { deaf = 0; return; }
        if (f.level > .0004) deaf = 0; else if (!deaf) deaf = now; else if (now - deaf > 2500) { told = false; return say(t('lesson.deaf', { mic: micName() || t('lesson.deafMic') })); }
        if (f.quiet) { sound = 0; seen = []; if (!told) say(t('lesson.listening')); return; }
        if (f.strings) { if (seenOf !== f.ask) seen = []; seenOf = f.ask; seen.push(f.strings); if (seen.length > 60) seen.shift(); }
        if (sound >= 0) { sound = sound || now; if (now - sound > 1100 && f.level > .006) { sound = -1; told = true; say((f.ask && why(f.ask)) || t('lesson.almost')); } }
      } });
      clean = () => { live = false; l.stop(); };
      const open = async () => { try { await l.start(); if (!live) return; micOk = true; $('#mic')?.remove(); onOpen?.(); } catch { micOk = false; if (live) noMic(); } };
      $('#mic').onclick = open; if (micOk && !onOpen) open();
      return l;
    };

    if (kind === 'tune') {
      frame(t('lesson.tune.title'), [t('lesson.tune.p1'), t('lesson.tune.p2')],
        `<div class="les-strings">${STRINGS.map((s, i) => `<button data-s="${i}" style="--g:${[3, 6, 4.5, 2.5][i]}px" aria-label="${t('lesson.tune.play', { s: s.name })}"><b>${s.name}</b><hr>${icon('parlante')}${icon('check')}</button>`).join('')}</div>${HEARD}`,
        `${go(t('lesson.tune.mic'))}<button class="les-skip" id="next">${t('lesson.tune.skip')}</button>`);
      const cs = $$('.les-strings button'), ok = new Set();
      let raf = 0, open = false, gone = false, hold = 0, last = -1, mute = 0;
      cs.forEach((b, i) => b.onclick = () => { b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); mute = performance.now() + 1900; playTone(midiToFreq(STRINGS[i].midi), 1.8); });
      const stop = () => { cancelAnimationFrame(raf); if (open) { open = false; stopMic(); } };
      clean = () => { gone = true; stop(); };
      $('#mic').onclick = async () => {
        try { await startMic(); } catch { return noMic(); }
        if (gone) return stopMic(); // te fuiste mientras el navegador pedía el permiso
        micOk = open = true; $('#mic').remove(); say(t('lesson.tune.one'));
        const loop = () => {
          raf = requestAnimationFrame(loop); if (performance.now() < mute) return;
          const r = readPitch(); if (!r?.freq) return;
          const m = freqToNote(r.freq), x = m.midi + m.cents / 100;
          const i = STRINGS.reduce((a, s, j) => Math.abs(s.midi - x) < Math.abs(STRINGS[a].midi - x) ? j : a, 0), off = (x - STRINGS[i].midi) * 100;
          cs.forEach((c, j) => c.classList.toggle('on', j === i));
          if (i !== last || Math.abs(off) >= 8) hold = 0; else hold = hold || performance.now();
          last = i;
          const s = STRINGS[i].name;
          say(Math.abs(off) < 8 ? t('lesson.tune.ok', { s }) : off < 0 ? t('lesson.tune.up', { s }) : t('lesson.tune.down', { s }));
          if (hold && performance.now() - hold > 250) { if (!ok.has(i)) world.cheer(); ok.add(i); cs[i].classList.add('ok'); }
          if (ok.size === 4) { stop(); markTuned(); ready(t('lesson.tune.all')); }
        }; loop();
      };
    }

    if (kind === 'chord') {
      const c = findChord(what), GOAL = 3, name = sayChord(what), sym = what.replace(' (alto)', ''); let v = 0, slip = 0;
      frame(name === sym ? name : `${name} <span class="les-sym">${sym}</span>`, [fingerText(what), tip], `${fingerDiagram(what)}${DEMO}${count(GOAL)}${HEARD}`, MIC);
      say(t('lesson.times', { n: GOAL }));
      const l = hear((x, _, why) => {
        if (v >= GOAL) return;
        clearTimeout(slip); if (!sameSound(x, c)) { slip = setTimeout(() => say(why(c) || (CHORDS.includes(x) ? t('lesson.other', { c: nameChord(x.name) }) : t('lesson.almost'))), 400); return; } // al entrar las cuerdas puede parecer otro
        recordDetection(what); world.cheer(); $$('.les-count i')[v++].classList.add('on');
        if (v < GOAL) say(why(c, true) || t('lesson.again')); else { l.stop(); ready(t('lesson.did', { c: nameChord(what), n: GOAL })); }
      }, null, () => c);
      let ring = 0; const quiet = () => { clearTimeout(ring); ring = 0; demoing(false); }, stop = clean;
      clean = () => { if (ring) { clearTimeout(ring); hush(); } stop(); };
      $('#demo').onclick = () => { if (ring) { hush(); quiet(); return l.mute(350); } l.mute(2400); toneClock(); playChord(c); demoing(true); ring = setTimeout(quiet, 2300); };
    }

    const duo = S => `<div class="les-duo n${S.length}">${S.map((n, i) => `<div class="${i ? '' : 'on'}"><b>${n.replace(' (alto)', '')}</b>${fingerDiagram(n)}</div>`).join('')}</div>`;
    if (kind === 'change') {
      const S = what, GOAL = o || 8; let v = 0;
      frame(S.length === 2 ? t('lesson.change.two', { a: nameChord(S[0]), b: nameChord(S[1]) }) : t('lesson.change.many'), [t('lesson.change.p1'), tip], `${duo(S)}${count(GOAL)}${HEARD}`, MIC);
      say(t('lesson.change.goal', { n: GOAL }));
      const l = hear(c => {
        const now = S[v % S.length]; if (v >= GOAL || !sameSound(c, findChord(now))) return;
        recordDetection(now); world.cheer(); $$('.les-count i')[v++].classList.add('on');
        $$('.les-duo > div').forEach((d, i) => d.classList.toggle('on', i === v % S.length));
        if (v < GOAL) say(t('lesson.change.now', { c: nameChord(S[v % S.length]) })); else { l.stop(); ready(t('lesson.change.done', { n: GOAL })); }
      }, null, () => findChord(S[v % S.length]));
    }

    if (kind === 'race') {
      const S = what, GOAL = o, SECS = 40; let v = 0, on = false, raf = 0;
      frame(t('lesson.race.title', { a: nameChord(S[0]), b: nameChord(S[1]) }), [t('lesson.race.p1', { n: GOAL }), tip],
        `${duo(S)}<div class="les-race"><b>0</b><i><s></s></i><span>${SECS} s</span></div>${HEARD}`, go(t('lesson.race.go')) + skip);
      const l = hear(c => {
        if (!on || !sameSound(c, findChord(S[v % 2]))) return;
        recordDetection(S[v % 2]); v++; world.cheer(); $('.les-race b').textContent = v;
        $$('.les-duo > div').forEach((d, i) => d.classList.toggle('on', i === v % 2)); say(t('lesson.change.now', { c: nameChord(S[v % 2]) }));
      }, () => {
        const t0 = performance.now(); on = true; say(t('lesson.change.now', { c: nameChord(S[0]) }));
        const tick = () => {
          const left = SECS - (performance.now() - t0) / 1000; $('.les-race s').style.scale = `${Math.max(0, left / SECS)} 1`; $('.les-race span').textContent = `${Math.max(0, Math.ceil(left))} s`;
          if (left > 0) { raf = requestAnimationFrame(tick); return; }
          on = false; l.stop(); const best = state.course?.race?.[S.join()] || 0;
          if (v > best) { state.course = state.course || {}; (state.course.race = state.course.race || {})[S.join()] = v; }
          ready(v >= GOAL ? tn('lesson.race.won', v) : tn('lesson.race.more', v, { goal: GOAL }), true);
        }; tick();
      }, () => findChord(S[v % 2]));
      const stop = clean; clean = () => { cancelAnimationFrame(raf); stop(); };
    }

    if (kind === 'ear') {
      const S = what, GOAL = 5; let v = 0, bad = 0, now = '', busy = false, timer = 0;
      frame(t('lesson.ear.title'), [t('lesson.ear.p1'), tip], `<button class="les-hear" id="demo" aria-label="${t('lesson.ear.play')}">${icon('parlante')}</button><div class="les-picks">${S.map(c => `<button data-c="${c}">${c}</button>`).join('')}</div>${count(GOAL)}${SAY}<a class="ear-more" id="more" hidden>${icon('parlante')}<span>${t('lesson.ear.practice')}</span></a>`,
        `<button class="les-skip" id="next">${t('lesson.skip')}</button>`);
      // equivocarse no cuesta nada, pero al tercer error se ofrece el juego de oído con estos mismos acordes
      const pack = PACKS.reduce((a, p) => p.chords.filter(c => S.includes(c)).length > a.chords.filter(c => S.includes(c)).length ? p : a);
      $('#more').href = `#/juego/oido/${pack.id}`; $('#more').onclick = () => sessionStorage.setItem(PAUSED, JSON.stringify({ id, p }));
      const sound = () => { const b = $('#demo'); b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); toneClock(); playChord(findChord(now)); };
      const ask = () => { const old = now; do now = S[Math.floor(Math.random() * S.length)]; while (S.length > 2 && now === old); busy = false; $$('.les-picks button').forEach(b => b.className = ''); };
      ask(); say(t('lesson.ear.tap')); clean = () => clearTimeout(timer);
      $('#demo').onclick = () => { if (v < GOAL) sound(); };
      $$('.les-picks button').forEach(b => b.onclick = () => {
        if (busy || v >= GOAL) return;
        if (b.dataset.c !== now) { if (++bad === 3 && $('#more').hidden) { $('#more').hidden = false; enter([$('#more')], 1, 0); } b.className = 'no'; toneClock(); playChord(findChord(b.dataset.c)); timer = setTimeout(sound, 1500); return say(t('lesson.ear.no', { a: nameChord(b.dataset.c) })); }
        busy = true; b.className = 'yes'; $$('.les-count i')[v++].classList.add('on'); world.cheer();
        if (v === GOAL) return ready(t(bad < 3 ? 'lesson.ear.done' : 'lesson.ear.doneMore'));
        say(t('lesson.ear.yes', { a: nameChord(now) })); timer = setTimeout(() => { ask(); sound(); }, 1100);
      });
    }

    // ---- ritmo: todo se programa con el reloj del audio para que no se atrase ----
    // bars = compases, each(b, s, at) toca la corchea s del compás b. Cuatro golpes (o un compás) de entrada.
    const run = ({ bars, n, bpm, six, swing, each, light, end }) => {
      const ctx = toneClock(), e = 60 / bpm / 2, beats = n === 8 ? 4 : six ? 2 : 3, per = n / beats, t0 = ctx.currentTime + .25, lights = new Set();
      const at = k => t0 + (k + (swing && k % 2 ? .3 : 0)) * e; let k = 0, over = false;
      const soon = (f, when) => { const x = setTimeout(() => { lights.delete(x); if (!over) f(); }, Math.max(0, (when - ctx.currentTime) * 1000)); lights.add(x); };
      const plan = () => {
        while (k <= n * (bars + 1) && at(k) < ctx.currentTime + .2) {
          const s = k % n, b = Math.floor(k / n) - 1, w = at(k);
          if (b === bars) { soon(end, w); clearInterval(iv); k++; break; }
          if (b < 0) { if (s % per === 0) { playTone(s ? 900 : 1200, .08, .2, w); soon(() => light(-1, s, s / per + 1), w); } } else { each(b, s, w); soon(() => light(b, s), w); }
          k++;
        }
      };
      const iv = setInterval(plan, 25); plan();
      return { stop() { over = true; clearInterval(iv); lights.forEach(clearTimeout); }, when: (b, s) => at((b + 1) * n + s), now: () => ctx.currentTime };
    };
    const strumAt = (c, k, at, vol = 1) => {
      if (k === '-') return;
      const f = c.frets.map((x, i) => midiToFreq(STRINGS[i].midi + x));
      if (k === 'X') return f.forEach(x => playTone(x / 2, .05, .13, at));
      (k === 'D' ? f : f.slice(1).reverse()).forEach((x, j) => playTone(x, .9, (k === 'D' ? .17 : .11) * vol, at + j * .012));
    };
    const arrow = s => $$('.strum .st').forEach((x, i) => x.classList.toggle('now', i === s));

    if (kind === 'strum') {
      const pat = parseStrum(what), n = pat.length, hits = pat.flatMap((k, i) => k === '-' ? [] : [i]), bars = n === 8 ? 2 : 3, opts = { n, bpm: o.bpm, six: o.six, swing: o.swing };
      let band = null, raf = 0, open = false, live = true, demo = false, mine = false, tried = false, turns = 0;
      frame(own[0], [tip], `${strumHTML(what, true, o.six)}${DEMO}${HEARD}`, go(t('lesson.strum.go')) + skip);
      const stop = () => { band?.stop(); band = null; cancelAnimationFrame(raf); if (open) { open = false; stopMic(); } arrow(-1); if (demo) hush(); demo = false; demoing(false); turns++; label(); };
      // el botón nunca se bloquea: mientras es tu turno sirve para parar
      const label = on => { const b = $('#mic'); if (b) b.innerHTML = on ? icon('pausa') + t('lesson.play.stop') : icon('mic') + t(tried ? 'lesson.redo' : 'lesson.strum.go'); };
      clean = () => { live = false; stop(); };
      $('#demo').onclick = () => {
        if (demo) { stop(); return say(''); }
        stop(); mine = false; demo = true; demoing(true);
        band = run({ ...opts, bars: 8, each: (b, s, at) => strumAt(findChord('C'), pat[s], at), light: (b, s, c) => { say(b < 0 ? String(c) : ''); arrow(b < 0 ? -1 : s); }, end: stop });
      };
      const turn = async () => {
        if (mine) { mine = false; stop(); return say(''); }
        stop(); mine = true; say(''); label(true); const my = turns; let mic = true; try { await startMic(); } catch { mic = false; }
        if (!live || my !== turns) { if (mic) stopMic(); return; } // te fuiste o paraste mientras el navegador pedía el permiso
        if (mic) micOk = open = true; const got = [], watch = hitWatcher();
        const loop = () => { raf = requestAnimationFrame(loop); const h = watch(); if (h) got.push(band ? band.now() - (performance.now() - h) / 1000 - .012 : 0); }; if (mic) loop();
        band = run({
          ...opts, bars, each: () => { }, light: (b, s, c) => { say(b < 0 ? String(c) : t('lesson.strum.you')); arrow(b < 0 ? -1 : s); }, end: () => {
            const due = Array.from({ length: bars }, (_, b) => hits.map(h => band.when(b, h))).flat(), half = 60 / o.bpm / 4, r = mic ? timing(due, got, half) : null; tried = true; mine = false; stop();
            if (!r) return mic ? say(t('lesson.strum.none')) : noMic();
            const txt = t('lesson.strum.score', { n: r.on, total: due.length });
            if (r.on >= due.length * .6) return ready(txt, true);
            say(`${txt} ${t('lesson.strum.retry')}`);
          },
        });
      };
      $('#mic').onclick = turn;
    }

    if (kind === 'tab') {
      const notes = notesOf(what), pitch = n => n.at.map(([s, f]) => STRINGS[s].midi + f), hold = o.chord; let i = 0, raf = 0, open = false, live = true, timers = [], mute = 0;
      frame(own[0], [tip], `${tabHTML(notes, notes.length > 16 || (notes.length > 8 && innerWidth > innerHeight * 1.15) ? 10 : 8)}${hold ? `<div class="les-hold">${fingerDiagram(hold)}</div>` : ''}${DEMO}${HEARD}`, go(t('lesson.tab.go')) + skip);
      const G = $$('.tabs [data-n]'), mark = k => G.forEach((g, j) => g.setAttribute('class', j < k ? 'did' : j === k ? 'now' : ''));
      const quiet = () => { timers.forEach(clearTimeout); timers = []; demoing(false); };
      mark(0); say(t('lesson.tab.hint'));
      clean = () => { live = false; quiet(); cancelAnimationFrame(raf); if (open) { open = false; stopMic(); } };
      $('#demo').onclick = () => {
        if (timers.length) { quiet(); hush(); mute = performance.now() + 350; return mark(i); }
        const ctx = toneClock(), u = o.u || .4; let at = .1; demoing(true);
        notes.forEach((n, j) => { const w = at; pitch(n).forEach(m => timers.push(setTimeout(() => playTone(midiToFreq(m), Math.max(.5, n.len * u * 1.1), .26, ctx.currentTime + .02), w * 1000))); timers.push(setTimeout(() => mark(j), w * 1000)); at += n.len * u; });
        mute = performance.now() + at * 1000 + 700; timers.push(setTimeout(() => { quiet(); mark(i); }, at * 1000 + 300));
      };
      const listen = async () => {
        try { await startMic(); } catch { micOk = false; return live && noMic(); }
        if (!live) return stopMic();
        micOk = open = true; $('#mic')?.remove(); say(t('lesson.tab.wait')); const heard = noteWatcher();
        const loop = () => {
          raf = requestAnimationFrame(loop); if (performance.now() < mute || !heard(pitch(notes[i]))) return;
          mark(++i); if (i % 4 === 0) world.cheer(); if (i === 1) say('');
          if (i === notes.length) { cancelAnimationFrame(raf); open = false; stopMic(); ready(t('lesson.tab.done'), true); }
        }; loop();
      };
      $('#mic').onclick = listen; if (micOk) listen();
    }

    if (kind === 'song') {
      const list = songsOf(isle);
      frame(t('lesson.song.title'), [tip], `<div class="les-songs" role="radiogroup" aria-label="${t('lesson.song.title')}">${list.map((q, i) => `<button role="radio" data-song="${q.id}" aria-checked="${q.id === tune.id}"><span><b>${esc(q.title)}</b>${q.artist ? `<small>${esc(q.artist)}</small>` : ''}</span>${i ? '' : `<em>${t('lesson.song.rec')}</em>`}<i>${[...new Set(barsOf(q.steps.at(-1)[1]).flat())].join(' ')}</i></button>`).join('')}</div>`,
        `<button class="go-btn" id="next">${t('lesson.song.go')}</button>`);
      $$('[data-song]').forEach(b => b.onclick = () => { choose(isle, b.dataset.song); setTune(); $$('[data-song]').forEach(o => o.setAttribute('aria-checked', o === b)); $('.les-steps').innerHTML = steps.map((_, i) => `<i class="${i <= p ? 'on' : ''}"></i>`).join(''); });
    }

    if (kind === 'play') {
      const bars = barsOf(what), pat = parseStrum(o.strum || ''), arp = o.arp && [...o.arp].map(Number), n = arp ? arp.length : pat.length, beats = n === 8 ? 4 : o.six ? 2 : 3, flat = bars.flat();
      let slow = false, band = null;
      const chordAt = (b, s) => bars[b][Math.floor(s * bars[b].length / n)], short = c => c.replace(' (alto)', '');
      frame(own ? own[0] : '', [tip], `<div class="les-bars ${bars.length > 8 ? 'many' : ''}">${bars.map(b => `<div class="${b.length > 1 ? 'two' : ''} ${b.some(c => c.length > 4) ? 'long' : ''}"><em>${b.map(c => `<b>${short(c)}</b>`).join('')}</em><span>${'<i></i>'.repeat(beats)}</span></div>`).join('')}</div>
        <div class="les-now"><div class="now-c"></div><div class="now-p">${arp ? tabHTML(arp.map(s => ({ at: [[s, 0]] })), n).replace(/<text x="\d+" y="\d+">0<\/text>/g, '') : strumHTML(o.strum, false, o.six)}</div><div class="now-c next"></div></div>${SAY}`,
      `<button class="go-btn" id="go">${icon('play')}${t('lesson.play.go')}</button><div class="les-two"><button class="les-skip" id="slow" aria-pressed="false">${t('lesson.play.slow')}</button><button class="les-skip" id="next">${t('lesson.next')}</button></div>`);
      const cel = $$('.les-bars > div'); let shown = '';
      const now = (b, s) => {
        const c = chordAt(b, s), from = bars.slice(0, b).flat().length + Math.floor(s * bars[b].length / n), nx = flat.slice(from + 1).find(x => x !== c) || '', key = c + '>' + nx; if (key === shown) return; shown = key;
        $('.now-c').innerHTML = `<b>${short(c)}</b>${fingerDiagram(c)}`; $('.now-c.next').innerHTML = nx ? `<small>${t('lesson.play.then')}</small><b>${short(nx)}</b>` : '';
        if (arp) $$('.now-p text:not(.tab-s)').forEach(x => x.remove());
      };
      const idle = () => { band?.stop(); band = null; $('#go').innerHTML = icon('play') + t('lesson.play.go'); cel.forEach(c => { c.classList.remove('on'); c.querySelectorAll('i').forEach(i => i.classList.remove('on')); }); arrow(-1); $$('.now-p [data-n]').forEach(g => g.setAttribute('class', '')); say(t('lesson.play.free')); now(0, 0); };
      now(0, 0); say(t('lesson.play.free')); clean = () => band?.stop();
      $('#slow').onclick = e => { slow = !slow; e.currentTarget.setAttribute('aria-pressed', slow); if (band) idle(); };
      $('#go').onclick = () => {
        if (band) return idle();
        $('#go').innerHTML = icon('pausa') + t('lesson.play.stop');
        band = run({
          bars: bars.length, n, bpm: o.bpm * (slow ? .7 : 1), six: o.six, swing: o.swing,
          each: (b, s, at) => { const c = findChord(chordAt(b, s)); if (arp) playTone(midiToFreq(STRINGS[arp[s]].midi + c.frets[arp[s]]), 1.4, s ? .2 : .27, at); else strumAt(c, pat[s], at, s ? .85 : 1); },
          light: (b, s, c) => {
            say(b < 0 ? String(c) : ''); if (b < 0) return;
            if (!s) { cel.forEach((x, i) => x.classList.toggle('on', i === b)); if (cel[b].offsetTop + cel[b].offsetHeight > innerHeight) cel[b].scrollIntoView({ block: 'nearest' }); }
            if (s % (n / beats) === 0) cel[b].querySelectorAll('i')[s / (n / beats)]?.classList.add('on');
            now(b, s); if (arp) $$('.now-p [data-n]').forEach((g, i) => g.setAttribute('class', i === s ? 'now' : '')); else arrow(s);
          },
          end: () => { band = null; arrow(-1); cel.forEach(x => x.classList.remove('on')); ready(tn('lesson.play.done', bars.length), true); },
        });
      };
    }

    if (kind === 'end') {
      const before = knownChords(), first = !isDone(id); finishLesson(id); playFanfare(); petals(); world.cheer(true);
      const mine = newChords(id), known = knownChords(), fits = (s, set) => { const c = songChords(s); return c.length && c.every(x => set.has(x.name || x)); };
      const song = first && mine.length ? state.songs.find(s => fits(s, known) && !fits(s, before)) : null, last = id[2] === '6';
      const strum = steps.findLast(s => s[0] === 'strum'), tab = steps.findLast(s => s[0] === 'tab');
      frame(last ? t('lesson.end.isle') : t('lesson.end.title'), [tune ? t('lesson.song.learned', { title: `<b>${esc(tune.title)}</b>` }) : '', words.e, song ? t('lesson.end.song', { id: song.id, title: esc(song.title) }) : ''],
        mine.length ? `<div class="les-duo all n${mine.length}">${mine.map(n => `<div class="on"><b>${n.replace(' (alto)', '')}</b>${fingerDiagram(n)}</div>`).join('')}</div>`
          : strum ? strumHTML(strum[1], true, strum[2].six) : tab ? tabHTML(notesOf(tab[1]).slice(0, 8)) : '',
        `<a class="go-btn" href="#/inicio">${t('lesson.end.map')}</a>${tune?.verified ? `<button class="les-skip" id="lyrics">${t('lesson.song.open')}</button>` : ''}<button class="les-skip" id="more">${t(tune ? 'lesson.song.other' : 'lesson.end.more')}</button>`);
      if ($('#lyrics')) $('#lyrics').onclick = async () => { try { location.hash = '#/cancion/' + await openVerified(tune.verified); } catch { toast(t('ready.offline')); } };
      $('#more').onclick = () => step(tune ? base.length - 1 : N - 1); byChords(() => { location.hash = '#/inicio'; });
    }
  }
  let from = 0; try { const x = JSON.parse(sessionStorage.getItem(PAUSED)); if (x?.id === id && x.p < N) from = x.p; sessionStorage.removeItem(PAUSED); } catch { }
  step(from);
  return () => clean();
}

// ¿Cuántos golpes cayeron a tiempo? Primero se quita el atraso parejo (el parlante, el micrófono y tu
// reacción), porque lo que se mide es que el ritmo sea regular; después cada golpe tiene su margen.
export function timing(due, got, half) {
  const near = due.map(d => got.reduce((a, g) => Math.abs(g - d) < Math.abs(a) ? g - d : a, 9)).filter(x => Math.abs(x) < Math.max(.22, half)).sort((a, b) => a - b);
  if (near.length < 3) return null;
  const lag = Math.max(-.12, Math.min(.2, near[near.length >> 1])), win = Math.min(.095, half * .6), used = new Set(); let on = 0;
  for (const d of due) { const j = got.findIndex((g, i) => !used.has(i) && Math.abs(g - lag - d) < win); if (j >= 0) { used.add(j); on++; } }
  return { on, lag };
}
