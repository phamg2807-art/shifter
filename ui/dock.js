// A narrow page that stays at the right while tabs change: messages, a calendar, music. It belongs to no tab.
// While it is closed there is no page, so it costs nothing. Private spaces never show it: it uses the ordinary sign-ins.
import { tr } from './words.js';
import { $, h, S, set, save, uid, isWeb, hostOf, kill, render, openTab, ib, fav, menu, toast, curPane, focusPage, exam, intro, leave } from './app.js';
import { PRIV } from './extra.js';

export let dock = null;
const HEAD = 38, box = () => (set.dock ??= { w: 380, at: null, urls: [] });
export const docked = () => !!dock && S.cur !== PRIV && !exam.on && !intro();
/** Its width, kept so that the open tab still has room. */
export const dockWide = room => Math.round(Math.max(300, Math.min(box().w, room * .55)));
/** `area` is what tab and panel share. */
export const dockRect = a => { const w = dockWide(a.w); return { x: a.x + a.w - w, y: a.y + HEAD, w, h: a.h - HEAD }; };

function show(url) {
  if (dock) kill(dock.panes[0]);
  dock = { id: uid(), ws: null, panes: [{ id: uid(), url, title: '' }], focus: 0, x: .5, y: .5 };
  box().at = url; save('settings'); render();
}
export function closeDock() { if (!dock) return; kill(dock.panes[0]); dock = null; leave($('#dock:not(.going)'), { opacity: 0 }, 140); render(); focusPage(); }
export function addDock(url) {
  const b = box();
  if (!b.urls.includes(url)) b.urls.push(url);
  show(url);
}
export function toggleDock() {
  if (S.cur === PRIV) return toast(tr('The side panel is off in private tabs'));
  if (dock) return closeDock();
  const b = box(), p = curPane(), url = b.urls.includes(b.at) ? b.at : b.urls[0];
  if (url) show(url); else if (isWeb(p.url)) addDock(p.url); else toast(tr('Open the page you want to keep at the side, then press Ctrl+Shift+B again'));
}
export function drawDock(a) {
  let e = $('#dock:not(.going)');
  if (!docked()) return leave(e, { opacity: 0 }, 140);
  const r = dockRect(a), b = box(), p = dock.panes[0], sig = JSON.stringify([b.urls, b.at]);
  if (!e) { e = h('div', { id: 'dock', role: 'region', 'aria-label': tr('Side panel') }); document.body.append(e); }
  e.style.cssText = `left:${r.x - 7}px;top:${r.y - HEAD}px;width:${r.w + 7}px`;
  if (e.dataset.sig === sig) return;
  e.dataset.sig = sig;
  const site = u => h('button', { class: 'site', title: hostOf(u), 'aria-label': hostOf(u), 'aria-pressed': u === b.at, onclick: () => u !== b.at && show(u),
    oncontextmenu: v => { v.preventDefault(); menu([{ text: tr('Remove {0} from the panel', hostOf(u)), icon: 'x', run: () => { b.urls.splice(b.urls.indexOf(u), 1); save('settings'); if (u === b.at) b.urls[0] ? show(b.urls[0]) : closeDock(); else render(); } }], v.currentTarget); } }, fav(u));
  const pull = h('div', { class: 'pull', title: tr('Drag to change the width'), onpointerdown: d => {
    const from = d.clientX, w = dockWide(1e4);
    pull.setPointerCapture(d.pointerId);
    let wait = 0;
    pull.onpointermove = v => { b.w = Math.max(300, Math.min(900, w + from - v.clientX)); wait ||= requestAnimationFrame(() => { wait = 0; render(); }); };
    pull.onpointerup = pull.onpointercancel = () => { pull.onpointermove = pull.onpointerup = pull.onpointercancel = null; save('settings'); };
  } });
  e.replaceChildren(pull, h('div', { class: 'sites' }, b.urls.map(site), ib('plus', tr('Add the current page to the panel'), () => { const c = curPane(); if (isWeb(c.url)) addDock(c.url); else toast(tr('Open a web page first')); })),
    ib('full', tr('Open as a tab'), () => openTab(p.url)), ib('x', tr('Close panel (Ctrl+Shift+B)'), closeDock));
}
