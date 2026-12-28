// The address bar's list: commands, sums, tabs, marks, history and suggestions.
import { tr, LANG, LOCALE } from './words.js';
import { icon } from './icons.js';
import { $, isWeb, h, clamp, hostOf, ask } from './base.js';
import { set, save, pace, curPane, title, has, plain, ENGINES, S, cur, secret, paneOf, closed } from './state.js';
import { newTab, reopen, splitNew, labBeside, devBeside, openPage, sleepAll, toggleFull, act, focusPage, openTab, go, toUrl, activate } from './tabs.js';
import { over, midX } from './hull.js';
import { fav } from './skin.js';
import { copyUrl, toggleRail, flipTheme } from './bar.js';
import { closeLayer, float, copied } from './float.js';
import { redraw } from './pages.js';
import { read } from './read.js';
import { newWindow } from './many.js';
import { overview, find } from './quick.js';
import { toggleDock } from './dock.js';
import { openSettings } from './settings.js';
import { goPrivate, PRIV } from './extra.js';
import { capture } from './crop.js';
import { tubeSheet } from './tube.js';
import { examPanel } from './study.js';
import { keySheet, pageCommands, pretty } from './keys.js';
import { homePanel } from './home.js';
import { askPage, addNote } from './lab.js';

/** The English name is also the id under which the user's own keys are kept. */
export const COMMANDS = () => [['Download this YouTube video', 'down', () => tubeSheet()], ['Reading mode', 'book', () => read(), 'F9'], ['New tab', 'plus', newTab, 'Ctrl+T'], ['New window', 'copy', () => newWindow(), 'Ctrl+N'], ['Reopen closed tab', 'back', reopen, 'Ctrl+Shift+T'], ['Tab overview', 'grid', overview, 'Ctrl+Shift+O'], ['Find in page', 'search', find, 'Ctrl+F'], ['Copy address', 'link', copyUrl, 'Ctrl+Shift+C'], ['Split view', 'split', splitNew, 'Ctrl+\\'], ['Open Lab beside this page', 'lab', labBeside, 'Ctrl+Shift+A'], ['Web panel at the side', 'side', toggleDock, 'Ctrl+Shift+B'], ['Fold the sidebar', 'side', toggleRail, 'Ctrl+B'], ['Dev Tools for this page', 'pulse', devBeside, 'Ctrl+Shift+I'], ['Lab', 'lab', () => openPage('lab')], ['History', 'clock', () => openPage('history'), 'Ctrl+H'], ['Bookmarks', 'book', () => openPage('marks')], ['Downloads', 'down', () => openPage('downloads'), 'Ctrl+J'], ['Settings', 'gear', () => openPage('settings'), 'Ctrl+,'], ['Extensions', 'puzzle', () => openPage('exts')], ['Import from another browser', 'down', () => openSettings('move')], ['Put all background tabs to sleep', 'moon', sleepAll], ['Open private tab', 'mask', () => goPrivate(), 'Ctrl+Shift+N'], ['Capture and crop this page', 'crop', () => capture(), 'Ctrl+Shift+S'], ['Enter exam mode', 'cap', examPanel, 'Ctrl+Shift+E'], ['Shortcut sheet', 'key', keySheet, 'Ctrl+/'], ['Full screen', 'full', toggleFull, 'F11'], ["Chromium's own DevTools", 'code', () => act('dev'), 'F12'], ['Personalize', 'home', () => homePanel()], ['Ask AI about this page', 'chat', () => askPage()], ['Switch between light and dark', 'moon', flipTheme], ['OLED look', 'moon', () => { set.theme = 'oled'; save('settings'); redraw(); }], ['Set up Shifter again', 'brush', () => openPage('hello')], ['Take a note on this page', 'edit', () => { const p = curPane(); addNote({ title: title(p), text: '', url: isWeb(p.url) ? p.url : '' }); openPage('lab'); }], ...pageCommands()]
  .filter(([t]) => (has('lab') || !/\bLab\b|Ask AI|note on this page/.test(t)) && (has('study') || t !== 'Enter exam mode') && (has('dev') || !/^Dev Tools/.test(t)))
  .map(([id, i, run, key]) => ({ id, text: tr(id), icon: i, run, first: key, key: set.combos?.[id] === undefined ? key : set.combos[id] && pretty(set.combos[id]) }));

/** Marks the part of a suggestion that the typed text matches. */
function hint(t, q) {
  const k = plain(q.trim()), flat = [...t].map(c => plain(c)[0] ?? ' ').join(''), i = k ? flat.indexOf(k) : -1, c = [...t];
  return i < 0 ? [t] : [c.slice(0, i).join(''), h('mark', {}, c.slice(i, i + k.length).join('')), c.slice(i + k.length).join('')];
}
/** Words that search one site directly: "yt lofi music". */
export const SITES = { yt: ['YouTube', 'https://www.youtube.com/results?search_query='], gh: ['GitHub', 'https://github.com/search?q='], wiki: ['Wikipedia', `https://${LANG}.wikipedia.org/w/index.php?search=`], map: ['Google Maps', 'https://www.google.com/maps/search/'], img: [tr('Google Images'), 'https://www.google.com/search?udm=2&q='], dich: [tr('Google Translate'), 'https://translate.google.com/?sl=auto&tl=vi&text='], hf: ['Hugging Face', 'https://huggingface.co/models?search='] };
export function omni(text, only, box) {
  if (!box && !only && text == null && document.body.classList.contains('home')) return focusPage();
  const p = curPane(), top = !box && set.seekAt !== 'mid', [x, w] = box ? [box.x, box.width] : [midX() - 320, 640];
  let rows = [], at = 0, turn = 0;
  const input = h('input', { value: text ?? (isWeb(p.url) ? p.url : ''), placeholder: only ? tr('Type a command, tab name or page') : tr('Search or enter an address'), spellcheck: false, 'aria-label': tr('Address'), role: 'combobox', 'aria-expanded': true });
  const list = h('ul', { role: 'listbox' });
  const wide = Math.min(w, innerWidth - (top ? 120 : 32)), e = h('div', { class: `glass omni${box ? ' at' : ''}`, style: `left:${clamp(x + w / 2 - wide / 2, top ? 52 : 8, innerWidth - wide - 8)}px;top:${box ? box.y : top ? 4 : clamp(innerHeight * .16, 56, 150)}px;width:${wide}px`, 'data-top': top ? '' : null }, h('div', { class: 'in' }, icon('search'), input), list);
  const pick = (r, beside) => { closeLayer(); r.run ? r.run() : beside ? openTab(r.url, { beside: true }) : go(curPane(), r.url); };
  const draw = () => {
    list.replaceChildren(...rows.map((r, i) => h('li', { class: 'sug', role: 'option', 'aria-selected': i === at, onpointermove: () => { if (at !== i) { at = i; mark(); } }, onclick: v => pick(r, v.ctrlKey) }, r.icon ? icon(r.icon) : fav(r.url), h('span', { class: 'm' }, hint(r.text, input.value), r.sub ? h('small', {}, r.sub) : null), h('span', { class: `k${r.key ? '' : ' go'}` }, r.key ?? 'Enter'))));
    over();
  };
  const mark = () => [...list.children].forEach((c, i) => c.setAttribute('aria-selected', i === at));
  const find = async first => {
    const q = first ? '' : input.value.trim(), n = ++turn, k = plain(q), hit = s => k.split(/\s+/).every(w => plain(s).includes(w));
    const cmds = COMMANDS().filter(c => q && (only ? hit(c.text) : q.length > 1 && ` ${plain(c.text)}`.includes(` ${k}`))), typed = q && !only ? [{ text: q, icon: toUrl(q).startsWith(ENGINES[set.engine][1]) ? 'search' : 'out', url: toUrl(q), sub: toUrl(q).startsWith(ENGINES[set.engine][1]) ? tr('Search with {0}', ENGINES[set.engine][0]) : tr('Open address') }] : [];
    const tabs = S.tabs.filter(t => t !== cur() && (t.ws !== PRIV || secret()) && t.panes.some(p => p.url !== 'ship:start') && (q || only) && hit(t.panes.map(p => `${title(p)} ${p.url}`).join(' '))).slice(0, only ? 8 : 3).map(t => ({ text: title(paneOf(t)), sub: tr('Go to tab'), url: paneOf(t).url, run: () => activate(t) }));
    if (q) tabs.push(...closed.filter(c => c.t.panes.some(p => isWeb(p.url) && hit(`${title(p)} ${p.url}`))).slice(only ? -4 : -1).reverse().map(c => ({ text: title(paneOf(c.t)), sub: tr('Reopen closed tab'), url: paneOf(c.t).url, run: () => reopen(c) })));
    const [, word, rest] = /^(\w+)\s+(.+)/.exec(q) ?? [], site1 = !only && Object.hasOwn(SITES, word ?? '') && SITES[word];
    const show = (more, base = []) => { const seen = new Set(); rows = [...base, ...more].filter(r => r.run || !seen.has(r.url) && seen.add(r.url)).slice(0, only ? 24 : 11); at = Math.min(at, Math.max(0, rows.length - 1)); draw(); };
    if (!q && !only) { const hs = await ask('hist', { q: '', best: true, n: 8 }); if (n === turn) show(hs.filter(v => v.url !== p.url).map(v => ({ text: v.title || v.url, sub: hostOf(v.url), url: v.url }))); return; }
    const row = v => ({ text: v.title || v.url, sub: hostOf(v.url), url: v.url }), found = await ask('seek', { q });
    if (n !== turn) return;
    const hs = found.hist.map(row), marks = found.marks.map(row), total = only ? null : found.sum;
    const smart = [total != null && { text: `= ${total.toLocaleString(LOCALE, { maximumFractionDigits: 10 })}`, icon: 'copy', sub: tr('Copy result'), run: () => { copied(String(total), tr('Result copied')); } }, site1 && { text: rest, sub: tr('Search {0}', site1[0]), url: site1[1] + encodeURIComponent(rest) }].filter(Boolean);
    const base = [...smart, ...typed, ...(only ? [] : cmds.slice(0, 1)), ...tabs, ...(only ? (q ? cmds : COMMANDS()) : []), ...marks];
    // The start of a site you know opens that site, not a search.
    const site = !only && /^[\w.-]{2,}$/.test(q) && hs.find(v => hostOf(v.url).startsWith(q.toLowerCase()));
    if (site && base[0] === typed[0] && typed[0].icon === 'search') base.unshift({ text: hostOf(site.url), sub: tr('Open page'), url: new URL(site.url).origin });
    show(hs, base);
    if (only || !set.suggest || secret() || q.length < 2 || /^[a-z-]+:|^localhost/i.test(q)) return;
    await new Promise(r => setTimeout(r, 120));
    if (n !== turn) return;
    const net = await ask('suggest', { q });
    if (n === turn && Array.isArray(net)) show([...hs.slice(0, 4), ...net.filter(s => s !== q).slice(0, 5).map(s => ({ text: s, icon: 'search', url: ENGINES[set.engine][1] + encodeURIComponent(s) }))], base);
  };
  input.oninput = () => { at = 0; find(); };
  input.onkeydown = v => {
    if (v.key === 'ArrowDown' || v.key === 'ArrowUp') { v.preventDefault(); at = (at + (v.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; mark(); list.children[at]?.scrollIntoView({ block: 'nearest' }); }
    else if (v.key === 'Enter' && !v.isComposing) { const q = input.value.trim(); if (rows[at]) pick(rows[at], v.altKey); else if (q) pick({ url: toUrl(q) }); }
  };
  // In the bar the field opens out of its own button, and the island draws in beside it.
  if (top) {
    const b = $('#seek').getBoundingClientRect(), o = parseFloat(e.style.left);
    document.documentElement.style.setProperty('--ox', `${o}px`);
    if (pace(1)) e.animate([{ clipPath: `inset(2px ${clamp(o + wide - b.right, 0, wide)}px calc(100% - 36px) ${clamp(b.left - o, 0, wide)}px round 19px)` }, { clipPath: 'inset(0 0 0 0 round 19px)' }], { duration: pace(300), easing: 'cubic-bezier(.2,.85,.2,1)' });
  }
  float(e, null);
  input.focus(); if (box) input.setSelectionRange(input.value.length, input.value.length); else input.select();
  // The address itself is selected: Enter keeps it until a suggestion is chosen.
  if (isWeb(p.url) && text == null) { at = -1; find(true); } else find();
}
