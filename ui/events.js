// What the host reports, and the keys.
import { tr } from './words.js';
import { icon } from './icons.js';
import { post, hostOf, h, uid, $, listen } from './base.js';
import { info, timers, set, store, held, cur, curPane, has, live, save, intro, S, findPane, paneOf, title, secret, win } from './state.js';
import { newTab, closePane, act, openPage, flipPage, step, reopen, labBeside, splitNew, devBeside, toggleFull, focusPage, activate, goSpace, openTab, takeTabs, kill, gone } from './tabs.js';
import { drawStrip } from './strip.js';
import { drawHull, over, layout, forgetTab, tongue, drag } from './hull.js';
import { iconRev, tones, skin } from './skin.js';
import { mute, drawSide } from './side.js';
import { drawBar, copyUrl, toggleMark, toggleRail } from './bar.js';
import { closeLayer, toast, float } from './float.js';
import { omni } from './omni.js';
import { redraw, render, drawPages } from './pages.js';
import { downTold } from './down.js';
import { meld } from './tree.js';
import { newWindow } from './many.js';
import { find, findNext, overview, refreshOverview, snapSoon, found } from './quick.js';
import { read } from './read.js';
import { toggleDock, dock } from './dock.js';
import { goPrivate, pageMenu, leavePrivate } from './extra.js';
import { capture, choose, lesson } from './crop.js';
import { examPanel } from './study.js';
import { keySheet, recording, moved, devKey } from './keys.js';
import { openPeek, stroke, peek, endPeek } from './peek.js';
import { storeOf, install } from './ext.js';
import { labEvent } from './lab.js';
import { devEvent } from './dev.js';
import { flowPage, flowDue } from './flow.js';
import { renewed } from './renew.js';
import { tubeSheet, tubeSet } from './tube.js';
import { pageNote } from './island.js';

function sync(k, v) {
  if (k === 'trusted') { info.trusted = v ?? []; return drawBar(); }
  if (v == null) return;
  const late = !!timers[k];
  if (k === 'settings') { if (late) return; const look = JSON.stringify(set); for (const x of Object.keys(set)) if (!(x in v)) delete set[x]; Object.assign(set, v); post('strokes', { on: !!set.strokes }); if (JSON.stringify(set) !== look) redraw(); return; }
  if (Array.isArray(store[k])) meld(store[k], v, { late, hold: id => held.has(id) }); else if (!late) store[k] = v;
  if (k === 'marks') { drawBar(); layout(); }
}
const KEYS = {
  'ctrl+t': newTab, 'ctrl+n': () => newWindow(), 'ctrl+f': find, f3: findNext, f9: () => read(), 'ctrl+shift+o': overview, 'ctrl+shift+c': copyUrl, 'ctrl+w': () => closePane(cur(), curPane()), 'ctrl+l': () => omni(), 'alt+d': () => omni(), 'ctrl+e': () => omni('', true), f2: () => omni('', true), 'ctrl+r': () => act('reload'), f5: () => act('reload'), 'ctrl+shift+r': () => act('hard'),
  'ctrl+d': () => toggleMark(), 'ctrl+h': () => flipPage('history'), 'ctrl+j': () => flipPage('downloads'), 'ctrl+b': toggleRail, 'ctrl+tab': () => step(1), 'ctrl+shift+tab': () => step(-1), 'ctrl+shift+t': reopen, 'ctrl+shift+a': labBeside, 'ctrl+shift+b': toggleDock, 'ctrl+shift+n': () => goPrivate(), 'ctrl+shift+s': () => capture(), 'ctrl+shift+e': () => has('study') ? examPanel() : flipPage('exts'), 'ctrl+/': keySheet, 'ctrl+shift+m': () => live.has(curPane().id) && mute(curPane()),
  'ctrl+\\': splitNew, 'ctrl+shift+i': () => devBeside(), 'ctrl+shift+\\': () => { const t = cur(); if (t.panes.length === 2) { t.rows = !t.rows; render(); } }, 'ctrl+,': () => flipPage('settings'), 'alt+left': () => act('back'), 'alt+right': () => act('fwd'), f11: toggleFull, f6: () => { const t = cur(); t.focus = (t.focus + 1) % t.panes.length; render(); focusPage(); },
};
const EV = {
  // The page exists now; the layout sent earlier missed it, and so did an address given meanwhile.
  opened(m, t, p, l) { l.made = true; if (l.next) post('nav', { id: p.id, url: l.next }); l.next = null; },
  load(m, t, p, l) { l.load = true; l.blocked = 0; },
  url(m, t, p, l) { if (m.url && m.url !== 'about:blank') p.url = m.url; l.back = m.back; l.fwd = m.fwd; save(); },
  nav(m, t, p, l) { l.back = m.back; l.fwd = m.fwd; },
  title(m, t, p) { p.title = m.title; save(); },
  // The engine is silent when the new page has the same title as the last one.
  done(m, t, p, l) { if (m.title && !p.title) { p.title = m.title; save(); } snapSoon(p); l.load = false; l.blocked = m.n; info.blocked = m.all; },
  blocked(m, t, p, l) { l.blocked = m.n; info.blocked = m.all; },
  zoom(m, t, p, l) { l.zoom = m.z; },
  audio(m, t, p, l) { l.audio = m.on; refreshOverview(); },
  icon(m) { iconRev.set(m.host, Date.now()); tones.delete(m.host); },
  edge(m, t, p, l) { const now = performance.now(); l.flow = now - (l.edgeAt ?? 0) < 400; l.edgeAt = now; l.edge = m.v; if (m.f) l.foot = m.f; },
  // Nobody looked at it for a while: it sleeps, and much later it gives all its memory back.
  rest(m, t, p, l) { if (m.gone) { gone(p); render(); } else l.asleep = true; refreshOverview(); },
};
const paneWaits = new Map();
/** Resolves when a page opened outside any tab has finished loading. */
export const paneDone = (id, ms) => new Promise((ok, no) => {
  const t = setTimeout(() => { paneWaits.delete(id); no(tr('The page took too long to load')); }, ms);
  paneWaits.set(id, good => { clearTimeout(t); paneWaits.delete(id); good ? ok() : no(tr("Couldn't open the page")); });
});
let paint = 0, opener = null;
/** Runs a shortcut. One whose panel is still open only closes it, so holding or tapping it never opens it over and over. */
function press(k) {
  const up = $('#layer').children[1], same = up && opener?.k === k && (!opener.e || opener.e === up);
  if (k !== 'ctrl+tab' && k !== 'ctrl+shift+tab') closeLayer();
  opener = null;
  if (same) return focusPage();
  if (!moved(k)) KEYS[k] ? KEYS[k]() : devKey(k);
  opener = { k, e: $('#layer').children[1] };
}
/** What the host says that is not about one open page. */
const HOST = {
  // Answered with a drawn frame: the host starts the interface again when none comes.
  ping: m => requestAnimationFrame(() => post('pong', { n: m.n })),
  peek: m => openPeek(m.url), stroke: m => stroke(m.d, m.end),
  key: m => { if (recording(m.k)) return; if (m.k === 'esc' && drag.on) return void dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); if (m.k === 'esc') return void (peek ? endPeek() : 0); if (intro()) return void document.dispatchEvent(new CustomEvent('playkey', { detail: m.k })); if (/^(ctrl|alt)\+\d$/.test(m.k)) { const n = +m.k.at(-1), l = m.k[0] === 'c' ? S.tabs.filter(t => t.ws === S.cur) : S.ws, x = l[n === 9 ? l.length - 1 : n - 1]; if (x) m.k[0] === 'c' ? activate(x) : goSpace(x); } else press(m.k); },
  ctx: m => pageMenu(m), pick: m => choose(m).catch(() => toast(tr("Couldn't open the file picker"))),
  nohttps: m => toast(tr('{0} has no encrypted connection', hostOf(m.url)), tr('Open anyway'), () => post('plain', { id: m.id, url: m.url.replace(/^https:/, 'http:') })),
  focus: m => { const [t, p] = findPane(m.id); if (t && t === cur() && paneOf(t) !== p) { t.focus = t.panes.indexOf(p); drawSide(); drawBar(); drawPages(); drawHull(); over(); } },
  danger: m => {
    const p = findPane(m.id)[1], stay = () => { closeLayer(); const [t, p] = findPane(m.id); if (t && !live.get(p.id)?.back) closePane(t, p); };
    if (!p) return;
    const l = live.get(p.id); if (l) l.load = false;
    float(h('div', { class: 'glass modal danger', role: 'alertdialog', 'aria-label': tr('Dangerous page') }, icon('shield'), h('h3', {}, tr('Shifter blocked this page')), h('p', {}, h('b', {}, hostOf(m.url)), tr(' is on a list of sites that phish or spread malware. The page may pose as a bank, a school or a social network to take your password.')),
      h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: () => { closeLayer(); post('risk', { id: m.id, url: m.url }); } }, tr('I understand, open anyway')), h('button', { class: 'btn go', onclick: stay }, tr('Leave page')))));
    drawSide();
  },
  store: m => { const p = findPane(m.id)[1], s = p && storeOf(p.url); if (s) install(s); },
  child: m => { const [from] = findPane(m.from), p = { id: m.id, url: m.url || 'about:blank', title: '' }, t = { id: uid(), ws: from?.ws ?? S.cur, pin: false, g: from?.g, from: from?.id, panes: [p], focus: 0, x: .5, y: .5 }; live.set(p.id, { load: true, seen: Date.now() }); S.tabs.splice(S.tabs.indexOf(from) + 1 || S.tabs.length, 0, t); if (m.back) render(); else activate(t); },
  found: m => found(m),
  // A page that keeps trying is mentioned once in a while, not at every click.
  popup: m => { const l = live.get(m.id); if (l) { if (Date.now() - (l.popped ?? 0) < 20000) return; l.popped = Date.now(); } toast(tr('Blocked a pop-up from {0}', hostOf(m.url) || tr('this page')), tr('Open anyway'), () => openTab(m.url, { ws: findPane(m.id ?? m.from)[0]?.ws })); },
  tube: m => { const p = findPane(m.id)[1]; if (p) tubeSheet(p); }, tubeset: m => tubeSet(m), lesson: m => lesson(m), closeme: m => { const [t, p] = findPane(m.id); if (t) closePane(t, p); },
  note: m => pageNote(m),
  noted: m => { const [t, p] = findPane(m.id); if (t) { t.focus = t.panes.indexOf(p); activate(t); } },
  sync: m => sync(m.k, m.v), tabs: m => takeTabs(m.tabs ?? [], m.how),
  crash: m => { const [t, p] = findPane(m.id); if (!p) return; kill(p); toast(tr('{0} has stopped working', title(p)), tr('Reload'), render); },
  stuck: m => { const p = findPane(m.id)[1]; if (p) toast(tr('{0} is not responding', title(p)), tr('Stop page'), () => { kill(p); render(); }); },
  launch: m => { if (secret()) S.cur = S.ws[0].id; openTab(m.url); }, win: m => { if (win.max !== m.max) { win.max = m.max; drawBar(); } }, full: m => { win.full = m.on; if (!m.on) layout(false); },
  toast: m => toast(m.text),  filters: m => { info.filters = m.ok; if (m.err) toast(m.ok ? tr("Couldn't update the filters, using the previous ones") : tr("Couldn't download the ad filters, check your network")); },
  dl: m => downTold(m),
  hide: m => { leavePrivate(); endPeek(false); S.tabs.forEach(t => t.panes.forEach(kill)); win.awake = false; }, back: m => { win.awake = true; forgetTab(); render(); }, front: m => { info.front = m.on; },
  os: m => { if (info.dark !== m.dark) { info.dark = m.dark; if (set.theme === 'auto') redraw(); } }, due: m => flowDue(m), renew: m => renewed(m), ai: m => labEvent(m), proc: m => labEvent(m), cdp: m => devEvent(m),
};
listen(m => {
  if (m.t in EV) {
    if (m.t === 'done') paneWaits.get(m.id)?.(m.ok);
    const [t, p] = findPane(m.id);
    if (!p) return;
    const l = live.get(p.id);
    if (!l) return;
    EV[m.t](m, t, p, l);
    if (m.t === 'edge') return t === cur() && skin();
    if (m.t === 'done' && m.ok) flowPage(p);
    if (m.t === 'opened') { if (t === cur() || t === peek || t === dock) { layout(false); if (t !== dock && !$('#layer').firstChild) focusPage(); } return; }
    // Loading pages send bursts of events: redraw once per frame.
    paint ||= requestAnimationFrame(() => { paint = 0; drawSide(); if (t === cur()) { drawBar(); drawStrip(); } tongue(0, 320); });
    return;
  }
  HOST[m.t]?.(m);
});
