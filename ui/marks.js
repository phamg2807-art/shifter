// The bookmarks part of the library: find, edit, sort into folders, take along.
import { tr } from './words.js';
import { layout } from './hull.js';
import { h, ask, post, store, save, hostOf, fav, icon, ib, openTab, menu, form, toast, plain, render, empty } from './app.js';
import { spot, move, folders, sift } from './tree.js';
import { openSettings } from './settings.js';

export function marksPart(e) {
  const list = h('div', { class: 'marks' });
  let q = '';
  const shut = new Set(); // folders the user closed
  const keep = () => { save('marks'); draw(); layout(); };
  const where = (now, but) => [['', tr('Top level')], ...folders(store.marks).filter(([f]) => f !== but && !(but?.kids && folders([but]).some(x => x[0] === f))).map(([f, n], i) => [String(i), n, f])];
  const edit = m => {
    const all = where(m, m), [home] = m ? spot(store.marks, m) : [store.marks], now = all.find(x => x[2]?.kids === home)?.[0] ?? '', dir = m ? !!m.kids : false;
    form(m ? dir ? tr('Edit folder') : tr('Edit bookmark') : tr('New bookmark'), [{ k: 'title', label: tr('Name'), val: m?.title }, ...(dir ? [] : [{ k: 'url', label: tr('Address'), val: m?.url }]), { k: 'in', label: tr('Folder'), val: now, opts: all.map(([v, t]) => [v, t]) }], tr('Save'), v => {
      if (dir && !v.title) return tr('The folder needs a name');
      if (!dir) { if (!/^[a-z][a-z\d+.-]*:/i.test(v.url)) v.url = `https://${v.url}`; if (!URL.canParse(v.url) || /^javascript:/i.test(v.url)) return tr("This address isn't valid"); }
      const x = m ?? {}, to = all.find(o => o[0] === v.in)?.[2]?.kids ?? store.marks;
      x.title = v.title || hostOf(v.url); if (!dir) x.url = v.url;
      if (!m) to.push(x); else if (to !== home) { home.splice(home.indexOf(m), 1); to.push(m); }
      keep();
    });
  };
  const folder = () => form(tr('New folder'), [{ k: 'title', label: tr('Name') }], tr('Create'), v => { if (!v.title) return tr('The folder needs a name'); store.marks.unshift({ title: v.title, kids: [] }); keep(); });
  const drop = m => { const [l, i] = spot(store.marks, m); l.splice(i, 1); keep(); toast(tr('Deleted {0}', m.title || tr('bookmark')), tr('Undo'), () => { l.splice(i, 0, m); keep(); }); };
  const inside = m => m.kids.flatMap(k => k.kids ? inside(k) : [k]);
  const more = (m, at) => menu([m.kids ? { text: tr('Open all {0} pages', inside(m).length), icon: 'out', run: () => { const l = inside(m); if (l.length > 25) return toast(tr('The folder has more than 25 pages, open it in parts')); l.forEach(k => openTab(k.url, { back: true })); render(); } } : { text: tr('Open beside this page'), icon: 'split', run: () => openTab(m.url, { beside: true }) }, { text: tr('Edit'), icon: 'edit', run: () => edit(m) }, '-', { text: tr('Delete'), icon: 'x', warn: true, run: () => drop(m) }], at);

  // Dragging: the upper and lower edge of a row place beside it, the middle of a folder places inside.
  let held = null, mark = null;
  const zone = (ev, row, m) => { const r = row.getBoundingClientRect(), y = (ev.clientY - r.top) / r.height; return m.kids && y > .25 && y < .75 ? 'in' : y < .5 ? 'before' : 'after'; };
  const clear = () => { mark?.removeAttribute('data-drop'); mark = null; };
  const drags = (row, m) => q ? row : Object.assign(row, {
    draggable: true,
    ondragstart: ev => { held = m; ev.dataTransfer.setData('text/plain', m.url ?? m.title); ev.dataTransfer.effectAllowed = 'move'; row.classList.add('lift'); }, ondragend: () => { held = null; clear(); row.classList.remove('lift'); },
    ondragover: ev => { if (!held || held === m) return; ev.preventDefault(); if (mark !== row) clear(); mark = row; row.dataset.drop = zone(ev, row, m); },
    ondrop: ev => { ev.preventDefault(); ev.stopPropagation(); const x = held, w = zone(ev, row, m); clear(); if (x && move(store.marks, x, m, w)) keep(); },
  });
  const node = m => {
    const real = m.from ?? m, tail = [ib('edit', tr('Edit, open, delete'), b => more(real, b.currentTarget)), ib('x', tr('Delete {0}', m.title || m.url), () => drop(real))];
    if (!m.kids) return drags(h('div', { class: 'li', oncontextmenu: ev => { ev.preventDefault(); ev.stopPropagation(); more(real, ev); } }, fav(m.url), h('button', { class: 'm', title: m.url, onclick: v => openTab(m.url, { back: v.ctrlKey }) }, m.title || m.url), h('small', { class: 'cutoff' }, hostOf(m.url)), ...tail), real);
    const open = !!q || !shut.has(real);
    return h('div', { class: 'dir' }, drags(h('div', { class: 'li' }, h('button', { class: 'm', 'aria-expanded': open, onclick: () => { shut.has(real) ? shut.delete(real) : shut.add(real); draw(); } }, h('i', { class: 'turn' }, icon('chev')), icon('folder'), h('b', {}, m.title || tr('Unnamed'))), h('small', {}, tr('{0} {0|page|pages}', inside(m).length)), ...tail), real), open ? h('div', { class: 'kids' }, m.kids.map(node)) : null);
  };
  function draw() {
    const k = plain(q), l = k ? sift(store.marks, m => plain(`${m.title} ${m.url ?? ''}`).includes(k)) : store.marks;
    list.replaceChildren(...(l.length ? l.map(node) : [k ? empty('search', tr('No bookmarks match'), tr('Search by page name or address.')) : empty('star', tr('No pages saved yet'), tr('Click the star in the address bar to save the current page, or bring bookmarks over from your old browser.'), h('button', { class: 'btn', onclick: () => openSettings('move') }, tr('Import from another browser')))]));
  }
  const take = async () => {
    if (!store.marks.length) return toast(tr('No bookmarks yet'));
    try { const path = await ask('markfile', { marks: store.marks, day: new Date().toLocaleDateString('sv') }); toast(tr('Exported to {0}', path), tr('Open folder'), () => post('file', { path, show: true })); } catch (x) { toast(String(x)); }
  };
  e.append(list);
  draw();
  return { hint: tr('Search bookmarks'), find: k => { q = k; draw(); }, acts: [h('button', { class: 'btn', onclick: v => menu([{ text: tr('New bookmark'), icon: 'book', run: () => edit() }, { text: tr('New folder'), icon: 'folder', run: folder }, '-', { text: tr('Export to a file for other browsers'), icon: 'out', run: take }], v.currentTarget) }, icon('plus'), tr('Add'))] };
}
