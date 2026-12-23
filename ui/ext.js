// Extensions: Shifter's own packs, and those from the Chrome and Edge stores.
import { tr } from './words.js';
import { $, h, empty, ask, S, set, save, icon, PACKS, MODES, has, curPane, openTab, openPage, float, closeLayer, toast, redraw, over, uid, secret, leave } from './app.js';
import { startLab } from './lab.js';

/** The extension a store page is about. */
export function storeOf(url) {
  const m = /^https:\/\/chromewebstore\.google\.com\/detail\/(?:[^/?#]+\/)?([a-p]{32})(?:[/?#]|$)/.exec(url);
  if (m) return { id: m[1], edge: false };
  const e = /^https:\/\/microsoftedge\.microsoft\.com\/addons\/detail\/(?:[^/?#]+\/)?([a-p]{32})(?:[/?#]|$)/.exec(url);
  return e && { id: e[1], edge: true };
}

const MAY = { tabs: tr('See your open tabs and their addresses'), history: tr('Read and change your history'), bookmarks: tr('Read and change your bookmarks'), cookies: tr('Read and change cookies, including sign-ins'), downloads: tr('Manage your downloads'), clipboardRead: tr('Read the clipboard'), clipboardWrite: tr('Write to the clipboard'), webRequest: tr('See network requests'), declarativeNetRequest: tr('Block network requests'), proxy: tr('Change how you connect to the network'), nativeMessaging: tr('Talk to other apps on this computer'), debugger: tr('Control everything on a page'), management: tr('Manage other extensions'), geolocation: tr('Know where you are'), notifications: tr('Show notifications'), privacy: tr('Change privacy settings'), desktopCapture: tr('Record the screen'), tabCapture: tr("Record a tab's picture and sound"), identity: tr('Sign in with your account') };
const WIDE = /^(<all_urls>|(\*|https?):\/\/\*\/.*)$/;
/** What an extension may do, in words, the widest first. */
export function wishes(x) {
  const hosts = [...new Set([...(x.hosts ?? []), ...(x.perms ?? []).filter(p => /:\/\/|<all_urls>/.test(p))])], out = [];
  if (hosts.some(p => WIDE.test(p))) out.push(tr('Read and change every website you open'));
  else if (hosts.length) { const l = [...new Set(hosts.map(p => p.replace(/^[^:]*:\/\//, '').replace(/\/.*$/, '').replace(/^\*\./, '')))]; out.push(tr('Read and change your data on {0}{1}', l.slice(0, 4).join(', '), l.length > 4 ? tr(' and {0} other {0|site|sites}', l.length - 4) : '')); }
  return [...out, ...(x.perms ?? []).filter(p => MAY[p]).map(p => MAY[p])];
}

let busy = false;
/** Fetches an extension, says what it wants, and adds it only after a yes. */
export async function install(s, found) {
  if (busy) return;
  busy = true;
  const box = h('div', { class: 'glass modal extbox', role: 'dialog', 'aria-label': tr('Add extension') }, h('h3', {}, tr('Downloading the extension')), h('p', { class: 'soft' }, tr('Shifter checks its signature before asking you.')));
  float(box);
  try {
    const x = found ?? await ask('extget', s);
    if (!box.isConnected) return;
    if (x.mv < 3) throw tr('This extension uses an old standard (Manifest V2). The current Chromium engine no longer runs it.');
    const l = wishes(x), go = h('button', { class: 'btn go', onclick: async () => {
      go.disabled = true; go.textContent = tr('Adding');
      try { await ask('extadd', { id: x.id, dir: x.dir }); closeLayer(); toast(tr('Added {0}. Reload open pages to use it.', x.name), tr('Manage'), () => openPage('exts')); again(); storeBar(); }
      catch (e) { box.replaceChildren(h('h3', {}, tr("Couldn't add it")), h('p', { class: 'soft' }, String(e))); }
    } }, tr('Add to Shifter'));
    box.replaceChildren(h('h3', {}, tr('Add {0}?', x.name)), h('p', { class: 'soft' }, tr('Version {0}. {1}', x.version, l.length ? tr('This extension will be able to:') : tr('This extension asks for no notable permissions.'))), l.length ? h('ul', { class: 'may' }, l.map(t => h('li', {}, t))) : null, h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: closeLayer }, tr('No')), go));
    go.focus();
  } catch (e) { if (box.isConnected) box.replaceChildren(h('h3', {}, tr("Couldn't add it")), h('p', { class: 'soft' }, String(e)), h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: closeLayer }, tr('Close')))); }
  finally { busy = false; }
}

/** On a store page, the way to add what it shows. The page cannot draw or press it. */
let had = '';
export function storeBar() {
  const p = curPane(), s = !secret() && p && storeOf(p.url), k = s ? s.id : '';
  if (k === had && !!$('#storebar:not(.going)') === !!k) return;
  had = k; leave($('#storebar:not(.going)'), { opacity: 0, transform: 'translateY(14px)' }, 170);
  if (s) document.body.append(h('div', { id: 'storebar', class: 'float' }, icon('puzzle'), h('span', { class: 'cutoff' }, tr('Can be added to Shifter')), h('button', { class: 'btn go', onclick: () => install(s) }, tr('Add extension'))));
  over();
}

const STORE = 'https://chromewebstore.google.com/category/extensions';
let again = () => {};
function pack(k) {
  const [n, i, s] = PACKS[k], on = has(k);
  return h('div', { class: `pack${on ? ' on' : ''}` }, h('i', { class: 'pic' }, icon(i)), h('div', { class: 'm' }, h('b', {}, n), h('p', { class: 'soft' }, s)),
    h('input', { type: 'checkbox', class: 'sw', checked: on, 'aria-label': n, title: on ? tr('Remove from Shifter') : tr('Add to Shifter'), onchange: () => turn(k, !on) }));
}
/** Adds or removes a pack. What the user made with it stays saved. */
function turn(k, on) {
  const now = Object.keys(PACKS).filter(has);
  set.packs = on ? [...now, k] : now.filter(x => x !== k);
  save('settings');
  if (on && MODES[k] && !S.ws.some(w => w.mode === k)) S.ws.push({ id: uid(), mode: k, name: PACKS[k][0], icon: MODES[k][1], tint: { lab: 'iris', study: 'leaf', cinema: 'coral' }[k] });
  if (on && k === 'lab') startLab();
  redraw(); again();
  toast(on ? tr('Added {0}', PACKS[k][0]) : tr('Removed {0}. Its data is kept.', PACKS[k][0]), on ? null : tr('Undo'), () => turn(k, true));
}

export function extPart(e) {
  const own = h('div', { class: 'packs' }), mine = h('div', {}, h('p', { class: 's' }, tr('Reading'))), rest = h('div');
  const opt = (x, s, ...b) => h('div', { class: 'opt' }, h('div', {}, x.name, h('small', {}, s)), h('div', { class: 'row' }, b)), btn = (t, f, c = '') => h('button', { class: `btn ${c}`, onclick: f }, t);
  const draw = async () => {
    own.replaceChildren(...Object.keys(PACKS).map(pack));
    const { have, others } = await ask('exts'), ids = new Set(have.map(x => x.id));
    mine.replaceChildren(...have.map(x => opt(x, `${x.version ? tr('Version {0}. ', x.version) : ''}${wishes(x)[0] ?? ''}`,
      x.popup && x.on ? btn(tr('Open'), () => openTab(`chrome-extension://${x.id}/${x.popup.replace(/^\//, '')}`, { beside: true })) : null, x.options && x.on ? btn(tr('Options'), () => openTab(`chrome-extension://${x.id}/${x.options.replace(/^\//, '')}`)) : null,
      btn(tr('Remove#ext'), async () => { await ask('extdel', { id: x.id }); setTimeout(draw, 300); }, 'warn'),
      h('input', { type: 'checkbox', class: 'sw', checked: x.on, 'aria-label': tr('Turn on {0}', x.name), onchange: async e => { await ask('exton', { id: x.id, on: e.target.checked }); setTimeout(draw, 300); } }))),
      ...(have.length ? [] : [empty('puzzle', tr('No extensions yet'), tr("Open the store, go to an extension's page and click Add. Shifter asks you before giving it any permission."), btn(tr('Open Chrome Web Store'), () => openTab(STORE), 'go'))]));
    const l = others.filter(x => !ids.has(x.id));
    rest.replaceChildren(...(l.length ? [h('h2', {}, tr('Found in other browsers')), ...l.map(x => opt(x, tr('From {0}', x.from), btn(tr('Add'), () => install(null, x))))] : []));
  };
  again = () => { if (own.isConnected) draw().catch(() => {}); };
  draw().catch(e => toast(String(e)));
  e.classList.add('extv');
  e.append(h('h2', {}, tr('From Shifter')), own, h('h2', {}, tr('From the store')), mine, rest);
  return { hint: tr('Search Chrome Web Store, press Enter'), find: () => {}, enter: q => openTab(`https://chromewebstore.google.com/search/${encodeURIComponent(q)}`), acts: [btn(tr('Check for updates'), async v => { const b = v.currentTarget; b.disabled = true; const n = await freshen(true); b.disabled = false; toast(n ? tr('Updated {0} {0|extension|extensions}', n) : tr('No updates were installed')); draw(); })] };
}

/** Once a day: newer versions of store extensions. One that wants more than before waits for the user. */
export async function freshen(now) {
  if (now !== true && Date.now() - (set.extAt ?? 0) < 864e5) return 0;
  const { have } = await ask('exts').catch(() => ({ have: [] }));
  let n = 0;
  for (const x of have) try {
    if (!x.version || !await ask('extnew', { id: x.id, edge: x.edge, have: x.version }) || busy) continue;
    const y = await ask('extget', { id: x.id, edge: x.edge }), old = new Set([...(x.perms ?? []), ...(x.hosts ?? [])]);
    if ([...y.perms, ...y.hosts].every(p => old.has(p))) { await ask('extadd', { id: x.id, dir: y.dir }); if (!x.on) await ask('exton', { id: x.id, on: false }); n++; }
    else toast(tr('The new version of {0} asks for more permissions', x.name), tr('View'), () => install({ id: x.id, edge: x.edge }));
  } catch { /* no network, or gone from the store: the version at hand stays */ }
  set.extAt = Date.now(); save('settings');
  return n;
}
