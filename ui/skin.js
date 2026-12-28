// Colour: the look the user chose, and the page's own colour on the open tab.
import { tr } from './words.js';
import { icon } from './icons.js';
import { post, $, isWeb, clamp, hostOf, ask, h } from './base.js';
import { space, secret, tintOf, set, dark, oled, lite, cur, live, atHome, PAGES, curPane } from './state.js';
import { rects, geo } from './hull.js';
import { moodOf, inkOn } from './home.js';

const VEIL = [tr('Private'), '#c9a2ff', [], '#c9a2ff', '#c9a2ff', ['#ff8fb4', '#ff8fb4']];
let worn = '';
/** Puts the look the user chose on the frame, the accent and the motion. */
export function wear() {
  const w = space(), v = secret(), t = v ? VEIL : tintOf(set.oneTint || w.tint), d = dark(), o = oled(), root = document.documentElement, k = `${t[1]}${t[2]}${set.glass}${d}${o}${lite()}`;
  root.style.setProperty('--blue', t[d ? o ? 4 : 3 : 1]);
  root.style.setProperty('--blue2', t[5][+d]);
  root.classList.toggle('dark', d); root.classList.toggle('oled', o); root.classList.toggle('still', set.motion === 'off'); root.classList.toggle('calm', set.motion === 'calm' || lite()); root.classList.toggle('lite', lite()); root.classList.toggle('secret', v);
  root.style.setProperty('--tabh', `${set.tabH ?? 36}px`); root.style.setProperty('--deep', t[3]);
  if (k === worn) return;
  worn = k;
  const a = { clear: .7, soft: 1, solid: 1.19 }[set.glass] ?? 1, c = [1, 3, 5].map(i => parseInt(t[3].slice(i, i + 2), 16));
  // Dark: a frame deeper than the page, with a breath of the workspace colour. OLED: pixels off.
  const stops = v && !o ? [[222, 40, 26, 58], [222, 28, 18, 43], [230, 18, 12, 28]] : d ? [[222, 17, 18, 24, .15], [218, 15, 16, 21, .1], [222, 13, 14, 19, .07]].map(([q, r, g, b, m]) => [q, ...[r, g, b].map((v, i) => Math.round(v + (c[i] - v) * m))]) : t[2];
  post('tint', { v: o ? [0, 1, 2].map(() => [255, 0, 0, 0]) : stops.map(c => [lite() ? 255 : Math.min(255, Math.round(c[0] * (d ? { clear: .74, soft: .94, solid: 1.15 }[set.glass] ?? 1 : a))), ...c.slice(1)]), dark: d, oled: o, lite: lite() });
  skin();
}

let skinY = 200, lookT = 0;
/** Paints the sheet, and with it the open tab, in the colour the page has beside that tab. */
export function skin(y = skinY) {
  skinY = y;
  const t = cur(), root = document.documentElement;
  if (!t || !$('#hull')) return;
  const rs = rects(t), i = Math.max(0, rs.findIndex(r => r.x === rs[0].x && y >= r.y - 8 && y <= r.y + r.h + 8)), p = t.panes[i], r = rs[i], l = live.get(p.id);
  let c = null, all = null;
  if (set.hue !== false && isWeb(p.url) && l?.edge?.length) {
    const n = l.edge.length, own = clamp(Math.floor((y - r.y) / r.h * n), 0, n - 1);
    all = l.edge.map((v, i) => v >= 0 ? [v >> 16, v >> 8 & 255, v & 255] : l.look?.[i] ?? null);
    if ((l.edge.includes(-1) || l.foot?.includes(-1) && geo.mon) && l.looked !== l.edge) lookSoon(p);
    // A part whose colour is not known yet takes that of the nearest one that is.
    all = all.map((v, i) => { for (let d = 0; !v && d < n; d++) v = all[i - d] ?? all[i + d]; return v; });
    c = all[own] ?? null;
  }
  $('#tone').classList.toggle('moving', !!l?.flow);
  shade(c && all, r, y);
  footing(p, l);
  const mood = atHome() ? moodOf() : 'plain', sky = mood !== 'plain' && !inkOn(undefined, mood);
  const pale = c ? c[0] * .3 + c[1] * .59 + c[2] * .11 < 140 : mood === 'plain' ? dark() : sky;
  root.classList.toggle('ontab', pale); root.classList.toggle('onsky', sky);
  t.panes.forEach(paintBar);
}
/** The open bookmark hangs under the page, so it wears the colour the page has right above it. */
function footing(p, l) {
  const f = l?.foot, n = f?.length, root = document.documentElement;
  let c = null;
  if (set.hue !== false && isWeb(p.url) && n) { const i = clamp(Math.floor((geo.mx + geo.mw / 2 - geo.side) / (innerWidth - 8 - geo.side) * n), 0, n - 1), all = f.map((v, i) => v >= 0 ? [v >> 16, v >> 8 & 255, v & 255] : l.under?.[i] ?? null); for (let d = 0; !c && d < n; d++) c = all[i - d] ?? all[i + d] ?? null; }
  $('#hull .foot').style.fill = c ? `rgb(${c.join(' ')})` : '';
  root.classList.toggle('onfoot', c ? c[0] * .3 + c[1] * .59 + c[2] * .11 < 140 : dark());
}
/** Gives a page's own scrollbar the colour of its site. */
function paintBar(p) {
  const l = live.get(p.id), c = tones.get(hostOf(p.url))?.c;
  if (!l || l.load || !c || l.bar === p.url + c) return;
  l.bar = p.url + c;
  ask('cdp', { id: p.id, m: 'Runtime.evaluate', p: { expression: `window.__shipBar?.(${c.map(Number).join()})` } }).catch(() => {});
}
const PARTS = 12, HALF = 32; // samples down the edge; the tab and its curves, half their height
/** The sheet runs down the page's edge in the page's own colours, so the open tab flows into it without a seam. */
function shade(all, r, y) {
  const g = $('#tone');
  if (!g.firstChild) for (let i = 0; i < PARTS * 2; i++) g.append(document.createElementNS('http://www.w3.org/2000/svg', 'stop'));
  if (!all) { for (const s of g.children) s.style.stopColor = ''; return; }
  g.setAttribute('y1', r.y); g.setAttribute('y2', r.y + r.h);
  const n = all.length, far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))) > 26, at = [];
  all.forEach((c, i) => {
    at[2 * i] ??= i ? (i + .5) / n : 0;
    at[2 * i + 1] = i < n - 1 ? (i + .5) / n : 1;
    if (i === n - 1 || !far(c, all[i + 1])) return;
    // Two different areas, such as a header and its page, meet in a short step, and never across the tab.
    let m = r.y + (i + 1) / n * r.h;
    if (Math.abs(m - y) < HALF) m = y + (m > y ? HALF : -HALF);
    m = clamp((m - r.y) / r.h, 0, 1);
    at[2 * i + 1] = Math.max(0, m - 6 / r.h); at[2 * i + 2] = Math.min(1, m + 6 / r.h);
  });
  [...g.children].forEach((s, k) => { const i = Math.min(k >> 1, n - 1); s.setAttribute('offset', k < 2 * n ? at[k] : 1); s.style.stopColor = `rgb(${all[i].join(' ')})`; });
}
/** Parts of the edge are pictures: once the page rests, one screenshot tells their colours. It takes the whole page: cut to
    the edge, the engine gives the page another size for a moment, and the user sees it go blank. */
function lookSoon(p) {
  clearTimeout(lookT);
  lookT = setTimeout(async () => {
    const l = live.get(p.id);
    if (!l || l.load || !cur()?.panes.includes(p)) return;
    l.looked = l.edge;
    try {
      const { data } = await ask('cdp', { id: p.id, m: 'Page.captureScreenshot', p: { format: 'jpeg', quality: 60, optimizeForSpeed: true } });
      const img = new Image(); img.src = `data:image/jpeg;base64,${data}`; await img.decode();
      const n = l.edge.length, g = h('canvas', { width: 1, height: n }).getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 4, img.height, 0, 0, 1, n);
      const d = g.getImageData(0, 0, 1, n).data;
      l.look = Array.from({ length: n }, (_, i) => [...d.slice(i * 4, i * 4 + 3)]);
      if (l.foot?.length) { const m = l.foot.length, u = h('canvas', { width: m, height: 1 }).getContext('2d', { willReadFrequently: true }); u.imageSmoothingQuality = 'high'; u.drawImage(img, 0, img.height - 4, img.width, 4, 0, 0, m, 1); const e = u.getImageData(0, 0, m, 1).data; l.under = Array.from({ length: m }, (_, i) => [...e.slice(i * 4, i * 4 + 3)]); }
      if (cur()?.panes.includes(p)) skin();
    } catch { /* the page went away */ }
  }, 260);
}
/** Mean colour of a picture, its liveliest colour, and how bright it is. */
async function tone(src, lively) {
  const img = new Image(); img.src = src; await img.decode();
  const c = h('canvas', { width: 12, height: 12 }), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, 12, 12);
  const d = g.getImageData(0, 0, 12, 12).data; let r = 0, v = 0, b = 0, n = 0, light = 0, m = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255; if (a < .3) continue;
    const s = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]), k = lively ? a * (s / 255) ** 2 + 1e-4 : a;
    r += d[i] * k; v += d[i + 1] * k; b += d[i + 2] * k; n += k; light += (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) * a; m += a;
  }
  return { c: [r, v, b].map(x => Math.round(x / (n || 1))), light: light / (m || 1), full: m / 144 };
}
export const tones = new Map(); // host -> the colour and brightness of its icon

const HUES = ['#1b4dff', '#ee3f2b', '#d98a00', '#159a6c', '#7a4be0', '#0a8fb5', '#c2407e'];
const fine = new Map(); // address and size -> that icon drawn for exactly that many points
/** The browser shrinks a large picture into a blur, so the icon is drawn once at the very size it is shown in. A drawing needs none of it. */
async function hone(img, src) {
  const px = Math.round(img.clientWidth * devicePixelRatio), w = img.naturalWidth, z = img.naturalHeight;
  if (!px || !w || !z || Math.max(w, z) <= px) return;
  const k = `${src}|${px}`;
  if (!fine.has(k)) {
    if (fine.size > 500) fine.clear();
    fine.set(k, (async () => {
      const b = await (await fetch(src)).blob();
      if (/svg/.test(b.type)) return null;
      const s = px / Math.max(w, z), m = await createImageBitmap(img, { resizeWidth: Math.max(1, Math.round(w * s)), resizeHeight: Math.max(1, Math.round(z * s)), resizeQuality: 'high' }), c = h('canvas', { width: m.width, height: m.height });
      c.getContext('2d').drawImage(m, 0, 0); m.close();
      return c.toDataURL();
    })().catch(() => null));
  }
  const at = await fine.get(k);
  if (at) { fine.set(k, at); img.onload = null; img.src = at; }
}
/** Sites on the home page whose icon is small or missing are asked for a better one, once a week at most. */
const asked = JSON.parse(localStorage.getItem('icons') ?? '{}');
function better(url, host) {
  if (secret() || Date.now() - (asked[host] ?? 0) < 6048e5) return;
  asked[host] = Date.now(); localStorage.setItem('icons', JSON.stringify(asked));
  ask('icon', { url }).then(() => { iconRev.set(host, Date.now()); tones.delete(host); for (const b of document.querySelectorAll('.tile .fav')) if (b.host === host) b.replaceWith(fav(url, false, b.px)); }, () => {});
}
export function fav(url, load, px = 16) {
  const e = h('span', { class: `fav${load ? ' load' : ''}` });
  if (!isWeb(url)) { e.append(url === 'ship:start' ? icon('home') : icon(PAGES[url.slice(5)]?.[1] ?? 'plus')); return e; }
  const host = hostOf(url);
  if (/^[\d.:[\]]+$|^localhost/.test(host)) { e.append(icon('globe')); return e; }
  const letter = () => h('span', { class: 'ltr', style: `background:${HUES[[...host].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length]}` }, (host[0] ?? '?').toUpperCase());
  const src = `icon/${encodeURIComponent(host)}?${iconRev.get(host) ?? 0}`, done = fine.get(`${src}|${Math.round(px * devicePixelRatio)}`), tile = px > 20;
  const img = h('img', { src: typeof done === 'string' ? done : src, alt: '', draggable: false, onerror: () => { img.replaceWith(letter()); if (tile) better(url, host); } });
  e.host = host; e.px = px;
  if (typeof done !== 'string') img.onload = () => { hone(img, src); if (tile && img.naturalWidth < 48) better(url, host); };
  // Dark icons get a light plate in dark themes, and white ones a dark plate in light themes, so they can be seen at all.
  const plate = () => { const t = tones.get(host); e.classList.toggle('dim', t.light < 74); e.classList.toggle('glare', t.light > 226 && t.full < .85); };
  if (tones.has(host)) plate(); else tone(src, true).then(t => { tones.set(host, t); plate(); if (hostOf(curPane()?.url ?? '') === host) skin(); }, () => {});
  e.append(img);
  return e;
}
export const iconRev = new Map();
