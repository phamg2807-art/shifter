// A newer Shifter: told once, then the user updates, skips that version, or is asked again another day.
import { tr, LOCALE } from './words.js';
import { ask, post, h, ib, $ } from './base.js';
import { set, save, saved, exam } from './state.js';
import { over } from './hull.js';
import { toast } from './float.js';
import { openTab } from './tabs.js';

const DAY = 864e5, REST = 2.5 * 36e5, mb = n => (n / 1048576).toLocaleString(LOCALE, { maximumFractionDigits: 1 });
let bar = null, asked = 0;
/** The host tells how far the download is. */
export const renewed = m => { if (bar) { bar.value = m.got / m.all; bar.nextSibling.textContent = `${mb(m.got)} / ${mb(m.all)} MB`; } };

/** Looks for a newer version, on the hourly tick of app.js. By itself at every start and every three hours; `now` when the user asked, who then always gets an answer. */
export async function renew(now) {
  if (now !== true && (set.renew === false || exam.on || Date.now() - asked < REST)) return;
  let n;
  try { n = await ask('newest'); } catch (e) { if (now === true) toast(String(e)); return; }
  asked = Date.now();
  if (!n) return now === true ? toast(tr('You have the latest version')) : undefined;
  // One put off with Later stays away for a day.
  const off = set.later?.v === n.version && Date.now() - set.later.at < DAY;
  if (now === true || (n.version !== set.skip && !off)) card(n);
}

function card(n) {
  $('#toasts .renew')?.remove();
  const foot = h('div', { class: 'row end' }), e = h('section', { class: 'glass renew', 'aria-label': tr('Shifter {0} is here', n.version) });
  const bye = () => { set.later = { v: n.version, at: Date.now() }; save('settings'); e.classList.add('bye'); setTimeout(() => { e.remove(); over(); }, 220); }, btn = (t, run, go) => h('button', { class: go ? 'btn go' : 'btn', onclick: run }, t);
  const offer = () => foot.replaceChildren(btn(tr('Skip this version'), () => { set.skip = n.version; save('settings'); bye(); toast(tr('Skipped. You can still update in Settings, About.')); }), btn(tr('Update'), get, true));
  const get = async () => {
    bar = h('progress', { max: 1, value: 0, 'aria-label': tr('Downloading the new version') });
    foot.replaceChildren(bar, h('small', {}, tr('Downloading'))); over();
    try {
      await ask('renew');
      e.querySelector('h3').textContent = tr('Shifter {0} is ready', n.version);
      foot.replaceChildren(btn(tr('Use it next time'), bye), btn(tr('Restart now'), () => { post('save', { k: 'settings', v: set }); post('save', { k: 'state', v: saved() }); post('anew'); }, true));
    } catch (x) { toast(String(x), null, null, true); offer(); }
    bar = null; over();
  };
  e.append(h('div', { class: 'row' }, h('h3', { class: 'grow' }, tr('Shifter {0} is here', n.version)), ib('x', tr('Later'), bye)),
    h('ul', {}, n.notes.slice(0, 4).map(t => h('li', {}, t))),
    h('button', { class: 'more', onclick: () => openTab(`https://github.com/phamg2807-art/shifter/releases/tag/v${n.version}`) }, tr('See all changes')), foot);
  offer();
  $('#toasts').append(e);
  setTimeout(over, 20);
}
