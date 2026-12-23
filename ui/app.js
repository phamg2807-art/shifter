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
import { ask, post } from './base.js';
import { cur, info, win, S, set, store, save, has } from './state.js';
import { openTab, takeTabs, toUrl, openPage } from './tabs.js';
import { layout, geo, sideW } from './hull.js';
import { drawBar } from './bar.js';
import { toast } from './float.js';
import { drawPages, render } from './pages.js';
import { told } from './move.js';
import { startLab } from './lab.js';
import { freshen } from './ext.js';
import { renew } from './renew.js';

addEventListener('resize', () => { if (cur()) { drawPages(); layout(false); drawBar(); } });
addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea,.msgs,.log')) e.preventDefault(); });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); const u = e.dataTransfer.getData('text/uri-list'); if (u && !e.target.closest('.col')) openTab(u.split('\n')[0].trim()); });

const init = await ask('ready');
Object.assign(info, init);
win.awake = !init.hidden;
if (init.kv.state?.ws?.length) Object.assign(S, init.kv.state);
// Workspaces saved before they had icons and colours.
for (const w of S.ws) if (!w.icon) Object.assign(w, { main: { icon: 'home', tint: 'sea' }, lab: { icon: 'lab', tint: 'iris' }, fun: { icon: 'play', tint: 'coral' } }[w.id] ?? { icon: 'globe', tint: 'mist' });
Object.assign(set, init.kv.settings);
// Commands that got another name keep the key the user gave them.
for (const [a, b] of [['Dev Tools', 'Dev Tools của trang này'], ['Nhập từ Vivaldi', 'Nhập từ trình duyệt khác']]) if (set.combos && a in set.combos) { set.combos[b] ??= set.combos[a]; delete set.combos[a]; }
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
if (init.win) { if (cur()) render(); else openTab(); } else if (init.url) openTab(toUrl(init.url)); else if (set.hello !== 2 && !S.imported) openPage('hello'); else if ((set.boot === 'new' || init.died > 1) && cur()?.panes[0].url !== 'ship:start') openTab(); else render();
if (S.imported && !init.win) {
  delete S.imported; save();
  told();
}
if (has('lab')) startLab();
if (!init.win) { setTimeout(freshen, 60000); setTimeout(renew, 25000); setInterval(renew, 36e5); }
// After a sudden end: say so, and say what became of the data.
if (init.told) toast(init.told, null, null, true); else if (init.died) toast(init.died > 1 ? 'Shifter bị đóng đột ngột nhiều lần. Các tab vẫn còn, trang cuối chưa được mở lại.' : 'Lần trước Shifter bị đóng đột ngột. Các tab đã được mở lại.');
