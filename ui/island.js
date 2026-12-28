// The island in the middle of the top bar: what is playing, what is on its way, what the AI does, what a page has to say, and otherwise the time and the sky.
import { tr, LOCALE } from './words.js';
import { $, h, ib, icon, post, uid, S, cur, live, exam, intro, has, secret, atHome, pace, over, clamp, findPane, activate, fav, sleepAll, focusPage, toast, curPane, isWeb, hostOf, title, set, midX, omni, sitePanel, copyUrl } from './app.js';
import { PRIV } from './extra.js';
import { complete, hush, findModels, rich, askPage, addServer } from './lab.js';
import { running, busy, share, rowsIn, onDown, nameOf } from './down.js';
import { sky, kind, ahead, town } from './weather.js';
import { spot, musicFace, musicCard, endCard } from './player.js';

const ROOM = 400;
let box = null, hub, seek, view = null, drawn = '', open = '', note = null, noteT, hand = null, wait, w0 = 0, since = 0;
const log = []; // the last things pages said, newest first; never written down
const talk = { q: '', text: '', id: '', busy: false, none: false };
const deg = t => `${Math.round(t)}°`;

/** What the island is about when it is closed. The AI at work comes first: it must always be stoppable. */
const what = () => hand ? 'hand' : note ? 'note' : talk.busy ? 'think' : spot()[1] && !mutes('song') ? 'song' : busy().length && !mutes('file') ? 'file' : 'sky';
const mutes = k => set.isleOff?.includes(k);
/** What the page on screen is: its name, and whether what is sent to it can be read on the way. */
const here = () => { const { url } = curPane(), web = isWeb(url); return { web, name: web ? hostOf(url) || url : title(curPane()), safe: !web || url.startsWith('https:') || /^http:\/\/(localhost|127\.)/.test(url) }; };
const clock = () => new Date().toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
const nowSky = () => { const w = secret() ? null : sky.last(); return w ? [kind(w.current.weather_code, w.current.is_day), deg(w.current.temperature_2m)] : null; };
const face = (name, ...kids) => h('button', { class: 'isleface', 'aria-label': name, 'aria-expanded': false, onclick: () => show('held') }, kids);

const FACES = {
  // At rest: where you are, then the hour and the sky.
  sky: () => {
    const s = nowSky(), p = here(), site = set.isleRest !== 'air', air = set.isleRest !== 'site', day = clock();
    return [[site && p.name, p.web, p.safe, air && day, air && s?.[0][0], air && s?.[1]].join('|'), () => [
      site && p.web ? h('button', { class: `ib${p.safe ? '' : ' bad'}`, title: p.safe ? tr('Secure connection. Click to see details') : tr('Connection not encrypted. Click to see details'), onclick: e => sitePanel(e.currentTarget) }, icon(p.safe ? 'lock' : 'open')) : null,
      site && p.web ? h('button', { class: 'islesite', title: tr('Copy address (Ctrl+Shift+C)'), onclick: copyUrl }, h('b', { class: 'cutoff' }, p.name)) : null, site && p.web ? h('i', { class: 'isleline' }) : null,
      face(tr('Open the island'), site && !p.web ? h('b', { class: 'cutoff' }, p.name) : null, site && !p.web && air ? h('i', { class: 'isleline' }) : null, ...air ? [s ? icon(s[0][0]) : null, h('span', { class: 'num isleday' }, day), s ? h('span', { class: 'num' }, s[1]) : null] : p.web ? [icon('dn')] : [])]];
  },
  song: () => musicFace(face),
  file: () => {
    const l = busy(), k = share(l), n = Math.round(k * 100);
    return [`${l.length} ${n} ${l[0].path}`, () => [face(tr('Downloads'), icon('down'), h('b', { class: 'cutoff' }, l.length > 1 ? tr('Downloading {0} {0|file|files}', l.length) : nameOf(l[0].path)), k ? h('span', { class: 'num' }, `${n}%`) : null, h('i', { class: 'islebar', style: `--p:${k || .06}` }))]];
  },
  think: () => ['think', () => [face(tr('AI is answering'), h('i', { class: 'isledot' }), h('b', {}, tr('AI is answering')))]],
  hand: () => [hand.text + !!hand.view, () => [h('div', { class: 'isleface', role: 'status' }, h('i', { class: 'isledot' }), h('b', { class: 'cutoff' }, hand.text)), hand.view ? h('button', { class: 'islebtn', onclick: hand.view }, tr('View')) : null, h('button', { class: 'islebtn', onclick: hand.stop }, tr('Stop'))]],
  note: () => [note.id, () => [h(note.go ? 'button' : 'div', { class: 'isleface', role: note.go ? null : 'status', onclick: note.go ? () => { const { go } = note; quiet(); go(); } : null }, note.icon ?? null, h('span', { class: 'islesay' }, note.title ? h('b', {}, note.title) : null, note.text ? h('span', {}, note.text) : null)),
    note.act ? h('button', { class: 'islebtn', onclick: () => { const { run } = note; quiet(); run(); } }, note.act) : null]],
};

function make() {
  box = h('div', { id: 'isle' }); seek = h('button', { id: 'seek', onclick: () => omni() });
  hub = h('div', { id: 'hub' }, box, seek);
  $('#layer').before(hub);
  box.addEventListener('pointerenter', e => {
    clearTimeout(wait); clearTimeout(noteT);
    if (e.pointerType !== 'touch' && !open && ['song', 'file'].includes(what())) wait = setTimeout(() => show('peek'), 180);
  });
  box.addEventListener('pointerleave', () => { clearTimeout(wait); if (note) noteT = setTimeout(quiet, 2500); if (open === 'peek') wait = setTimeout(calm, 340); });
  box.addEventListener('pointerdown', () => { if (open === 'peek') { open = 'held'; since = performance.now(); post('win', { a: 'ui' }); } });
  document.addEventListener('pointerdown', e => { if (open && !box.contains(e.target) && !e.target.closest('#layer')) hide(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open && !$('#layer').firstChild) { e.stopPropagation(); hide(); focusPage(); } }, true);
  // A click on a page takes the focus away from the interface. Opening moves the focus too, which is no click.
  addEventListener('blur', () => { if (performance.now() - since > 500) setTimeout(() => { if (open === 'held' && !document.hasFocus()) hide(); }, 120); });
  onDown(drawIsle);
  setInterval(() => { if (!document.hidden) drawIsle(); }, 5000);
  sky().then(drawIsle); setInterval(() => sky().then(drawIsle), 6e5);
  new ResizeObserver(() => fit()).observe($('#bar'));
}
/** A slider still held keeps the card open. */
const calm = () => { if (open !== 'peek') return; if (box.querySelector(':active')) return void (wait = setTimeout(calm, 340)); hide(); };
const grow = new ResizeObserver(() => fit());

/** Between what stands at the left and at the right of the bar: its middle and its width. The middle of the page wins while there is room. */
function gap() {
  const L = ($('#bar .left')?.getBoundingClientRect().right ?? 0) + 10, R = ($('#bar .right')?.getBoundingClientRect().left ?? innerWidth) - 10, mid = midX(), half = Math.min(mid - L, R - mid);
  return half > 90 ? [mid, half * 2] : [(L + R) / 2, R - L];
}
function fit() {
  if (!hub || hub.hidden) return;
  if (!view || box.hidden) return void (hub.style.left = `${gap()[0]}px`);
  const big = !!open || view.dataset.k === 'note', [mid, all] = gap(), most = big ? Math.min(open ? ROOM : 440, innerWidth - 24) : Math.min(all - 42, 380);
  view.style.maxWidth = `${most}px`; view.style.width = open ? `${most}px` : '';
  const w = view.offsetWidth, z = view.offsetHeight;
  hub.style.left = `${big ? clamp(mid, w / 2 + 10, innerWidth - w / 2 - 10) : mid}px`;
  box.style.width = `${w}px`; box.style.height = `${z}px`;
  box.style.visibility = !big && all < 112 ? 'hidden' : '';
  if (big) box.dataset.over = '';
  else if ('over' in box.dataset) { clearTimeout(w0); w0 = setTimeout(() => { if (!open && view.dataset.k !== 'note') { delete box.dataset.over; over(); } }, pace(360)); }
  if (big) { clearTimeout(w0); requestAnimationFrame(over); }
}
/** One content gives way to the next while the island itself flows from the old size to the new one. */
function put(k, kids) {
  const old = view;
  view = h('div', { class: open ? 'isleopen' : 'isleview', 'data-k': k }, kids);
  box.dataset.open = open ? 'yes' : k === 'note' ? 'note' : '';
  box.append(view);
  const ms = pace(260);
  if (old) { grow.unobserve(old); old.inert = true; if (ms) old.animate({ opacity: 0 }, { duration: ms * .45, fill: 'forwards' }).finished.catch(() => {}).then(() => old.remove()); else old.remove(); }
  if (ms) view.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: ms, delay: old ? ms * .3 : 0, fill: 'backwards' });
  grow.observe(view); fit();
}
export function drawIsle() {
  if (!cur()) return;
  if (!box) make();
  const gone = exam.on || intro(), k = what(), off = gone || set.isleRest === 'none' && k === 'sky' && !open, p = here(), l = live.get(curPane().id);
  if (hub.hidden !== gone) { hub.hidden = gone; drawn = ''; }
  hub.dataset.look = set.isleLook === 'ink' ? 'ink' : 'pane';
  // The home page has a search, a clock and a sky of its own: the island goes up out of sight as the sheet rises there, and comes back down as it sinks.
  const away = atHome() && k === 'sky' && !open;
  if (away !== (hub.dataset.away === 'yes')) {
    hub.dataset.away = away ? 'yes' : 'no'; hub.inert = away;
    // It comes back already in its right size, so only one thing moves.
    if (!away) { box.style.transition = 'none'; setTimeout(() => { box.style.transition = ''; }, 60); }
  }
  if (away) return;
  drawSeek(p, off, l?.load);
  if (box.hidden !== off) { box.hidden = off; drawn = ''; over(); }
  if (off) { if (open) hide(); fit(); return; }
  if (open) return void parts?.();
  const [sig, build] = FACES[k]();
  if (`${k} ${sig}` === drawn) return;
  // The same kind of thing with new numbers changes in place, without an entrance.
  if (drawn.startsWith(`${k} `) && view && k !== 'note') view.replaceChildren(...build().filter(Boolean)); else put(k, build());
  drawn = `${k} ${sig}`;
}

/** The search is a button beside the island. With the island put away it says where you are. A page that anybody could read along shows it here too. */
function drawSeek(p, alone, busy) {
  const bad = p.web && !p.safe, sig = [bad, alone && p.name, !!busy].join('|');
  if (seek.sig === sig) return;
  seek.sig = sig; seek.dataset.busy = busy ? 'yes' : 'no'; seek.dataset.bad = bad ? 'yes' : 'no';
  seek.title = tr('Search or enter an address (Ctrl+L)');
  seek.replaceChildren(icon(bad ? 'open' : 'search'), ...alone ? [h('b', { class: 'cutoff' }, p.name)] : []);
}

// ---------------------------------------------------------------- open
let parts = null;
function show(how) {
  if (open) { if (how === 'held') open = how; return; }
  if (hand || $('#layer').firstChild) return;
  clearTimeout(wait); quiet(false);
  open = how; drawn = ''; since = performance.now();
  const song = h('div', { class: 'islepart' }), files = h('div', { class: 'islepart' }), sync = rowsIn(files), said = h('div', { class: 'islepart' }), air = h('div', { class: 'islepart' }), ai = h('div', { class: 'islepart' });
  let of = null, heard = -1, breath = '';
  parts = () => {
    const [t, p] = spot(), id = p?.id ?? '';
    if (id !== of) { of = id; endCard(); song.hidden = !p; song.replaceChildren(...p ? [musicCard(t, p, hide)] : []); }
    sync(running().reverse().slice(0, 3)); files.hidden = !files.children.length;
    if (heard !== log.length) { heard = log.length; said.hidden = !heard; said.replaceChildren(...log.slice(0, 3).map(n => h('button', { class: 'islenews', onclick: () => { hide(); n.go(); } }, fav(n.url), h('span', { class: 'islesay' }, h('b', { class: 'cutoff' }, n.title), h('span', { class: 'cutoff' }, n.text || n.host))))); }
    const w = secret() ? null : sky.last(), now = `${clock()}${w?.current.time}${live.size}`;
    if (now !== breath) { breath = now; air.replaceChildren(...skyPart(w)); }
  };
  const list = [song, files, said, air];
  if (has('lab') && !secret()) list.push(ai), aiPart(ai);
  parts();
  put('open', list);
  if (how === 'held') { post('win', { a: 'ui' }); box.querySelector('.isleask input')?.focus({ preventScroll: true }); }
  sky().then(() => open && parts?.());
}
function hide() {
  if (!open) return;
  clearTimeout(wait); open = ''; parts = null; endCard(); drawn = ''; drawIsle();
}
function skyPart(w) {
  const d = new Date(), awake = S.tabs.filter(t => t !== cur() && t.ws !== PRIV && t.panes.some(p => live.has(p.id))).length;
  const c = w && kind(w.current.weather_code, w.current.is_day);
  const p = here();
  return [h('div', { class: 'islesky' }, h('b', { class: 'num' }, clock()), h('span', {}, d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })),
    w ? h('button', { class: 'isleair', onclick: e => town(e) }, icon(c[0]), h('b', { class: 'num' }, deg(w.current.temperature_2m)), h('small', {}, c[1])) : secret() ? null : h('button', { class: 'islebtn', onclick: e => town(e) }, tr('Choose a town'))),
  w ? h('div', { class: 'islehours' }, ahead(w.hourly, w.current.time).map(x => h('span', { class: 'num' }, x.at, icon(kind(x.c, x.day)[0]), h('b', {}, deg(x.t))))) : null,
  p.web ? h('button', { class: 'islerow', onclick: () => { hide(); sitePanel($('#seek')); } }, icon(p.safe ? 'lock' : 'open'), h('span', { class: 'cutoff' }, tr('About {0}', p.name))) : null,
  awake ? h('button', { class: 'islerow', onclick: () => { hide(); sleepAll(); } }, icon('moon'), h('span', {}, tr('Free the memory of {0} background {0|tab|tabs}', awake))) : null].filter(Boolean);
}
/** A quick question. The answer stays until the next one; a longer talk belongs in the Lab. */
function aiPart(e) {
  const out = h('div', { class: 'isleout' }), input = h('input', { placeholder: tr('Ask AI anything'), 'aria-label': tr('Ask AI anything'), spellcheck: false }), go = h('button', { class: 'ib', type: 'submit' });
  const paint = talk.paint = () => {
    if (!e.isConnected && open === '') return;
    out.hidden = !talk.q; go.replaceChildren(icon(talk.busy ? 'stop' : 'send')); go.setAttribute('aria-label', talk.busy ? tr('Stop') : tr('Send'));
    out.replaceChildren(h('small', {}, talk.q), ...talk.none ? [h('p', {}, tr('No AI model is connected yet.')), h('button', { class: 'islebtn', onclick: v => addServer(v.currentTarget) }, tr('Add server'))] : talk.text ? rich(talk.text) : [h('p', { class: 'soft' }, tr('Thinking'))]);
    if (talk.busy) out.scrollTop = out.scrollHeight;
  };
  e.append(out, h('form', { class: 'isleask', onsubmit: v => { v.preventDefault(); if (talk.busy) return hush(talk.id); const q = input.value.trim(); if (q) { input.value = ''; question(q); } } }, icon('chat'), input, go),
    ...isWeb(curPane().url) ? [h('button', { class: 'islerow', onclick: () => { hide(); askPage(); } }, icon('book'), h('span', {}, tr('Ask AI about this page')))] : []);
  paint();
}
async function question(q) {
  const before = talk.q && talk.text && !talk.none ? [{ role: 'user', content: talk.q }, { role: 'assistant', content: talk.text }] : [];
  Object.assign(talk, { q, text: '', id: uid(), busy: true, none: false }); talk.paint();
  try {
    if (!(await findModels())?.length) { talk.none = true; return; }
    let f = 0;
    talk.text = await complete([{ role: 'system', content: 'Answer briefly and in the language of the question.' }, ...before, { role: 'user', content: q }], t => { talk.text = t; f ||= requestAnimationFrame(() => { f = 0; talk.paint(); }); }, talk.id) || talk.text;
  } catch (x) { talk.text = String(x); } finally {
    talk.busy = false; talk.paint(); drawIsle();
    if (!open) isleNote({ title: tr('AI has answered'), text: talk.text.slice(0, 140), go: () => show('held') });
  }
}

// ---------------------------------------------------------------- what others say through it
function quiet(redraw = true) { clearTimeout(noteT); if (!note) return; note = null; if (redraw) drawIsle(); }
/** Shows a short message; false when the island is taken, and whoever called shows it some other way. */
export function isleNote(n) {
  if (!cur() || !box || mutes('note') || exam.on || intro() || hand || open || note?.act || $('#layer .veil,#greet')) return false;
  clearTimeout(noteT);
  note = { ...n, id: uid() }; noteT = setTimeout(quiet, n.act ? 8000 : n.go ? 6000 : 3600);
  drawIsle();
  return true;
}
/** The AI holds a page: it is said for as long as it lasts, with the way to stop it. */
export function isleHand(x) { hand = x; if (x) { hide(); } drawIsle(); }
/** A website's notification while Shifter is in front. */
export function pageNote(m) {
  const [t, p] = findPane(m.id);
  if (!p) return;
  const go = () => { const [t, p] = findPane(m.id); if (!t) return toast(tr('That tab is closed')); t.focus = t.panes.indexOf(p); activate(t); };
  const n = { title: m.title || m.host, text: m.text || m.host, host: m.host, url: p.url, go };
  if (t.ws !== PRIV) { log.unshift(n); log.length = Math.min(log.length, 8); }
  if (!isleNote({ ...n, icon: fav(p.url) })) toast(`${n.title}: ${n.text}`, tr('View'), go);
}
