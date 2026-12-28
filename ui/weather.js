// The weather on the home page. Nothing is asked before the user picks a town or presses the button for their own place; then Open-Meteo gets that place, no more.
import { tr } from './words.js';
import { h, ask, set, save, icon, float, closeLayer, toast, redraw } from './app.js';

const HALF = 18e5;
/** Weather codes of the WMO, in the few groups worth telling apart. */
export const kind = (c, day) => c === 0 ? [day ? 'sun' : 'moon', tr('Clear')] : c < 3 ? ['cloud', tr('Some clouds')] : c === 3 ? ['cloud', tr('Overcast')] : c < 50 ? ['fog', tr('Fog')] : c < 58 ? ['rain', tr('Drizzle')] : c < 70 ? ['rain', tr('Rain')] : c < 80 ? ['snow', tr('Snow')] : c < 83 ? ['rain', tr('Showers')] : c < 87 ? ['snow', tr('Snow')] : ['bolt', tr('Thunderstorm')];
/** The hours to show: every third one from now on, four in all. */
export const ahead = (hourly, now) => { const i = hourly.time.findIndex(t => t.slice(0, 13) >= now.slice(0, 13)); return i < 0 ? [] : [3, 6, 9, 12].map(d => i + d).filter(k => k < hourly.time.length).map(k => ({ at: hourly.time[k].slice(11, 16), t: hourly.temperature_2m[k], c: hourly.weather_code[k], day: hourly.is_day[k] })); };

const put = t => { set.town = t; delete set.sky; save('settings'); closeLayer(); redraw(); };
/** Finds a town while its name is typed, or the one the user is in. */
export function town(v) {
  const list = h('div', { class: 'towns' }), say = t => list.replaceChildren(h('p', { class: 'soft' }, t));
  const input = h('input', { placeholder: tr('Search for a town'), 'aria-label': tr('Search for a town'), spellcheck: false, autocomplete: 'off' });
  let wait, turn = 0;
  const look = async () => {
    const q = input.value.trim(), n = ++turn;
    if (q.length < 2) return void list.replaceChildren();
    try {
      const l = await ask('weather', { q });
      if (n !== turn) return;
      if (!l.length) return say(tr('No town with that name was found'));
      list.replaceChildren(...l.map(t => h('button', { class: 'li', onclick: () => put(t) }, icon('place'), h('span', { class: 'm' }, t.name, h('small', {}, t.area)))));
    } catch (x) { if (n === turn) say(String(x)); }
  };
  input.oninput = () => { clearTimeout(wait); wait = setTimeout(look, 280); };
  input.onkeydown = k => { if (k.key === 'Enter' && !k.isComposing) list.querySelector('button')?.click(); };
  const mine = h('button', { class: 'li mine', 'aria-pressed': !!set.town?.here, onclick: async () => {
    mine.disabled = true; mine.querySelector('small').textContent = tr('Looking');
    try { const t = await ask('here'); put({ ...t, here: Date.now() }); if (t.rough) toast(tr('Windows did not share your location, so this is a guess from your network. Search for your town if it is wrong.')); }
    catch (x) { mine.disabled = false; mine.querySelector('small').textContent = String(x); }
  } }, icon('place'), h('span', { class: 'm' }, tr('My location'), h('small', {}, tr('Follows you when you move'))));
  float(h('div', { class: 'glass panel townpick', role: 'dialog', 'aria-label': tr('Choose a town') }, h('label', { class: 'find' }, icon('search'), input), mine, list,
    set.town ? h('button', { class: 'li', onclick: () => put(undefined) }, icon('x'), h('span', { class: 'm' }, tr('Stop following {0}', set.town.name))) : null), v?.currentTarget ?? v);
}
/** The weather for the island: what is known at once from `last`, brought up to date when it is old. */
export async function sky() {
  if (!set.town || set.sky?.of === set.town.name && Date.now() - set.sky.at < HALF) return;
  const { name, lat, lon } = set.town, w = await ask('weather', { lat, lon }).catch(() => null);
  if (w && set.town?.name === name) { set.sky = { of: name, at: Date.now(), w }; save('settings'); }
}
sky.last = () => set.town && set.sky?.of === set.town.name ? set.sky.w : null;
const deg = t => `${Math.round(t)}°`;

export function weather(e) {
  if (!set.town) { e.append(h('p', { class: 'soft' }, tr('See the weather where you are, or in any town.')), h('button', { class: 'btn', style: 'align-self:start', onclick: town }, tr('Choose a town'))); return; }
  let dead = false;
  const draw = ({ w }) => {
    const c = w.current, [i, name] = kind(c.weather_code, c.is_day);
    e.title = 'Open-Meteo.com';
    e.replaceChildren(h('div', { class: 'temp' }, h('b', {}, deg(w.current.temperature_2m)), icon(i), h('span', {}, name, h('small', {}, tr('{0} to {1}', deg(w.daily.temperature_2m_min[0]), deg(w.daily.temperature_2m_max[0]))))),
      c.apparent_temperature == null ? '' : h('p', { class: 'soft num' }, tr('Feels like {0}, humidity {1}%, wind {2} km/h', deg(c.apparent_temperature), Math.round(c.relative_humidity_2m), Math.round(c.wind_speed_10m))),
      h('div', { class: 'hours' }, ahead(w.hourly, w.current.time).map(x => h('span', {}, x.at, icon(kind(x.c, x.day)[0]), h('b', {}, deg(x.t))))));
  };
  const look = async () => {
    const had = set.sky?.of === set.town.name ? set.sky : null;
    if (had) draw(had);
    if (had && Date.now() - had.at < HALF) return;
    // Someone who moved gets the weather of the new place.
    if (set.town.here && Date.now() - set.town.here > 6 * HALF) { const t = await ask('here').catch(() => null); if (dead) return; if (t && !t.rough) { set.town = { ...t, here: Date.now() }; e.parentNode?.querySelector('.side button')?.replaceChildren(t.name); } }
    try { const w = await ask('weather', { lat: set.town.lat, lon: set.town.lon }); set.sky = { of: set.town.name, at: Date.now(), w }; save('settings'); if (!dead) draw(set.sky); } catch (x) { if (!had && !dead) e.replaceChildren(h('p', { class: 'soft' }, String(x))); }
  };
  look();
  const id = setInterval(look, HALF);
  return () => { dead = true; clearInterval(id); };
}
weather.side = () => set.town ? h('button', { title: tr('Choose a town'), onclick: town }, set.town.here ? icon('place') : null, set.town.name) : null;
