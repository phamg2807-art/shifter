// Downloads: the button on the bar, the panel under it, and the rows the library shows as well.
import { tr } from './words.js';
import { $, h, ask, post, ib, size, when, shape, hostOf } from './base.js';
import { dls, findPane, closed, set, save } from './state.js';
import { openPage, openTab, closePane, kill } from './tabs.js';
import { over } from './hull.js';
import { drawBar } from './bar.js';
import { float, toast, closeLayer } from './float.js';
import { render } from './pages.js';
import { tubeGet } from './tube.js';

export const nameOf = p => p.split(/[\\/]/).pop();
const KINDS = [['pic', /^(png|jpe?g|gif|webp|avif|svg|psd|heic|bmp)$/], ['film', /^(mp4|mkv|webm|mov|avi|mp3|m4a|flac|wav|ogg)$/], ['doc', /^(pdf|docx?|txt|md|pptx?|xlsx?|csv|epub)$/], ['pack', /^(zip|rar|7z|tar|gz|iso)$/], ['app', /^(exe|msi|apk|dmg|appx|bat)$/]];
/** A small sheet with the kind of the file written on it. */
export const sheet = p => { const x = /\.([a-z\d]{1,5})$/i.exec(nameOf(p))?.[1].toLowerCase() ?? ''; return h('i', { class: `kind k-${KINDS.find(([, r]) => r.test(x))?.[0] ?? ''}`, 'aria-hidden': true }, x || '?'); };

export const openFile = async (path, show) => { if (!await ask('file', { path, show })) toast(tr('{0} is no longer there', nameOf(path))); };
export const openFolder = async () => post('file', { path: (await ask('prefs')).folder });

/** 26: cancelled by the user, 28: paused. */
const stage = d => d.state === 0 ? 'on' : d.state === 2 || !('state' in d) ? 'done' : d.why === 28 ? 'held' : d.why === 26 ? 'gone' : 'cut';
export const running = () => [...dls.values()].filter(d => ['on', 'held', 'cut'].includes(stage(d)));
export const busy = () => [...dls.values()].filter(d => d.state === 0);

/** Bytes a second over the last few seconds, falling by itself when nothing arrives any more. */
export function speed(seen, now) {
  const [t, got] = seen[0] ?? [now, 0], span = now - t;
  return span < 400 ? 0 : (seen.at(-1)[1] - got) * 1000 / span;
}
const pace = d => speed(d.seen, performance.now());
/** Time left in the largest unit that says enough. */
export const left = s => s < 60 ? tr('{0} s left', Math.max(1, Math.round(s))) : s < 3600 ? tr('{0} min left', Math.round(s / 60)) : tr('{0} h {1} min left', Math.floor(s / 3600), Math.round(s % 3600 / 60));
function words(d) {
  const k = stage(d), of = d.all > 0 ? tr('{0} of {1}', size(d.got), size(d.all)) : size(d.got ?? 0);
  if (k === 'done') return `${size(d.size ?? d.got)}, ${hostOf(d.url) || when(d.at ?? Date.now() / 1000)}`;
  if (k !== 'on') return `${k === 'held' ? tr('Paused') : tr('Interrupted')}, ${of}`;
  if (d.all > 0 && d.got >= d.all) return tr('Finishing');
  const v = pace(d);
  return [of, v > 0 && `${size(v)}/s`, v > 0 && d.all > 0 && left((d.all - d.got) / v)].filter(Boolean).join(', ');
}
const send = (d, a) => post('dl', { key: d.key, a });
const drop = d => { send(d, 'cancel'); if (d.state || d.tube) { dls.delete(d.key); changed(); } };
const again = d => { if (d.key) dls.delete(d.key); d.tube ? tubeGet({ ...d.tube, priv: d.priv }) : openTab(d.url); changed(); };
const forget = async d => { if (d.key) dls.delete(d.key); await ask('dlsdel', { path: d.path }); await past(); changed(); };

/** A finished file goes with the pointer into a folder, another app or the page. The host carries it, as only Windows can hand a file over. */
function pull(v, path) {
  const ends = ['pointerup', 'pointercancel'], end = () => { removeEventListener('pointermove', go); ends.forEach(k => removeEventListener(k, end)); };
  const go = m => { if (Math.hypot(m.clientX - v.clientX, m.clientY - v.clientY) < 6) return; end(); closeLayer(); post('carry', { path }); };
  addEventListener('pointermove', go); ends.forEach(k => addEventListener(k, end));
}
/** One file. `tell` brings the numbers up to date without building the row anew. */
export function fileRow(d) {
  const k = stage(d), line = h('small', { class: `num cutoff${k === 'cut' ? ' bad' : ''}` }), fill = h('i'), done = k === 'done';
  const e = h('div', { class: `dl ${k}`, onpointerdown: v => done && !v.button && !v.target.closest('.ib') && pull(v, d.path) }, sheet(d.path),
    done ? h('button', { class: 'm', title: d.path, onclick: () => { closeLayer(); openFile(d.path); } }, h('b', { class: 'cutoff' }, nameOf(d.path)), line) : h('div', { class: 'm' }, h('b', { class: 'cutoff', title: d.path }, nameOf(d.path)), line, h('span', { class: 'barx' }, fill)),
    k === 'on' && d.tube ? null : k === 'on' ? ib('pause', tr('Pause'), () => send(d, 'pause')) : done ? ib('folder', tr('Show in folder'), () => { closeLayer(); openFile(d.path, true); }) : d.more ? ib('play', tr('Resume'), () => send(d, 'resume')) : ib('reload', tr('Download again'), () => again(d)),
    done ? ib('x', tr('Take off the list'), () => forget(d), 'late') : ib('x', tr('Cancel download'), () => drop(d)));
  e.tell = n => { line.textContent = words(n); if (!done) { fill.style.width = n.all > 0 ? `${100 * n.got / n.all}%` : ''; fill.classList.toggle('free', !(n.all > 0) && k === 'on'); } };
  e.tell(d);
  return e;
}
/** Keeps a list of rows in step with its files: rows stay, and only their numbers change, until a file moves on. */
export function rowsIn(box) {
  let rows = new Map(), was = '';
  return list => {
    const ids = list.map(d => `${d.key ?? d.path} ${stage(d)} ${d.more}`), next = new Map(list.map((d, i) => [ids[i], rows.get(ids[i]) ?? fileRow(d)]));
    list.forEach((d, i) => next.get(ids[i]).tell(d));
    rows = next;
    if (was === (was = ids.join('|'))) return false;
    box.replaceChildren(...rows.values());
    return true;
  };
}

// ---------------------------------------------------------------- on the bar
let kept = [], fresh = false, draw = null;
/** Files of earlier days come from the host, which also remembers them after Shifter is closed. */
export const past = async () => (kept = await ask('dls'));
const lists = new Set();
/** Whoever shows downloads is told when they change. */
export const onDown = f => { lists.add(f); return () => lists.delete(f); };
/** Files that were not whole yet are written down, so closing Shifter in the middle of one does not lose it. */
let cuts = '';
const keepCuts = () => {
  const l = running().filter(d => !d.priv && !d.tube && /^https?:/.test(d.url)).map(d => ({ key: `cut ${d.path}`, path: d.path, url: d.url, got: d.got, all: d.all })), now = l.map(d => d.key).join('|');
  if (now !== cuts) { cuts = now; set.cuts = l; save('settings'); }
};
export function cutsBack() { for (const d of set.cuts ?? []) dls.set(d.key, { ...d, state: 1, why: 99, more: false, seen: [] }); cuts = (set.cuts ?? []).map(d => d.key).join('|'); }
const changed = () => { keepCuts(); drawBar(); draw?.(); lists.forEach(f => f()); };

export const share = l => { const all = l.reduce((a, d) => a + Math.max(d.all, 0), 0); return all > 0 && l.every(d => d.all > 0) ? l.reduce((a, d) => a + d.got, 0) / all : 0; };
/** The ring around the button: how far all files are together. A number takes the arrow's place when there are several. */
const turn = b => { const l = busy(), k = share(l), v = $('.loop .v', b); if (!v) return; v.style.strokeDashoffset = 1 - (k || .28); v.parentNode.classList.toggle('free', !k); };
/** There while a file is on its way, and for a day after the last one. */
export function dlButton() {
  const n = busy().length;
  if (!dls.size && !set.dlStay && !(kept[0]?.at > Date.now() / 1000 - 86400)) return '';
  const b = ib('down', n ? tr('Downloading {0} {0|file|files} (Ctrl+J)', n) : tr('Downloads (Ctrl+J)'), e => downPanel(e.currentTarget), `dlb${n ? ' on' : fresh ? ' fresh' : ''}`);
  b.setAttribute('aria-haspopup', 'dialog');
  if (n) { b.append(shape('svg', { class: 'loop', viewBox: '0 0 32 32', 'aria-hidden': true }, shape('circle', { cx: 16, cy: 16, r: 13.5 }), shape('circle', { class: 'v', cx: 16, cy: 16, r: 13.5, pathLength: 1 }))); turn(b); }
  if (n > 1) { b.classList.add('many'); b.append(h('span', { class: 'num' }, n)); }
  return b;
}
function downPanel(at) {
  if ($('#layer .downs')) return closeLayer();
  fresh = false; drawBar();
  at = $('#bar .dlb') ?? at;
  const head = h('h3', { class: 'grow' }), sum = h('small', { class: 'num' }), all = h('button', { class: 'btn' }), box = h('div', { class: 'list' }), sync = rowsIn(box);
  const tell = () => {
    const act = running().reverse(), mine = new Set([...dls.values()].map(d => d.path)), on = busy(), held = act.filter(d => stage(d) === 'held'), stops = on.filter(d => !d.tube);
    const old = [...[...dls.values()].filter(d => stage(d) === 'done').reverse(), ...kept.filter(d => !mine.has(d.path))].filter((d, i, l) => l.findIndex(x => x.path === d.path) === i);
    const v = on.reduce((a, d) => a + pace(d), 0), rest = on.reduce((a, d) => a + Math.max(0, d.all - d.got), 0);
    head.replaceChildren(on.length ? tr('Downloading {0} {0|file|files}', on.length) : tr('Downloads'), sum);
    sum.textContent = on.length > 1 && v > 0 ? `${size(v)}/s, ${left(rest / v)}` : '';
    all.hidden = act.length < 2 || !stops.length && !held.length;
    all.textContent = stops.length ? tr('Pause all') : tr('Resume all');
    all.onclick = () => (stops.length ? stops : held).forEach(d => send(d, stops.length ? 'pause' : 'resume'));
    if (sync([...act, ...old.slice(0, Math.max(4, 12 - act.length))])) over();
  };
  const e = h('div', { class: 'glass panel downs', role: 'dialog', 'aria-label': tr('Downloads') }, h('div', { class: 'row' }, head, all), box,
    h('div', { class: 'row foot2' }, h('button', { class: 'btn', onclick: () => { closeLayer(); openPage('downloads'); } }, tr('All downloads')), h('button', { class: 'btn', onclick: () => { closeLayer(); openFolder(); } }, tr('Open folder'))));
  tell();
  float(e, at, { focus: false });
  e.tabIndex = -1; e.focus();
  draw = () => e.isConnected ? tell() : void (draw = null);
  past().then(draw);
  // Without news from the host the speed still has to fall.
  const clock = setInterval(() => e.isConnected ? tell() : clearInterval(clock), 1000);
}

// ---------------------------------------------------------------- from the host
export function downTold(m) {
  const old = dls.get(m.key), now = performance.now(), name = nameOf(m.path);
  m.seen = [...(old?.seen ?? []).filter(([t], i, l) => now - t < 4000 || i === l.length - 1), [now, m.got]];
  // The engine starts a broken download over by itself.
  if (!old) for (const [k, d] of dls) if (d.url === m.url && d.path !== m.path && d.state === 0 && d.why) dls.delete(k);
  for (const [k, d] of dls) if (typeof k === 'string' && d.url === m.url) dls.delete(k);
  dls.set(m.key, m);
  if (m.bare) leaveBare(m.bare);
  const moved = old?.state !== m.state || old.more !== m.more || old.why !== m.why;
  if (old && moved && !$('#layer .downs')) {
    if (stage(m) === 'cut') m.err ? toast(m.err) : toast(tr('Download of {0} was interrupted', name), tr('View'), () => openPage('downloads'));
    if (m.state === 2) { fresh = true; toast(tr('Downloaded {0}', name), tr('Open'), () => openFile(m.path)); }
  }
  if (!moved) { const b = $('#bar .dlb'); if (b) turn(b); draw?.(); lists.forEach(f => f()); return; }
  changed();
  if (!old) $('#bar .dlb')?.classList.add('come');
  if (m.state === 2) past().then(changed);
}
/** A tab that only held a link to a file has nothing to show: it closes, or goes home when it is the user's own. */
function leaveBare(id) {
  const [t, p] = findPane(id);
  if (!t) return;
  if (t.from && t.panes.length === 1) { closePane(t, p); if (closed.at(-1)?.t.panes[0].url === p.url) closed.pop(); return; }
  kill(p);
  Object.assign(p, { url: 'ship:start', title: '' });
  render();
}
