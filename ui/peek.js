// A link looked at in a floating page over the open one, and what a stroke with the right mouse button does.
// The floating page is a tab that is not in the list yet: keeping it moves it there without loading again.
import { tr } from './words.js';
import { $, h, S, isWeb, openTab, cur, uid, kill, render, activate, ib, hostOf, act, ask, closePane, curPane, reopen, newTab, over, focusPage, copied, leave } from './app.js';
import { tellKeys } from './keys.js';

export let peek = null;
export function openPeek(url) {
  if (!/^https?:/i.test(url)) return;
  endPeek(false);
  // The page it floats over must be a web page: Shifter's own pages are drawn above every web page.
  const under = [curPane(), ...cur().panes].find(p => isWeb(p.url));
  if (!under) return openTab(url);
  peek = { id: uid(), ws: S.cur, pin: false, panes: [{ id: uid(), url, title: '' }], focus: 0, x: .5, y: .5, from: under.id };
  render(); tellKeys(); focusPage();
}
const box = () => $('#peek:not(.going)');
export function endPeek(draw = true) {
  if (!peek) return;
  const p = peek.panes[0];
  peek = null; kill(p); leave(box(), { opacity: 0 }, 160); tellKeys();
  if (draw) { render(); focusPage(); }
}
function keep(beside) {
  const t = peek, c = cur(), p = t.panes[0];
  peek = null; leave(box(), { opacity: 0 }, 160); tellKeys(); delete t.from;
  if (beside && c.panes.length < 4) { c.panes.push(p); c.focus = c.panes.length - 1; render(); focusPage(); }
  else { if (c.g) t.g = c.g; S.tabs.splice(S.tabs.indexOf(c) + 1, 0, t); activate(t); }
}
/** Where the floating page sits inside the area of the open tab. The buttons stand to its right. */
export function peekRect(a) {
  const w = Math.min(1180, a.w - 128), z = a.h - 44;
  return { x: Math.round(a.x + (a.w - w) / 2), y: a.y + 22, w: Math.round(w), h: z };
}
/** Dims what lies under the floating page. A shadow does it, so the page itself stays clear. */
export function drawPeek(a, round) {
  let e = box();
  if (!peek) return leave(e);
  const r = peekRect(a), p = peek.panes[0];
  if (!e) {
    e = h('div', { id: 'peek', role: 'dialog', 'aria-label': tr('Quick look'), onpointerdown: v => { if (!v.target.closest('button')) endPeek(); } }, h('i'), h('div', { class: 'tools' }, ib('x', tr('Close (Esc)'), () => endPeek()), ib('full', tr('Open as a tab'), () => keep()), ib('split', tr('Put beside the current page'), () => keep(true)), ib('link', tr('Copy address'), () => { copied(peek.panes[0].url, tr('Address copied')); })), h('span', { class: 'cutoff' }));
    document.body.append(e);
  }
  e.style.cssText = `left:${a.x}px;top:${a.y}px;width:${a.w}px;height:${a.h}px;border-radius:${round}px`;
  e.firstChild.style.cssText = `left:${r.x - a.x}px;top:${r.y - a.y}px;width:${r.w}px;height:${r.h}px`;
  e.children[1].style.cssText = `left:${r.x - a.x + r.w + 12}px;top:${r.y - a.y}px`;
  e.lastChild.textContent = hostOf(p.url);
}

// ---------------------------------------------------------------- strokes with the right button
const PATHS = { L: [tr('Back#page'), () => act('back')], R: [tr('Forward'), () => act('fwd')], D: [tr('New tab'), newTab], U: [tr('Top of page'), () => ask('cdp', { id: curPane().id, m: 'Runtime.evaluate', p: { expression: "scrollTo({top:0,behavior:'smooth'})" } }).catch(() => {})], UD: [tr('Reload'), () => act('reload')], DR: [tr('Close this page'), () => closePane(cur(), curPane())], DL: [tr('Reopen closed tab'), () => reopen()] };
export const strokes = () => Object.entries(PATHS).map(([k, v]) => [[...k].map(c => ({ L: '←', R: '→', U: '↑', D: '↓' })[c]).join(' '), v[0]]);
export function stroke(d, end) {
  const old = $('#stroke:not(.going)'), a = PATHS[d];
  if (end) leave(old, { opacity: 0, translate: '0 8px' }, 160); else old?.remove();
  if (end) { over(); if (a) peek && d.length === 1 && 'LR'.includes(d) ? act(d === 'L' ? 'back' : 'fwd', peek.panes[0]) : a[1](); return; }
  document.body.append(h('div', { id: 'stroke', class: 'float' }, h('b', {}, [...d].map(c => ({ L: '←', R: '→', U: '↑', D: '↓' })[c]).join(' ')), a?.[0] ?? tr('Nothing to do')));
  over();
}
