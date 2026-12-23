// Drawing: Shifter's own pages over the sheet, and the whole window at once.
import { tr } from './words.js';
import { $, isWeb, h, ib, uid, clamp } from './base.js';
import { cur, S, intro, save, secret, has } from './state.js';
import { openTab, activate, closePane } from './tabs.js';
import { layout, rects, over, EDGE, PAD } from './hull.js';
import { stripH } from './strip.js';
import { wear } from './skin.js';
import { drawSide } from './side.js';
import { drawBar } from './bar.js';
import { peek, endPeek } from './peek.js';
import { dropCard, placeFind } from './quick.js';
import { privateHome } from './extra.js';
import { homePage } from './home.js';
import { libraryPage, inLibrary } from './library.js';
import { labPage } from './lab.js';
import { devPage } from './dev.js';
import { settingsPage } from './settings.js';
import { helloPage } from './hello.js';

export function render() {
  if (peek && !cur()?.panes.some(p => p.id === peek.from)) endPeek(false);
  if (!cur()) { const t = S.tabs.find(t => t.ws === S.cur); if (t) S.active[S.cur] = t.id; else return void openTab(); }
  const c = document.documentElement.classList, was = c.contains('intro');
  c.toggle('intro', intro());
  if (intro()) dropCard();
  if (was && !intro()) { c.add('arrive'); setTimeout(() => c.remove('arrive'), 1300); }
  wear();
  drawSide();
  drawBar();
  drawPages();
  layout();
  placeFind();
  save();
}

const pageEls = new Map();
let kept = null; // the last home page left: { k, e }. Coming back finds it as it was
const part = e => { e.classList.add('out'); setTimeout(() => { if (e.classList.contains('out')) e.remove(); }, 130); };
const forgetKept = () => { kept?.e.stop?.(); kept = null; };
/** Pages of one kind share an element: going from history to bookmarks keeps the head of the library where it is. */
const kindOf = url => { const n = url.slice(5); return inLibrary(url) || n === 'lab' && !has('lab') || n === 'dev' && !has('dev') ? 'library' : n; };
export function drawPages() {
  const t = cur(), root = $('#pages'), want = new Map(t.panes.filter(p => !isWeb(p.url)).map(p => [`${p.id}|${kindOf(p.url)}`, p]));
  for (const [k, e] of pageEls) if (!want.has(k)) {
    pageEls.delete(k); part(e);
    if (e.keep && S.tabs.some(t => t.panes.some(p => k === `${p.id}|start` && p.url === 'ship:start'))) { forgetKept(); kept = { k, e }; e.away?.(); } else e.stop?.();
  }
  for (const [k, p] of want) if (!pageEls.has(k)) {
    if (kept?.k === k) { const { e } = kept; kept = null; e.classList.remove('out'); e.classList.add('back'); pageEls.set(k, e); root.append(e); e.again?.(); continue; }
    if (k.endsWith('|start')) forgetKept();
    const name = p.url.slice(5), e = h('div', { class: name === 'start' ? 'pg start' : 'pg' });
    e.dataset.id = p.id;
    pageEls.set(k, e);
    root.append(e);
    if (name === 'start' && secret()) { privateHome(e, p); continue; }
    ({ start: homePage, library: libraryPage, lab: labPage, dev: devPage, settings: settingsPage, hello: helloPage }[kindOf(p.url)] ?? homePage)(e, p);
  }
  for (const [k, p] of want) if (k.endsWith('|library')) pageEls.get(k).show?.(inLibrary(p.url) ? p.url.slice(5) : 'exts');
  root.querySelectorAll('.ring,.split,.paneacts').forEach(e => e.remove());
  if (t.panes.length < 2) return;
  t.panes.forEach((p, i) => {
    const ring = h('div', { class: `ring${i === t.focus ? ' on' : ''}` });
    ring.dataset.id = p.id;
    const r = rects(t)[i];
    root.append(ring, h('div', { class: `paneacts float${i === t.focus ? ' show' : ''}`, style: `left:${r.x + r.w / 2}px;top:${r.y + 1}px`, onpointerenter: over, onpointerleave: over },
      ib('full', tr('Move into its own tab'), () => { t.panes.splice(i, 1); t.focus = 0; const n = { id: uid(), ws: t.ws, pin: false, panes: [p], focus: 0, x: .5, y: .5 }; S.tabs.splice(S.tabs.indexOf(t) + 1, 0, n); activate(n); }),
      i ? ib('back', tr('Move left'), () => { [t.panes[i - 1], t.panes[i]] = [t.panes[i], t.panes[i - 1]]; t.focus = i - 1; render(); }) : null,
      ib('x', tr('Close this pane'), () => closePane(t, p))));
  });
  const r = rects(t), v = t.panes.length > 2 || !t.rows, z = t.panes.length > 2 || t.rows, last = r.at(-1);
  if (v) root.append(splitter(t, 'x', last.x - 7, r[0].y, 7, innerHeight - EDGE - stripH() - PAD - r[0].y));
  if (z) { const x = t.panes.length === 3 ? last.x : r[0].x; root.append(splitter(t, 'y', x, last.y - 7, last.x + last.w - x, 7)); }
  if (t.panes.length === 4) {
    const e = h('div', { class: 'split mid4', 'aria-label': tr('Drag to resize all four panes'), style: `left:${last.x - 12}px;top:${last.y - 12}px` });
    e.onpointerdown = d => {
      e.setPointerCapture(d.pointerId); e.classList.add('on');
      e.onpointermove = m => { const a = rects({ ...t, panes: [0] })[0]; t.x = clamp((m.clientX - a.x) / a.w, .18, .82); t.y = clamp((m.clientY - a.y) / a.h, .18, .82); const l = rects(t).at(-1); e.style.left = `${l.x - 12}px`; e.style.top = `${l.y - 12}px`; layout(false); };
      e.onpointerup = e.onpointercancel = () => { e.onpointermove = null; render(); };
    };
    root.append(e);
  }
}
function splitter(t, k, x, y, w, z) {
  const e = h('div', { class: `split ${k === 'x' ? 'v' : 'h'}${t.panes.length === 4 ? ' four' : ''}`, style: `left:${x}px;top:${y}px;width:${w}px;height:${z}px`, 'aria-label': tr('Drag to resize, double-click for even sizes'), ondblclick: () => { t.x = t.y = .5; render(); } });
  e.onpointerdown = d => {
    e.setPointerCapture(d.pointerId);
    e.classList.add('on');
    e.onpointermove = m => {
      const a = rects({ ...t, panes: [0] })[0];
      t[k] = clamp(k === 'x' ? (m.clientX - a.x) / a.w : (m.clientY - a.y) / a.h, .18, .82);
      const l = rects(t).at(-1);
      k === 'x' ? e.style.left = `${l.x - 7}px` : e.style.top = `${l.y - 7}px`;
      layout(false);
    };
    e.onpointerup = e.onpointercancel = () => { e.onpointermove = null; render(); };
  };
  return e;
}

export function redraw() { forgetKept(); for (const [k, e] of pageEls) { e.stop?.(); e.remove(); pageEls.delete(k); } render(); }
