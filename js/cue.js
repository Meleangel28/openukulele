// La app se maneja con el ukulele: dos acordes que ya sabes, en orden, hacen lo mismo que tocar el botón.
// Sirve para empezar una lección, empezar un paso, seguir y volver a la isla.
import { findChord, CHORDS } from './chords.js';
import { createListener } from './listen.js';
import { sameSound } from './audio.js';
import { fingerDiagram, nameChord, knownChords, newChords } from './course.js';
import { LESSONS } from './lessons.js';
import { recordDetection } from './store.js';
import { icon } from './icons.js';
import { t } from './i18n.js';

// Todos los acordes que enseña el curso, más los del libro: el micrófono compara contra estos
export const EAR = [...new Set([...CHORDS, ...Object.keys(LESSONS).flatMap(newChords).map(findChord)])];

// ¿Ya diste permiso al micrófono? Entonces todo empieza a escuchar solo. known: el navegador ya contestó.
// Hay navegadores que olvidan el permiso al cerrar: si ya lo encendiste una vez, se vuelve a pedir solo.
export const mic = { ok: false, known: false };
const USED = 'mi-ukulele-mic', used = on => { try { if (on) localStorage.setItem(USED, '1'); else localStorage.removeItem(USED); } catch { } };
const learn = state => { mic.known = true; if (state !== 'prompt') mic.ok = state === 'granted'; else { try { mic.ok = mic.ok || !!localStorage.getItem(USED); } catch { } } dispatchEvent(new Event('uke-mic')); };
(navigator.permissions?.query({ name: 'microphone' }) || Promise.reject()).then(p => { p.addEventListener('change', () => learn(p.state)); learn(p.state); }, () => learn('prompt'));

let last = ''; // con el que terminó la señal anterior: puede seguir sonando, así que la próxima no empieza por él
const same = (a, b) => sameSound(findChord(a), findChord(b));
// more: acordes que se están aprendiendo; now: los del ejercicio (la señal no empieza por ellos, para no
// pasar de paso sin querer si sigues practicando); repeat: el segundo sí es uno de los del ejercicio
// basic: si todavía no sabes dos, sirven Do y La menor, los más fáciles (un dedo): siempre se ve cómo se ponen
export function pairOf({ more = [], now = [], repeat = false, seed = 0, basic = false } = {}) {
  const all = [...new Set([...knownChords(), ...more])].filter(c => !c.includes('(')), old = last;
  if (basic && all.length < 2) all.push(...['C', 'Am'].filter(c => !all.includes(c)));
  const pick = (...no) => { const l = all.filter(c => !no.some(n => n && same(c, n))); return l.length ? l[seed % l.length] : null; };
  const a = pick(...now, old) || pick(...now) || pick(old) || pick(); if (!a) return null;
  const again = repeat && now.find(c => all.includes(c) && !same(c, a));
  return [a, again || pick(a, ...now) || pick(a) || a];
}

// El par de «Otra vez»: ningún acorde del par de «Seguir». Con solo tres acordes aprendidos se repite el
// que queda; con dos, el primero de «Seguir», que nunca completa ese otro par.
export function otherPair(two, { more = [], seed = 0 } = {}) {
  const l = [...new Set([...knownChords(), ...more])].filter(c => !c.includes('(') && !two.some(x => same(c, x)));
  if (!l.length) return [two[0], two[0]];
  const i = seed % l.length, a = l[i], b = l[(i + 1) % l.length];
  return last && same(a, last) ? [b, a] : [a, b];
}

// Pone la señal en «box» (un botón) y escucha. go() cuando suenan los dos. patience: si tardas más entre uno y otro, vuelve a empezar
export function listenPair(box, two, go, { extra = '', patience = 0, label = 'lesson.byChords', cue = 'lesson.orPlay', onHit = () => { }, wait = 700, invite = false } = {}) {
  box.type = 'button'; box.className = 'les-toca';
  box.innerHTML = `<small>${icon('mic')}<span></span></small>${two.map(c => `<span class="toca-c"><b>${c}</b>${fingerDiagram(c)}</span>`).join('')}${extra}`;
  let k = 0, live = true, timer = 0, late = 0, held = false; const cells = box.querySelectorAll('.toca-c');
  // apagado no puede oír acordes: solo ofrece encenderse, y los acordes salen cuando ya escucha
  const look = (txt = mic.ok ? cue : 'hands.turnOn') => { box.classList.toggle('apagado', !mic.ok); box.querySelector('small span').textContent = t(txt); box.setAttribute('aria-label', mic.ok ? t(label, { a: nameChord(two[0]), b: nameChord(two[1]) }) : t(txt)); };
  look();
  const back = () => { k = 0; cells.forEach(c => c.classList.remove('ok')); };
  const l = createListener({ again: true, candidates: EAR, expect: () => findChord(two[Math.min(k, 1)]), onChord: c => {
    // nada de esto cuenta si el botón no se ve o hay un aviso encima
    if (!live || held || k > 1 || document.hidden || !box.getClientRects().length || document.querySelector('.welcome:not(.mini)') || !sameSound(c, findChord(two[k]))) return;
    clearTimeout(late); recordDetection(two[k]); cells[k++].classList.add('ok'); onHit();
    if (k === 2) { last = two[1]; timer = setTimeout(() => { if (live) go(); }, 450); } else if (patience) late = setTimeout(back, patience);
  } });
  const open = async () => { if (!live || l.running) return; try { await l.start(); if (!live) return l.stop(); mic.ok = true; used(true); box.classList.add('oye'); look(); } catch { mic.ok = false; used(false); dispatchEvent(new Event('uke-mic')); if (live && !invite) box.remove(); else if (live) look('hands.denied'); } };
  const auto = () => { if (live) look(); if (mic.ok && live) { clearTimeout(timer); timer = setTimeout(open, wait); } }; // que se apague lo último que sonó
  box.onclick = open; auto(); addEventListener('uke-mic', auto);
  const off = () => { live = false; clearTimeout(timer); clearTimeout(late); removeEventListener('uke-mic', auto); };
  return {
    stop() { off(); l.stop(); },
    // lo que empieza ahora usa el mismo micrófono: se suelta un momento después, para no cerrarlo y abrirlo
    leave() { if (!live) return; off(); box.remove(); setTimeout(() => l.stop(), 1500); },
    hold(on) { held = on; l.pause(on); if (!on) back(); },
  };
}
