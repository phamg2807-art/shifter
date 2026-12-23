// The bridge to the host, and small tools every part uses.
import { icon } from './icons.js';

const wv = chrome.webview;
let reqId = 0;
const waits = new Map();
export const post = (c, o = {}) => wv.postMessage({ c, ...o });
export const ask = (c, o = {}) => new Promise((ok, no) => { const r = ++reqId; waits.set(r, [ok, no]); post(c, { ...o, r }); });
/** Answers go to whoever asked; everything else the host says goes to `f`. */
export const listen = f => wv.addEventListener('message', ({ data: m }) => {
  if (!m.r) return f(m);
  const w = waits.get(m.r); waits.delete(m.r); 'e' in m ? w?.[1](m.e) : w?.[0](m.v);
});

export const $ = (s, e = document) => e.querySelector(s);
export const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (k.startsWith('aria-')) { e.setAttribute(k, v); continue; }
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false));
  return e;
};
export const ib = (n, title, onclick, cls = '') => h('button', { class: `ib ${cls}`, title, 'aria-label': title, onclick }, icon(n));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const size = b => b >= 1e9 ? `${(b / 1073741824).toFixed(1)} GB` : b >= 1e6 ? `${(b / 1048576).toFixed(b < 1e7 ? 1 : 0)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
export const hostOf = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };
export const isWeb = u => !u.startsWith('ship:');
export const when = s => new Date(s * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
/** An SVG element, as `h` is for HTML. */
export const shape = (tag, attrs, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
/** A small line of up to sixty points, ending at the right edge. `top` is the value at full height. */
export function spark(points, top) {
  const n = 60, max = top ?? Math.max(1, ...points) * 1.15;
  const s = shape('svg', { viewBox: '0 0 100 30', preserveAspectRatio: 'none', 'aria-hidden': true }), at = (v, i) => `${((i + n - points.length) / (n - 1) * 100).toFixed(2)} ${(28 - Math.min(1, v / max) * 25).toFixed(2)}`, d = points.map(at).join('L');
  if (points.length > 1) s.append(shape('path', { d: `M${((n - points.length) / (n - 1) * 100).toFixed(2)} 30L${d}L100 30z`, class: 'fillx' }), shape('path', { d: `M${d}`, class: 'strokex' }));
  return s;
}
/** What a list says while it has nothing: a drawing, what is missing, what to do about it. */
export const empty = (i, title, hint, ...kids) => h('div', { class: 'empty' }, icon(i), h('b', {}, title), hint ? h('p', {}, hint) : null, kids);
/** One of a row of buttons was pressed: it alone shows as chosen. */
export const pressed = ({ currentTarget: b }) => [...b.parentNode.children].forEach(x => x.setAttribute('aria-pressed', x === b));
