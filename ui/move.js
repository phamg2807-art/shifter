// Bringing data over from other browsers. Everything that can go wrong is found out before Shifter restarts, never after.
import { tr, LOCALE } from './words.js';
import { layout } from './hull.js';
import { h, ask, post, save, set, store, info, S, ib, float, closeLayer, over, redraw, allMarks, uid, saved, secret, toast } from './app.js';

const num = n => n.toLocaleString(LOCALE);
/** Bookmarks, history, notes and tabs: read while both browsers stay open. Returns what came over, in words. */
async function take(s) {
  const r = await ask('import', { from: s.id });
  const have = new Set(allMarks().map(m => m.url)), fresh = l => l.map(m => m.kids ? { ...m, kids: fresh(m.kids) } : m).filter(m => m.kids ? m.kids.length : !have.has(m.url));
  const marks = fresh(r.marks), old = new Set(store.notes.map(n => n.title + n.text)), notes = r.notes.filter(n => !old.has(n.title + n.text));
  if (marks.length) { store.marks.push(...marks); save('marks'); layout(); }
  if (notes.length) { store.notes.push(...notes.map(n => ({ id: uid(), at: Date.now(), ...n }))); save('notes'); }
  const open = new Set(S.tabs.flatMap(t => t.panes.map(p => p.url))), tabs = r.tabs.filter(t => !open.has(t.url) && open.add(t.url));
  S.tabs.push(...tabs.map(t => ({ id: uid(), ws: secret() ? S.ws[0].id : S.cur, pin: t.pinned, panes: [{ id: uid(), url: t.url, title: t.title }], focus: 0, x: .5, y: .5 })));
  set.welcomed = true; save('settings'); save();
  const got = [[allMarks(marks).length, tr('bookmark')], [r.hist, tr('history pages')], [r.cookies ?? 0, 'cookie'], [notes.length, tr('notes')], [tabs.length, 'tab']].filter(x => x[0]).map(([n, t]) => `${num(n)} ${t}`).join(', ');
  return [got ? tr('Imported {0}.', got) : tr('Nothing new to import.'), ...r.errors].join(' ');
}
/** Restarts Shifter to move sealed data, once everything has been checked. */
export function restart(what) { S.imported = true; post('save', { k: 'settings', v: set }); post('save', { k: 'state', v: saved() }); post('sealed', what); }

/** In the first run nothing restarts at once: what needs a restart is noted in `later` and done when the user goes in. */
export function moveView(later) {
  const box = h('div', { class: 'move' }), body = h('div'), list = info.sources ?? [];
  const row = (t, s, b) => { const say = h('small', {}, s); const e = h('div', { class: 'opt' }, h('div', {}, t, say), b); e.say = x => { say.textContent = x; over(); }; return e; };
  const btn = (t, run, c = '') => h('button', { class: `btn ${c}`, onclick: b => run(b.currentTarget) }, t);
  const show = async s => {
    [...pick.children].forEach((b, i) => b.setAttribute('aria-pressed', list[i] === s));
    const open = row(s.fox ? tr('Bookmarks, history, tabs, cookies') : tr('Bookmarks, history, tabs{0}', s.id === 'vivaldi' ? tr(', notes') : ''), tr('Nothing needs closing. Importing again makes no duplicates.'), btn(tr('Import'), async b => {
      b.disabled = true; open.say(tr('Importing'));
      try { open.say(await take(s)); } catch (x) { open.say(String(x)); }
      b.disabled = false; b.textContent = tr('Import again'); redraw();
    }, 'go'));
    body.replaceChildren(open);
    if (s.fox) return over();
    const booked = () => { go.disabled = false; go.textContent = tr("Don't bring"); sealed.say(tr('Planned. This part comes over when you click Enter Shifter, and Shifter restarts once.')); };
    const go = btn(tr('Import'), async b => {
      if (later?.from === s.id) { delete later.from; return show(s); }
      const c = await ask('check', { from: s.id });
      if (!c.ok) { b.remove(); return sealed.say(c.why); }
      if (c.busy && b.dataset.shut !== '1') { b.dataset.shut = '1'; b.textContent = tr('Close {0} and import', s.name); return sealed.say(tr('{0} is open and holding its data. Save your work there before closing it.', s.name)); }
      b.disabled = true;
      if (c.busy) {
        sealed.say(tr('Waiting for {0} to close', s.name));
        await ask('shut', { from: s.id });
        if ((await ask('check', { from: s.id })).busy) { b.disabled = false; return sealed.say(tr('{0} is still running in the background. Quit it from its icon near the clock, then click again.', s.name)); }
      }
      if (later) { later.from = s.id; return booked(); }
      sealed.say(tr('Restarting Shifter')); restart({ from: s.id });
    });
    const sealed = row(tr('Cookies, passwords, forms'), tr('Checking'), go);
    go.hidden = true; body.append(sealed);
    if (later?.from === s.id) { go.hidden = false; booked(); return over(); }
    const c = await ask('check', { from: s.id });
    if (!sealed.isConnected) return;
    if (c.ok) { go.hidden = false; sealed.say(tr("Copied as it is, still encrypted. Shifter doesn't read it.{0}{1}", later ? '' : tr(' Shifter restarts once by itself.'), c.bound ? tr(" The part {0} locks to itself can't come over.", s.name) : '')); } else { go.remove(); sealed.say(c.why); }
    over();
  };
  const pick = h('div', { class: 'seg wrapseg', role: 'group', 'aria-label': tr('Browser') }, list.map(s => h('button', { onclick: () => show(s) }, s.name)));
  const file = row(tr('Passwords from a CSV file'), tr('Every browser and password manager can export this file.'), btn(tr('Choose file'), async b => {
    if (b.dataset.path && later) { later.csv = b.dataset.path; b.disabled = true; b.textContent = tr('Planned'); return file.say(tr('Passwords come over when you click Enter Shifter.')); }
    if (b.dataset.path) { b.disabled = true; file.say(tr('Restarting Shifter')); return restart({ csv: b.dataset.path }); }
    const [path] = await ask('files', { exts: '.csv' });
    if (!path) return;
    try { const n = await ask('csv', { path }); if (!n) return file.say(tr('This file has no passwords.')); b.dataset.path = path; b.textContent = tr('Import'); b.classList.add('go'); file.say(tr('{0} {0|password|passwords}. Names already in Shifter are kept as they are.{1}', num(n), later ? '' : tr(' Shifter restarts once by itself.'))); } catch (x) { file.say(String(x)); }
  }));
  box.append(list.length ? pick : h('p', { class: 's' }, tr('No other browsers were found on this computer.')), body, file);
  if (list.length) show(list[0]);
  return box;
}
export const importAll = () => { float(h('div', { class: 'glass modal movebox', role: 'dialog', 'aria-label': tr('Import data') }, h('div', { class: 'row' }, h('h3', { class: 'grow' }, tr('Bringing data into Shifter')), ib('x', tr('Close (Esc)'), closeLayer)), moveView()), null, { focus: false }); };
/** What the sealed import did, told once after the restart. */
export function told() {
  const r = store.import_sealed ?? {}, n = [[r.cookies, 'cookie'], [r.logins, tr('passwords')], [r.forms, tr('form entries')]].filter(x => x[0]).map(([n, t]) => `${num(n)} ${t}`).join(', ');
  toast(r.errors?.length ? tr('Import incomplete: {0}', r.errors.join('; ')) : r.csv ? tr('{0}. Delete the CSV file, because the passwords in it are not encrypted', n ? tr('Imported {0}', n) : tr('Every name in the file is already here')) : n ? tr('Imported {0}{1}', n, r.from ? tr(' from {0}', r.from) : '') : tr('Nothing new to import'));
}
