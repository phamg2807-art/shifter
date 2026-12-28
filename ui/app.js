// Starts the interface: tabs, panes, address bar and Shifter's own pages. The Rust host owns the web views.
// Every other file takes what it needs of the parts below from here.
export * from './icons.js';
export * from './base.js';
export * from './state.js';
export * from './tabs.js';
export * from './hull.js';
export * from './skin.js';
export * from './side.js';
export * from './bar.js';
export * from './float.js';
export * from './omni.js';
export * from './pages.js';
export * from './history.js';
export * from './events.js';
import { tr } from './words.js';
import { $, ask, post } from './base.js';
import { cur, info, win, S, set, store, save, has, intro } from './state.js';
import { openTab, takeTabs, toUrl, openPage } from './tabs.js';
import { layout, geo, sideW, over } from './hull.js';
import { drawBar } from './bar.js';
import { toast } from './float.js';
import { drawPages, render } from './pages.js';
import { told } from './move.js';
import { startLab } from './lab.js';
import { freshen } from './ext.js';
import { renewStart, usual } from './renew.js';
import { sweep } from './studio.js';
import { past, cutsBack } from './down.js';

addEventListener('resize', () => { if (cur()) { drawPages(); layout(false); drawBar(); } });
addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea,.msgs,.log')) e.preventDefault(); });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); const u = e.dataTransfer.getData('text/uri-list'); if (u && !e.target.closest('.col')) openTab(u.split('\n')[0].trim()); });

/** The host puts one line on the first page of a run (shell.rs). It goes once it could be read and what lies under it is drawn. */
function welcome(now) {
  const e = $('#greet');
  if (!e) return;
  const root = document.documentElement;
  const end = () => {
    if (e.classList.contains('bye')) return;
    e.classList.add('bye');
    // The line lifts away, its ground clears, and the browser comes forward from just behind it.
    if (!now && !intro()) { root.classList.add('arrive'); setTimeout(() => root.classList.remove('arrive'), 1300); }
    setTimeout(() => { e.remove(); over(); }, now ? 0 : 900);
  };
  if (now) return end();
  over(); e.onclick = end; addEventListener('keydown', end, { once: true });
  setTimeout(end, Math.max(500, (set.motion === 'off' ? 900 : 2000) - performance.now()));
}

const init = await ask('ready');
Object.assign(info, init);
win.awake = !init.hidden;
if (init.kv.state?.ws?.length) Object.assign(S, init.kv.state);
// Workspaces saved before they had icons and colours.
for (const w of S.ws) if (!w.icon) Object.assign(w, { main: { icon: 'home', tint: 'sea' }, lab: { icon: 'lab', tint: 'iris' }, fun: { icon: 'play', tint: 'coral' } }[w.id] ?? { icon: 'globe', tint: 'mist' });
Object.assign(set, init.kv.settings);
// Until 0.6.0 an hour was the usual, and saved for everyone.
if (!set.lean) { set.lean = true; if (set.drop === 60) set.drop = 15; save('settings'); }
// Commands that got another name keep the key the user gave them.
if (/[^\x00-\x7f]/.test(Object.keys(set.combos ?? {}).join())) { // they were kept under Vietnamese names until 0.4
  const old = new Map(Object.entries((await import('./vi.js')).default).map(([en, vi]) => [vi, en]));
  set.combos = Object.fromEntries(Object.entries(set.combos).map(([k, v]) => [old.get(k) ?? k, v])); save('settings');
}
// A space that still has the name it was made with goes along with the language.
const FIRST = { 'Chính': 'Main', 'Lab AI': 'AI Lab', 'Học': 'Study', 'Rạp': 'Cinema', 'Xưởng AI': 'AI Lab', 'Học tập': 'Study', 'Xem phim': 'Cinema' }; // the last three: names given by older versions
for (const w of S.ws) { const en = FIRST[w.name] ?? Object.values(FIRST).find(n => n === w.name); if (en) w.name = tr(en); }
for (const k of ['marks', 'notes', 'tasks', 'jobs', 'autos', 'chat', 'chats', 'flows', 'cards']) if (Array.isArray(init.kv[k])) store[k] = init.kv[k];
if (init.kv.study) store.study = init.kv.study;
store.import_sealed = init.kv.import_sealed;
for (const w of S.ws) w.mode ??= { lab: 'lab', play: 'cinema' }[w.icon] ?? 'web';
if (set.home && 'next' in set.home) set.home = { back: set.home.back }; // the first home page had more parts
win.max = init.max;
geo.side = sideW();
if (set.stay && !init.win) post('stay', { on: true });
if (set.strokes) post('strokes', { on: true });
if (init.shut) takeTabs(init.shut, 'shut');
if (!init.win) cutsBack();
past().then(drawBar);
if (init.win) { if (cur()) render(); else openTab(); } else if (init.url) openTab(toUrl(init.url)); else if (set.hello !== 2 && !S.imported) openPage('hello'); else if ((set.boot === 'new' || init.died > 1) && cur()?.panes[0].url !== 'ship:start') openTab(); else render();
welcome(!!init.url || init.hidden);
if (S.imported && !init.win) {
  delete S.imported; save();
  told();
}
if (has('lab')) startLab();
if (!init.win) { setTimeout(freshen, 60000); renewStart(); setTimeout(usual, 9000); setTimeout(sweep, 20000); }
// After a sudden end: say so, and say what became of the data.
if (init.told) toast(init.told, null, null, true); else if (init.died) toast(init.died > 1 ? tr('Shifter closed unexpectedly several times. Your tabs are still here; the last page was left closed.') : tr('Shifter closed unexpectedly last time. Your tabs are open again.'));
