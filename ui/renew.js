// A newer Shifter: told once, then the user updates, skips that version, or is asked again another day.
import { tr, LOCALE } from './words.js';
import { ask, post, h, ib, $ } from './base.js';
import { icon, mark } from './icons.js';
import { set, save, saved, exam, info, secret, intro } from './state.js';
import { over } from './hull.js';
import { toast, leave } from './float.js';
import { openTab } from './tabs.js';

const REST = 50 * 6e4, mb = n => (n / 1048576).toLocaleString(LOCALE, { maximumFractionDigits: 1 });
let bar = null, asked = 0, misses = 0, retry = 0, put = '';
const newer = (a, b) => { const [x, y] = [a, b].map(v => String(v).split('.').map(Number)); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };
/** The newer version known of. It is written down, so it is offered again at the next start even without a network. */
export const waiting = () => { const n = set.found; return n && set.renew !== false && n.version !== set.skip && newer(n.version, info.version) ? n : null; };
/** A quiet row in the sidebar for as long as a newer version waits. */
export function renewRow() {
  const n = exam.on ? null : waiting(), e = $('#renewrow:not(.going)');
  if (!n) return leave(e, { opacity: 0, transform: 'translateX(-10px)' }, 160, $('#side'));
  if (e?.v === n.version) return;
  e?.remove();
  const b = h('button', { id: 'renewrow', title: tr('Shifter {0} is here', n.version), onclick: () => $('#toasts .renew') ? $('#toasts .renew').leave() : card(n) }, icon('up'), h('span', { class: 't' }, tr('Update to {0}', n.version)));
  b.v = n.version; $('#side .dock')?.before(b);
}
/** At the start: what is already known first, then the newest from the network. */
export function renewStart() {
  if (waiting()) setTimeout(() => { if (!exam.on && !$('#toasts .renew')) card(waiting()); }, 1500);
  setTimeout(renew, 3000); setInterval(renew, 6e5);
  addEventListener('online', () => { asked = 0; renew(); });
}
/** The host tells how far the download is. */
export const renewed = m => { if (bar) { bar.value = m.got / m.all; bar.nextSibling.textContent = `${mb(m.got)} / ${mb(m.all)} MB`; } };

/** Looks for a newer version. By itself at every start and every hour, and soon again after a failure; `now` when the user asked, who then always gets an answer. */
export async function renew(now) {
  if (now !== true && (set.renew === false || exam.on || Date.now() - asked < REST)) return;
  let n;
  try { n = await ask('newest'); } catch (e) { if (now === true) toast(String(e)); else { clearTimeout(retry); retry = setTimeout(renew, [2e4, 6e4, 18e4][misses++] ?? 6e5); } return; }
  asked = Date.now(); misses = 0;
  if ((set.found?.version ?? '') !== (n?.version ?? '')) { set.found = n ? { version: n.version, notes: n.notes } : null; save('settings'); }
  renewRow();
  if (!n) return now === true ? toast(tr('You have the latest version')) : undefined;
  // Put off with Later, it keeps to its row in the sidebar until the next start.
  if (now === true || n.version !== set.skip && put !== n.version && !$('#toasts .renew')) card(n);
}

// ---------------------------------------------------------------- the browser Windows opens links with
/** Opens the page of Windows where it is chosen, and says so once it is done. No program may choose for the user. */
export async function makeDefault(done) {
  if (!await ask('default')) return toast(tr('Windows refused to register Shifter'));
  toast(tr('In the window that opened, press Set default next to Shifter'));
  let n = 90;
  const look = setInterval(async () => {
    const { def } = await ask('usual');
    if (def || !--n) clearInterval(look);
    if (def) { info.def = true; toast(tr('Links from every app now open in Shifter')); done?.(); }
  }, 2000);
}
/** Asked quietly in the corner a few times at most, weeks apart, never on the first day's welcome. */
export async function usual() {
  Object.assign(info, await ask('usual'));
  const a = set.usual ?? { n: 0, at: 0 };
  if (info.def || exam.on || secret() || intro() || a.n >= 3 || Date.now() - a.at < 12096e5 || $('#toasts .renew')) return;
  set.usual = { n: a.n + 1, at: Date.now() }; save('settings');
  const e = h('section', { class: 'glass renew', 'aria-label': tr('Make Shifter your default browser') }), bye = e.leave = () => { e.classList.add('bye'); setTimeout(() => { e.remove(); over(); }, 220); };
  e.append(h('div', { class: 'row' }, mark(), h('h3', { class: 'grow' }, tr('Make Shifter your default browser')), ib('x', tr('Later'), bye)),
    h('p', { class: 'soft' }, tr('Links from mail, chats and other apps will open here.')),
    h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: () => { set.usual.n = 9; save('settings'); bye(); } }, tr("Don't ask again")), h('button', { class: 'btn go', onclick: () => { bye(); makeDefault(); } }, tr('Make default'))));
  $('#toasts').append(e); setTimeout(over, 20);
}

function card(n) {
  $('#toasts .renew')?.remove();
  const foot = h('div', { class: 'row end' }), e = h('section', { class: 'glass renew', 'aria-label': tr('Shifter {0} is here', n.version) });
  const bye = () => { put = n.version; e.classList.add('bye'); setTimeout(() => { e.remove(); over(); }, 220); }, btn = (t, run, go) => h('button', { class: go ? 'btn go' : 'btn', onclick: run }, t);
  const offer = () => foot.replaceChildren(btn(tr('Skip this version'), () => { set.skip = n.version; save('settings'); renewRow(); bye(); toast(tr('Skipped. You can still update in Settings, About.')); }), btn(tr('Update'), get, true));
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
  e.leave = bye;
  e.append(h('div', { class: 'row' }, h('h3', { class: 'grow' }, tr('Shifter {0} is here', n.version)), ib('x', tr('Later'), bye)),
    h('ul', {}, n.notes.slice(0, 4).map(t => h('li', {}, t))),
    h('button', { class: 'more', onclick: () => openTab(`https://github.com/phamg2807-art/shifter/releases/tag/v${n.version}`) }, tr('See all changes')), foot);
  offer();
  $('#toasts').append(e);
  setTimeout(over, 20);
}
