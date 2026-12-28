// Opening, closing and moving between tabs and spaces.
import { tr } from './words.js';
import { uid, isWeb, hostOf, clamp, post, $ } from './base.js';
import { S, closed, set, cur, curPane, paneOf, live, ENGINES, has, win } from './state.js';
import { toast } from './float.js';
import { render } from './pages.js';
import { PRIV, leavePrivate } from './extra.js';
import { dropCard, snapSoon } from './quick.js';
import { dock, closeDock } from './dock.js';
import { peek, endPeek } from './peek.js';
import { inLibrary } from './library.js';

/** Tabs handed over by another window, or left by one that closed. */
export function takeTabs(l, how) {
  l = l.filter(t => t?.panes?.length && t.panes.some(p => p.url !== 'ship:start')).map(t => { const n = { ...t, id: uid(), ws: S.ws.some(w => w.id === t.ws && w.id !== PRIV) ? t.ws : S.cur === PRIV ? S.ws[0].id : S.cur, panes: t.panes.map(p => ({ ...p, id: uid() })) }; delete n.g; delete n.from; return n; });
  if (how === 'shut') { closed.push(...l.map(t => ({ t, at: S.tabs.length }))); closed.splice(0, closed.length - 30); return; }
  S.tabs.push(...l); if (l.length) activate(l.at(-1));
}
const newPane = url => ({ id: uid(), url, title: '' });

/** The space a site was given, when a tab for it opens without one being asked for. */
export const ruled = url => { const n = isWeb(url) && S.cur !== PRIV && hostOf(url), k = n && Object.keys(set.rules ?? {}).filter(k => n === k || n.endsWith(`.${k}`)).sort((a, b) => b.length - a.length)[0], w = k && set.rules[k]; return S.ws.some(x => x.id === w) ? w : S.cur; };
export function openTab(url = 'ship:start', { back = false, beside = false, ws = beside ? S.cur : ruled(url), pin = false } = {}) {
  const p = newPane(url), c = cur();
  if (beside && c && c.panes.length < 4) {
    c.panes.push(p);
    c.focus = c.panes.length - 1;
  } else {
    const t = { id: uid(), ws, pin, panes: [p], focus: 0, x: .5, y: .5 };
    const at = c ? S.tabs.indexOf(c) + 1 : S.tabs.length;
    S.tabs.splice(c && !c.pin ? at : S.tabs.length, 0, t);
    if (!back) { if (ws !== S.cur) { S.cur = ws; toast(tr('Opened in {0}', S.ws.find(w => w.id === ws)?.name)); } S.active[ws] = t.id; }
  }
  if (!back) dir = 1;
  render();
  return p;
}
/** Opens saved pages together as one split tab. */
export function openSet(o) {
  const t = { id: uid(), ws: S.cur, pin: false, panes: o.panes.map(newPane), focus: 0, x: o.x ?? .5, y: o.y ?? .5, rows: o.rows };
  S.tabs.push(t);
  activate(t);
}
/** Internal pages open once; asking again goes to the open one. */
export function openPage(name) {
  const url = `ship:${name}`, near = p => p.url === url || inLibrary(url) && inLibrary(p.url), l = S.tabs.filter(t => t.ws === S.cur), t = l.find(t => t.panes.some(p => p.url === url)) ?? l.find(t => t.panes.some(near));
  if (t) { t.focus = t.panes.findIndex(near); paneOf(t).url = url; return activate(t); }
  if (curPane()?.url === 'ship:start' && cur().panes.length === 1) return go(curPane(), url);
  openTab(url);
}
let came = null; // how the page in front was reached by its shortcut: { t, from, url, old }
/** The shortcut of a page: opens it, and pressed again on it goes back to what was there. */
export function flipPage(name) {
  const p = curPane(), c = cur();
  if (p?.url !== `ship:${name}`) {
    const url = p?.url, had = new Set(S.tabs);
    openPage(name);
    came = { t: cur(), from: c, url, old: had.has(cur()) };
    return;
  }
  const k = came?.t === c ? came : null, back = k && k.from !== c && S.tabs.includes(k.from) ? k.from : null;
  came = null;
  if (k?.from === c && !isWeb(k.url)) return go(p, k.url);
  if (back && k.old) return activate(back);
  if (back) c.from = back.id;
  closePane(c, p);
}
export let dir = 1;
export function activate(t) {
  dropCard();
  const a = S.tabs.indexOf(cur()), b = S.tabs.indexOf(t);
  dir = b >= a ? 1 : -1;
  S.cur = t.ws;
  S.active[t.ws] = t.id;
  render();
  focusPage();
  t.panes.forEach(snapSoon);
}
export function closeTab(t) {
  const list = S.tabs.filter(x => x.ws === t.ws && !x.pin), i = list.indexOf(t);
  if (t.ws !== PRIV) closed.push({ t: structuredClone(t), at: S.tabs.indexOf(t) });
  if (closed.length > 30) closed.shift();
  t.panes.forEach(kill);
  S.tabs.splice(S.tabs.indexOf(t), 1);
  if (S.active[t.ws] === t.id) {
    const n = S.tabs.find(x => x.id === t.from) ?? list[i + 1] ?? list[i - 1] ?? S.tabs.find(x => x.ws === t.ws);
    S.active[t.ws] = n?.id;
    dir = list[i + 1] ? 1 : -1;
    if (!n && t.ws === PRIV) { leavePrivate(); render(); return focusPage(); }
    if (!n) return void openTab();
  }
  render();
  focusPage();
}
/** Runs something that removes several tabs and offers to put them back. */
export function undoable(text, act) {
  const was = { ...S, tabs: S.tabs.map(t => [t, structuredClone(t)]), ws: [...S.ws], active: { ...S.active } };
  act();
  toast(text(was.tabs.length - S.tabs.length), tr('Undo'), () => {
    const now = new Set(S.tabs), old = new Set(was.tabs.map(([t]) => t));
    // Tabs still open keep their own object; the closed ones come back asleep and load when opened.
    S.tabs = [...was.tabs.map(([t, copy]) => now.has(t) ? t : copy), ...S.tabs.filter(t => !old.has(t))];
    S.ws = [...was.ws, ...S.ws.filter(w => !was.ws.includes(w))]; S.cur = was.cur; S.active = { ...S.active, ...was.active };
    for (let i = closed.length; i--;) if (S.tabs.some(t => t.id === closed[i].t.id)) closed.splice(i, 1);
    render();
  });
}
export function closePane(t, p) {
  if (t === dock) return closeDock();
  if (peek) return endPeek();
  if (t.panes.length === 1) return closeTab(t);
  kill(p);
  t.panes.splice(t.panes.indexOf(p), 1);
  t.focus = clamp(t.focus, 0, t.panes.length - 1);
  render();
}
const freed = new Set(); // panes whose view still waits in the host, without a process
export const kill = p => { if (live.delete(p.id) | freed.delete(p.id)) post('close', { id: p.id }); };
/** The host ended this page's process. */
export const gone = p => { live.delete(p.id); freed.add(p.id); };
/** Frees the memory of these pages; opened again they are where they were. */
export const doze = l => { l = l.filter(p => live.has(p.id)); if (l.length) post('free', { ids: l.map(p => p.id) }); };
export function reopen(c) {
  c = closed.includes(c) ? closed.splice(closed.indexOf(c), 1)[0] : closed.pop();
  if (!c) return toast(tr('No recently closed tabs'));
  c.t.panes.forEach(p => { p.id = uid(); });
  S.tabs.splice(Math.min(c.at, S.tabs.length), 0, c.t);
  activate(c.t);
}
export function go(p, url) {
  if (!isWeb(url)) kill(p);
  else if (live.has(p.id)) { if (!live.get(p.id).made) live.get(p.id).next = url; post('nav', { id: p.id, url }); }
  p.url = url;
  p.title = '';
  render();
  focusPage();
}
export const focusPage = () => {
  const p = curPane();
  if (p && live.has(p.id)) return post('act', { id: p.id, a: 'focus' });
  post('win', { a: 'ui' });
  $(`.pg[data-id="${p?.id}"] .find input`)?.focus();
};
export const act = (a, p = curPane()) => p && live.has(p.id) && post('act', { id: p.id, a });

export function toUrl(q) {
  q = q.trim();
  if (/^(https?|file|about|edge|chrome-extension|view-source|ship):/i.test(q)) return q;
  if (/^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+)(:\d+)?([/?#]|$)/i.test(q)) return `http://${q}`;
  if (/^[^\s/?#]+\.[a-z\u00a1-\uffff]{2,}(:\d+)?([/?#]|$)/i.test(q) && !/\s/.test(q)) return `https://${q}`;
  return ENGINES[set.engine][1] + encodeURIComponent(q);
}
export function goSpace(w) { if (w.id === S.cur) return; dir = S.ws.indexOf(w) > S.ws.findIndex(x => x.id === S.cur) ? 1 : -1; S.cur = w.id; render(); focusPage(); }
export const splitNew = () => { if (cur().panes.length >= 4) return toast(tr('A tab holds up to 4 panes')); openTab('ship:start', { beside: true }); focusPage(); };
export const labBeside = () => { if (!has('lab')) return flipPage('exts'); const t = cur(), i = t.panes.findIndex(p => p.url === 'ship:lab'); if (i >= 0) return closePane(t, t.panes[i]); if (t.panes.length < 4) openTab('ship:lab', { beside: true }); };
/** Opens the developer tools next to the page being looked at. */
export function devBeside() {
  if (!has('dev')) return act('dev');
  const t = cur(), i = t.panes.findIndex(p => p.url === 'ship:dev');
  if (i >= 0) return closePane(t, t.panes[i]);
  if (t.panes.length < 4 && isWeb(curPane().url)) openTab('ship:dev', { beside: true }); else openPage('dev');
}
export function newTab() { openTab(); focusPage(); }
/** Frees the memory of every page not on screen. Private pages stay: closing them would end their session. */
export const sleepAll = () => { doze(S.tabs.filter(t => t !== cur() && t.ws !== PRIV).flatMap(t => t.panes)); toast(tr('Background tabs are asleep and their RAM is free')); };
export const toggleFull = () => { win.full = !win.full; post('win', { a: 'full', on: win.full }); };

export function step(n) {
  const l = S.tabs.filter(t => t.ws === S.cur), i = l.indexOf(cur());
  activate(l[(i + n + l.length) % l.length]);
}
