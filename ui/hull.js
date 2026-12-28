// Geometry: the white sheet, the holes pages show through, and where everything sits.
import { tr } from './words.js';
import { $, ask, clamp, isWeb, post, uid } from './base.js';
import { mode, space, S, set, pace, exam, cur, intro, win, live, atHome } from './state.js';
import { dir } from './tabs.js';
import { skin } from './skin.js';
import { docked, dockWide, dock, dockRect, drawDock } from './dock.js';
import { peek, peekRect, drawPeek } from './peek.js';
import { PRIV } from './extra.js';
import { stripH, stripAt, drawStrip } from './strip.js';

export const TOP = 46, EDGE = 8, PAD = 5, RAIL = 60, HIDE = 12;
export const SIDES = { full: tr('Full#side'), rail: tr('Compact'), hide: tr('Auto-hide') };
/** Cinema workspaces keep their own choice, hidden at first; the others share one. */
export const sideKind = () => mode() === 'cinema' ? space().side ?? 'hide' : S.hide ? 'hide' : S.rail ? 'rail' : 'full';
export function setSide(v) { if (mode() === 'cinema') space().side = v; else { S.hide = v === 'hide'; S.rail = v === 'rail'; } }
export const sideW = () => ({ full: S.side, rail: RAIL, hide: HIDE })[sideKind()];
/** A hidden sidebar floats in over the page while the pointer is at the left edge. */
let peekT;
function slideSide(on) {
  const e = $('#side'), was = e.classList.contains('peek');
  clearTimeout(peekT);
  if (on && !was) { e.classList.add('peek', 'glass'); over(); setTimeout(over, 380); }
  if (!on && was) peekT = setTimeout(() => { if ($('#layer').firstChild || drag.on) return; e.classList.remove('peek', 'glass'); over(); }, 260);
}
addEventListener('pointermove', e => { if (sideKind() === 'hide') slideSide((e.clientX <= HIDE && e.clientY > TOP) || !!e.target.closest?.('#side,#layer')); });
document.documentElement.addEventListener('pointerleave', () => slideSide(false));
/** The middle of the page area, which a sidebar moves to the right. Taken at rest, so what stands there glides once and does not chase the sidebar. */
export const midX = () => (exam.on || intro() ? innerWidth : sideW() + innerWidth - EDGE) / 2;
export const geo = { barL: 150, barR: 250, side: 236, lift: 0, ty: 0, th: 0, ton: 0, foot: 0, mx: 0, mw: 0, mon: 0 };
/** The lower edge of the sheet, above the bookmarks when they are shown. */
const floor = () => innerHeight - EDGE - geo.foot;
/** Same curve and time as the host's page animation, so holes and pages move together. */
const bez = (x1, y1, x2, y2) => x => { let t = x; for (let i = 0; i < 6; i++) { const u = 1 - t, X = 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t - x; t -= X / Math.max(1e-4, 3 * u * u * x1 + 6 * u * t * (x2 - x1) + 3 * t * t * (1 - x2)); } const u = 1 - t; return 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t; };
const glide = bez(.2, .85, .2, 1), swell = bez(.45, .05, .2, 1);
const tweens = new Map();
let raf = 0;
function tween(o, k, to, ms = 320, ease = glide) {
  ms = pace(ms);
  const id = tweens.get(o)?.[k];
  if (id?.to === to || (!id && o[k] === to)) return;
  if (!ms) { if (tweens.has(o)) delete tweens.get(o)[k]; o[k] = to; raf ||= requestAnimationFrame(frame); return; }
  if (!tweens.has(o)) tweens.set(o, {});
  tweens.get(o)[k] = { from: o[k], to, t: performance.now(), ms, ease };
  raf ||= requestAnimationFrame(frame);
}
function frame(now) {
  raf = 0;
  for (const [o, ks] of tweens) {
    for (const k in ks) { const a = ks[k], x = clamp((now - a.t) / a.ms, 0, 1); o[k] = a.from + (a.to - a.from) * a.ease(x); if (x === 1) delete ks[k]; }
    if (!Object.keys(ks).length) tweens.delete(o);
  }
  // Beside a page the host draws the resting tab itself, as a live piece of that page, and the sheet steps aside.
  const k = tweens.size ? '' : mirrorKey();
  if (k !== mirrored) mirrored = '';
  drawHull();
  if (tweens.size) raf ||= requestAnimationFrame(frame);
  if (k === asked) return;
  asked = k;
  if (!k) return void requestAnimationFrame(() => { if (!asked) post('mirror', {}); });
  const [id, ...v] = k.split(' ');
  ask('mirror', { id, v: v.map(Number) }).then(ok => {
    if (asked !== k) return;
    if (!ok) { asked = ''; return; }
    requestAnimationFrame(() => requestAnimationFrame(() => { if (asked === k) { mirrored = k; drawHull(); } }));
  }, () => { asked = ''; });
}
let mirrored = '', asked = '';
const mirrorKey = () => {
  const t = cur(), p = t?.panes[0];
  if (set.hue === false || !t || t.panes.length > 1 || docked() || exam.on || !isWeb(p.url) || !live.has(p.id) || !win.awake || geo.lift || geo.ton < 1) return '';
  const { rt, ft, rb, fb, y0, y1, tongue } = curves(geo);
  return tongue ? [p.id, EDGE, geo.side, TOP, floor(), y0, y1, set.round, rt, rb, ft, fb, 12].join(' ') : '';
};

const holes = new Map(); // pane id -> animated rect
/** The hole for a page. Its corners stop a little short of the page's own, or both soft edges would leave a dotted dark line. */
const rr = (x, y, w, z, r) => {
  const i = Math.min(1.5, r), q = r - i, a = w - 2 * r, b = z - 2 * r;
  return `M${x + r} ${y}h${a}v${i}a${q} ${q} 0 0 1 ${q} ${q}h${i}v${b}h${-i}a${q} ${q} 0 0 1 ${-q} ${q}v${i}h${-a}v${-i}a${q} ${q} 0 0 1 ${-q} ${-q}h${-i}v${-b}h${i}a${q} ${q} 0 0 1 ${q} ${-q}z`;
};
/** Next to the first or last tab the corner and the tongue's curve share what room there is. */
function curves(g) {
  const x = g.side, r = set.round, f = Math.min(14, r), bottom = floor(), fit = room => { const k = clamp(room / (r + f), 0, 1); return 1 - (1 - k) * g.ton; };
  const a = fit(g.ty - TOP), b = fit(bottom - g.ty - g.th), rt = r * a, ft = f * a, rb = r * b, fb = f * b, reach = (x - EDGE) * g.ton, y0 = Math.max(g.ty, TOP + rt + ft), y1 = Math.min(g.ty + g.th, bottom - rb - fb);
  return { rt, ft, rb, fb, reach, y0, y1, tongue: reach > f * 2 && y1 - y0 > 24 };
}
/** The open bookmark, hanging from the lower edge between `from` and `to`. Drawn from right to left. */
function hang(g, y, from, to) {
  // While it grows its corners grow with it, so it swells out of the edge and sinks back into it.
  const z = (g.foot && g.foot + EDGE - 4) * g.mon, f = Math.min(8, z * .45), q = Math.min(9, z * .5), a = Math.max(g.mx, from + f), b = Math.min(g.mx + g.mw, to - f);
  if (z < .5 || b - a < 2 * q) return '';
  return `H${b + f}a${f} ${f} 0 0 0 ${-f} ${f}V${y + z - q}a${q} ${q} 0 0 1 ${-q} ${q}H${a + q}a${q} ${q} 0 0 1 ${-q} ${-q}V${y + f}a${f} ${f} 0 0 0 ${-f} ${-f}`;
}
/** The white sheet: rounded page area, a tongue around the open tab, and dips for the bar on the start page. */
function outline(g, low = true) {
  const W = innerWidth, x = g.side, r = set.round, right = W - EDGE, bottom = floor();
  const top = TOP + (EDGE + 2 - TOP) * g.lift, d = TOP - top;
  const { rt, ft, rb, fb, reach, y0, y1, tongue: room } = curves(g), q = 12;
  let p = `M${x + rt} ${TOP}`;
  if (d > 1) {
    // At rest a step with round corners. On its way its shoulders lean out and it draws together, like a wave that rises and settles.
    const e = 1 - g.lift, half = (TOP - EDGE - 2) / 2, c = Math.min(r, half) + (d / 2 - Math.min(r, half)) * Math.min(1, e * 5), v = Math.max(0, d / 2 - c);
    const room = right - r - x - rt, w = Math.min(Math.min(r, half) + 130 * e, room / 5), L = x + g.barL + 150 * e, R = Math.max(L + 4 * w, W - g.barR - 150 * e), m = w * (1 - .3 * e), n = c * (.448 + .1 * e);
    p += `H${L}c${w * .552} 0 ${m} ${n - c} ${w} ${-c}v${-v * 2}c${w - m} ${-n} ${w * .448} ${-c} ${w} ${-c}H${R - 2 * w}c${w * .552} 0 ${m} ${c - n} ${w} ${c}v${v * 2}c${w - m} ${n} ${w * .448} ${c} ${w} ${c}`;
  }
  p += `H${right - r}a${r} ${r} 0 0 1 ${r} ${r}V${bottom - r}a${r} ${r} 0 0 1 ${-r} ${r}${low ? hang(g, bottom, x + rb, right - r) : ''}H${x + rb}a${rb} ${rb} 0 0 1 ${-rb} ${-rb}`;
  if (room) p += `V${y1 + fb}a${fb} ${fb} 0 0 0 ${-fb} ${-fb}H${x - reach + q}a${q} ${q} 0 0 1 ${-q} ${-q}V${y0 + q}a${q} ${q} 0 0 1 ${q} ${-q}H${x - ft}a${ft} ${ft} 0 0 0 ${ft} ${-ft}`;
  return p + `V${TOP + rt}a${rt} ${rt} 0 0 1 ${rt} ${-rt}z`;
}
let top = null, seen = null; // the canvas of the crest, and { e, lit, pic }: the sky behind it, taken once
function crest(e, line) {
  if (!e) { if (top && !top.hidden && !seen?.end) seen = { end: setTimeout(() => { top.hidden = true; seen = null; }, 90) }; return; }
  if (!top) $('#pages').append(top = document.createElement('canvas')), top.id = 'crest';
  if (seen?.end) { clearTimeout(seen.end); seen = null; }
  const k = devicePixelRatio, w = Math.round(innerWidth * k), z = Math.round(TOP * k), src = e.querySelector('.ground :is(canvas,img,video)'), lit = src ? +getComputedStyle(src).opacity : 0;
  if (top.width !== w || top.height !== z) { top.width = w; top.height = z; seen = null; }
  if (seen?.e !== e || seen.lit !== lit) {
    const pic = new OffscreenCanvas(w, z), g = pic.getContext('2d'), css = getComputedStyle(e);
    g.fillStyle = /rgba?\([^)]*\)/.exec(css.backgroundImage)?.[0] ?? css.backgroundColor; g.fillRect(0, 0, w, z);
    const a = src?.videoWidth || src?.naturalWidth || src?.width, b = src?.videoHeight || src?.naturalHeight || src?.height;
    if (a && b && lit) {
      // As object-fit: cover lays it.
      const f = Math.max(innerWidth / a, innerHeight / b); g.globalAlpha = lit;
      try { g.drawImage(src, (a - innerWidth / f) / 2, (b - innerHeight / f) / 2, innerWidth / f, TOP / f, 0, 0, w, z); } catch { /* not loaded yet: the colour alone */ }
    }
    g.globalAlpha = +(e.querySelector('.dimmer')?.style.opacity || 0); g.fillStyle = '#000'; g.fillRect(0, 0, w, z);
    seen = { e, lit, pic };
  }
  top.hidden = false;
  const g = top.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, z); g.save(); g.scale(k, k); g.clip(new Path2D(line)); g.drawImage(seen.pic, 0, 0, innerWidth, TOP); g.restore();
}
export function drawHull() {
  const line = outline(geo);
  let cut = '';
  for (const [id, r] of holes) if (r.web && r.w > 30 && r.h > 30) cut += rr(r.x, r.y, r.w, r.h, r.r);
  $('#hull .sheet').setAttribute('d', mirrored ? '' : outline(geo, false) + cut);
  // The hanging bookmark has a colour of its own. It reaches a hair into the page, so no line shows between them.
  const low = floor(), y = low - 1, tab = hang(geo, low, geo.side + set.round, innerWidth - EDGE - set.round);
  $('#hull .foot').setAttribute('d', tab ? `M${geo.mx + geo.mw + 9} ${y}V${low}${tab}V${y}z` : '');
  $('#strip').style.left = `${geo.side}px`; $('#strip').style.setProperty('--in', `${set.round + 8}px`);
  for (const s of $('#shade').children) s.setAttribute('d', line);
  // What is inside keeps the width it will have at rest; only the edge moves over it.
  $('#side').style.width = `${sideKind() === 'hide' ? S.side : geo.side}px`; $('#side').style.setProperty('--w', `${sideKind() === 'rail' ? RAIL : S.side}px`);
  $('#bar').style.left = `${geo.side}px`;
  for (const e of document.querySelectorAll('.pg')) {
    const r = holes.get(e.dataset.id);
    if (!r) continue;
    e.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;border-radius:${r.r}px`;
    e.classList.toggle('slim', r.w < 700);
    // The start page fills the whole sheet, so it takes the sheet's own outline.
    if (e.classList.contains('start') && holes.size === 1) {
      e.style.left = e.style.top = 0; e.style.width = '100%'; e.style.height = '100%'; e.style.borderRadius = 0;
      // Cutting the whole sky anew in every frame is slow. On its way up the page keeps its flat top, and the crest above it is a small picture of its own.
      const way = geo.lift < 1;
      crest(way ? e : null, line);
      e.style.clipPath = `path("${way ? outline({ ...geo, lift: 0 }) : line}")`;
      e.style.setProperty('--l', `${geo.side}px`); e.style.setProperty('--t', `${TOP}px`); e.style.setProperty('--e', `${EDGE}px`); e.style.setProperty('--b', `${EDGE + geo.foot}px`);
    }
  }
  if (!document.querySelector('.pg.start:not(.out)')) crest(null);
  const z = $('#sizer'); if (z) z.style.left = `${geo.side - 3}px`;
  for (const e of document.querySelectorAll('.ring')) { const r = holes.get(e.dataset.id); if (r) e.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;border-radius:${r.r}px`; }
  // The soft edge is drawn outside the sheet only, so it never dims a page.
  $('#shade').style.clipPath = `path(evenodd,"M0 0H${innerWidth}V${innerHeight}H0z${line}")`;
}

/** The room inside the sheet, which the open tab shares with the panel beside it. */
const sheet = () => { const x = sideW() + PAD, y = TOP + PAD; return { x, y, w: innerWidth - EDGE - PAD - x, h: innerHeight - EDGE - stripH() - PAD - y }; };
/** Rects of every pane of a tab. Two sit side by side, three are one plus two, four a grid. */
export function rects(t) {
  if (exam.on || t.panes[0].url === 'ship:hello' && t.panes.length === 1) return t.panes.map(() => ({ x: 0, y: 0, w: innerWidth, h: innerHeight }));
  const { x, y, w: all, h: z } = sheet(), side = docked(), g = 7, w = side ? all - dockWide(all) - g : all, n = t.panes.length;
  if (n === 1 && side) return [{ x, y, w, h: z }];
  if (n === 1) return [{ x: x - PAD, y: y - PAD, w: w + 2 * PAD, h: z + 2 * PAD }];
  const a = Math.round((w - g) * t.x), b = w - g - a, c = Math.round((z - g) * t.y), d = z - g - c, x2 = x + a + g, y2 = y + c + g;
  if (n === 2) return t.rows ? [{ x, y, w, h: c }, { x, y: y2, w, h: d }] : [{ x, y, w: a, h: z }, { x: x2, y, w: b, h: z }];
  if (n === 3) return [{ x, y, w: a, h: z }, { x: x2, y, w: b, h: c }, { x: x2, y: y2, w: b, h: d }];
  return [{ x, y, w: a, h: c }, { x: x2, y, w: b, h: c }, { x, y: y2, w: a, h: d }, { x: x2, y: y2, w: b, h: d }];
}

/** Where a page of the open tab sits. */
export const paneRect = id => { if (peek?.panes[0].id === id) return peekRect(paneRect(peek.from)); if (dock?.panes[0].id === id) return docked() ? dockRect(sheet()) : null; const t = cur(), i = t.panes.findIndex(p => p.id === id); return i < 0 ? null : rects(t)[i]; };
let shownTab;
/** The next layout starts afresh, without moving pages from where they were. */
export const forgetTab = () => { shownTab = null; };
export function layout(anim = true) {
  const t = cur();
  if (!t) return;
  const same = shownTab === t.id, ms = anim ? 320 : 0, rs = rects(t), out = [];
  shownTab = t.id;
  for (const id of [...holes.keys()]) if (!t.panes.some(p => p.id === id) && !(docked() && dock.panes[0].id === id)) holes.delete(id);
  t.panes.forEach((p, i) => {
    const r = rs[i], web = isWeb(p.url);
    if (exam.on && i !== t.focus) return void holes.delete(p.id);
    let o = holes.get(p.id);
    if (!o) holes.set(p.id, o = same && holes.size ? { ...r, x: r.x + r.w * .12, w: r.w * .88 } : { ...r });
    o.web = web; o.r = exam.on || intro() ? 0 : t.panes.length === 1 && !docked() ? set.round : Math.max(6, set.round - PAD);
    for (const k of ['x', 'y', 'w', 'h']) tween(o, k, r[k], ms);
    if (web && win.awake) {
      if (!live.has(p.id)) { live.set(p.id, { load: true }); post('open', { id: p.id, url: p.url, priv: t.ws === PRIV }); }
      Object.assign(live.get(p.id), { asleep: false, seen: Date.now() });
      out.push({ id: p.id, ...r, r: o.r });
    }
  });
  if (docked() && win.awake) {
    const p = dock.panes[0], r = dockRect(sheet());
    if (!live.has(p.id)) { live.set(p.id, { load: true }); post('open', { id: p.id, url: p.url, priv: false }); }
    live.get(p.id).seen = Date.now();
    holes.set(p.id, Object.assign(holes.get(p.id) ?? {}, r, { web: true, r: Math.max(6, set.round - PAD) }));
    out.push({ id: p.id, ...r, r: Math.max(6, set.round - PAD) });
  }
  drawDock(sheet());
  const area = peek && paneRect(peek.from);
  if (peek && win.awake) {
    const p = peek.panes[0];
    if (!live.has(p.id)) { live.set(p.id, { load: true }); post('open', { id: p.id, url: p.url, priv: peek.ws === PRIV }); }
    live.get(p.id).seen = Date.now();
    out.push({ id: p.id, ...peekRect(area), r: 14 });
  }
  drawPeek(area, holes.get(peek?.from)?.r ?? 0);
  tween(geo, 'side', sideW(), ms);
  tween(geo, 'lift', atHome() ? 1 : 0, ms && 520, swell);
  drawStrip();
  tween(geo, 'foot', stripH(), ms);
  tongue(ms);
  post('layout', { front: peek?.panes[0].id, panes: out, ms: anim && same ? pace(320) : 0, come: pace(220), dir: same ? 0 : dir });
  raf ||= requestAnimationFrame(frame);
  requestAnimationFrame(over);
}
export function tongue(ms = 320, low = ms) {
  if (atHome()) ms = 0; // the home page wears this outline, and it is slow to cut
  const e = $('#tabs .tab.on'), box = $('#tabs').getBoundingClientRect();
  const y = e ? box.top + e.offsetTop - $('#tabs').offsetTop - $('#tabs').scrollTop : 0;
  const on = e && sideKind() !== 'hide' && y > box.top - 20 && y + 20 < box.bottom;
  const z = e?.offsetHeight ?? 36;
  if (on && geo.ton < .05) { geo.ty = y; geo.th = z; }
  if (on) { tween(geo, 'ty', y, ms); tween(geo, 'th', z, ms); }
  tween(geo, 'ton', on ? 1 : 0, ms);
  const m = stripAt();
  if (m) { const x = sideW() + m.x; if (geo.mon < .05) { geo.mx = x; geo.mw = m.w; } tween(geo, 'mx', x, low); tween(geo, 'mw', m.w, low); }
  tween(geo, 'mon', m ? 1 : 0, low);
  skin(y + z / 2);
}

/** Tells the host which pieces float above pages, so clicks and blur land in the right place. */
export function over() {
  const box = (e, i) => { const r = e.getBoundingClientRect(); return { k: e.dataset.k ??= uid(), x: r.x, y: r.y, w: r.width, h: r.height, r: parseFloat(getComputedStyle(e).borderRadius) || 0 }; };
  // Measured as it will rest: each entrance is held at its end for the measuring and then put back where it was.
  const still = e => {
    const l = e.getAnimations().map(a => [a, a.currentTime]);
    l.forEach(([a]) => { a.currentTime = a.effect.getComputedTiming().endTime; });
    const b = box(e);
    l.forEach(([a, t]) => { a.currentTime = t; });
    return b;
  };
  // A blur drawn on see-through ground leaves the sharp original under it, so what lies below the glass is cut away.
  const panes = [...document.querySelectorAll('.glass:not(.going)')];
  for (const bar of [$('#side'), $('#bar'), $('#hull')]) {
    const o = bar.getBoundingClientRect(), under = sideKind() === 'hide' && bar.id === 'side' ? [] : panes.filter(e => !bar.contains(e)).map(still).filter(b => b.x < o.right && b.x + b.w > o.left && b.y < o.bottom && b.y + b.h > o.top);
    bar.style.clipPath = under.length ? `path(evenodd,"M-40 -40H${o.width + 40}V${o.height + 40}H-40z${under.map(b => rr(b.x - o.x, b.y - o.y, b.w, b.h, Math.min(b.r, b.h / 2, b.w / 2))).join('')}")` : '';
  }
  post('over', { cover: !!$('#layer .veil,#greet') || drag.on, glass: panes.map(still), solid: [...document.querySelectorAll('.float,.toast,.renew,#isle[data-over]')].filter(e => !e.matches('.going')).map(still) });
}
/** A tab is being dragged. */
export const drag = { on: false };
