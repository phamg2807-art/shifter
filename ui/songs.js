// The home page's own music: songs the user brought. It comes up with the home page and fades when the page is left.
import { tr } from './words.js';
import { h, ask, set, save, icon, toast, live, info, win, clamp } from './app.js';

export const media = f => `https://media.ship.local/${encodeURIComponent(f)}`;
const FIRST = { list: [], vol: .5, auto: true, stay: false, mix: false, at: 0 };
export const music = () => ({ ...FIRST, ...set.music });
export const keepMusic = o => { set.music = { ...music(), ...o }; save('settings'); eyes.forEach(f => f()); if (o.vol != null && song && want) song.volume = loud(); };
const eyes = new Set();
export const onMusic = f => { eyes.add(f); return () => eyes.delete(f); };

let song = null, home = false, want = false, hushed = false, ramp = 0, watch = 0, bad = 0;
/** What is heard follows the square of the slider, as ears do. */
const loud = () => music().vol ** 2;
const tell = () => eyes.forEach(f => f());
/** Sound never starts or ends at once. */
function fade(to, then) {
  clearInterval(ramp);
  const from = song.volume, t = performance.now();
  ramp = setInterval(() => { const x = Math.min(1, (performance.now() - t) / 700); song.volume = clamp(from + (to - from) * x, 0, 1); if (x === 1) { clearInterval(ramp); then?.(); } }, 30);
}
function load(i) {
  const m = music(), s = m.list[i];
  if (!s) return false;
  if (!song) {
    song = new Audio();
    song.onended = () => step(1);
    song.ontimeupdate = tell; song.onplay = () => { bad = 0; tell(); }; song.onpause = tell;
    song.onerror = () => { if (++bad >= music().list.length) { want = false; tell(); return toast(tr("Couldn't play {0}", music().list[music().at]?.name ?? '')); } step(1); };
  }
  if (song.of !== s.f) { song.of = s.f; song.src = media(s.f); }
  if (m.at !== i) keepMusic({ at: i });
  return true;
}
function start() {
  if (!load(Math.min(music().at, music().list.length - 1))) return;
  if (song.paused) { song.volume = 0; song.play().catch(() => {}); }
  fade(loud());
}
const halt = () => { if (song && !song.paused) fade(0, () => song.pause()); };
/** Another tab that sounds, or a page left behind, quiets the music for a while. */
function mind() {
  const other = [...live.values()].some(l => l.audio && !l.muted), ok = want && !other && win.awake && (home || music().stay);
  if (ok === !hushed && want) return;
  hushed = want && !ok;
  if (ok) start(); else halt();
}
const guard = () => { watch ||= setInterval(() => { mind(); if (!want && song?.paused) { clearInterval(watch); watch = 0; } }, 700); };
/** The home page came or went. */
export function atHomeNow(on) {
  home = on;
  if (on && !want && music().auto && music().list.length && !info.win && !atHomeNow.told) { want = true; hushed = true; }
  atHomeNow.told = true;
  if (want) { mind(); guard(); }
}
export const playing = () => !!(want && song && !song.paused);
export function playPause() {
  if (!music().list.length) return addSongs();
  want = !playing(); hushed = false;
  want ? (start(), guard()) : halt();
  tell();
}
export function step(d) {
  const m = music(), n = m.list.length;
  if (!n) return;
  let i = (m.at + d + n) % n;
  if (m.mix && n > 2) do i = Math.floor(Math.random() * n); while (i === m.at);
  load(i); song.currentTime = 0;
  if (want && !hushed) { song.volume = loud(); song.play().catch(() => {}); }
  tell();
}
export const pickSong = i => { load(i); song.currentTime = 0; want = true; hushed = false; start(); guard(); tell(); };
export async function addSongs() {
  const l = await ask('media', { song: true }).catch(x => (toast(String(x)), []));
  if (!l.length) return;
  const had = music().list.length;
  keepMusic({ list: [...music().list, ...l] });
  if (!had) pickSong(0);
}
export function dropSong(i) {
  const m = music(), was = m.list[i], now = song?.of === was.f, list = m.list.filter((_, k) => k !== i);
  keepMusic({ list, at: Math.max(0, Math.min(i < m.at ? m.at - 1 : m.at, list.length - 1)) });
  if (!now) return;
  song.pause(); song.of = '';
  if (list.length && want && !hushed) start(); else if (!list.length) want = false;
}

const time = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** The player as a part of the home page. */
export function player(e) {
  const name = h('b', { class: 'cutoff' }), at = h('small', { class: 'num' }), line = h('input', { type: 'range', class: 'glider', min: 0, max: 1000, value: 0, 'aria-label': tr('Position'), oninput: () => { if (song?.duration) song.currentTime = line.value / 1000 * song.duration; } });
  const b = (i, t, f, cls = '') => h('button', { class: `ib ${cls}`, 'aria-label': t, title: t, onclick: f }, icon(i)), big = b('play', tr('Play'), playPause, 'big');
  const box = h('div', { class: 'tunes' }, h('div', { class: 'row' }, h('span', { class: 'grow', style: 'display:grid' }, name, at), b('prev', tr('Previous song'), () => step(-1)), big, b('next', tr('Next song'), () => step(1))), line);
  let was;
  const draw = () => {
    const m = music(), s = m.list[m.at], on = !!song && !song.paused && want;
    if (!s) { if (was !== 0) e.replaceChildren(h('p', { class: 'soft' }, tr('Bring your own songs. They play while you are on the home page.')), h('button', { class: 'btn', style: 'justify-self:start', onclick: addSongs }, tr('Add songs'))); was = 0; return; }
    if (was !== 1) { e.replaceChildren(box); was = 1; }
    name.textContent = s.name;
    at.textContent = song?.of === s.f && song.duration ? `${time(song.currentTime)} / ${time(song.duration)}` : tr('{0} {0|song|songs}', m.list.length);
    if (big.on !== on) { big.on = on; big.replaceChildren(icon(on ? 'pause' : 'play')); big.setAttribute('aria-label', on ? tr('Pause') : tr('Play')); }
    const v = song?.duration && song.of === s.f ? song.currentTime / song.duration : 0;
    line.value = v * 1000; line.style.setProperty('--p', `${v * 100}%`);
  };
  draw();
  return onMusic(draw);
}
