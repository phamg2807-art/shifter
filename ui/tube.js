// Saving a YouTube video or its sound: what there is to choose from, and the tools that do it.
import { tr } from './words.js';
import { h, ask, size, ib } from './base.js';
import { icon } from './icons.js';
import { curPane, title, live, set, save, exam, secret } from './state.js';
import { float, toast, closeLayer } from './float.js';

const LEVEL = { highres: 4320, hd2880: 2880, hd2160: 2160, hd1440: 1440, hd1080: 1080, hd720: 720, large: 480, medium: 360, small: 240, tiny: 144 };
const NAMES = { 4320: '8K', 2160: '4K', 1440: '2K', 1080: 'Full HD', 720: 'HD' };
const LOOK = `(()=>{const p=document.querySelector('#movie_player,#shorts-player'),d=p?.getVideoData?.();return d&&{id:d.video_id,title:d.title,live:!!d.isLive,l:p.getAvailableQualityLevels?.()??[]}})()`;
/** The video in an address, if there is one. */
export const videoIn = url => { if (!URL.canParse(url)) return ''; const u = new URL(url); return /(^|\.)youtube\.com$/.test(u.hostname) ? (u.pathname === '/watch' ? u.searchParams.get('v') : /^\/(?:shorts|live)\/([\w-]{11})/.exec(u.pathname)?.[1]) ?? '' : ''; };
let fetching = null;
/** News of the tools being fetched. */
export const tubeSet = m => fetching?.(m);

/** Starts a download, or tells which tools are still missing. */
export const tubeGet = o => ask('tubeget', o).catch(e => { toast(String(e)); return null; });

export async function tubeSheet(p = curPane()) {
  if (exam.on) return;
  const id = videoIn(p.url);
  if (!id || !live.has(p.id)) return toast(tr('Open a YouTube video first'));
  const seen = await ask('cdp', { id: p.id, m: 'Runtime.evaluate', p: { expression: LOOK, returnByValue: true } }).then(r => r.result?.value, () => null), v = seen?.id === id ? seen : { l: [] };
  if (v.live) return toast(tr('A live video can be downloaded after it ends'));
  const tall = [...new Set(v.l.map(q => LEVEL[q]).filter(Boolean))].sort((a, b) => b - a), heights = tall.length ? tall : [1080, 720, 480, 360], name = String(v.title || title(p)).slice(0, 200);
  let kind = set.tubeKind === 'audio' ? 'audio' : 'video';
  const box = h('div', { class: 'tubes' }), foot = h('div', { class: 'tubefoot' }), tabs = h('div', { class: 'seg', role: 'group', 'aria-label': tr('What to download') });
  const row = (i, t, s, q) => h('button', { class: 'li', onclick: () => go(q) }, icon(i), h('span', { class: 'm' }, t, h('small', {}, s)), icon('down'));
  const draw = () => {
    tabs.replaceChildren(...[['video', tr('Video')], ['audio', tr('Sound only')]].map(([k, t]) => h('button', { 'aria-pressed': k === kind, onclick: () => { kind = set.tubeKind = k; save('settings'); draw(); } }, t)));
    box.replaceChildren(...kind === 'video' ? heights.map((q, i) => row('play', `${q}p`, [NAMES[q], !i && tall.length ? tr('best there is') : '', q > 1080 ? tr('needs a recent player') : ''].filter(Boolean).join(', '), String(q)))
      : [row('sound', tr('Original'), tr('Opus, the best sound YouTube has, not changed'), 'best'), row('sound', 'M4A', tr('AAC, plays on phones, cars and Apple devices'), 'm4a'), row('sound', 'MP3', tr('320 kbps, plays everywhere'), 'mp3')]);
    foot.replaceChildren(h('p', { class: 'soft' }, tr('Download only your own videos, free ones, or ones the owner lets you keep.')));
  };
  const go = async q => {
    const what = { id, kind, q, title: name, priv: secret() }, r = await tubeGet(what);
    if (!r) return;
    if (!r.need) return closeLayer();
    // The first time: the tools, with their size and where they come from, before anything is fetched.
    const bar = h('progress', { max: 1, value: 0, hidden: true, 'aria-label': tr('Downloading') }), say = h('p', { class: 'soft' }, tr('To save videos Shifter uses {0}, free tools from their makers on GitHub, about {1}. They stay in the Shifter folder.', r.need.names.join(', '), size(r.need.size))), ok = h('button', { class: 'btn go' }, tr('Get them and download'));
    ok.onclick = async () => {
      ok.disabled = true; bar.hidden = false;
      fetching = m => { bar.value = m.got / m.all; say.textContent = tr('{0} of {1}', size(m.got), size(m.all)); };
      try { await ask('tubetools'); const again = await tubeGet(what); if (e.isConnected && again) closeLayer(); } catch (x) { say.textContent = String(x); ok.disabled = false; bar.hidden = true; } finally { fetching = null; }
    };
    tabs.replaceChildren(); box.replaceChildren(say, bar); foot.replaceChildren(h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: closeLayer }, tr('Cancel')), ok));
    ok.focus();
  };
  const e = h('div', { class: 'glass modal tubesheet', role: 'dialog', 'aria-label': tr('Download from YouTube') }, h('div', { class: 'row' }, h('h3', { class: 'grow cutoff', title: name }, name), ib('x', tr('Close'), closeLayer)), tabs, box, foot);
  draw();
  float(e);
}
