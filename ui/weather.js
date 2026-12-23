// The weather on the home page. Nothing is asked before the user names a town; then Open-Meteo gets that town's place, no more.
import { tr } from './words.js';
import { h, ask, set, save, icon, form, toast, redraw } from './app.js';

const HALF = 18e5;
/** Weather codes of the WMO, in the few groups worth telling apart. */
export const kind = (c, day) => c === 0 ? [day ? 'sun' : 'moon', tr('Clear')] : c < 3 ? ['cloud', tr('Some clouds')] : c === 3 ? ['cloud', tr('Overcast')] : c < 50 ? ['fog', tr('Fog')] : c < 58 ? ['rain', tr('Drizzle')] : c < 70 ? ['rain', tr('Rain')] : c < 80 ? ['snow', tr('Snow')] : c < 83 ? ['rain', tr('Showers')] : c < 87 ? ['snow', tr('Snow')] : ['bolt', tr('Thunderstorm')];
/** The hours to show: every third one from now on, four in all. */
export const ahead = (hourly, now) => { const i = hourly.time.findIndex(t => t.slice(0, 13) >= now.slice(0, 13)); return i < 0 ? [] : [3, 6, 9, 12].map(d => i + d).filter(k => k < hourly.time.length).map(k => ({ at: hourly.time[k].slice(11, 16), t: hourly.temperature_2m[k], c: hourly.weather_code[k], day: hourly.is_day[k] })); };

const town = () => form(tr('Weather'), [{ k: 'q', label: tr('Town'), val: set.town?.name, hint: 'Ho Chi Minh City' }], tr('Save'), v => {
  if (!v.q) { delete set.town; save('settings'); redraw(); return; }
  ask('weather', { q: v.q }).then(t => { if (!t) return toast(tr('No town with that name was found')); set.town = t; save('settings'); redraw(); }, x => toast(String(x)));
});
const deg = t => `${Math.round(t)}°`;

export function weather(e) {
  if (!set.town) { e.append(h('p', { class: 'soft' }, tr('Name your town to see the weather here.')), h('button', { class: 'btn', style: 'align-self:start', onclick: town }, tr('Choose a town'))); return; }
  let dead = false;
  const draw = ({ w }) => {
    const [i, name] = kind(w.current.weather_code, w.current.is_day);
    e.title = 'Open-Meteo.com';
    e.replaceChildren(h('div', { class: 'temp' }, h('b', {}, deg(w.current.temperature_2m)), icon(i), h('span', {}, name, h('small', {}, tr('{0} to {1}', deg(w.daily.temperature_2m_min[0]), deg(w.daily.temperature_2m_max[0]))))),
      h('div', { class: 'hours' }, ahead(w.hourly, w.current.time).map(x => h('span', {}, x.at, icon(kind(x.c, x.day)[0]), h('b', {}, deg(x.t))))));
  };
  const look = async () => {
    const had = set.sky?.of === set.town.name ? set.sky : null;
    if (had) draw(had);
    if (had && Date.now() - had.at < HALF) return;
    try { const w = await ask('weather', { lat: set.town.lat, lon: set.town.lon }); set.sky = { of: set.town.name, at: Date.now(), w }; save('settings'); if (!dead) draw(set.sky); } catch (x) { if (!had && !dead) e.replaceChildren(h('p', { class: 'soft' }, String(x))); }
  };
  look();
  const id = setInterval(look, HALF);
  return () => { dead = true; clearInterval(id); };
}
weather.side = () => set.town ? h('button', { title: tr('Choose a town'), onclick: town }, set.town.name) : null;
