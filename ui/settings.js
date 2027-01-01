// Settings: one section at a time, with a search across all of them.
import { tr, LANG, LOCALE } from './words.js';
import { h, empty, ask, post, save, set, store, info, S, icon, ib, size, ENGINES, SITES, TINTS, hostOf, menu, toast, trust, wear, skin, layout, render, redraw, accent, SIDES, sideKind, setSide, openPage, plain, COMMANDS, float, closeLayer, pressed, copied, drawBar } from './app.js';
import { moveView } from './move.js';
import { homePanel } from './home.js';
import { openLab } from './lab.js';
import { goPrivate, PRIV } from './extra.js';
import { keySheet } from './keys.js';
import { clearPreviews } from './quick.js';
import { strokes } from './peek.js';
import { peopleView } from './many.js';
import { showStrip, drawStrip } from './strip.js';
import { makeDefault, renew } from './renew.js';

let at = 'look', prefs = null;
const opt = (t, s, c) => h('div', { class: 'opt' }, h('div', {}, t, s ? h('small', {}, s) : null), c);
const seg = (now, opts, act, look = 'seg') => h('div', { class: look, role: 'group' }, opts.map(([v, t]) => h('button', { 'aria-pressed': now === v, onclick: b => { pressed(b); act(v); } }, t)));
const mine = (k, opts, then = () => {}) => seg(set[k], opts, v => { set[k] = v; save('settings'); then(v); });
const sw = (on, act, name) => h('input', { type: 'checkbox', class: 'sw', checked: on, 'aria-label': name, onchange: v => act(v.target.checked) });
/** A piece that is there until it is put on the list of those left out. */
const without = (k, x, name) => sw(!set[k]?.includes(x), v => { set[k] = [...(set[k] ?? []).filter(y => y !== x), ...v ? [] : [x]]; save('settings'); drawBar(); }, name);
const btn = (t, act, cls = '') => h('button', { class: `btn ${cls}`, onclick: act }, t);
const pref = async o => { prefs = await ask('prefs', { set: o }); return prefs; };
const PERM = { 1: tr('Microphone'), 2: 'Camera', 3: tr('Location'), 4: tr('Notifications'), 5: tr('Sensors'), 6: tr('Read the clipboard'), 7: tr('Download several files'), 8: tr('Read and write files'), 9: tr('Autoplay'), 10: tr('Fonts on this computer'), 11: 'MIDI', 12: tr('Window management') };

/** The sections in the order they are listed. Those in APART start a new cluster. */
const APART = new Set(['start', 'shield', 'ai', 'move']);
/** Changes the language. The host then loads the interface again, once what was just written down is safe. */
export function speakIn(v) {
  if (v === LANG) return;
  if (S.tabs.some(t => t.ws === PRIV)) { redraw(); return toast(tr('Close your private tabs first, changing the language would lose them')); }
  save(); save('settings');
  setTimeout(() => ask('lang', { vi: v === 'vi' }).catch(toast), 500);
}
export const langs = look => seg(LANG, [['en', 'English'], ['vi', 'Tiếng Việt']], speakIn, look);

const SECTIONS = {
  look: [tr('Appearance'), 'brush', () => [
    opt(tr('Language'), tr('Shifter and your open pages load again'), langs()),
    h('div', { class: 'looks', role: 'group', 'aria-label': tr('Theme') }, [['light', tr('Light')], ['dark', tr('Dark')], ['oled', 'OLED'], ['auto', tr('Follow Windows')]].map(([k, n]) => h('button', { class: `lookbox ${k}`, 'aria-pressed': set.theme === k, onclick: b => { pressed(b); set.theme = k; save('settings'); redraw(); } }, h('i', { 'aria-hidden': true }, h('u'), h('u'), h('u'), h('b')), n))),
    h('p', { class: 's' }, tr('OLED turns background pixels fully off. The Cinema space is always dark.')),
    opt(tr('Colour'), tr('Each space has its own colour, or use one colour for all of them'), h('div', { class: 'dots' }, [['', tr('By space'), ''], ...Object.entries(TINTS).map(([k, t]) => [k, t[0], accent(k)])].map(([k, n, c]) => h('button', { class: c ? '' : 'mix', title: n, 'aria-label': n, 'aria-pressed': set.oneTint === k, style: `--c:${c}`, onclick: b => { set.oneTint = k; save('settings'); wear(); pressed(b); } })))),
    opt(tr('Glass frame'), tr('How much of the desktop shows through the frame around the page'), mine('glass', [['clear', tr('Clear')], ['soft', tr('Medium')], ['solid', tr('Solid')]], wear)),
    opt(tr('Colour of the website'), tr('The open tab and the edge beside the page take on the colour of the website'), sw(set.hue !== false, v => { set.hue = v; save('settings'); skin(); layout(false); }, tr('Colour of the website'))),
    opt(tr('Corners'), '', mine('round', [[11, tr('Tight')], [18, tr('Medium')], [26, tr('Round')]], render)),
    opt(tr('Motion'), '', mine('motion', [['full', tr('Fluid')], ['calm', tr('Quick')], ['off', tr('Off')]], wear)),
    opt(tr('Performance'), tr('{0}Light mode skips tab previews, frosted glass and moving skies, and puts tabs to sleep early.', info.weak ? tr('This computer has {0} threads and {1} of RAM. #set', info.weak[0], size(info.weak[1])) : ''), mine('perf', [[undefined, tr('Choose for me')], ['full', tr('Best looking')], ['lite', tr('Lightest')]], () => { clearPreviews(); redraw(); toast(tr('The number of web processes changes after you reopen Shifter')); })),
    opt(tr('Sidebar'), tr('Auto-hide: move the mouse to the left edge to show it. Drag its edge to change the width.'), seg(sideKind(), Object.entries(SIDES), v => { setSide(v); render(); })),
    opt(tr('Look of websites'), tr('Sites with a dark mode will follow this choice'), seg(prefs.set.scheme ?? 'ship', [['ship', tr('Follow Shifter')], ['light', tr('Light')], ['dark', tr('Dark')], ['auto', tr('Follow Windows')]], v => pref({ scheme: v }))),
    opt(tr('Default page zoom'), tr('Applies to pages opened from now on'), seg(prefs.set.zoom ?? 1, [[.9, '90%'], [1, '100%'], [1.1, '110%'], [1.25, '125%']], v => pref({ zoom: v }))),
    opt(tr('Set up again'), tr('Go through colour, uses and motion once more'), btn(tr('Open'), () => openPage('hello'))),
  ]],
  bar: [tr('Top bar and tabs'), 'max', () => [
    opt(tr('Island at rest'), tr('What it shows while nothing plays and nothing downloads'), mine('isleRest', [[undefined, tr('Site and time')], ['site', tr('Site')], ['air', tr('Time and weather')], ['none', tr('Nothing')]], drawBar)),
    opt(tr('Look of the island'), '', seg(set.isleLook === 'ink' ? 'ink' : 'pane', [['pane', tr('Same as Shifter')], ['ink', tr('Ink')]], v => { set.isleLook = v; save('settings'); drawBar(); })),
    opt(tr('Music in the island'), tr('What plays in another tab, with its buttons'), without('isleOff', 'song', tr('Music in the island'))),
    opt(tr('Downloads in the island'), '', without('isleOff', 'file', tr('Downloads in the island'))),
    opt(tr('Messages in the island'), tr('Off: they appear at the bottom of the window'), without('isleOff', 'note', tr('Messages in the island'))),
    opt(tr('Search opens'), '', mine('seekAt', [[undefined, tr('In the top bar')], ['mid', tr('In the middle of the window')]])),
    opt(tr('Bookmark button'), '', without('barOff', 'star', tr('Bookmark button'))),
    opt(tr('Split view button'), tr('Ctrl+\\ works either way'), without('barOff', 'split', tr('Split view button'))),
    opt(tr('Always show the downloads button'), tr('Off: only for a day after a download'), sw(!!set.dlStay, v => { set.dlStay = v; save('settings'); drawBar(); }, tr('Always show the downloads button'))),
    opt(tr('Height of tabs'), '', mine('tabH', [[30, tr('Low')], [undefined, tr('Medium')], [42, tr('Tall')]], () => { wear(); render(); })),
    opt(tr('Bookmark tabs'), tr('Your bookmarks as tabs along the bottom edge'), sw(set.strip !== false, v => { showStrip(v); show(); }, tr('Bookmark tabs'))),
    set.strip !== false ? opt(tr('Names of bookmarks'), '', mine('stripLook', [[undefined, tr('While there is room')], ['name', tr('Always#names')], ['icon', tr('Icons only')]], drawStrip)) : '',
  ]],
  home: [tr('Personalize'), 'home', () => [
    opt(tr('Your home page and themes'), tr('Make themes of your own, use a picture or a video as the background, drag the parts of the page where you want them, add songs.'), btn(tr('Open'), homePanel, 'go')),
    opt(tr('Reset shortcuts'), tr('Go back to the sites you open most'), btn(tr('Reset'), () => { set.tiles = null; save('settings'); toast(tr('Shortcuts follow your history again')); })),
    h('p', { class: 's' }, tr('Weather asks Open-Meteo, and only after you choose a town or your location')),
  ]],
  start: [tr('Startup and tabs'), 'bolt', () => [
    opt(tr('When Shifter opens'), '', mine('boot', [['last', tr('Reopen my tabs')], ['new', tr('Also open home')]])),
    opt(tr('Preview when pointing at a tab'), tr('Previews stay in memory only and are gone when Shifter closes'), sw(set.card, v => { set.card = v; save('settings'); }, tr('Previews'))),
    opt(tr('Put background tabs to sleep after'), tr('Sleeping tabs use no CPU'), mine('sleep', [[5, tr('5 min')], [10, tr('10 min')], [30, tr('30 min')], [0, tr('Never sleep')]])),
    opt(tr('Free all RAM of sleeping tabs after'), tr('The tab reloads when you come back, at the same place. Tabs with unsent text or sound are kept.'), mine('drop', [[5, tr('5 min')], [15, tr('15 min')], [30, tr('30 min')], [60, tr('1 hour')], [240, tr('4 hours')], [0, tr('Never')]])),
    opt(tr('Mouse gestures'), tr('Hold the right button and draw a stroke on the page. Turn this off if you often drag with the right button in maps or games.'), sw(!!set.strokes, v => { set.strokes = v; save('settings'); post('strokes', { on: v }); show(); }, tr('Mouse gestures'))),
    set.strokes ? h('div', { class: 'keys' }, strokes().map(([k, n]) => h('div', {}, h('span', {}, n), h('kbd', {}, k)))) : '',
    ...Object.entries(set.rules ?? {}).map(([k, w]) => opt(k, tr('Always opens in {0}', S.ws.find(x => x.id === w)?.name ?? tr('a deleted space')), btn(tr('Remove'), () => { delete set.rules[k]; save('settings'); show(); }))),
    opt(tr('Keep Shifter running when the window closes'), tr('Workflows still run on time. Tabs go to sleep. Quit from the icon in the system tray.'), sw(!!set.stay, v => { set.stay = v; save('settings'); post('stay', { on: v }); }, tr('Run in background'))),
    opt(tr('Start with Windows'), tr('Shifter waits in the system tray without a window'), sw(!!info.autorun, async v => { info.autorun = await ask('autorun', { on: v }); if (v && !set.stay) { set.stay = true; save('settings'); post('stay', { on: true }); show(); } }, tr('Start with Windows'))),
    opt(tr('Default browser'), info.def ? tr('Links from every app open in Shifter') : tr('Registers Shifter with Windows, then you choose Shifter in the window that opens'), info.def ? icon('check') : btn(tr('Set'), () => makeDefault(show))),
    info.start === false ? opt(tr('Start menu and Windows Search'), tr('Windows cannot find Shifter by name yet'), btn(tr('Add'), async () => { if (await ask('tostart')) { info.start = true; toast(tr('Shifter is in the Start menu. Windows Search finds it in a moment.')); show(); } })) : '',
    opt(tr('Picture picker when a site asks for an upload'), tr('Crop from a page, paste from the clipboard or use a picture you just took. Applies to tabs opened afterwards.'), sw(set.pick !== false, v => { set.pick = v; save('settings'); }, tr('Picture picker'))),
    opt(tr('Downloads folder'), prefs.folder, btn(tr('Change#it'), async () => { const d = await ask('folder'); if (d) { prefs.folder = d; show(); } })),
  ]],
  search: [tr('Search'), 'search', () => [
    opt(tr('Search engine'), '', mine('engine', Object.entries(ENGINES).map(([k, v]) => [k, v[0]]))),
    opt(tr('Suggestions while typing'), tr('Sends what you type to Google to get suggestions'), sw(set.suggest, v => { set.suggest = v; save('settings'); }, tr('Suggestions while typing'))),
    h('h2', {}, tr('Search a site directly')), h('p', { class: 's' }, tr('Type the keyword, a space, then what you want. Type a sum such as 12.5*4 to see the result right away.')),
    h('div', { class: 'keys' }, Object.entries(SITES).map(([k, v]) => h('div', {}, h('span', {}, v[0]), h('kbd', {}, `${k} …`)))),
  ]],
  keys: [tr('Shortcuts'), 'key', () => [opt(tr('Keys for GitHub and AI sites'), tr('See them all and change them. Ctrl+/ opens this sheet on any page.'), btn(tr('Open'), keySheet)), h('div', { class: 'keys' }, [...COMMANDS().filter(c => c.key).map(c => [c.text, c.key]), [tr('Close pane or tab'), 'Ctrl+W'], [tr('Address bar'), 'Ctrl+L'], [tr('Quick commands'), 'F2'], [tr('Next pane in the tab'), 'F6'], [tr('Next tab'), 'Ctrl+Tab'], [tr('Tab 1 to 9'), 'Ctrl+1…9'], [tr('Spaces'), 'Alt+1…9'], [tr('Bookmarks'), 'Ctrl+D'], [tr('Mute tab'), 'Ctrl+Shift+M'], [tr('Next search result'), 'F3'], [tr('YouTube: slower, faster, back to 1x'), '[  ]  \\']].map(([t, k]) => h('div', {}, h('span', {}, t), h('kbd', {}, k))))]],
  shield: [tr('Privacy'), 'shield', () => {
    const kinds = { history: [tr('History'), true], cache: [tr('Cache'), true], cookies: [tr('Cookies and site data, you will be signed out'), false], passwords: [tr('Saved passwords'), false], forms: [tr('Form data'), false] };
    const on = new Set(Object.keys(kinds).filter(k => kinds[k][1]));
    let span = 3600;
    return [
      opt(tr('Private browsing'), tr('A separate profile, erased when the last private tab closes. Ctrl+Shift+N'), btn(tr('Open'), () => goPrivate())),
      opt(tr('Ad filters'), info.filters ? tr('EasyList, EasyPrivacy, uBlock and ABPVN. {0} blocked so far.', (info.blocked ?? 0).toLocaleString(LOCALE)) : tr('Loading filters'), btn(tr('Update now'), () => { post('filters'); toast(tr('Updating filters')); })),
      opt(tr('Phishing and malware sites'), tr('Shifter checks a local list. WebView2 may also send addresses and download information to Microsoft SmartScreen.')),
      opt(tr('Remove trackers from links'), tr('Strips parts such as fbclid and utm. Uses encrypted connections where a site has them, and tells every site not to sell your data. Applies to tabs opened afterwards.'), sw(prefs.set.clean !== false, v => pref({ clean: v }), tr('Remove trackers'))),
      opt(tr('Chromium tracking prevention'), tr('Strict may break signing in on some sites'), seg(prefs.set.track ?? 'balanced', [['none', tr('Off')], ['balanced', tr('Balanced')], ['strict', tr('Strict')]], v => pref({ track: v }))),
      opt(tr('Save passwords'), '', sw(prefs.set.passwords !== false, v => pref({ passwords: v }), tr('Save passwords'))),
      opt(tr('Save addresses and forms'), '', sw(prefs.set.forms !== false, v => pref({ forms: v }), tr('Save forms'))),
      h('h2', {}, tr('Sites where ads are allowed')),
      info.trusted.length ? info.trusted.map(t => h('div', { class: 'li' }, icon('globe'), h('span', { class: 'm' }, t), ib('x', tr('Block ads again on {0}', t), () => { trust(t, false); show(); }))) : h('p', { class: 's' }, tr('None yet. Click the lock in the island to add one.')),
      h('h2', {}, tr('Clear browsing data')),
      opt(tr('Time range'), '', seg(span, [[3600, tr('1 hour')], [86400, tr('1 day')], [604800, tr('7 days')], [0, tr('All time')]], v => { span = v; })),
      ...Object.entries(kinds).map(([k, [n]]) => h('label', { class: 'li' }, h('input', { type: 'checkbox', class: 'tick', checked: on.has(k), onchange: v => v.target.checked ? on.add(k) : on.delete(k) }), h('span', { class: 'm' }, n))),
      h('div', { class: 'row', style: 'margin-top:12px' }, btn(tr('Delete selected items'), b => { if (!on.size) return toast(tr('Choose at least one item')); menu([{ text: tr("Delete, this can't be undone"), icon: 'x', warn: true, run: async () => { await ask('clear', { kinds: [...on], since: span ? Math.floor(Date.now() / 1000) - span : 0 }); toast(tr('Selected data deleted')); } }], b.currentTarget); }, 'warn')),
    ];
  }],
  perms: [tr('Site permissions'), 'lock', () => {
    const box = h('div', {}, h('p', { class: 's' }, tr('Reading')));
    ask('perms').then(l => box.replaceChildren(...(l.length ? l.map(x => opt(hostOf(x.site) || x.site, PERM[x.kind] ?? tr('Other permission'), h('div', { class: 'row' }, seg(x.state, [[1, tr('Allow')], [2, tr('Block')]], v => ask('permset', { ...x, state: v })), ib('x', tr('Ask again next time'), async () => { await ask('permset', { ...x, state: 0 }); show(); })))) : [h('p', { class: 's' }, tr('When you let a site use your camera, microphone, location or notifications, or block it, the site will be listed here.'))])), () => box.replaceChildren(h('p', { class: 's' }, tr("Couldn't read the permissions. Open this section again to retry."))));
    return [box];
  }],
  ai: [tr('AI and extensions'), 'chip', () => [opt(tr('Servers and models'), tr('{0} {0|server|servers} added by you. LM Studio and Ollama are found automatically.', set.servers.length), btn(tr('Open'), () => openLab('models'))), opt(tr('In use'), set.model?.id ?? tr('No model selected')),
    opt(tr('Local commands'), tr('Lab and workflows can change files or send data. Windows asks before each command. Unattended commands are unavailable.'), sw(!!set.localCommands, v => { set.localCommands = v; save('settings'); }, tr('Local commands'))),
    opt(tr('Chat'), tr('Ctrl+Shift+A opens Lab beside the page you are reading'), btn(tr('Open'), () => openLab('chat'))), opt(tr('Workflows'), tr('{0} turned on', store.flows.filter(f => f.on).length), btn(tr('Open'), () => openLab('flows'))),
    opt(tr('Extensions'), tr("Shifter's own features and extensions from the Chrome Web Store are in the library"), btn(tr('Open'), () => openPage('exts')))]],
  move: [tr('Import data'), 'down', () => [moveView()]],
  people: [tr('Profiles'), 'user', () => [peopleView()]],
  about: [tr('About'), 'info', () => {
    const disk = h('small', {}, tr('Measuring'));
    ask('disk').then(b => { disk.textContent = tr('{0} in {1}', size(b), info.home); });
    return [opt('Shifter', tr('Version {0}', prefs.version), btn(tr('Check now'), async b => { const v = b.currentTarget; v.disabled = true; await renew(true); v.disabled = false; })), opt(tr('Check for new versions'), tr('Asks GitHub when Shifter starts and every hour. You always choose whether to update or skip.'), sw(set.renew !== false, v => { set.renew = v; save('settings'); }, tr('Check for new versions'))), opt(tr('Web engine'), `WebView2 ${prefs.engine}`), opt(tr('Crash reports'), tr('Kept on this computer only. Shifter never sends them anywhere'), btn(tr('View'), async () => { const t = await ask('report'); float(h('div', { class: 'glass modal extbox', role: 'dialog', 'aria-label': tr('Crash reports') }, h('h3', {}, tr('Crash reports')), t ? h('pre', { class: 'out' }, t.slice(0, 6000)) : h('p', { class: 'soft' }, tr('No crashes recorded.')), h('div', { class: 'row end' }, t ? h('button', { class: 'btn', onclick: () => { copied(t, tr('Report copied')); } }, tr('Copy#it')) : null, h('button', { class: 'btn', onclick: closeLayer }, tr('Close'))))); })), opt(tr('Backups'), tr('One a day, the last five are kept in the backup folder. They hold tabs, bookmarks, notes, history and settings.'), btn(tr('Open folder'), () => post('file', { path: `${info.home}\\backup` }))), h('div', { class: 'opt' }, h('div', {}, tr('Data'), disk), btn(tr('Open folder'), () => post('file', { path: info.home })))];
  }],
};

let show = () => {};
/** Opens the settings at one section. */
export const openSettings = k => { at = k; openPage('settings'); show(); };
export async function settingsPage(e) {
  const nav = h('nav', { 'aria-label': tr('Settings sections') }), body = h('div', { class: 'body' }), q = h('input', { class: 'field', placeholder: tr('Search settings'), 'aria-label': tr('Search settings') });
  e.append(h('div', { class: 'prefs' }, h('aside', {}, h('h1', {}, tr('Settings')), q, nav), body));
  prefs = await ask('prefs');
  let pool = null;
  const search = () => {
    nav.replaceChildren(...Object.entries(SECTIONS).map(([k, [n, i]]) => h('button', { class: APART.has(k) ? 'apart' : '', 'aria-pressed': k === at && !q.value, onclick: () => { at = k; q.value = ''; show(); } }, icon(i), h('span', {}, n))));
    const k = plain(q.value.trim());
    if (!k) pool = null;
    if (!k) return body.replaceChildren(h('div', { class: 'in' }, h('h2', { class: 'big' }, SECTIONS[at][0]), SECTIONS[at][2]()));
    // Built once for a whole search: some sections ask the engine and measure the disk.
    pool ??= Object.values(SECTIONS).map(([n, , f]) => [n, f().flat(9).filter(x => x?.textContent)]);
    const hits = pool.flatMap(([n, l]) => { const all = plain(n).includes(k), some = l.filter(x => all || plain(x.textContent).includes(k)); return some.length ? [h('h2', {}, n), ...some] : []; });
    body.replaceChildren(h('div', { class: 'in' }, hits.length ? hits : empty('search', tr('No settings match'), tr('Try another word.'))));
  };
  show = () => { pool = null; search(); };
  q.oninput = search;
  show();
  e.stop = () => { show = () => {}; };
}
