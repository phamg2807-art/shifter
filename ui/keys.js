// Shortcuts that fit the page being read: GitHub, AI chats, and a bridge between any page and an AI chat.
import { h, ask, post, S, set, save, cur, curPane, hostOf, isWeb, title, icon, ib, float, closeLayer, toast, openTab, activate, live, plain, COMMANDS, exam, go, paneDone, copied } from './app.js';
import { arrows } from './extra.js';
import { peek } from './peek.js';

const run = (p, js, gesture = true) => ask('cdp', { id: p.id, m: 'Runtime.evaluate', p: { expression: js, awaitPromise: true, returnByValue: true, userGesture: gesture } }).then(r => { if (r.exceptionDetails) throw r.exceptionDetails.text; return r.result?.value; });
const copy = (t, say) => { if (!t) return toast('Không thấy gì để chép trên trang này'); copied(t, say); };
const text = (p, js, say) => run(p, js).then(t => copy(t, say), () => toast('Trang này không cho đọc'));

// ---------------------------------------------------------------- AI chats
export const CHATS = {
  chatgpt: ['ChatGPT', 'https://chatgpt.com/', /^(chatgpt\.com|chat\.openai\.com)$/, '[data-message-author-role=assistant] .markdown'],
  claude: ['Claude', 'https://claude.ai/new', /^claude\.ai$/, '.font-claude-response,[data-testid=assistant-message],.font-claude-message'],
  gemini: ['Gemini', 'https://gemini.google.com/app', /^gemini\.google\.com$/, 'message-content,model-response'],
  studio: ['AI Studio', 'https://aistudio.google.com/prompts/new_chat', /^aistudio\.google\.com$/, 'ms-chat-turn .model-prompt-container'],
  deepseek: ['DeepSeek', 'https://chat.deepseek.com/', /^chat\.deepseek\.com$/, '.ds-markdown'],
  grok: ['Grok', 'https://grok.com/', /^grok\.com$/, '.response-content-markdown'],
  perplexity: ['Perplexity', 'https://www.perplexity.ai/', /^perplexity\.ai$/, '.prose'],
  copilot: ['Copilot', 'https://copilot.microsoft.com/', /^copilot\.microsoft\.com$/, '[data-content=ai-message]'],
  qwen: ['Qwen', 'https://chat.qwen.ai/', /^chat\.qwen\.ai$/, '.markdown-content-container,.markdown-prose'],
  kimi: ['Kimi', 'https://www.kimi.com/', /^(kimi\.com|kimi\.moonshot\.cn)$/, '.markdown'],
  hf: ['HuggingChat', 'https://huggingface.co/chat/', /^huggingface\.co$/, '.prose'],
};
const chatOf = u => Object.keys(CHATS).find(k => CHATS[k][2].test(hostOf(u)) && (k !== 'hf' || u.includes('/chat')));
export const aiName = () => (CHATS[set.aiSite] ?? CHATS.chatgpt)[0];
/** The box a chat is typed into: the lowest large editable thing on the page. */
const BOX = `[...document.querySelectorAll('textarea,[contenteditable=true],[contenteditable=plaintext-only]')].filter(e=>{const r=e.getBoundingClientRect();return r.width>180&&r.height>12&&!e.disabled&&!e.readOnly&&getComputedStyle(e).visibility!=='hidden'}).sort((a,b)=>b.getBoundingClientRect().bottom-a.getBoundingClientRect().bottom)[0]`;
const focusBox = p => run(p, `(()=>{const e=${BOX};if(!e)return false;e.focus();if(e.select===undefined){const s=getSelection();s.selectAllChildren(e);s.collapseToEnd()}else e.setSelectionRange(e.value.length,e.value.length);return true})()`);
const answer = p => { const s = CHATS[chatOf(p.url)]?.[3]; return `(()=>{const l=[...document.querySelectorAll(${JSON.stringify(s)})].filter(e=>e.innerText.trim());return l.at(-1)?.innerText.trim()||''})()`; };
const LASTCODE = `(()=>{const l=[...document.querySelectorAll('pre code,pre,.cm-content')].filter(e=>e.innerText.trim()&&e.getBoundingClientRect().width);const e=l.at(-1);return e?(e.querySelector('code')??e).innerText.replace(/\\n$/,''):''})()`;

/** What the user selected, or a short pointer to the page, ready to paste into a chat. */
async function parcel(p, sel) {
  const s = sel ?? await run(p, `(()=>{const a=document.activeElement;return String(getSelection())||(a&&'selectionStart' in a?a.value.slice(a.selectionStart,a.selectionEnd):'')})()`).catch(() => '');
  const gh = repo(p.url);
  if (!s.trim()) return `${title(p)}\n${p.url}\n\n`;
  const code = gh && /\/(blob|pull|commit|compare)\//.test(p.url) || (s.match(/[{};=<>()]/g)?.length ?? 0) > s.length / 18 && s.includes('\n');
  return `${title(p)}\n${p.url}\n\n${code ? `\`\`\`\n${s.trim()}\n\`\`\`` : s.trim().split('\n').map(l => `> ${l}`).join('\n')}\n\n`;
}
/** Puts text into an AI chat and leaves sending to the user. */
export async function sendTo(sel, from = curPane()) {
  if (from && !isWeb(from.url)) return toast('Mở một trang web trước');
  const body = await parcel(from, sel), [name, url, host] = CHATS[set.aiSite] ?? CHATS.chatgpt, ws = S.cur;
  let t = S.tabs.find(t => t.ws === ws && t.panes.some(p => host.test(hostOf(p.url)) && chatOf(p.url))), p = t?.panes.find(p => host.test(hostOf(p.url)));
  if (p && live.has(p.id)) { t.focus = t.panes.indexOf(p); activate(t); } else { p = openTab(url, { beside: cur().panes.length < 2 }); await paneDone(p.id, 25000).catch(() => {}); }
  for (let i = 0; i < 24; i++) {
    if (await focusBox(p).catch(() => false)) {
      await ask('cdp', { id: p.id, m: 'Input.insertText', p: { text: body } }).catch(() => {});
      post('act', { id: p.id, a: 'focus' });
      return;
    }
    await new Promise(r => setTimeout(r, 400));
  }
  copy(body, `${name} chưa mở ô chat. Nội dung đã nằm trong bộ nhớ tạm.`);
}

// ---------------------------------------------------------------- GitHub
const NOTREPO = /^(settings|notifications|explore|marketplace|pulls|issues|codespaces|search|orgs|login|signup|features|topics|trending|sponsors|about|new|stars|dashboard)$/;
export function repo(u) { try { const x = new URL(u), [, o, r, ...rest] = x.pathname.split('/'); return x.hostname === 'github.com' && o && r && !NOTREPO.test(o) ? { o, r: r.replace(/\.git$/, ''), base: `https://github.com/${o}/${r}`, rest } : null; } catch { return null; } }
const pull = u => /^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/\d+/.exec(u)?.[0];
const file = u => /^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\//.test(u);

// id, icon, name, default keys, when it fits, what it does
const LIST = [
  ['send', 'send', () => `Gửi đoạn bôi đen hoặc trang này sang ${aiName()}`, 'alt+g', p => isWeb(p.url) && !chatOf(p.url), p => sendTo(null, p)],
  ['md', 'link', 'Chép liên kết dạng Markdown', 'alt+m', p => isWeb(p.url), p => copy(`[${title(p).replace(/[[\]]/g, '')}](${p.url})`, 'Đã chép liên kết Markdown')],
  ['code', 'code', 'Chép khối mã cuối cùng', 'alt+c', p => chatOf(p.url), p => text(p, LASTCODE, 'Đã chép khối mã')],
  ['answer', 'copy', 'Chép câu trả lời cuối cùng', 'alt+a', p => chatOf(p.url), p => text(p, answer(p), 'Đã chép câu trả lời')],
  ['box', 'edit', 'Nhảy vào ô chat', 'alt+i', p => chatOf(p.url), async p => { if (await focusBox(p).catch(() => false)) post('act', { id: p.id, a: 'focus' }); else toast('Chưa thấy ô chat'); }],
  ['new', 'plus', 'Cuộc trò chuyện mới', 'alt+n', p => chatOf(p.url), p => go(p, CHATS[chatOf(p.url)][1])],
  ['clone', 'term', 'Chép lệnh git clone', 'alt+c', p => repo(p.url), p => copy(`git clone ${repo(p.url).base}.git`, 'Đã chép lệnh clone')],
  ['raw', 'copy', 'Chép nội dung file', 'alt+r', p => file(p.url), p => text(p, `fetch(location.pathname.replace('/blob/','/raw/')).then(r=>r.ok?r.text():'')`, 'Đã chép cả file')],
  ['diff', 'split', 'Chép diff của pull request', 'alt+x', p => pull(p.url), p => text(p, `fetch(${JSON.stringify(pull(p.url))}+'.diff').then(r=>r.ok?r.text():'')`, 'Đã chép diff, dán vào AI để nhờ xem')],
  ['editor', 'edit', 'Mở repo trong VS Code trên web', 'alt+e', p => repo(p.url), p => openTab(p.url.replace('//github.com', '//github.dev'))],
  ['home', 'home', 'Trang chính của repo', 'alt+h', p => repo(p.url), p => go(p, repo(p.url).base)],
  ['issues', 'info', 'Issues', 'alt+i', p => repo(p.url), p => go(p, `${repo(p.url).base}/issues`)],
  ['pulls', 'split', 'Pull requests', 'alt+p', p => repo(p.url), p => go(p, `${repo(p.url).base}/pulls`)],
  ['actions', 'play', 'Actions', 'alt+a', p => repo(p.url), p => go(p, `${repo(p.url).base}/actions`)],
  ['log', 'clock', 'Lịch sử commit', 'alt+l', p => repo(p.url), p => go(p, `${repo(p.url).base}/commits`)],
];
const keyOf = a => set.keys?.[a[0]] ?? a[3], name = a => typeof a[2] === 'function' ? a[2]() : a[2];
export const fits = (p = curPane()) => LIST.filter(a => { try { return a[4](p); } catch { return false; } });
export const pretty = k => k.split('+').map(x => x[0].toUpperCase() + x.slice(1)).join('+');
let told = '';
/** Tells the host which extra combinations belong to the open page; every other page keeps its own keys. */
export function tellKeys() { const v = exam.on ? [] : [...fits().map(keyOf), ...Object.values(set.combos ?? {}), peek && 'esc'].filter(Boolean), k = v.join(); if (k !== told) { told = k; post('keys', { v }); } }
// ---------------------------------------------------------------- other keys for Shifter's own commands
/** Runs the command the user gave this combination to. A command that got another one no longer answers to its first. */
export function moved(k) {
  const l = COMMANDS(), at = l.find(c => set.combos?.[c.text] === k);
  if (at) { at.run(); return true; }
  return l.some(c => set.combos?.[c.text] !== undefined && c.first?.toLowerCase() === k);
}
let taker = null;
/** While a new combination is being recorded, those the host catches first go there too. */
export function recording(k) { if (!taker) return false; taker(k); return true; }
/** Editing keys and those every page needs stay as they are. */
export const usable = k => /^(ctrl|alt|ctrl\+shift|alt\+shift)\+[a-z]$|^f([2-9]|1[01])$/.test(k) && !/^ctrl\+[acvxyz]$/.test(k);
export function comboOf(v) {
  const c = /^(?:Key|Digit)(.)$|^(F\d+)$/.exec(v.code), n = (c?.[1] ?? c?.[2])?.toLowerCase();
  return n && [v.ctrlKey && 'ctrl', v.altKey && 'alt', v.shiftKey && 'shift', n].filter(Boolean).join('+');
}
export function devKey(k) { const p = curPane(), a = fits(p).find(a => keyOf(a) === k); if (a) { closeLayer(); Promise.resolve(a[5](p)).catch(() => toast('Không làm được trên trang này')); } return !!a; }
/** The open page's actions, for the command box. */
export const pageCommands = () => fits().map(a => [name(a), a[1], () => a[5](curPane()), keyOf(a) && pretty(keyOf(a))]);
export const special = p => isWeb(p.url) && (!!chatOf(p.url) || !!repo(p.url));

const WHERE = [['Trang đang mở', a => fits().includes(a)], ['Khi ở GitHub', a => LIST.indexOf(a) >= 6], ['Khi ở trang AI', a => LIST.indexOf(a) >= 2 && LIST.indexOf(a) < 6]];
/** Every shortcut on one sheet. Press a key's label to give it another combination. */
export function keySheet() {
  const p = curPane(), body = h('div', { class: 'sheetkeys' }), q = h('input', { placeholder: 'Tìm phím tắt', 'aria-label': 'Tìm phím tắt' });
  const record = (a, b) => {
    b.textContent = 'Bấm tổ hợp mới'; b.classList.add('on');
    const own = !!a.text, end = () => { taker = null; removeEventListener('keydown', on, true); save('settings'); told = '-'; tellKeys(); draw(); };
    const put = k => {
      if (own) {
        const l = COMMANDS(), was = l.find(c => c.text !== a.text && c.key?.toLowerCase() === k);
        if (k && !usable(k)) { toast('Dùng Ctrl hoặc Alt cùng một chữ cái, hoặc một phím F'); return end(); }
        if (was) { toast(`Tổ hợp này đang dùng cho “${was.text}”`); return end(); }
        if (k === a.first?.toLowerCase()) delete set.combos?.[a.text]; else (set.combos ??= {})[a.text] = k;
      } else if (k && (!/^alt\+(shift\+)?[a-z0-9]$/.test(k) || /^alt\+[1-9d]$/.test(k))) toast('Dùng Alt cùng một chữ cái, có thể thêm Shift'); else (set.keys ??= {})[a[0]] = k;
      end();
    };
    const on = v => {
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(v.key)) return;
      v.preventDefault(); v.stopPropagation();
      if (v.key === 'Escape') end(); else put(v.key === 'Backspace' ? '' : comboOf(v) || '?');
    };
    taker = put;
    addEventListener('keydown', on, true);
  };
  const caps = k => k.split('+').map(x => h('kbd', {}, x));
  const line = a => h('div', { class: 'li' }, icon(a[1]), h('button', { class: 'm', disabled: !fits(p).includes(a), onclick: () => { closeLayer(); a[5](p); } }, name(a)), h('button', { class: 'keycap', title: 'Bấm để đổi phím', onclick: b => record(a, b.currentTarget) }, keyOf(a) ? caps(pretty(keyOf(a))) : 'Đặt phím'));
  const ship = c => h('div', { class: 'li' }, icon(c.icon), h('button', { class: 'm', onclick: () => { closeLayer(); c.run(); } }, c.text), h('button', { class: `keycap${set.combos?.[c.text] === undefined ? '' : ' mine'}`, title: 'Bấm để đổi phím. Backspace để bỏ phím.', onclick: b => record(c, b.currentTarget) }, c.key ? caps(c.key) : 'Đặt phím'));
  const PARTS = [['Shifter', () => COMMANDS().filter((c, i, l) => l.findIndex(x => x.text === c.text) === i && !LIST.some(a => name(a) === c.text)).sort((a, b) => !a.key - !b.key)], ['GitHub', () => LIST.filter(a => WHERE[1][1](a))], ['Web AI', () => LIST.filter(a => WHERE[2][1](a))], ['Mọi trang', () => LIST.slice(0, 2)]];
  let part = repo(p.url) ? 1 : chatOf(p.url) ? 2 : 0;
  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Nhóm phím' }, PARTS.map(([n], i) => h('button', { onclick: () => { part = i; q.value = ''; draw(); } }, n)));
  const draw = () => {
    const w = plain(q.value.trim()), l = w ? PARTS.flatMap(x => x[1]()).filter((a, i, all) => all.indexOf(a) === i && plain(a.text ?? name(a)).includes(w)) : PARTS[part][1]();
    [...tabs.children].forEach((b, i) => b.setAttribute('aria-pressed', !w && i === part));
    ai.hidden = !w && part === 0; back.hidden = !Object.keys(set.combos ?? {}).length && !Object.keys(set.keys ?? {}).length;
    body.replaceChildren(...l.map(a => a.text ? ship(a) : line(a)));
    if (!l.length) body.append(h('p', { class: 'soft' }, 'Không có phím nào khớp'));
  };
  const to = h('select', { class: 'field', 'aria-label': 'AI nhận nội dung', onchange: () => { set.aiSite = to.value; save('settings'); draw(); } }, Object.entries(CHATS).map(([k, c]) => h('option', { value: k, selected: k === (set.aiSite ?? 'chatgpt') }, c[0]))), ai = h('label', { class: 'aipick' }, 'Gửi sang', to);
  q.oninput = draw;
  const back = h('button', { class: 'btn', onclick: () => { delete set.combos; delete set.keys; save('settings'); told = '-'; tellKeys(); draw(); toast('Mọi phím đã về như ban đầu'); } }, 'Đặt lại hết');
  float(h('div', { class: 'glass keysheet', role: 'dialog', 'aria-label': 'Phím tắt' }, h('div', { class: 'row' }, h('h3', { class: 'grow' }, 'Phím tắt'), h('label', { class: 'find' }, icon('search'), q), ib('x', 'Đóng (Esc)', closeLayer)), h('div', { class: 'row' }, tabs, h('span', { class: 'grow' }), ai, back), h('div', { class: 'sheetroll' }, body)), null, { focus: false });
  draw(); q.focus();
}
/** The same actions as a menu under the address bar's button. */
export function keyMenu(at) {
  const p = curPane(), l = fits(p), e = h('div', { class: 'glass menu', role: 'menu' }, l.map(a => h('button', { role: 'menuitem', onclick: () => { closeLayer(); a[5](p); } }, icon(a[1]), h('span', { class: 'cutoff' }, name(a)), h('span', { class: 'k' }, keyOf(a) ? pretty(keyOf(a)) : ''))), h('hr'), h('button', { role: 'menuitem', onclick: () => { closeLayer(); keySheet(); } }, icon('key'), 'Đổi phím tắt', h('span', { class: 'k' }, 'Ctrl+/')));
  arrows(e); float(e, at);
}
