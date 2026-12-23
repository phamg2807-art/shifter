// Reader mode. `reader` runs inside the page, so it uses nothing from outside itself but `tr` and `LOCALE`, which `read` sends along. The page's own markup is never
// copied: a small set of elements is made anew and filled with text, so scripts, styles and trackers stay behind.
import { tr, speak, VI, LOCALE } from './words.js';
import { ask, set, save, curPane, isWeb, live, toast } from './app.js';

export function reader(pref) {
  const open = document.querySelector('ship-reader');
  if (open) { open.shut(); return 'closed'; }
  const BLOCK = /^(P|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|FIGURE|FIGCAPTION|TABLE|THEAD|TBODY|TR|TD|TH|HR|DIV|SECTION|ARTICLE|MAIN|HEADER|DL|DT|DD|DETAILS|SUMMARY)$/;
  const KEEP = /^(P|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|CODE|EM|STRONG|B|I|SUP|SUB|BR|HR|FIGURE|FIGCAPTION|TABLE|THEAD|TBODY|TR|TD|TH|DL|DT|DD|MARK|S|DEL|Q)$/;
  const DROP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|NAV|ASIDE|FOOTER|FORM|BUTTON|INPUT|SELECT|TEXTAREA|IFRAME|OBJECT|EMBED|SVG|CANVAS|VIDEO|AUDIO|DIALOG|SHIP-SCROLL)$/i;
  const NOISE = /(^|[\s_-])(ads?|advert\w*|share|sharing|social|comments?|related|recommend\w*|promo|sponsor\w*|sidebar|newsletter|subscribe|breadcrumbs?|pagination|toolbar|tags?|cookie|popup|modal)([\s_-]|$)/i;
  const tag = e => `${e.id} ${typeof e.className === 'string' ? e.className : ''}`, len = e => e.textContent.replace(/\s+/g, ' ').trim().length;
  const links = e => { let n = 0; for (const a of e.querySelectorAll('a')) n += len(a); return n / Math.max(1, len(e)); };
  const seen = e => !e.checkVisibility || e.checkVisibility();
  const bad = e => DROP.test(e.tagName) || !seen(e) || e.getAttribute('aria-hidden') === 'true' && e.tagName !== 'IMG' || NOISE.test(tag(e)) && !/^(ARTICLE|MAIN|BODY)$/.test(e.tagName) && len(e) < 1500;
  // The block whose own paragraphs hold the most text wins; what is mostly links counts for little.
  const marks = new Map(), add = (e, n) => { if (e && e !== document.documentElement) marks.set(e, (marks.get(e) ?? (/^(ARTICLE|MAIN)$/.test(e.tagName) ? 20 : NOISE.test(tag(e)) ? -25 : 0)) + n); };
  for (const p of document.querySelectorAll('p,pre,blockquote,td,li,div')) {
    const own = /^(P|PRE|BLOCKQUOTE)$/.test(p.tagName) ? len(p) : [...p.childNodes].reduce((n, c) => n + (c.nodeType === 3 ? c.data.trim().length : 0), 0);
    if (own < 40 || !seen(p) || p.closest('nav,aside,footer,form')) continue;
    const n = 1 + Math.min(own / 100, 5) + (p.textContent.match(/[,;，]/g)?.length ?? 0) * .3;
    add(p.parentElement, n); add(p.parentElement?.parentElement, n / 2); if (p.tagName === 'DIV') add(p, n);
  }
  let best = null, top = 0;
  for (const [e, n] of marks) { const v = n * (1 - links(e)); if (v > top) { top = v; best = e; } }
  if (!best || len(best) < 400) return 'none';
  // A text cut into several boxes: go up as long as the parent holds clearly more text and is not mostly links.
  while (best.parentElement && best.parentElement !== document.body && len(best.parentElement) > len(best) * 1.35 && links(best.parentElement) < .25 && !NOISE.test(tag(best.parentElement))) best = best.parentElement;

  const E = (t, c, ...kids) => { const e = document.createElement(t); if (c) e.className = c; e.append(...kids.filter(k => k != null)); return e; };
  const copy = (from, to) => {
    for (const n of from.childNodes) {
      if (n.nodeType === 3) { if (n.data.trim() || to.lastChild && !BLOCK.test(to.tagName)) to.append(n.data); else if (n.data && to.lastChild?.nodeType === 3) to.append(' '); continue; }
      if (n.nodeType !== 1 || bad(n)) continue;
      const T = n.tagName;
      if (T === 'IMG') {
        const src = n.currentSrc || n.src || n.dataset.src;
        if (/^https?:/.test(src) && (n.naturalWidth || n.width) >= 160) { const i = E('img'); i.src = src; i.alt = n.alt; i.loading = 'lazy'; to.append(i); }
        continue;
      }
      if (/^(UL|OL|DIV|SECTION|TABLE)$/.test(T) && len(n) < 900 && n.querySelectorAll('a').length > 2 && links(n) > .6) continue;
      const box = !KEEP.test(T) && BLOCK.test(T), flat = box && ![...n.children].some(c => BLOCK.test(c.tagName) || c.querySelector('p,div,ul,ol,table,figure'));
      let e;
      if (T === 'A') { e = E('a'); if (/^https?:/.test(n.href)) { e.href = n.href; e.rel = 'noreferrer'; } } else e = KEEP.test(T) ? E(T === 'H1' ? 'h2' : T.toLowerCase()) : flat ? E('p') : null;
      if (!e) { copy(n, to); continue; }
      if (T === 'PRE') e.textContent = n.innerText; else copy(n, e);
      if (/^(BR|HR)$/.test(T) || e.textContent.trim() || e.querySelector('img')) to.append(e);
    }
  };
  const meta = (...k) => k.map(x => document.querySelector(`meta[property="${x}"],meta[name="${x}"]`)?.content?.trim()).find(Boolean);
  const name = (meta('og:title') || document.querySelector('h1')?.innerText || document.title).trim(), by = meta('author', 'article:author'), when = new Date(meta('article:published_time', 'date') ?? NaN);
  const text = E('div', 'text');
  copy(best, text);
  const h1 = text.querySelector('h2'); if (h1 && h1.textContent.trim() === name) h1.remove();
  const words = text.textContent.trim().split(/\s+/).length;
  if (words < 60) return 'none';

  const P = { size: 19, look: 'light', rate: 1, ...pref }, LOOKS = { light: ['#fff', '#1b2436', tr('Light')], paper: ['#f3ecdc', '#3b3024', tr('Paper')], dark: ['#17181c', '#d9dce3', tr('Dark')] };
  if (!LOOKS[P.look]) P.look = 'light';
  const host = document.createElement('ship-reader'), root = host.attachShadow({ mode: 'closed' }), css = new CSSStyleSheet();
  css.replaceSync(`:host{all:initial;position:fixed!important;inset:0;z-index:2147483645;overflow:auto;scrollbar-width:thin;overscroll-behavior:contain;background:var(--bg);color:var(--ink);font:var(--s)/1.7 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;transition:background .25s,color .25s}
article{max-width:38em;margin:0 auto;padding:84px 24px 120px;overflow-wrap:break-word}h1{font-size:1.75em;line-height:1.25;font-weight:650;margin:0 0 .5em;text-wrap:balance}.by{font-size:.78em;opacity:.65;margin:0 0 2.2em}
p,ul,ol,pre,blockquote,figure,table,dl{margin:0 0 1.1em}h2,h3,h4,h5,h6{line-height:1.3;font-weight:650;margin:1.7em 0 .5em;font-size:1.12em}h2{font-size:1.32em}li{margin:.3em 0}ul,ol{padding-left:1.4em}
a{color:inherit;text-decoration-color:color-mix(in srgb,currentColor 40%,transparent);text-underline-offset:.18em}a:hover{text-decoration-color:currentColor}
img{display:block;max-width:100%;height:auto;margin:1.4em auto;border-radius:10px}figcaption{font-size:.8em;opacity:.65;text-align:center;margin-top:-.7em}
blockquote{margin-left:0;padding-left:1.1em;border-left:3px solid color-mix(in srgb,currentColor 25%,transparent)}pre{padding:14px 16px;border-radius:10px;overflow:auto;background:color-mix(in srgb,currentColor 7%,transparent);font-size:.82em;line-height:1.55}pre,code{font-family:"Cascadia Code",Consolas,monospace}code{font-size:.9em}
table{border-collapse:collapse;display:block;overflow:auto;font-size:.88em}td,th{border:1px solid color-mix(in srgb,currentColor 18%,transparent);padding:6px 10px;text-align:left}hr{border:0;border-top:1px solid color-mix(in srgb,currentColor 18%,transparent);margin:2em 0}
.now{background:color-mix(in srgb,#2f6bff 16%,transparent);box-shadow:0 0 0 6px color-mix(in srgb,#2f6bff 16%,transparent);border-radius:3px}
.bar{position:sticky;top:12px;z-index:1;height:0;display:flex;justify-content:center;font-size:14px;line-height:1}.bar>div{display:flex;gap:4px;align-items:center;height:44px;padding:0 6px;border-radius:15px;background:var(--bg);box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 12%,transparent),0 6px 20px rgb(0 0 0/.12)}
button{all:unset;box-sizing:border-box;cursor:pointer;min-width:34px;height:32px;padding:0 10px;border-radius:10px;text-align:center;line-height:32px}button:hover{background:color-mix(in srgb,currentColor 9%,transparent)}button:focus-visible{outline:2px solid #2f6bff}button[hidden]{display:none}
.dot{min-width:32px;width:32px;padding:0;display:grid;place-items:center}.dot::before{content:"";width:18px;height:18px;border-radius:50%;background:var(--d);box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 35%,transparent)}.dot[aria-pressed=true]::before{box-shadow:0 0 0 2px var(--bg),0 0 0 4px #2f6bff}
i{width:1px;height:20px;background:color-mix(in srgb,currentColor 15%,transparent)}@media print{.bar{display:none}}`);
  root.adoptedStyleSheets = [css];
  const paint = () => { host.style.setProperty('--bg', LOOKS[P.look][0]); host.style.setProperty('--ink', LOOKS[P.look][1]); host.style.setProperty('--s', `${P.size}px`); host.style.colorScheme = P.look === 'dark' ? 'dark' : 'light'; dots.forEach((b, i) => b.setAttribute('aria-pressed', Object.keys(LOOKS)[i] === P.look)); };
  const btn = (t, tip, run, c) => { const b = E('button', c, t); b.title = tip; b.setAttribute('aria-label', tip); b.onclick = run; return b; };
  const dots = Object.entries(LOOKS).map(([k, v]) => { const b = btn('', tr('{0} background', v[2].toLowerCase()), () => { P.look = k; paint(); }, 'dot'); b.style.setProperty('--d', v[0]); return b; });
  // Reading aloud goes one paragraph at a time, from the first one in view.
  const parts = () => [...root.querySelectorAll('h1,.text p,.text h2,.text h3,.text h4,.text li,.text blockquote,.text figcaption')].filter(e => e.textContent.trim() && !e.querySelector('p,li'));
  let at = -1, list = [];
  const say = window.speechSynthesis, stop = () => { at = -1; say?.cancel(); root.querySelector('.now')?.classList.remove('now'); hear.textContent = tr('Listen'); speed.hidden = true; };
  const vi = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(text.textContent), lang = vi ? 'vi' : (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
  const next = () => {
    root.querySelector('.now')?.classList.remove('now');
    const e = list[at]; if (!e) return stop();
    const u = new SpeechSynthesisUtterance(e.textContent), voice = say.getVoices().find(v => v.lang.toLowerCase().startsWith(lang)), mine = at;
    if (voice) u.voice = voice; u.lang = voice?.lang ?? lang; u.rate = P.rate;
    u.onend = () => { if (at === mine) { at++; next(); } }; u.onerror = v => { if (at === mine && !/interrupted|canceled/.test(v.error)) stop(); };
    e.classList.add('now');
    const r = e.getBoundingClientRect(); if (r.top < 80 || r.bottom > innerHeight - 40) e.scrollIntoView({ block: 'center', behavior: 'smooth' });
    say.speak(u);
  };
  const hear = btn(tr('Listen'), tr('Read aloud from the current paragraph'), () => {
    if (at >= 0) return stop();
    if (!say?.getVoices().some(v => v.lang.toLowerCase().startsWith(lang))) { hear.textContent = lang === 'vi' ? tr('There is no Vietnamese voice yet. Add one in Windows Settings, Time & language, Speech') : tr('Windows has no voice for this language yet'); setTimeout(() => { if (at < 0) hear.textContent = tr('Listen'); }, 6000); return; }
    list = parts(); at = Math.max(0, list.findIndex(e => e.getBoundingClientRect().bottom > 90)); hear.textContent = tr('Stop'); speed.hidden = false; next();
  });
  const speed = btn(`${P.rate}×`, tr('Reading speed'), () => { const l = [.8, 1, 1.25, 1.5, 2]; P.rate = l[(l.indexOf(P.rate) + 1) % l.length]; speed.textContent = `${P.rate}×`; if (at >= 0) { const k = at; at = -1; say.cancel(); at = k; next(); } });
  speed.hidden = true; say?.getVoices();
  const more = n => () => { P.size = Math.min(30, Math.max(14, P.size + n)); paint(); };
  const h = E('h1'); h.textContent = name;
  const by2 = E('p', 'by', [by && !/^https?:/.test(by) ? by : location.hostname.replace(/^www\./, ''), isNaN(when) ? '' : when.toLocaleDateString(LOCALE), tr('{0} min read', Math.max(1, Math.round(words / 220)))].filter(Boolean).join(', '));
  const shutB = btn(tr('Close'), tr('Back to the original page (Esc)'), () => host.shut());
  root.append(E('div', 'bar', E('div', '', btn('A−', tr('Smaller text'), more(-1)), btn('A+', tr('Larger text'), more(1)), E('i'), ...dots, E('i'), hear, speed, E('i'), shutB)), E('article', '', h, by2, text));
  paint();
  const was = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';
  document.documentElement.append(host);
  host.tabIndex = -1; host.focus({ preventScroll: true });
  return new Promise(done => {
    const keys = e => { if (e.key === 'Escape') { e.preventDefault(); host.shut(); } if (!e.ctrlKey && !e.altKey) e.stopImmediatePropagation(); };
    addEventListener('keydown', keys, true);
    host.shut = () => { stop(); removeEventListener('keydown', keys, true); document.documentElement.style.overflow = was; if (matchMedia('(prefers-reduced-motion:reduce)').matches) host.remove(); else host.animate({ opacity: 0 }, 160).finished.finally(() => host.remove()); done({ size: P.size, look: P.look, rate: P.rate }); };
  });
}

/** Opens or closes the reader on a page and keeps the look the user chose there. */
export async function read(p = curPane()) {
  if (!isWeb(p.url) || !live.has(p.id)) return toast(tr('Open a web page first'));
  const dark = document.documentElement.classList.contains('dark') || document.documentElement.classList.contains('oled');
  // The reader works inside the page, so its words go along.
  const code = String(reader), words = VI && Object.fromEntries(Object.entries(VI).filter(([k]) => code.includes(k)));
  const r = await ask('cdp', { id: p.id, m: 'Runtime.evaluate', p: { expression: `(()=>{const LOCALE=${JSON.stringify(LOCALE)},tr=(${speak})(${JSON.stringify(words)});return (${reader})(${JSON.stringify(set.reader ?? { look: dark ? 'dark' : 'light' })})})()`, awaitPromise: true, returnByValue: true, userGesture: true } }).catch(() => null), v = r?.result?.value;
  if (v === 'none') return toast(tr('There is no article to read on this page'));
  // The page could have answered anything, so only the three known choices are taken.
  if (v && typeof v === 'object') { set.reader = { size: Math.min(30, Math.max(14, Number(v.size) || 19)), look: ['light', 'paper', 'dark'].includes(v.look) ? v.look : 'light', rate: Math.min(2, Math.max(.8, Number(v.rate) || 1)) }; save('settings'); }
}
