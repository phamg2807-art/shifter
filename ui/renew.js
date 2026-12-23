// A newer Shifter: told once, then the user updates, skips that version, or is asked again another day.
import { ask, post, h, ib, $ } from './base.js';
import { set, save, saved, exam } from './state.js';
import { over } from './hull.js';
import { toast } from './float.js';
import { openTab } from './tabs.js';

const DAY = 864e5, mb = n => (n / 1048576).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
let bar = null;
/** The host tells how far the download is. */
export const renewed = m => { if (bar) { bar.value = m.got / m.all; bar.nextSibling.textContent = `${mb(m.got)} / ${mb(m.all)} MB`; } };

/** Looks for a newer version. By itself once a day; `now` when the user asked, who then always gets an answer. */
export async function renew(now) {
  if (now !== true && (set.renew === false || exam.on || Date.now() - (set.renewAt ?? 0) < DAY)) return;
  let n;
  try { n = await ask('newest'); } catch (e) { if (now === true) toast(String(e)); return; }
  set.renewAt = Date.now(); save('settings');
  if (!n) return now === true ? toast('Bạn đang dùng bản mới nhất') : undefined;
  if (now === true || n.version !== set.skip) card(n);
}

function card(n) {
  $('#toasts .renew')?.remove();
  const foot = h('div', { class: 'row end' }), e = h('section', { class: 'glass renew', 'aria-label': `Shifter ${n.version} đã có` });
  const bye = () => { e.classList.add('bye'); setTimeout(() => { e.remove(); over(); }, 220); }, btn = (t, run, go) => h('button', { class: go ? 'btn go' : 'btn', onclick: run }, t);
  const offer = () => foot.replaceChildren(btn('Bỏ qua bản này', () => { set.skip = n.version; save('settings'); bye(); toast('Đã bỏ qua. Cài đặt, Giới thiệu vẫn cập nhật được.'); }), btn('Cập nhật', get, true));
  const get = async () => {
    bar = h('progress', { max: 1, value: 0, 'aria-label': 'Đang tải bản mới' });
    foot.replaceChildren(bar, h('small', {}, 'Đang tải')); over();
    try {
      await ask('renew');
      e.querySelector('h3').textContent = `Shifter ${n.version} đã sẵn sàng`;
      foot.replaceChildren(btn('Để lần mở sau', bye), btn('Mở lại ngay', () => { post('save', { k: 'settings', v: set }); post('save', { k: 'state', v: saved() }); post('anew'); }, true));
    } catch (x) { toast(String(x), null, null, true); offer(); }
    bar = null; over();
  };
  e.append(h('div', { class: 'row' }, h('h3', { class: 'grow' }, `Shifter ${n.version} đã có`), ib('x', 'Để sau', bye)),
    h('ul', {}, n.notes.slice(0, 4).map(t => h('li', {}, t))),
    h('button', { class: 'more', onclick: () => openTab(`https://github.com/phamg2807-art/shifter/releases/tag/v${n.version}`) }, 'Xem mọi thay đổi'), foot);
  offer();
  $('#toasts').append(e);
  setTimeout(over, 20);
}
