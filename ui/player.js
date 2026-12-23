// What is playing in a tab that is not on screen: a small block in the sidebar, and a card beside it to steer the music.
import { tr } from './words.js';
import { $, h, ask, S, live, cur, title, hostOf, fav, icon, ib, over, activate, set, mute, secret, uid, clamp, leave } from './app.js';
import { PRIV } from './extra.js';

const MEDIA = "[...document.querySelectorAll('video,audio')].filter(m=>m.currentSrc||m.srcObject).sort((a,b)=>(a.paused-b.paused)||(b.duration||0)-(a.duration||0))[0]";
const run = (p, js) => ask('cdp', { id: p.id, m: 'Runtime.evaluate', p: { expression: js, userGesture: true, returnByValue: true } }).then(r => r.result?.value).catch(() => null);
// The buttons of YouTube, YouTube Music, Spotify and SoundCloud; other sites only play, pause and seek.
const NEXT = '.ytp-next-button,ytmusic-player-bar .next-button,[data-testid=control-button-skip-forward],.skipControl__next', PREV = '.ytp-prev-button,ytmusic-player-bar .previous-button,[data-testid=control-button-skip-back],.skipControl__previous';
const UP = `const up=(()=>{const l=[...document.querySelectorAll('ytd-playlist-panel-renderer:not([hidden]) ytd-playlist-panel-video-renderer')],i=l.findIndex(e=>e.hasAttribute('selected'));return location.pathname!=='/watch'?[]:i>=0&&l.length>i+1?l.slice(i+1):[...document.querySelectorAll('#related yt-lockup-view-model')]})(),key=e=>/[?&]v=([\\w-]{11})/.exec(e.querySelector('a[href*="v="]')?.href)?.[1];`;
const LOOK = `(()=>{const m=${MEDIA};if(!m)return null;${UP}const d=navigator.mediaSession?.metadata,y=document.getElementById('movie_player');return{on:!m.paused,at:m.currentTime,len:isFinite(m.duration)?m.duration:0,vol:y?.getVolume?y.getVolume()/100:m.volume,name:d?.title||'',by:d?.artist||'',art:d?.artwork?.at?.(-1)?.src||'',next:!!document.querySelector('${NEXT}'),list:up.map(e=>({v:key(e),name:(e.querySelector('#video-title,h3')?.textContent||'').trim().slice(0,160),by:(e.querySelector('#byline,yt-content-metadata-view-model span')?.textContent||'').trim().slice(0,80)})).filter(e=>e.v&&e.name).slice(0,20)}})()`;

let play = null, quiet; // { id, held, off, at }
const GAP = 6000; // the silence between two songs is not the end of the music
const spot = () => {
  const here = cur()?.panes.map(p => p.id) ?? [];
  const all = S.tabs.flatMap(t => t.panes.map(p => [t, p])).filter(([t, p]) => live.has(p.id) && !here.includes(p.id) && (t.ws !== PRIV || secret()));
  return all.find(([, p]) => live.get(p.id).audio && play?.off !== p.id) ?? all.find(([, p]) => p.id === play?.id && (play.held || card || Date.now() - play.at < GAP)) ?? [];
};
const flip = async p => {
  const on = await run(p, `(()=>{const m=${MEDIA};if(!m)return null;m.paused?m.play():m.pause();return !m.paused})()`);
  if (on == null) return mute(p); // sound without a player: muting is all that can be done
  play = { id: p.id, held: !on };
  if (live.has(p.id)) live.get(p.id).audio = on;
  nowPlaying(); look();
};
const skip = p => run(p, `document.querySelector('${NEXT}')?.click()`).then(soon);
/** As every player does: back to the start of the song, and only near its start to the one before. */
const prior = p => run(p, `(()=>{const m=${MEDIA},b=[...document.querySelectorAll('${PREV}')].find(b=>getComputedStyle(b).display!=='none'&&b.getAttribute('aria-disabled')!=='true');if(!m)return;if(m.currentTime>4||!b)m.currentTime=0;else b.click()})()`).then(soon);
const jump = (p, v) => /^[\w-]{11}$/.test(v) && run(p, `(()=>{${UP}const e=up.find(e=>key(e)==='${v}');e?e.querySelector('a[href*="v="]').click():location.assign('/watch?v=${v}')})()`).then(soon);

const away = e => leave(e, { opacity: 0, transform: 'translateY(8px) scale(.98)' }, 180, $('#side'));
export function nowPlaying() {
  const [t, p] = spot();
  let e = $('#playing:not(.going)');
  if (!p) { if (play && !play.off) play = null; away(e); return shut(); }
  if (play?.id !== p.id) play = { id: p.id, held: false };
  if (card && card.p.id !== p.id) shut();
  if (live.get(p.id).audio) play.at = Date.now(); else { clearTimeout(quiet); quiet = setTimeout(nowPlaying, GAP + 50); }
  const loud = live.get(p.id).audio, yt = /[?&]v=([\w-]{11})/.exec(p.url)?.[1], sig = [p.id, p.title, loud, yt].join('|');
  if (e?.dataset.sig === sig) return;
  const n = h('div', { id: 'playing', class: loud ? 'loud' : '' },
    h('button', { class: 'go', 'aria-label': tr('Open {0}', title(p)), onclick: () => { shut(); t.focus = t.panes.indexOf(p); activate(t); } },
      h('span', { class: 'art' }, yt && t.ws !== PRIV ? h('img', { src: `https://i.ytimg.com/vi/${yt}/mqdefault.jpg`, alt: '', draggable: false }) : fav(p.url), h('span', { class: 'eq' }, h('i'), h('i'), h('i'))),
      h('span', { class: 'm' }, h('b', { class: 'cutoff' }, title(p)), h('small', { class: 'cutoff' }, loud ? hostOf(p.url) : tr('Paused')))),
    bare(loud ? 'pause' : 'play', loud ? tr('Pause') : tr('Play'), () => flip(p)),
    yt ? bare('next', tr('Next song'), () => skip(p)) : null,
    bare('x', tr('Stop and hide'), async () => { shut(); await run(p, `${MEDIA}?.pause()`); play = { off: p.id }; setTimeout(() => { if (play?.off) play = null; }, 4000); away($('#playing:not(.going)')); }));
  n.dataset.sig = sig;
  if (e) { n.style.animation = 'none'; e.replaceWith(n); } else $('#side .dock').before(n);
}
/** A button without a hint: the card beside it already says everything. */
const bare = (i, name, f) => h('button', { class: 'ib', 'aria-label': name, onclick: f }, icon(i));

// ---------------------------------------------------------------- the card
let card = null, wait, tick; // card: { p, priv, e, sig, held }
const time = s => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const https = u => /^https:\/\//.test(u ?? '');
/** A line to drag. It is left alone while it is held, so what the page says never pulls it away. */
const line = (name, cls, max, step, input, done) => {
  const i = h('input', { type: 'range', class: `glider ${cls}`, min: 0, max, step, 'aria-label': name, oninput: () => { i.held = true; put(+i.value); input?.(+i.value); }, onchange: () => { done?.(+i.value); setTimeout(() => { i.held = false; }, 500); } });
  const put = i.put = v => { i.value = v; i.style.setProperty('--p', `${i.max > 0 ? v / i.max * 100 : 0}%`); };
  return i;
};
function shut() {
  clearTimeout(wait); wait = null;
  if (!card) return;
  clearInterval(tick);
  const { e } = card; card = null;
  e.classList.add('out'); e.classList.remove('glass'); over();
  setTimeout(() => e.remove(), set.motion === 'off' ? 0 : 160);
  clearTimeout(quiet); quiet = setTimeout(nowPlaying, GAP);
}
const soon = () => { for (const t of [250, 900, 2200]) setTimeout(look, t); };

function open() {
  const [t, p] = spot(), at = $('#playing');
  if (card || !p || !at || $('#layer').firstChild || $('.ghost')) return;
  const e = h('div', { class: 'glass nowcard', role: 'dialog', 'aria-label': tr('Playing') });
  const art = h('button', { class: 'cover', 'aria-label': tr('Open the playing tab'), onclick: () => { shut(); t.focus = t.panes.indexOf(p); activate(t); } });
  const name = h('b'), by = h('small', { class: 'cutoff' }), now = h('span', { class: 'num' }), end = h('span', { class: 'num' });
  const seek = line(tr('Position in the song'), 'seekline', 1, .1, v => { now.textContent = time(v); }, v => run(p, `(()=>{const m=${MEDIA};if(m)m.currentTime=${v}})()`).then(soon));
  const vol = line(tr('Volume'), 'vol', 1, .01, v => run(p, `(()=>{const m=${MEDIA},y=document.getElementById('movie_player');if(y?.setVolume)y.setVolume(${v * 100});else if(m)m.volume=${v}})()`));
  const main = h('button', { class: 'ib big', onclick: () => flip(p) }), hush = h('button', { class: 'ib', onclick: () => { mute(p); look(); } }), nx = ib('next', tr('Next song'), () => skip(p));
  const list = h('div', { class: 'upnext' });
  e.append(art, h('div', { class: 'who' }, name, by), h('div', { class: 'span' }, now, seek, end),
    h('div', { class: 'keys' }, h('span', { class: 'hush' }, hush, vol), ib('prev', tr('Play from the start, or the previous song'), () => prior(p)), main, nx), list);
  card = { p, priv: t.ws === PRIV, e, parts: { art, name, by, now, end, seek, vol, main, hush, nx, list } };
  e.style.visibility = 'hidden';
  document.body.append(e);
  look().then(() => {
    if (card?.e !== e) return;
    place(); e.style.visibility = '';
    e.animate([{ opacity: 0, transform: 'translateX(-14px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: set.motion === 'off' ? 0 : 260, easing: 'cubic-bezier(.2,.85,.2,1)' });
    over();
  });
  tick = setInterval(look, 500);
}
/** Beside the block, its foot level with the block's, never outside the window. */
function place() {
  const at = $('#playing')?.getBoundingClientRect();
  if (!card || !at) return;
  const { e } = card;
  e.style.left = `${$('#side').getBoundingClientRect().right + 10}px`;
  e.style.top = `${clamp(at.bottom - e.offsetHeight + 6, 54, Math.max(54, innerHeight - e.offsetHeight - 12))}px`;
}
/** Reads the page and brings the card up to date; only what changed is touched. */
async function look() {
  const c = card;
  if (!c) return;
  const s = await run(c.p, LOOK), x = c.parts;
  if (card !== c) return;
  const l = live.get(c.p.id);
  if (!l) return shut();
  const d = s ?? { on: l.audio, at: 0, len: 0, vol: 1, name: '', by: '', art: '', list: [] };
  const swap = (b, i, name) => { if (b.dataset.i !== i) { b.dataset.i = i; b.replaceChildren(icon(i)); b.setAttribute('aria-label', name); } };
  swap(x.main, d.on ? 'pause' : 'play', d.on ? tr('Pause') : tr('Play'));
  swap(x.hush, l.muted ? 'mute' : 'sound', l.muted ? tr('Unmute') : tr('Mute'));
  x.nx.hidden = !d.next;
  x.vol.hidden = !s; x.seek.parentNode.hidden = !d.len;
  if (!x.vol.held) x.vol.put(d.vol);
  if (d.len && !x.seek.held) { x.seek.max = d.len; x.seek.put(d.at); x.now.textContent = time(d.at); x.end.textContent = time(d.len); }
  const sig = JSON.stringify([d.name || title(c.p), d.by, d.art, d.list]);
  if (sig === c.sig) return;
  c.sig = sig;
  x.name.textContent = d.name || title(c.p); x.by.textContent = d.by || hostOf(c.p.url);
  // The page chose these addresses, so only https is loaded, and nothing at all for a private tab.
  const yt = /[?&]v=([\w-]{11})/.exec(c.p.url)?.[1], src = c.priv ? '' : yt ? `https://i.ytimg.com/vi/${yt}/mqdefault.jpg` : https(d.art) ? d.art : '';
  x.art.classList.toggle('none', !src);
  x.art.replaceChildren(src ? h('img', { src, alt: '', draggable: false }) : fav(c.p.url));
  x.list.hidden = !d.list.length;
  x.list.replaceChildren(...d.list.map(i => h('button', { onclick: b => { b.currentTarget.classList.add('chosen'); jump(c.p, i.v); } },
    c.priv ? null : h('img', { src: `https://i.ytimg.com/vi/${i.v}/default.jpg`, alt: '', loading: 'lazy', draggable: false }), h('span', {}, h('b', { class: 'cutoff' }, i.name), h('small', { class: 'cutoff' }, i.by)))));
  x.list.scrollTop = 0;
  if (c.e.style.visibility !== 'hidden') { place(); over(); }
}

const near = e => !!e.target.closest?.('#playing,.nowcard');
const left = () => { clearTimeout(wait); wait = card ? setTimeout(() => { if (card?.e.querySelector(':active')) return left(); shut(); }, 340) : null; };
document.addEventListener('pointerover', e => {
  if (e.pointerType === 'touch') return;
  if (!near(e)) return left();
  clearTimeout(wait);
  if (!card) wait = setTimeout(open, 160);
});
document.documentElement.addEventListener('pointerleft', leave);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && card) { e.stopPropagation(); shut(); } }, true);
addEventListener('resize', shut);
