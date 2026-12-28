// YouTube tools: no ads, chosen quality, speed, sound, own subtitles, listening mode, ambient light, Shorts controls.
(() => {
  if (!/(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname) || location.hostname === 'accounts.youtube.com') return;

  const KEY = 'ship-youtube';
  const cfg = Object.assign({
    ads: true, speed: 1, quality: 'highres', smooth: 0, codec: 'auto', boost: 1, level: false, eq: 'flat', sponsor: true, shorts: false, next: true, stats: false, focus: false,
    glow: true, glowk: .85, night: true, music: false, automusic: false, wide: false, ends: true, wheel: false,
    sub: true, subsize: 1, subfont: 'soft', subback: 'glass', subcolor: '#ffffff', suby: 8, sublang: '', sing: true, sublag: 0,
    sspeed: 1, snext: false, sclean: false,
    tone: 'studio', b0: 0, b1: 0, b2: 0, b3: 0, b4: 0, width: 1, lrc: false,
  }, (() => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } })());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch {} };

  // ---- ads: remove them from the player's data before YouTube reads it
  const AD_KEYS = ['adPlacements', 'adSlots', 'playerAds', 'adBreakHeartbeatParams'];
  const prune = o => {
    if (!cfg.ads || !o || typeof o !== 'object') return o;
    for (const x of [o, o.playerResponse, ...(Array.isArray(o) ? o.map(y => y?.playerResponse) : [])])
      if (x && typeof x === 'object') for (const k of AD_KEYS) if (k in x) delete x[k];
    return o;
  };
  const parse = JSON.parse;
  JSON.parse = function (...a) { return prune(parse.apply(this, a)); };
  const json = Response.prototype.json;
  Response.prototype.json = function () { return json.call(this).then(prune); };
  let initial;
  try { Object.defineProperty(window, 'ytInitialPlayerResponse', { configurable: true, get: () => initial, set: v => { initial = prune(v); } }); } catch {}

  // ---- codec: hide the others so YouTube serves the chosen one
  const wanted = type => {
    if (cfg.codec === 'auto' || !/video\//.test(type)) return true;
    const c = /av01/.test(type) ? 'av1' : /vp0?9/.test(type) ? 'vp9' : /avc1/.test(type) ? 'h264' : null;
    return !c || c === cfg.codec;
  };
  if (window.MediaSource) {
    const ok = MediaSource.isTypeSupported.bind(MediaSource);
    MediaSource.isTypeSupported = t => wanted(t) && ok(t);
  }
  const can = HTMLMediaElement.prototype.canPlayType;
  HTMLMediaElement.prototype.canPlayType = function (t) { return wanted(t) ? can.call(this, t) : ''; };

  // ---- subtitles: the player already downloads them, so Shifter reads the same answer
  const subs = { id: '', url: '', cues: [], two: [], lang: '' };
  /** Words of a cue with the moment each one is sung. Captions without word times get them from the length of the words. */
  const spread = (text, a, b) => {
    const parts = /[\u3040-\u30ff\u4e00-\u9fff]/.test(text) && !/\s/.test(text) ? [...text] : text.match(/\S+\s*/g) ?? [], n = parts.map(w => w.trim().length + 1.5), all = n.reduce((x, y) => x + y, 0);
    // People speak or sing about fifteen letters a second at most and four at least; the rest of a long cue is silence.
    const len = Math.min(b - a, Math.max(1, text.length / 6)) * .94;
    let at = a;
    return parts.map((t, i) => { const w = { t, at }; at += len * n[i] / all; return w; });
  };
  const cuesOf = o => {
    const list = (o?.events ?? []).filter(e => e.segs?.some(s => s.utf8?.replace(/>>+/g, '').trim())).map(e => {
      const a = e.tStartMs / 1000, b = (e.tStartMs + (e.dDurationMs ?? 4000)) / 1000, segs = e.segs.map(s => ({ ...s, utf8: s.utf8?.replace(/>>+\s*/g, '') })).filter(s => s.utf8?.trim()), text = segs.map(s => s.utf8).join('').replace(/\s+/g, ' ').trim();
      return { a, b, text, words: segs.length > 1 ? segs.map(s => ({ t: s.utf8.replace(/\s+/g, ' '), at: a + (s.tOffsetMs ?? 0) / 1000 })) : null };
    });
    // Automatic captions roll: each line stays until the one after next. One line at a time reads better.
    list.forEach((c, i) => { const n = list[i + 1]; if (n && n.a > c.a) c.b = Math.min(c.b, n.a); });
    for (const c of list) if (!c.words || c.words.every(w => w.at === c.a)) { c.words = spread(c.text, c.a, c.b); c.guess = true; }
    return list;
  };
  // <align>
  /** What two spellings have in common: letters only, no accents, no case. Chinese and Japanese go by single signs. */
  const SAME = { gonna: 'going', wanna: 'want', gotta: 'got', cause: 'because', em: 'them', ya: 'you', til: 'until' };
  const units = words => words.flatMap((w, i) => {
    let k = w.t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/[^\p{L}\p{N}]/gu, ''), next = words[i + 1]?.at ?? w.at + .4;
    k = SAME[k] ?? k;
    if (!/[\u3040-\u30ff\u4e00-\u9fff]/.test(k)) return k ? [{ k, i, at: w.at }] : [];
    return [...k].map((c, n, l) => ({ k: c, i, at: w.at + Math.min(next - w.at, l.length * .3) * n / l.length }));
  });
  const alike = (a, b) => {
    if (a === b) return 1;
    const s = Math.min(a.length, b.length), l = Math.max(a.length, b.length);
    if (s < 3 || l - s > 2) return 0;
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(row[j] + 1, r[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = r; }
    return row[b.length] / l <= .34 ? .6 : 0;
  };
  /** The best order-keeping pairing of written words with heard ones, at most `far` seconds from where they are expected. */
  const pair = (A, B, off, far) => {
    const n = A.length, m = B.length, W = m + 1, S = new Float32Array((n + 1) * W), D = new Uint8Array((n + 1) * W), out = [];
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      const c = i * W + j, up = S[c - W], left = S[c - 1], dt = Math.abs(B[j - 1].at - A[i - 1].at - off), s = dt < far ? alike(A[i - 1].k, B[j - 1].k) : 0, hit = s ? S[c - W - 1] + s - .3 * dt / far : 0;
      if (hit > up && hit > left) { S[c] = hit; D[c] = 1; } else if (up >= left) { S[c] = up; D[c] = 2; } else S[c] = left;
    }
    for (let i = n, j = m; i && j;) { const d = D[i * W + j]; if (d === 1) { out.push([A[--i], B[--j]]); } else if (d === 2) i--; else j--; }
    return out.reverse();
  };
  /** Gives written lines the moments at which YouTube heard each word. A line it hardly recognises keeps no word times. */
  const align = (cues, heard) => {
    const A = units(cues.flatMap((c, l) => c.words.map(w => ({ ...w, l })))), all = cues.flatMap(c => c.words), B = units(heard), first = pair(A, B, 0, 12);
    if (first.length < 8 || first.length < A.length * .15) return { cues, hit: 0 };
    const gap = first.map(([a, b]) => b.at - a.at).sort((x, y) => x - y), off = gap[gap.length >> 1], at = new Map();
    for (const [a, b] of pair(A, B, off, 4)) if (!at.has(a.i)) at.set(a.i, b.at);
    let n = 0, last = -1;
    const out = cues.map(c => {
      const from = n, words = c.words.map(w => ({ ...w, at: at.get(n++) ?? null })), known = words.filter(w => w.at != null).length;
      if (known < Math.max(1, words.length * .4)) return { ...c, a: c.a + off, b: c.b + off, words: c.words.map(w => ({ ...w, at: w.at + off })), guess: true };
      // Words between two known ones share the time by length; words at the ends keep a normal pace.
      const size = w => w.t.trim().length + 1.5, pace = Math.min(.09, Math.max(.035, (c.b - c.a) / words.reduce((s, w) => s + size(w), 0)));
      for (let i = 0; i < words.length; i++) if (words[i].at == null) {
        let j = i; while (j < words.length && words[j].at == null) j++;
        const run = words.slice(i, j), sum = run.reduce((s, w) => s + size(w), 0);
        if (i === 0) { let t = words[j].at - sum * pace; for (const w of run) { w.at = Math.max(0, t); t += size(w) * pace; } }
        else { const a = words[i - 1].at, lead = size(words[i - 1]), span = j < words.length ? words[j].at - a : (sum + lead) * pace; let t = lead; for (const w of run) { w.at = a + span * t / (sum + lead); t += size(w); } }
        i = j - 1;
      }
      return { ...c, a: words[0].at, b: Math.max(c.b + off, words.at(-1).at + .4), words, guess: false };
    });
    // A chorus keeps its rhythm: a line that was not heard borrows it from the clearest time the same line was.
    const twins = new Map(), name = c => units(c.words).map(u => u.k).join(' ');
    out.forEach((c, i) => { if (!c.guess) { const k = name(c); twins.set(k, [...(twins.get(k) ?? []), i]); } });
    out.forEach((c, i) => {
      const j = c.guess ? twins.get(name(c))?.[0] : null;
      if (j == null || out[j].words.length !== c.words.length) return;
      const start = c.a + out[j].a - cues[j].a - off;
      if (start + out[j].words.at(-1).at - out[j].a > c.b + .5) return;
      out[i] = { ...c, a: start, words: c.words.map((w, n) => ({ ...w, at: start + out[j].words[n].at - out[j].a })), guess: false };
    });
    for (const [i, c] of out.entries()) { c.a = Math.max(c.a, last + .05); last = c.a; if (out[i + 1]) c.b = Math.max(c.a + .3, Math.min(c.b, Math.max(out[i + 1].a, c.words.at(-1).at + .2))); }
    return { cues: out, hit: at.size / Math.max(1, all.length) };
  };
  // </align>
  // <verses>
  /** Sung words only. "[Music]" goes, also when it is spread over several words, and so do notes and ">>". */
  const sung = words => {
    let deep = 0;
    return words.flatMap(w => {
      let t = '';
      for (const c of w.t.replace(/>>+/g, '')) if (/[[【]/.test(c)) deep++; else if (/[\]】]/.test(c)) deep = Math.max(0, deep - 1); else if (!deep && !/[♪♫♬]/.test(c)) t += c;
      return t.trim() ? [{ ...w, t }] : [];
    });
  };
  const LONG = 40;
  const said = l => l.map(w => w.t).join('').replace(/\s+/g, ' ').trim();
  /** Automatic captions break lines anywhere. This breaks them where the singer breathes or a sentence ends, into lines of even length. */
  const reline = cues => {
    const all = cues.flatMap(c => sung(c.words).map((w, i, l) => ({ ...w, t: `${w.t.trim()}${/[\u3040-\u30ff\u4e00-\u9fff]$/.test(w.t.trim()) ? '' : ' '}`, g: c.guess, end: l[i + 1]?.at ?? c.b })));
    // How long the silence after a word is, knowing only when the next one starts.
    const rest = (w, n) => n ? n.at - Math.min(w.end, w.at + .3 + w.t.length * .07) : 9;
    const parts = []; let run = [];
    all.forEach((w, i) => { run.push(w); if (rest(w, all[i + 1]) > .9 || /[.!?…。！？]\s*$/.test(w.t)) { parts.push(run); run = []; } });
    if (run.length) parts.push(run);
    const cut = l => {
      if (l.length < 4 || said(l).length <= LONG) return [l];
      let best = 0, at = l.length >> 1;
      for (let i = 1, n = l[0].t.length, sum = l.reduce((s, w) => s + w.t.length, 0); i < l.length; n += l[i++].t.length) {
        const s = 1.2 - Math.abs(n / sum - .5) * 2.4 + Math.min(1, Math.max(0, rest(l[i - 1], l[i])) * 1.6) + (/,\s*$/.test(l[i - 1].t) ? .7 : 0);
        if (i > 1 && i < l.length - 1 && s > best) { best = s; at = i; }
      }
      return [...cut(l.slice(0, at)), ...cut(l.slice(at))];
    };
    const lines = [];
    for (const l of parts.flatMap(cut)) {
      const last = lines.at(-1);
      if (last && (l.length < 3 || last.length < 3) && l[0].at - last.at(-1).at < 1.2 && said(last).length + said(l).length < LONG) last.push(...l); else lines.push([...l]);
    }
    return lines.map((l, i) => {
      const words = l.map((w, k) => ({ at: w.at, t: k === l.length - 1 ? w.t.replace(/[.,;:。、，]+\s*$/, '') : w.t })), end = l.at(-1);
      words[0].t = words[0].t.replace(/^\p{Ll}/u, c => c.toUpperCase());
      return { a: l[0].at, b: Math.min(lines[i + 1]?.[0].at ?? 1e9, Math.max(end.at + .5, Math.min(end.end, end.at + 2))), text: said(words), words, guess: l.filter(w => w.g).length > l.length / 2 };
    });
  };
  /** Captions made fit to be read as lyrics: no notes, no line twice, no crumbs of two words. */
  const verses = (cues, auto) => {
    if (auto) return reline(cues);
    const out = [];
    for (const c of cues) {
      const words = sung(c.words), text = said(words), last = out.at(-1);
      if (!text || /^[(（][^)）]*[)）]$/.test(text)) continue;
      if (last && last.text === text && c.a - last.b < .15) { last.b = c.b; continue; }
      if (last && c.a - last.b < .35 && last.text.length + text.length < 34 && (words.length < 3 || last.words.length < 3)) { last.words.at(-1).t = `${last.words.at(-1).t.trimEnd()} `; last.words.push(...words); last.guess ||= c.guess; last.text += ` ${text}`; last.b = c.b; continue; }
      out.push({ a: c.a, b: c.b, text, words, guess: c.guess });
    }
    return out;
  };
  // </verses>
  /** Timed lyrics in the common [mm:ss.xx] form. */
  const fromLrc = (t, k = 1) => {
    const l = t.split('\n').flatMap(x => { const text = x.replace(/\[[^\]]*\]/g, '').trim(); return [...x.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)].map(m => ({ a: (m[1] * 60 + +m[2]) * k, text })); }).sort((x, y) => x.a - y.a);
    return l.map((c, i) => { const b = l[i + 1]?.a ?? c.a + 6; return { ...c, b, words: spread(c.text, c.a, b), guess: true }; }).filter(c => c.text);
  };
  const nativeFetch = window.fetch.bind(window);
  // The player asks for a song's captions once. Coming back to the song must find them here.
  const kept = new Map();
  const keep = () => { kept.delete(subs.id); kept.set(subs.id, { ...subs }); if (kept.size > 12) kept.delete(kept.keys().next().value); };
  const takeSubs = async (url, text) => {
    try {
      const u = new URL(url, location.href);
      let o;
      if (u.searchParams.get('fmt') === 'json3') o = parse(text);
      else { u.searchParams.set('fmt', 'json3'); o = parse(await (await nativeFetch(u)).text()); }
      const cues = cuesOf(o);
      if (!cues.length) return;
      const auto = u.searchParams.get('kind') === 'asr' && !u.searchParams.has('tlang');
      Object.assign(subs, { id: u.searchParams.get('v') ?? '', url: u.href, cues, verses: verses(cues, auto), two: [], lang: u.searchParams.get('tlang') ?? u.searchParams.get('lang') ?? '' });
      keep(); second();
      listen(o, u);
    } catch {}
  };
  /** The automatic captions know when every word is sung, even when the lines on screen come from someone else. */
  const listen = async (o, u) => {
    const id = subs.id, lines = subs.cues;
    try {
      if (u.searchParams.get('kind') !== 'asr' || u.searchParams.has('tlang')) {
        const own = player()?.getPlayerResponse?.()?.captions?.playerCaptionsTracklistRenderer?.captionTracks?.find(t => t.kind === 'asr');
        if (!own || subs.heardOf === id) o = null;
        else {
          const w = new URL(own.baseUrl, location.href);
          for (const [k, v] of u.searchParams) if (!w.searchParams.has(k) && k !== 'tlang' && k !== 'name') w.searchParams.set(k, v);
          o = parse(await (await nativeFetch(w)).text());
        }
      }
      if (subs.id !== id) return;
      if (o) { subs.heard = cuesOf(o).flatMap(c => sung(c.guess ? c.words.slice(0, 1) : c.words)); subs.heardOf = id; keep(); }
      if (subs.cues !== lines || subs.heardOf !== id || !lines.some(c => c.guess) || u.searchParams.has('tlang')) return;
      const r = align(lines, subs.heard);
      if (r.hit) { subs.cues = r.cues; subs.verses = verses(r.cues); keep(); }
    } catch {}
  };
  /** The same lines in another language, through YouTube's own translation. */
  const second = async () => {
    subs.two = [];
    if (!cfg.sublang || !subs.url || subs.lang.split('-')[0] === cfg.sublang) return;
    const id = subs.id, u = new URL(subs.url);
    u.searchParams.set('tlang', cfg.sublang);
    try { const c = cuesOf(parse(await (await nativeFetch(u)).text())); if (subs.id === id) subs.two = c; } catch {}
  };
  const isSubs = u => String(u).includes('/api/timedtext');
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u, ...a) {
    if (isSubs(u)) this.addEventListener('load', () => { const t = this.responseType; takeSubs(u, t === '' || t === 'text' ? this.responseText : t === 'json' ? JSON.stringify(this.response) : new TextDecoder().decode(this.response)); });
    return open.call(this, m, u, ...a);
  };
  window.fetch = function (r, ...a) {
    const u = r?.url ?? r, p = nativeFetch(r, ...a);
    if (isSubs(u)) p.then(x => x.clone().text()).then(t => takeSubs(u, t), () => {});
    return p;
  };

  const isShorts = () => location.pathname.startsWith('/shorts/');
  const player = () => document.getElementById(isShorts() ? 'shorts-player' : 'movie_player') || document.querySelector('.html5-video-player');
  const video = () => player()?.querySelector('video');
  const isAd = () => player()?.classList.contains('ad-showing');
  const vid = () => isShorts() ? location.pathname.split('/')[2] : new URLSearchParams(location.search).get('v') || '';

  const css = `
ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-display-ad-renderer,ytd-promoted-sparkles-web-renderer,ytd-banner-promo-renderer,#masthead-ad,#player-ads,.ytp-ad-overlay-container,.ytp-ad-module,ytd-rich-item-renderer:has(ytd-ad-slot-renderer),ytd-enforcement-message-view-model,ytd-merch-shelf-renderer{display:none!important}
html.ship-noshorts :is(ytd-rich-shelf-renderer[is-shorts],ytd-reel-shelf-renderer,ytd-guide-entry-renderer:has(a[title="Shorts"]),ytd-mini-guide-entry-renderer:has(a[title="Shorts"]),grid-shelf-view-model:has(a[href^="/shorts/"])){display:none!important}
html.ship-focus :is(#secondary,#comments){display:none!important}
html.ship-noends .ytp-ce-element,html.ship-noends .ytp-cards-teaser{display:none!important}
.html5-video-player:not(.ytp-fullscreen),.html5-video-player:not(.ytp-fullscreen) :is(video,.html5-video-container){cursor:default!important}
.ship-lite .ship-panel,.ship-lite .ship-sub .words,.ship-lite .ship-quick{backdrop-filter:none}
.ship-btn{display:inline-flex!important;align-items:center;justify-content:center;vertical-align:top}
.ship-btn svg{width:22px;height:22px}
.html5-video-player:has(.ship-panel.on) :is(.ytp-cards-button,.iv-branding,.annotation){opacity:0!important;pointer-events:none}
.ship-panel{position:absolute;right:12px;bottom:76px;width:372px;max-height:calc(100% - 96px);box-sizing:border-box;border-radius:14px;z-index:80;font:400 14px/1.4 Roboto,Arial,sans-serif;color:#f1f1f1;background:rgba(24,24,24,.92);backdrop-filter:blur(16px);text-shadow:none;display:flex;flex-direction:column;overflow:hidden;opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity .16s,transform .22s cubic-bezier(.05,0,0,1)}
.ship-panel.on{opacity:1;transform:none;pointer-events:auto}.ytp-settings-shown .ship-panel{opacity:0;pointer-events:none}
.ship-tabs{display:flex;padding:0 8px;border-bottom:1px solid rgba(255,255,255,.12);flex:none}
.ship-tabs button{flex:1;height:46px;border:0;background:none;color:#aaa;font:500 14px Roboto,Arial,sans-serif;cursor:pointer;position:relative}
.ship-tabs button:hover{color:#fff}.ship-tabs button[aria-selected=true]{color:#fff}
.ship-tabs button[aria-selected=true]::after{content:"";position:absolute;left:14px;right:14px;bottom:0;height:3px;border-radius:3px 3px 0 0;background:#f03}
.ship-body{overflow:auto;padding:8px 16px 14px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.3) transparent}
.ship-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:40px;cursor:inherit}
label.ship-row{cursor:pointer}
.ship-row small{display:block;color:#aaa;font-size:12px}
.ship-row output{font-variant-numeric:tabular-nums;color:#aaa}
.ship-range{appearance:none;display:block;width:100%;height:20px;margin:-4px 0 6px;background:none;cursor:pointer;--p:0%}
.ship-range::-webkit-slider-runnable-track{height:3px;border-radius:2px;background:linear-gradient(90deg,#f03 var(--p),rgba(255,255,255,.25) var(--p))}
.ship-range::-webkit-slider-thumb{appearance:none;width:13px;height:13px;margin-top:-5px;border-radius:50%;background:#f03;transition:transform .12s}
.ship-range:hover::-webkit-slider-thumb{transform:scale(1.25)}
.ship-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}
.ship-chips button{height:32px;padding:0 12px;border:0;border-radius:8px;background:rgba(255,255,255,.12);color:#f1f1f1;font:500 13px Roboto,Arial,sans-serif;cursor:pointer;white-space:nowrap}
.ship-chips button:hover{background:rgba(255,255,255,.22)}
.ship-chips button[aria-pressed=true]{background:#f1f1f1;color:#0f0f0f}
.ship-dots{display:flex;gap:10px}.ship-dots button{width:22px;height:22px;border:0;border-radius:50%;cursor:pointer;background:var(--c)}.ship-dots button[aria-pressed=true]{box-shadow:0 0 0 2px #181818,0 0 0 4px #fff}
.ship-sw{appearance:none;width:36px;height:14px;margin:0 2px;border-radius:7px;background:rgba(255,255,255,.3);position:relative;cursor:pointer;transition:background .15s;flex:none}
.ship-sw::after{content:"";position:absolute;left:0;top:-3px;width:20px;height:20px;border-radius:50%;background:#bdbdbd;transition:transform .15s cubic-bezier(.05,0,0,1),background .15s}
.ship-sw:checked{background:rgba(255,0,51,.5)}.ship-sw:checked::after{transform:translateX(16px);background:#f03}
.ship-panel :focus-visible,.ship-rail :focus-visible{outline:2px solid #fff;outline-offset:2px}
.ship-stats{position:absolute;left:12px;top:12px;z-index:70;padding:8px 12px;border-radius:8px;font:400 12px/1.6 Roboto,Arial,sans-serif;font-variant-numeric:tabular-nums;color:#fff;background:rgba(28,28,28,.8);white-space:pre;pointer-events:none}
.ship-say{position:absolute;left:50%;top:10%;transform:translateX(-50%);z-index:90;padding:8px 16px;border-radius:18px;font:500 15px Roboto,Arial,sans-serif;color:#fff;background:rgba(0,0,0,.6);opacity:0;transition:opacity .2s;pointer-events:none}
.ship-say.on{opacity:1}
.ship-glow{position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none;opacity:0;transition:opacity .9s}
html.ship-lit #cinematics,html.ship-lit #cinematics-container{display:none!important}
html.ship-lit ytd-app{isolation:isolate}
html.ship-lit :is(ytd-page-manager,ytd-watch-flexy,ytd-masthead,#masthead #background,#full-bleed-container,#player-full-bleed-container,#player-container,#movie_player,.html5-video-container,#columns,#guide-inner-content,ytd-mini-guide-renderer,ytd-mini-guide-entry-renderer,#frosted-glass,yt-chip-cloud-chip-renderer[chip-bar-style] #chip-bar,#chips-wrapper,#chips-content,ytd-watch-next-secondary-results-renderer){background-color:transparent!important;background-image:none!important}
html.ship-lit :is(#frosted-glass){backdrop-filter:none!important}
html.ship-lit #masthead-container{backdrop-filter:blur(22px)}
html.ship-lit[dark] :is(ytd-watch-metadata #title,ytd-watch-metadata #owner,#secondary,#comments){text-shadow:0 1px 3px rgba(0,0,0,.55)}
html.ship-lit[dark] :is(#description.ytd-watch-metadata,ytd-playlist-panel-renderer #container,ytd-watch-metadata .ytSpecButtonShapeNextMonoTonal){background-color:rgba(0,0,0,.34)!important}
html[ship-oled][dark]{--yt-spec-base-background:#000!important;--yt-spec-raised-background:#0c0d10!important;--yt-sys-color-baseline--base-background:#000!important;--yt-sys-color-baseline--raised-background:#0c0d10!important;background:#000!important}
html[ship-oled][dark] :is(ytd-app,#background.ytd-masthead,#guide-inner-content,ytd-mini-guide-renderer,ytd-mini-guide-entry-renderer){background-color:#000}
.ship-subs .caption-window{display:none!important}
.ship-sub{position:absolute;left:50%;bottom:var(--y);transform:translate(-50%,0);z-index:60;width:max-content;max-width:min(84%,1100px);text-align:center;cursor:grab;transition:bottom .2s cubic-bezier(.05,0,0,1);font-size:calc(var(--w)*.02*var(--k) + 7px);line-height:1.32;color:var(--c);user-select:none;text-wrap:balance}
.ship-sub .words:empty{display:none}.ship-sub.held{cursor:grabbing;transition:none}
.html5-video-player:not(.ytp-autohide) .ship-sub:not(.held){bottom:max(var(--y),96px)}
#shorts-player .ship-sub:not(.held){bottom:max(var(--y),23%)}html.ship-sclean #shorts-player .ship-sub:not(.held){bottom:max(var(--y),6%)}
.ship-sub.soft{font-family:"Google Sans Flex","Segoe UI Variable Display","Segoe UI",sans-serif;font-weight:500}.ship-sub.yt{font-family:"YouTube Sans",Roboto,Arial,sans-serif;font-weight:500}.ship-sub.serif{font-family:Georgia,"Times New Roman",serif}.ship-sub.round{font-family:"Segoe UI Black","Arial Black",sans-serif;letter-spacing:-.01em}
.ship-sub p{margin:0}.ship-sub .words{padding:.26em .8em .32em;border-radius:.6em}
.ship-sub .two{font-size:.72em;margin-top:.12em;opacity:.82}
.ship-sub.glass .words{background:rgba(12,14,18,.5);backdrop-filter:blur(14px) saturate(1.4)}.ship-sub.box .words{background:rgba(0,0,0,.82);border-radius:.2em}
.ship-sub.shadow p,.ship-sub.glass p{text-shadow:0 1px 3px rgba(0,0,0,.55)}.ship-sub.shadow p{text-shadow:0 0 .1em #000,0 .06em .22em rgba(0,0,0,.95),0 0 .7em rgba(0,0,0,.6)}
.ship-sub.line p{-webkit-text-stroke:.16em #000;paint-order:stroke fill;padding-block:0}
.ship-sub i{font-style:normal;opacity:.5;transition:opacity .14s}.ship-sub i.on{opacity:1}
.ship-quick{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);display:none;gap:2px;padding:4px 4px 10px;font:500 13px Roboto,Arial,sans-serif;-webkit-text-stroke:0}
.ship-sub:hover .ship-quick{display:flex}
.ship-quick button{height:30px;min-width:34px;padding:0 9px;border:0;border-radius:15px;background:rgba(24,24,24,.92);color:#f1f1f1;font:inherit;cursor:pointer;white-space:nowrap}.ship-quick button:hover{background:#3a3a3a}
.ship-music{position:absolute;inset:0;z-index:12;overflow:hidden;container-type:size;color:#fff;pointer-events:none;font-family:"YouTube Sans",Roboto,Arial,sans-serif;background:linear-gradient(140deg,rgb(var(--c1)),rgb(var(--c2)));animation:ship-in .4s;--c1:30 34 48;--c2:12 13 18;--l1:255 255 255;--l2:190 205 255;transition:--c1 1.6s,--c2 1.6s}
@keyframes ship-in{from{opacity:0}}
.ship-music .set{height:100%;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,33cqw) minmax(0,1fr);grid-template-rows:minmax(0,1fr);align-items:center;gap:5cqw;padding:3cqh 5cqw 24cqh}
.ship-music .who{display:grid;gap:2.2cqh;justify-items:start;min-width:0;position:relative;z-index:1}
.ship-music .art{height:min(46cqh,34cqw);aspect-ratio:1;object-fit:cover;border-radius:18px;box-shadow:0 0 0 1px rgba(255,255,255,.14),0 22px 50px rgba(0,0,0,.34);will-change:transform}
.ship-music h2{margin:0;font:600 clamp(16px,2.2cqw,30px)/1.22 "YouTube Sans",Roboto,Arial,sans-serif;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ship-music .by{color:rgba(255,255,255,.74);font:400 clamp(13px,1.3cqw,17px)/1.3 Roboto,Arial,sans-serif;margin-top:4px}
.ship-music .lines{position:relative;z-index:1;height:100%;min-height:0;overflow:hidden}
.ship-music .roll:lang(ja){font-family:"Yu Gothic UI","Yu Gothic",Meiryo,sans-serif}.ship-music .roll{will-change:transform;transition:transform .62s cubic-bezier(.3,.8,.2,1)}
.ship-music .roll p{width:fit-content;max-width:100%;margin:0;padding:.36em 0;font-size:clamp(18px,3cqw,42px);font-weight:700;line-height:1.22;letter-spacing:-.018em;text-wrap:balance;color:rgba(255,255,255,calc((.5 - var(--d,5)*.07)*var(--o,1)));transform-origin:0 50%;transform:scale(.92);transition:color .45s,transform .5s cubic-bezier(.3,.8,.2,1);pointer-events:auto;cursor:pointer}
.ship-music .roll p:hover{color:rgba(255,255,255,.62)}.ship-music .roll p.on{transform:none;color:rgba(255,255,255,.38)}
.ship-music .roll p.rest{display:flex;gap:.34em;padding:.62em 0}.ship-music .rest i{width:.3em;height:.3em;border-radius:50%;background:#fff;opacity:.16}.ship-music .rest.on i{opacity:calc(.24 + .76*clamp(0,var(--r,0),1))}.ship-music .rest.on i+i{opacity:calc(.24 + .76*clamp(0,var(--r,0) - 1,1))}.ship-music .rest.on i+i+i{opacity:calc(.24 + .76*clamp(0,var(--r,0) - 2,1))}
.ship-music .roll p.plain.on,.ship-music .roll p.plain.on b{color:#fff;background:none}.ship-music .roll p small{display:block;font-size:.56em;font-weight:400;letter-spacing:0;margin-top:.15em}
.ship-music .roll b{font-weight:inherit;position:relative}.ship-music .roll p.on b.sung{color:#fff}
.ship-music .fill{position:absolute;left:0;top:-.3em;padding:.3em 0;overflow:hidden;white-space:pre;color:#fff;will-change:transform;mask:linear-gradient(90deg,#000 calc(100% - .4em),transparent)}.ship-music .fill span{display:block;padding-right:.4em;will-change:transform}
.ship-music canvas{position:absolute;left:0;right:0;bottom:0;width:100%;height:25cqh}
.ship-music.bare .set{grid-template-columns:minmax(0,1fr);padding-bottom:30cqh}.ship-music.bare .lines{display:none}.ship-music.bare .who{justify-items:center;text-align:center}.ship-music.bare canvas{height:38cqh}
.ship-music .tools{position:absolute;right:20px;top:18px;z-index:2;display:flex;gap:6px;opacity:0;transition:opacity .2s;pointer-events:auto}.html5-video-player:hover .ship-music .tools,.ship-music.bare .tools:not(.quiet){opacity:1}
.ship-music .tools button{height:32px;padding:0 13px;border:0;border-radius:16px;background:rgba(0,0,0,.28);color:#fff;font:500 13px Roboto,Arial,sans-serif;cursor:pointer}.ship-music .tools button:hover{background:rgba(0,0,0,.48)}
@container (max-width:640px){.ship-music .roll p{font-size:17px}}
.ship-hear video{opacity:0!important}
.ship-smooth{position:absolute;display:block;pointer-events:none}.ship-smooth[hidden]{display:none}
.ship-hear .ship-sub,.ship-hear .iv-branding{display:none!important}
html[dark] .ytSpecButtonShapeNextMono.ytSpecButtonShapeNextFilled:not(:disabled){color:#0f0f0f!important}
.ship-rail{position:fixed;left:0;top:0;z-index:2000;display:grid;transition:opacity .18s;will-change:transform;gap:12px;font:500 12px Roboto,Arial,sans-serif;color:#0f0f0f;--chip:rgba(0,0,0,.05);--over:rgba(0,0,0,.12);--back:#fff;justify-items:center}html[dark] .ship-rail{color:#f1f1f1;--chip:rgba(255,255,255,.1);--over:rgba(255,255,255,.2);--back:#0f0f0f}
.ship-rail[hidden]{display:none}.ship-rail.away{opacity:0;pointer-events:none}
.ship-rail button{display:grid;gap:5px;justify-items:center;border:0;background:none;color:inherit;font:inherit;cursor:pointer;width:64px;padding:0}
.ship-rail span.c{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:var(--chip);font-size:14px}
.ship-rail button:hover span.c{background:var(--over)}
.ship-rail button[aria-pressed=true] span.c{background:currentColor}.ship-rail button[aria-pressed=true] span.c>*,.ship-rail button[aria-pressed=true] span.c{-webkit-text-fill-color:var(--back)}.ship-rail button[aria-pressed=true] svg{color:var(--back)}
.ship-rail svg{width:24px;height:24px}
html.ship-sclean :is(ytd-reel-player-overlay-renderer .metadata-container,reel-player-overlay-renderer .metadata-container,.ytReelMultiFormatLinkViewModelHost,yt-reel-metapanel-view-model){opacity:0;transition:opacity .2s}
html.ship-sclean ytd-reel-video-renderer:hover .metadata-container:hover{opacity:1}`;
  // Page styles are added through a sheet object, which the site's content rules do not block.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  const el = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e ? (e[k] = v) : e.setAttribute(k, v);
    e.append(...kids.filter(x => x != null));
    return e;
  };
  const NS = 'http://www.w3.org/2000/svg';
  const glyph = d => { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); p.setAttribute('fill', 'currentColor'); s.append(p); return s; };
  const G = {
    save: 'M11 4h2v8.200l3-3 1.400 1.400L12 16l-5.400-5.400L8 9.200l3 3zM5 18h14v2H5z',
    ship: 'M4 6h9.300a3 3 0 1 1 0 2H4zm12.200 1a1 1 0 1 0 0 .01zM4 11h2.700a3 3 0 0 1 5.600 0H20v2h-7.700a3 3 0 0 1-5.600 0H4zm5.500 0a1 1 0 1 0 .01 0zM4 16h9.300a3 3 0 1 1 0 2H4zm12.200 1a1 1 0 1 0 0 .01z',
    next: 'M12 15.500 4.500 8 6 6.500l6 6 6-6L19.500 8zM5 17.500h14v2H5z', clean: 'M4 6h16v2H4zm0 5h9v2H4zm0 5h6v2H4zm10.300-1 1.400-1.400 5 5-1.400 1.400zm5-1.400 1.400 1.400-5 5-1.400-1.400z', pip: 'M3 5h18v14H3zm2 2v10h14V7zm6 4h7v5h-7z', big: 'M4 4h7v2H7.400l4 4L10 11.400l-4-4V11H4zm16 16h-7v-2h3.600l-4-4 1.400-1.400 4 4V13h2z', loop: 'M7 7h9.200l-1.600-1.600L16 4l4 4-4 4-1.400-1.400L16.200 9H9v3H7zm10 10H7.800l1.600 1.600L8 20l-4-4 4-4 1.400 1.400L7.800 15H15v-3h2z',
  };

  // ---- playback
  const QUALITY = [['highres', tr('Highest')], ['hd1440', '1440p'], ['hd1080', '1080p'], ['hd720', '720p'], ['large', '480p'], ['auto', tr('Automatic')]];
  const ORDER = ['highres', 'hd2880', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'];
  // At the two smallest sizes YouTube may also send poorer sound, so listening stops one step above them.
  const HEARQ = 'medium';
  // YouTube starts every later video, preview and Short at the size chosen last. Listening's small picture was nobody's
  // choice, so it is not left behind there; one that an older Shifter left is taken away.
  const LAST = 'yt-player-quality';
  const chosen = () => { const was = localStorage[LAST]; try { return JSON.parse(JSON.parse(was).data).quality > 360 ? was : null; } catch { return null; } };
  const small = p => { const was = chosen(); p.setPlaybackQualityRange(HEARQ, HEARQ); if (was) localStorage[LAST] = was; else localStorage.removeItem(LAST); };
  const quality = () => {
    const p = player();
    if (!p?.setPlaybackQualityRange) return;
    if (hearing()) return small(p);
    if (cfg.quality === 'auto') return p.setPlaybackQualityRange('auto', 'auto');
    const have = p.getAvailableQualityLevels?.() ?? [];
    const best = have.find(q => ORDER.indexOf(q) >= ORDER.indexOf(cfg.quality));
    if (best) p.setPlaybackQualityRange(best, best);
  };
  // More frames than the video has. Off until chosen, since it keeps the graphics card busy.
  let smoother = null, tired = false, smoothNote;
  const smooth = () => {
    const v = video(), want = cfg.smooth && !tired && v && !hearing() && !isShorts() && !isAd(), cap = cfg.smooth === -1 ? 0 : cfg.smooth;
    if (smoother && (!want || smoother.v !== v)) { smoother.stop(); smoother = null; }
    if (want && !smoother) smoother = shipSmooth(v, cap, why => { tired = true; smoother = null; say(why); }) ;
    else if (want && smoother.cap !== cap) smoother.limit = cap;
    if (smoothNote?.isConnected) smoothNote.textContent = !cfg.smooth ? tr('YouTube plays at most 60 fps, from 720p up.') : tired ? tr("This computer can't keep up. Choose again to retry.") : !smoother || !smoother.source() ? tr('Show the video to watch it.') : smoother.fps ? tr('The video has {0} fps, showing {1} fps.', smoother.source(), smoother.fps) : smoother.busy() ? tr('Starting.') : tr('The video has {0} fps, no extra frames needed.', smoother.source());
  };
  const rate = () => isShorts() ? 'sspeed' : 'speed';
  const speed = () => { const x = video(), v = cfg[rate()]; if (x && !isAd() && x.playbackRate !== v) x.playbackRate = v; };
  const setSpeed = v => { cfg[rate()] = Math.min(16, Math.max(.25, Math.round(v * 100) / 100)); save(); speed(); say(`${cfg[rate()]}x`); ui?.sync(); drawRail(); };

  let audio;
  // Gains in decibels at 75, 260, 1000, 3600 and 10000 Hz, then how wide the stereo picture is.
  const EQ = { flat: [tr('Original'), [0, 0, 0, 0, 0], 1], studio: [tr('Studio'), [3.5, .5, -.5, 1.5, 3], 1.18], bass: [tr('Deep bass'), [7.5, 2.5, -1, 0, 1], 1.06], warm: [tr('Warm'), [3.5, 2.5, .5, -1.5, -2.5], 1.1], stage: [tr('Stage'), [3, -.5, -1, 2, 3.5], 1.5], voice: [tr('Clear voice'), [-5, -2, 2, 5, 1.5], 1], bright: [tr('Bright'), [0, -1, 0, 2.5, 6], 1.1], night: [tr('Night'), [-7, -1, 1, 0, -4], .9] };
  const FREQ = [75, 260, 1000, 3600, 10000];
  const toneKey = () => hearing() ? 'tone' : 'eq';
  const toneNow = () => { const k = cfg[toneKey()]; return k === 'own' ? [[0, 1, 2, 3, 4].map(i => cfg[`b${i}`]), cfg.width] : (EQ[k] ?? EQ.flat).slice(1); };
  /** Shows the chosen sound on the sliders, so a preset is also where fine tuning starts. */
  const toneShow = () => { const [g, w] = toneNow(); g.forEach((x, i) => { cfg[`b${i}`] = x; }); cfg.width = w; };
  const setTone = k => { cfg[toneKey()] = k; toneShow(); sound(); };
  const sound = () => {
    const v = video();
    if (!v || (cfg.boost === 1 && !cfg.level && cfg.eq === 'flat' && !hearing() && !audio)) return;
    if (audio?.v !== v) {
      const ctx = audio?.ctx ?? new AudioContext({ latencyHint: SHIP_LITE ? 'playback' : 'balanced' });
      try {
        const amp = (o = {}) => new GainNode(ctx, o), src = v.shipSource ??= ctx.createMediaElementSource(v);
        src.disconnect();
        // Mono becomes two equal sides here, or the width stage would leave one ear empty.
        const pre = amp({ channelCount: 2, channelCountMode: 'explicit' }), eq = FREQ.map((frequency, i) => new BiquadFilterNode(ctx, { type: i === 0 ? 'lowshelf' : i === 4 ? 'highshelf' : 'peaking', frequency, Q: .75 }));
        const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 }), join = new ChannelMergerNode(ctx, { numberOfInputs: 2 }), same = [amp(), amp()], other = [amp({ gain: 0 }), amp({ gain: 0 })];
        const dry = amp(), wet = amp({ gain: 0 }), level = new DynamicsCompressorNode(ctx, { threshold: -30, knee: 24, ratio: 4, attack: .012, release: .28 }), boost = amp();
        // The last stage keeps every peak under full scale, so no preset or boost can crackle.
        const limit = new DynamicsCompressorNode(ctx, { threshold: -2, knee: 0, ratio: 20, attack: .001, release: .09 }), out = amp({ gain: .93 / 1.25 });
        // Whatever still slips past the limiter is rounded off here instead of cracking.
        const soft = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 2049 }, (_, i) => { const y = (i / 1024 - 1) * 1.25, a = Math.abs(y); return a < .85 ? y : Math.sign(y) * (.85 + .13 * Math.tanh((a - .85) / .13)); }) });
        const look = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0, minDecibels: -110, maxDecibels: 0 });
        [src, pre, ...eq, split].reduce((a, b) => (a.connect(b), b));
        for (const i of [0, 1]) { split.connect(same[i], i); same[i].connect(join, 0, i); split.connect(other[i], i); other[i].connect(join, 0, 1 - i); }
        join.connect(dry); dry.connect(boost); join.connect(level); level.connect(wet); wet.connect(boost);
        [boost, limit, out, soft, ctx.destination].reduce((a, b) => (a.connect(b), b));
        boost.connect(look);
        audio = { ctx, v, pre, eq, same, other, dry, wet, boost, look };
      } catch { return; }
    }
    const { ctx, pre, eq, same, other, dry, wet, boost } = audio, [g, w] = toneNow();
    if (!v.paused) ctx.resume();
    // Values glide to their goal: a jump would be heard as a click.
    const to = (p, x) => p.setTargetAtTime(x, ctx.currentTime, .04);
    to(pre.gain, 10 ** (-Math.max(0, ...g) * .5 / 20));
    eq.forEach((n, i) => to(n.gain, g[i]));
    same.forEach(n => to(n.gain, (1 + w) / 2)); other.forEach(n => to(n.gain, (1 - w) / 2));
    to(dry.gain, cfg.level ? 0 : 1); to(wet.gain, cfg.level ? 1 : 0); to(boost.gain, cfg.boost);
  };

  // ---- SponsorBlock: only the first characters of the video's hash leave the machine
  let segments = [], segId = '';
  const sponsor = async () => {
    const id = isShorts() ? '' : vid();
    if (id === segId) return;
    segId = id; segments = []; loop.a = loop.b = null;
    if (!id || !cfg.sponsor) return;
    try {
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)))].map(b => b.toString(16).padStart(2, '0')).join('');
      const r = await nativeFetch(`https://sponsor.ajay.app/api/skipSegments/${hash.slice(0, 4)}?categories=${encodeURIComponent('["sponsor","selfpromo","interaction","intro","outro","music_offtopic"]')}`);
      if (r.ok && segId === id) segments = ((await r.json()).find(x => x.videoID === id)?.segments ?? []).filter(s => s.actionType === 'skip' && (s.category !== 'music_offtopic' || hearing())).map(s => s.segment);
    } catch {}
  };

  const loop = { a: null, b: null };
  let sayTimer;
  const say = text => {
    const p = player();
    if (!p) return;
    let s = p.querySelector('.ship-say');
    if (!s) { s = el('div', { className: 'ship-say' }); p.append(s); s.offsetWidth; }
    s.textContent = text;
    s.classList.add('on');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => s.classList.remove('on'), 1100);
  };

  let sleepAt = 0, sleepEnd = false, moved = '';
  const onTime = () => {
    const v = video();
    if (!v || isAd()) return;
    if (loop.b != null && v.currentTime >= loop.b) v.currentTime = loop.a;
    if (cfg.sponsor) for (const [a, b] of segments) if (v.currentTime >= a && v.currentTime < b - .3) { v.currentTime = b; say(tr('Skipped {0} s', Math.round(b - a))); break; }
    if ((sleepAt && Date.now() > sleepAt) || (sleepEnd && v.duration - v.currentTime < .6)) { sleepAt = 0; sleepEnd = false; v.pause(); say(tr('Stopped by the sleep timer')); ui?.sync(); }
    if (isShorts() && cfg.snext && v.duration - v.currentTime < .3 && moved !== vid()) { moved = vid(); document.querySelector('#navigation-button-down button')?.click(); }
  };

  const shot = () => {
    const v = video();
    if (!v?.videoWidth) return;
    const c = el('canvas', { width: v.videoWidth, height: v.videoHeight });
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob(b => {
      const a = el('a', { href: URL.createObjectURL(b), download: `${document.title.replace(/[\\/:*?"<>|]/g, '')} ${Math.floor(v.currentTime)}s.png` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      say(tr('Frame captured'));
    });
  };
  const pip = () => document.pictureInPictureElement ? document.exitPictureInPicture() : video()?.requestPictureInPicture();

  // ---- ambient light over the whole page: the picture's edges are drawn outwards to the window's edges, in a few
  // thousand pixels, blurred there and stretched by the graphics card
  let glow, byUs = false;
  const LW = 192, LH = 108;
  document.addEventListener('ship-lite', e => { SHIP_LITE = e.detail === true; flags(); light(); ui?.sync(); });
  const light = () => {
    const root = document.documentElement, app = document.querySelector('ytd-app'), p = player(), v = video(), watch = location.pathname === '/watch';
    // The light needs a dark page to be seen. YouTube's own mark is put back when the video is left.
    const want = !SHIP_LITE && cfg.glow && cfg.night && watch;
    if (want && !root.hasAttribute('dark')) { root.setAttribute('dark', ''); byUs = true; } else if (!want && byUs) { root.removeAttribute('dark'); byUs = false; }
    const on = !SHIP_LITE && cfg.glow && watch && app && !hearing() && !document.fullscreenElement && v?.videoWidth > 0 && !isAd();
    root.classList.toggle('ship-lit', !!on);
    if (!on) { if (glow) glow.c.style.opacity = 0; return; }
    if (document.hidden) return;
    if (!glow?.c.isConnected) {
      const make = () => { const c = el('canvas', { width: LW, height: LH }); return [c, c.getContext('2d')]; }, [c, g] = make(), [m, k] = make(), [w, q] = make();
      c.className = 'ship-glow'; app.prepend(c);
      glow = { c, g, m, k, w, q, at: -1, told: 0 };
    }
    const { c, g, m, k, w, q } = glow, r = p.getBoundingClientRect(), key = `${r.x | 0},${r.y | 0},${r.width | 0}`;
    c.style.opacity = cfg.glowk;
    // A paused picture goes on shining, and the open tab goes on wearing its light.
    if (v.paused && glow.at === v.currentTime && glow.key === key && glow.calm > 14) { if (glow.edge) document.dispatchEvent(new CustomEvent('ship-edge', { detail: glow.edge })); return; }
    glow.calm = v.paused && glow.key === key ? (glow.calm ?? 0) + 1 : 0;
    glow.at = v.currentTime; glow.key = key;
    // Where the picture itself sits, without the player's black bars.
    const fit = Math.min(r.width / v.videoWidth, r.height / v.videoHeight), vw = v.videoWidth * fit, vh = v.videoHeight * fit, sx = LW / innerWidth, sy = LH / innerHeight;
    k.drawImage(v, 0, 0, LW, LH);
    let x = (r.x + (r.width - vw) / 2) * sx, y = (r.y + (r.height - vh) / 2) * sy, W = vw * sx, H = vh * sy;
    const seen = Math.min(y + H, LH) - Math.max(y, 0);
    q.globalCompositeOperation = 'source-over';
    if (seen < H * .35) q.drawImage(m, 0, 0, LW, LH);
    else {
      const R = LW - x - W, B = LH - y - H, e = 7, L = Math.max(0, x), T = Math.max(0, y);
      q.fillStyle = '#000'; q.fillRect(0, 0, LW, LH);
      q.drawImage(m, x, y, W, H);
      if (L > 0) q.drawImage(m, 0, 0, e, LH, 0, y, L + 1, H);
      if (R > 0) q.drawImage(m, LW - e, 0, e, LH, x + W - 1, y, R + 1, H);
      if (T > 0) q.drawImage(w, 0, Math.max(0, y), LW, 2, 0, 0, LW, T + 1);
      if (B > 0) q.drawImage(w, 0, Math.min(LH - 2, y + H - 2), LW, 2, 0, y + H - 1, LW, B + 1);
    }
    // Old light fades into the new, so ten small steps a second look continuous.
    g.globalAlpha = .26; g.filter = 'blur(9px) saturate(1.45)';
    g.drawImage(w, -10, -8, LW + 20, LH + 16);
    if (!glow.reading && Date.now() - glow.told > 190) tell(glow, root);
  };
  /** The colours down the left edge, for the open tab. Read without waiting for the graphics card: a page that waits stands still, on a slow card long enough to freeze the video. */
  const tell = async (l, root) => {
    l.told = Date.now(); l.reading = true;
    const o = cfg.glowk, base = root.hasAttribute('ship-oled') ? 0 : root.hasAttribute('dark') ? 15 : 255;
    try {
      const f = new VideoFrame(l.c, { timestamp: 0 }), d = new Uint8Array(LH * 8);
      try { await f.copyTo(d, { rect: { x: 0, y: 0, width: 2, height: LH }, format: 'RGBA' }); } finally { f.close(); }
      const edge = Array.from({ length: 12 }, (_, i) => { const j = Math.floor((i + .5) / 12 * LH) * 8, z = [0, 1, 2].map(n => Math.round(base + (d[j + n] - base) * o) & ~1); return z[0] << 16 | z[1] << 8 | z[2]; });
      if (l === glow && l.c.style.opacity !== '0') { l.edge = edge; document.dispatchEvent(new CustomEvent('ship-edge', { detail: edge })); }
    } catch { /* the tab then keeps the page's own colour */ }
    l.reading = false;
  };
  // Ten steps a second while the picture moves; a paused one is only looked at now and then.
  let lightN = 0;
  setInterval(() => { if (!document.hidden && (!video()?.paused || lightN++ % 5 === 0)) light(); }, 100);

  // ---- own subtitles
  let box, shown = '';
  const subsOn = p => cfg.sub && subs.cues.length && subs.id === (p.getVideoData?.().video_id ?? vid()) && (isShorts() || p.querySelector('.ytp-subtitles-button')?.getAttribute('aria-pressed') === 'true');
  const cueAt = (l, t) => { let a = 0, b = l.length - 1, r = -1; while (a <= b) { const m = (a + b) >> 1; if (l[m].a <= t) { r = m; a = m + 1; } else b = m - 1; } return r; };
  const subStyle = () => {
    if (!box) return;
    box.e.className = `ship-sub ${cfg.subfont} ${cfg.subback}`;
    for (const [k, v] of [['--k', cfg.subsize], ['--c', cfg.subcolor], ['--y', `${cfg.suby}%`]]) box.e.style.setProperty(k, v);
    shown = '';
  };
  const LANGS = [['', tr('Off')], ['vi', 'Tiếng Việt'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어'], ['zh-Hans', '中文']];
  /** The moment that reaches the ear: sound that goes through Shifter's equaliser comes out a little after the picture's clock. */
  const heardAt = v => v.currentTime - cfg.sublag - (audio?.v === v ? ((audio.ctx.outputLatency || 0) + (audio.ctx.baseLatency || 0) + .006) * v.playbackRate : 0);
  const caption = () => {
    const p = player(), v = video();
    if (!p || !v) return;
    const on = subsOn(p) && !isAd();
    p.classList.toggle('ship-subs', !!on);
    if (!on) { if (box) { box.body.replaceChildren(); box.e.hidden = true; shown = ''; } return; }
    if (box?.p !== p) {
      box?.e.remove();
      const body = el('div', { className: 'words' }), tool = (t, title, run) => el('button', { type: 'button', title, onclick: x => { x.stopPropagation(); run(); save(); subStyle(); ui?.sync(); } }, t);
      const e = el('div', { className: 'ship-sub' }, el('div', { className: 'ship-quick' }, tool('A−', tr('Smaller text'), () => { cfg.subsize = Math.max(.6, cfg.subsize - .1); }), tool('A+', tr('Larger text'), () => { cfg.subsize = Math.min(2.4, cfg.subsize + .1); }), tool(tr('Style'), tr('Change text background'), () => { const l = ['glass', 'shadow', 'line', 'box']; cfg.subback = l[(l.indexOf(cfg.subback) + 1) % l.length]; }), tool(tr('Two languages'), tr('Show or hide the translated line'), () => { cfg.sublang = cfg.sublang ? '' : SHIP_LANG; second(); })), body);
      for (const t of ['click', 'dblclick']) e.addEventListener(t, x => x.stopPropagation());
      e.addEventListener('pointerdown', d => {
        if (d.target.closest('button')) return;
        const y = d.clientY, from = cfg.suby, H = p.clientHeight;
        e.setPointerCapture(d.pointerId); e.classList.add('held');
        e.onpointermove = m => { cfg.suby = Math.min(86, Math.max(1, from + (y - m.clientY) / H * 100)); e.style.setProperty('--y', `${cfg.suby}%`); };
        e.onpointerup = () => { e.onpointermove = e.onpointerup = null; e.classList.remove('held'); save(); };
      });
      e.addEventListener('mousedown', x => x.stopPropagation());
      p.append(e);
      box = { p, e, body };
      subStyle();
    }
    const W = p.clientWidth;
    if (box.w !== W) { box.w = W; box.e.style.setProperty('--w', `${W}px`); }
    const t = heardAt(v), i = cueAt(subs.cues, t), c = subs.cues[i], live = c && t < c.b, key = live ? `${i}/${subs.two.length}` : '';
    box.e.hidden = !live;
    if (box.of !== subs.cues) { box.of = subs.cues; box.body.lang = tongue(subs.cues); }
    if (key !== shown) {
      shown = key;
      if (!live) return void box.body.replaceChildren();
      const sing = cfg.sing && !c.guess && c.words?.length > 1, two = subs.two.length ? subs.two[cueAt(subs.two, (c.a + Math.min(c.b, c.a + 1)) / 2)] : null;
      box.words = sing ? c.words.map(w => el('i', {}, w.t)) : null;
      box.body.replaceChildren(...[el('p', {}, ...(box.words ?? [c.text])), two && two.text !== c.text ? el('p', { className: 'two' }, two.text) : null].filter(Boolean));
    }
    if (live && box.words) box.words.forEach((w, k) => w.classList.toggle('on', c.words[k].at <= t + .03));
  };

  // ---- listening mode: cover, words and sound; the picture drops to its smallest stream
  let hear;
  const hearing = () => cfg.music && !isShorts() && location.pathname === '/watch';
  const setMusic = on => { cfg.music = on; save(); toneShow(); music(); quality(); sound(); ui?.sync(); say(on ? tr('Listening mode') : tr('Video is back on')); };
  const music = () => {
    const p = player(), on = hearing() && p && !isAd(), id = vid();
    p?.classList.toggle('ship-hear', !!on);
    if (!on) { hear?.e.remove(); hear = null; return; }
    if (subs.id !== id && kept.has(id)) Object.assign(subs, kept.get(id));
    if (hear?.id === id && hear.e.isConnected && hear.e.parentElement === p) return named(p);
    hear?.e.remove();
    const pic = n => `https://i.ytimg.com/vi/${id}/${n}.jpg`;
    const art = el('img', { className: 'art', src: pic('maxresdefault'), alt: '', onerror: () => { art.onerror = null; art.src = pic('hqdefault'); } });
    // A missing large cover comes back as a 120 pixel placeholder, not as an error.
    art.addEventListener('load', () => { if (art.naturalWidth <= 120) art.src = pic('hqdefault'); });
    const roll = el('div', { className: 'roll' }), words = el('div', { className: 'lines' }, roll), bars = el('canvas'), tools = el('div', { className: 'tools' }), name = el('h2'), by = el('div', { className: 'by' });
    for (const t of ['click', 'dblclick', 'mousedown', 'pointerdown']) tools.addEventListener(t, x => x.stopPropagation());
    hear = { id, art, words, roll, bars, tools, name, by, d: null, at: -2, vals: [], top: -30, e: el('div', { className: 'ship-music bare' }, el('div', { className: 'set' }, el('div', { className: 'who' }, art, el('div', {}, name, by)), words), bars, tools) };
    p.append(hear.e);
    drawTools();
    named(p);
  };
  /** The address changes before the player does, so name, artist and words wait until the player speaks of the same song. */
  const named = p => {
    const h = hear, d = p.getVideoData?.() ?? {}, r = p.getPlayerResponse?.();
    if (d.video_id !== h.id) return;
    if (!h.d && d.title) { h.d = d; h.name.textContent = d.title; h.by.textContent = (d.author ?? '').replace(/ - Topic$/, ''); if (cfg.lrc) findLrc(); }
    if (subs.id === h.id || r?.videoDetails?.videoId !== h.id || !r.captions?.playerCaptionsTracklistRenderer?.captionTracks?.length || (h.tries ?? 0) > 5 || Date.now() < (h.ask ?? 0)) return;
    // Captions are asked for again if the player kept those of the last song.
    h.ask = Date.now() + 2500; h.tries = (h.tries ?? 0) + 1;
    if (p.querySelector('.ytp-subtitles-button')?.getAttribute('aria-pressed') === 'true') p.toggleSubtitles?.();
    p.toggleSubtitlesOn?.();
  };
  const drawTools = () => {
    if (!hear) return;
    hear.tools.classList.toggle('quiet', !!hear.none);
    const b = (t, title, run) => el('button', { type: 'button', title, onclick: run }, t), lag = x => () => { cfg.sublag = Math.round((cfg.sublag + x) * 10) / 10; save(); say(tr('Lyrics {1} s {0}', cfg.sublag > 0 ? tr('later') : tr('earlier'), Math.abs(cfg.sublag).toFixed(1))); ui?.sync(); };
    hear.tools.replaceChildren(...(hear.cues ? [b(tr('Earlier'), tr('Move the lyrics 0.2 s earlier'), lag(-.2)), b(tr('Later'), tr('Move the lyrics 0.2 s later'), lag(.2))] : []), ...(hear.lrc || SHIP_PRIV ? [] : [b(hear.state ?? tr('Find lyrics on LRCLIB'), tr('Sends the song and channel name to lrclib.net, a free lyrics library'), () => { cfg.lrc = true; save(); findLrc(); ui?.sync(); })]));
  };
  /** Looks the song up in LRCLIB, a free library of timed lyrics. Only after the user asked for it, never in private tabs. */
  const findLrc = async () => {
    const at = hear;
    if (!at?.d || SHIP_PRIV || at.lrc) return;
    const clean = s => s.replace(/[[(（【][^\])）】]*(official|video|audio|lyric|mv|m\/v|visuali|hd|4k|karaoke|remaster|prod|live|ver|speed|sped|slowed|nightcore|reverb|lofi)[^\])）】]*[\])）】]/gi, ' ').replace(/\b(official|music video|lyrics?( video)?|m\/v|mv|audio|visualizer|sped up|speed up|slowed( down)?|nightcore|reverb|lofi)\b|\+/gi, ' ').split(/[|｜]/)[0].replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
    at.state = tr('Looking for lyrics'); drawTools();
    let hit = null;
    try {
      const l = await (await nativeFetch(`https://lrclib.net/api/search?q=${encodeURIComponent([clean(at.d.title ?? ''), / [-–] /.test(at.d.title ?? '') ? '' : (at.d.author ?? '').replace(/ - Topic$|VEVO$|Official.*$/i, '')].join(' ').trim())}`)).json(), len = video()?.duration ?? 0;
      const near = l.filter(x => x.syncedLyrics && Math.abs(x.duration - len) < 6).sort((a, b) => Math.abs(a.duration - len) - Math.abs(b.duration - len)).slice(0, 5);
      // A sped up or slowed song has the words of the original on a stretched clock.
      const paced = !near.length && /speed|sped|nightcore|slow|\d\s*x\b/i.test(at.d.title);
      if (paced) near.push(...l.filter(x => x.syncedLyrics && x.duration && len / x.duration > .55 && len / x.duration < 1.7).slice(0, 4));
      // The captions may still be on their way; with them the right version of the song can be told from the others.
      for (let i = 0; i < 12 && subs.heardOf !== at.id; i++) await new Promise(r => setTimeout(r, 250));
      const all = near.map(x => { const c = fromLrc(x.syncedLyrics, paced ? len / x.duration : 1); return subs.heardOf === at.id ? align(c, subs.heard) : { cues: c, hit: 0 }; });
      hit = all.reduce((a, b) => b.hit > (a?.hit ?? -1) ? b : a, null);
      if (paced && subs.heardOf === at.id && !hit?.hit) hit = null;
    } catch {}
    if (hear !== at) return;
    if (hit?.cues.length) { at.lrc = hit.cues; at.shown = null; } else { at.state = tr("LRCLIB doesn't have this song"); at.none = true; }
    drawTools();
  };
  /** Where nobody sings for a while, three dots count the time until the next line. */
  const rests = l => l.flatMap((c, i) => { const from = i ? Math.max(l[i - 1].b, l[i - 1].words.at(-1).at + 1) : 0; return c.a - from > 5 ? [{ a: from, b: c.a, text: '', words: [], rest: true, guess: true }, c] : [c]; });
  /** The lines as a column that rolls by itself; pressing a line plays from there. */
  const setLyrics = cues => {
    const h = hear;
    h.shown = cues; h.cues = cues?.length ? rests(cues) : null; h.at = -2; h.y = 0;
    h.e.classList.toggle('bare', !h.cues);
    h.rows = (h.cues ?? []).map((c, i) => {
      if (c.rest) return el('p', { className: 'rest' }, el('i'), el('i'), el('i'));
      const two = subs.two.length && !h.lrc ? subs.two[cueAt(subs.two, (c.a + Math.min(c.b, c.a + 1)) / 2)] : null, words = (cfg.sing && c.words.length ? c.words : [{ t: c.text }]).map(w => el('b', {}, w.t));
      const p = el('p', { className: cfg.sing && c.words.length ? '' : 'plain', onclick: x => { x.stopPropagation(); video().currentTime = c.a + .01; h.free = 0; } }, ...words, two && two.text !== c.text ? el('small', {}, two.text) : null);
      p.words = words;
      return p;
    });
    h.roll.lang = tongue(cues);
    h.roll.replaceChildren(...h.rows);
    h.words.onwheel = x => { x.stopPropagation(); x.preventDefault(); h.free = Date.now() + 2600; h.y = Math.max(-h.roll.offsetHeight + h.words.clientHeight * .5, Math.min(h.words.clientHeight * .5, h.y - x.deltaY)); h.roll.style.transform = `translateY(${h.y}px)`; fade(h); };
    drawTools();
  };
  /** The language of the words. Without it the engine takes Japanese signs from a Chinese font, and one line gets two weights. */
  const tongue = cues => { const t = (cues ?? []).map(c => c.text).join(''); return /[\u3040-\u30ff]/.test(t) ? 'ja' : /[\uac00-\ud7af]/.test(t) ? 'ko' : ''; };
  /** Lines near the top and bottom fade by their own colour. A mask over the column would be redrawn with every word. */
  const fade = h => { const H = h.words.clientHeight; h.rows.forEach(p => { const y = p.offsetTop + h.y; p.style.setProperty('--o', Math.max(0, Math.min(1, (y + p.offsetHeight * .3) / (H * .13), (H - y - p.offsetHeight * .6) / (H * .2))).toFixed(2)); }); };
  /** Fills the word being sung from left to right: a window slides in while its text slides back. The graphics card moves
      both by itself. Redrawing the word instead made YouTube's whole page sort its layers again for every frame. */
  const sing = (h, b, secs) => {
    h.run?.forEach(a => a.cancel()); h.fillEl?.remove(); h.run = h.fillEl = null;
    if (!b) return;
    if (b.getClientRects().length !== 1) return void b.classList.add('sung'); // broken over two lines: it lights up whole
    const text = el('span', {}, b.textContent), box = h.fillEl = el('span', { className: 'fill' }, text), ms = Math.max(80, secs * 1000), o = { duration: ms, fill: 'both', easing: `steps(${Math.ceil(ms / 16)})` };
    // As tall as the word's own font, so both copies stand on one line. A normal line height grows with a borrowed font, such as a Japanese one.
    box.style.lineHeight = `${b.offsetHeight}px`;
    b.append(box);
    h.run = [box.animate({ transform: ['translateX(-100%)', 'none'] }, o), text.animate({ transform: ['translateX(100%)', 'none'] }, o)];
  };
  const lyrics = v => {
    const h = hear, have = h.lrc ?? (subs.id === h.id ? subs.verses : null) ?? null, two = subs.two.length;
    if (have !== h.shown || two !== h.two) { h.two = two; setLyrics(have); }
    if (!h.cues) return;
    // The eye needs a moment to find the next line, so it lights up slightly before it is sung.
    const t = heardAt(v), i = cueAt(h.cues, t + .15), H = h.words.clientHeight;
    if (i !== h.at || H !== h.H) {
      h.rows[h.at]?.classList.remove('on');
      h.rows.forEach((p, k) => p.style.setProperty('--d', Math.min(5, Math.abs(k - i))));
      h.rows[i]?.classList.add('on');
      sing(h); h.rows[i]?.words?.forEach(b => b.classList.remove('sung'));
      h.at = i; h.H = H; h.word = -1; h.goal = null;
    }
    if (!(h.free > Date.now()) && h.goal == null) {
      const p = h.rows[Math.max(0, i)];
      h.goal = h.y = H * .4 - p.offsetTop - p.offsetHeight / 2;
      h.roll.style.transform = `translateY(${h.y}px)`; fade(h);
    } else if (h.free && h.free < Date.now()) { h.free = 0; h.goal = null; }
    const c = h.cues[i], p = h.rows[i];
    if (c?.rest) return p.style.setProperty('--r', ((t - c.a) / (c.b - c.a) * 3).toFixed(1));
    if (!c || !cfg.sing || !c.words.length) return;
    let k = -1;
    while (k + 1 < c.words.length && c.words[k + 1].at <= t) k++;
    const from = c.words[k]?.at, to = Math.min(c.words[k + 1]?.at ?? c.b, from + 1.4);
    if (k !== h.word) { sing(h, p.words[k], to - from); p.words.forEach((w, n) => { if (n !== k) w.classList.toggle('sung', n < k); }); h.word = k; }
    // The animations keep their own time; they are only put right after a jump, a pause or a change of speed.
    for (const a of h.run ?? []) {
      const at = (t - from) * 1000;
      if (Math.abs((a.currentTime ?? 0) - at) > 70 && at < a.effect.getTiming().duration) a.currentTime = at;
      if (a.playbackRate !== v.playbackRate) a.playbackRate = v.playbackRate;
      if (v.paused) a.pause(); else if (a.playState === 'paused') a.play();
    }
  };
  /** Two colours of the picture: a deep pair for the room, a bright pair for the bars. */
  const palette = v => {
    const h = hear;
    if (Date.now() - (h.dyed ?? 0) < 4000 || !v.videoWidth) return;
    h.dyed = Date.now();
    try {
      const c = h.dye ??= el('canvas', { width: 16, height: 9 }).getContext('2d', { willReadFrequently: true });
      c.drawImage(v, 0, 0, 16, 9);
      const d = c.getImageData(0, 0, 16, 9).data, bins = new Map();
      for (let i = 0; i < d.length; i += 4) {
        const hi = Math.max(d[i], d[i + 1], d[i + 2]), lo = Math.min(d[i], d[i + 1], d[i + 2]), s = hi - lo;
        if (hi < 28) continue;
        const u = s && (hi === d[i] ? ((d[i + 1] - d[i + 2]) / s + 6) % 6 : hi === d[i + 1] ? (d[i + 2] - d[i]) / s + 2 : (d[i] - d[i + 1]) / s + 4) * 60, k = s < 24 ? -1 : Math.round(u / 30) % 12, b = bins.get(k) ?? { w: 0, h: 0, s: 0 };
        const w = .1 + (s / 255) ** 1.5; b.w += w; b.h += (k === 0 && u > 180 ? u - 360 : u) * w; b.s += s / (hi || 1) * w; bins.set(k, b);
      }
      const l = [...bins].filter(([k]) => k >= 0).sort((x, y) => y[1].w - x[1].w).map(([, b]) => [b.h / b.w, Math.min(.85, b.s / b.w)]), one = l[0] ?? [225, .12], two = l.find(x => Math.abs(((x[0] - one[0] + 540) % 360) - 180) > 40) ?? [one[0] + 38, one[1]];
      const rgb = (H, S, L) => { const f = n => { const k = (n + H / 30 + 24) % 12; return Math.round(255 * (L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return `${f(0)} ${f(8)} ${f(4)}`; };
      const st = h.e.style;
      st.setProperty('--c1', rgb(one[0], one[1] * .62, .21)); st.setProperty('--c2', rgb(two[0], two[1] * .55, .075));
      h.ink = [rgb(one[0], Math.max(.3, one[1]), .74), rgb(two[0], Math.max(.3, two[1]), .8)]; h.fill = null;
    } catch {}
  };
  /** Draws the bars on the graphics card in one go, which costs less than half of a drawn picture. Without WebGL they are drawn. */
  const card = c => {
    const g = c.getContext('webgl2', { antialias: false, powerPreference: 'low-power' });
    if (!g) return null;
    const P = g.createProgram();
    for (const [k, x] of [[g.VERTEX_SHADER, `#version 300 es
in float v;uniform vec4 u;out vec2 p;out float h,x;void main(){p=vec2(float(gl_VertexID&1)*u.z,float(gl_VertexID>>1)*v);h=v;float a=float(gl_InstanceID)*u.w+(u.w-u.z)*.5+p.x;x=a/u.x;gl_Position=vec4(x*2.-1.,p.y/u.y*2.-1.,0,1);}`], [g.FRAGMENT_SHADER, `#version 300 es
precision highp float;in vec2 p;in float h,x;uniform vec4 u;uniform vec3 a,b;out vec4 o;void main(){float r=u.z*.5,k=clamp(.5+r-length(vec2(p.x-r,max(0.,p.y-h+r))),0.,1.);o=vec4(mix(a,b,x)*k,k);}`]]) { const o = g.createShader(k); g.shaderSource(o, x); g.compileShader(o); g.attachShader(P, o); }
    g.bindAttribLocation(P, 0, 'v'); g.linkProgram(P);
    if (!g.getProgramParameter(P, g.LINK_STATUS)) return null;
    g.useProgram(P); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 1, g.FLOAT, false, 0, 0); g.vertexAttribDivisor(0, 1);
    return { g, at: n => g.getUniformLocation(P, n) };
  };
  /** The drawing surface lives outside the page: what is drawn there goes straight to the screen, while a change to a
      canvas inside the page makes YouTube's whole page sort its layers again. */
  const surface = h => {
    try { if (!h.card) { h.face = h.bars.transferControlToOffscreen(); h.card = card(h.face); if (h.card) return; } } catch {}
    const c = el('canvas'); h.bars.replaceWith(c); h.bars = h.face = c; h.card = null;
  };
  const paintBars = (h, W, H, step, wide) => {
    const n = h.vals.length, tall = i => Math.max(wide * .5, h.vals[i] * H * .94), ink = h.ink ?? ['255 255 255', '190 205 255'];
    if (h.card) {
      const { g, at } = h.card;
      if (!h.fill) { h.fill = new Float32Array(n); g.viewport(0, 0, W, H); g.uniform4f(at('u'), W, H, wide, step); ink.forEach((c, i) => g.uniform3fv(at('ab'[i]), c.split(' ').map(x => x / 255))); }
      for (let i = 0; i < n; i++) h.fill[i] = tall(i);
      g.bufferData(g.ARRAY_BUFFER, h.fill, g.STREAM_DRAW); g.clear(g.COLOR_BUFFER_BIT); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n);
      return;
    }
    const g = h.face.getContext('2d');
    if (!h.fill) { h.fill = g.createLinearGradient(0, 0, W, 0); h.fill.addColorStop(0, `rgb(${ink[0]})`); h.fill.addColorStop(1, `rgb(${ink[1]})`); }
    g.clearRect(0, 0, W, H); g.fillStyle = h.fill; g.beginPath();
    for (let i = 0; i < n; i++) g.roundRect(i * step + (step - wide) / 2, H - tall(i), wide, tall(i) + wide, wide / 2);
    g.fill();
  };
  /** Bars on a musical scale. They jump up with the sound and fall by weight, and measure themselves against the
      loudest moment of the last seconds, so a quiet song or a low volume moves them just as much. */
  const spectrum = (v, dt) => {
    const h = hear, look = audio?.look;
    if (!h.face || h.card?.g.isContextLost()) surface(h);
    const c = h.bars, face = h.face;
    const dpr = Math.min(SHIP_LITE ? 1 : 2, devicePixelRatio), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (!W || !H) return;
    if (face.width !== W || face.height !== H) { face.width = W; face.height = H; h.fill = null; }
    const n = Math.max(24, Math.min(SHIP_LITE ? 40 : 84, Math.floor(c.clientWidth / 13))), step = W / n, wide = step * .56;
    if (h.vals.length !== n) { h.fill = null; h.vals = Array(n).fill(0); h.fall = Array(n).fill(0); h.own = Array(n).fill(null); }
    let bass = 0;
    if (look && !v.paused) {
      const d = h.data ??= new Float32Array(look.frequencyBinCount), hz = audio.ctx.sampleRate / look.fftSize, lo = 38, hi = 14500;
      look.getFloatFrequencyData(d);
      const db = h.vals.map((_, i) => {
        const a = lo * (hi / lo) ** (i / n) / hz, b = lo * (hi / lo) ** ((i + 1) / n) / hz;
        let m = -200;
        if (b - a < 1.5) { const x = (a + b) / 2, k = Math.floor(x); m = d[k] + (d[k + 1] - d[k]) * (x - k); } else for (let k = Math.floor(a); k <= b; k++) m = Math.max(m, d[k]);
        return (m > -200 ? m : -200) + 3.2 * Math.log2(((a + b) / 2 * hz) / 1000); // music carries less energy the higher it goes
      });
      const peak = Math.max(...db);
      h.top = Math.max(-88, peak > h.top ? h.top + (peak - h.top) * .5 : h.top - 5 * dt);
      db.forEach((x, i) => {
        // Each bar also leans on its own recent average, which makes beats stand out of steady sound.
        h.own[i] ??= x; h.own[i] += (x - h.own[i]) * Math.min(1, dt * 1.6);
        const y = Math.max(0, Math.min(1, (x - h.top + 40) / 40 + Math.max(-.12, Math.min(.2, (x - h.own[i]) / 45)))) ** 1.55;
        if (y >= h.vals[i]) { h.vals[i] += (y - h.vals[i]) * Math.min(1, dt * 48); h.fall[i] = 0; } else { h.fall[i] += dt * 5.5; h.vals[i] = Math.max(y, h.vals[i] - h.fall[i] * dt); }
      });
      bass = h.vals.slice(1, 1 + Math.ceil(n / 10)).reduce((a, b) => a + b, 0) / Math.ceil(n / 10);
    } else h.vals = h.vals.map(x => x * Math.max(0, 1 - dt * 5));
    paintBars(h, W, H, step, wide);
    // The cover jumps when the bass does. One animation per beat: a new size for every frame costs ten times as much.
    const rise = bass - (h.beat ?? 0);
    h.beat = (h.beat ?? 0) + rise * Math.min(1, dt * 7);
    if (!SHIP_LITE && rise > .14 && was - (h.hit ?? 0) > 210) { h.hit = was; const z = 1 + Math.min(.035, rise * .07); h.art.animate({ transform: ['none', `scale(${z})`, 'none'], offset: [0, .16, 1], easing: ['ease-out', 'cubic-bezier(.3,.6,.4,1)'] }, 420); }
  };
  // One clock for everything that moves. It runs with the screen while something plays, and rests otherwise.
  let clock = 0, was = 0, capAt = 0;
  const beat = now => {
    clock = 0;
    const v = video();
    if (!v || document.hidden) return;
    const dt = Math.min(.1, (now - was) / 1000 || .016), gap = SHIP_LITE ? 32 : 15;
    if (now - was >= gap) {
      was = now;
      if (now - capAt > 80 || box?.words) { capAt = now; caption(); }
      if (hear) { lyrics(v); palette(v); spectrum(v, dt); }
    }
    // Captions only change from word to word, so they need no frame of their own each time the screen does.
    // On a fast screen each frame asked for costs, also one in which nothing is drawn: so the wait comes first.
    if (!v.paused && hear) clock = setTimeout(() => { clock = requestAnimationFrame(beat); }, SHIP_LITE ? 22 : 9); else if (!v.paused && box?.words) clock = setTimeout(() => beat(performance.now()), 33);
  };
  setInterval(() => { if (!document.hidden && !clock && (hear || box || subs.cues.length)) clock = requestAnimationFrame(beat); }, 90);

  // ---- Shorts: a column that mirrors YouTube's own buttons on the other side of the clip
  let rail, railing = 0;
  /** Keeps the column beside the clip in every frame: the clip slides when the comments open and moves with the scroll. */
  const follow = () => {
    railing = 0;
    const p = isShorts() && !document.hidden && player(), r = p && p.getBoundingClientRect();
    if (!p || !r.width || document.fullscreenElement) { rail.hidden = true; return; }
    rail.hidden = false;
    rail.classList.toggle('away', r.left < 84);
    rail.style.transform = `translate(${r.left - 76}px,${r.top + 10}px)`;
    railing = requestAnimationFrame(follow);
  };
  const drawRail = () => {
    if (!isShorts()) return;
    if (!rail) {
      const b = (name, d, run, on) => { const c = el('span', { className: 'c' }, d ? glyph(d) : ''), t = el('span', {}, name), e = el('button', { type: 'button', title: name, onclick: () => { run(); save(); drawRail(); } }, c, t); e.c = c; e.on = on; return e; };
      rail = el('div', { className: 'ship-rail' }, b(tr('Speed'), '', () => { const l = [1, 1.25, 1.5, 2, .5]; setSpeed(l[(l.indexOf(cfg.sspeed) + 1) % l.length]); }, () => cfg.sspeed !== 1), b(tr('Auto next'), G.next, () => { cfg.snext = !cfg.snext; }, () => cfg.snext), b(tr('Hide text'), G.clean, () => { cfg.sclean = !cfg.sclean; flags(); }, () => cfg.sclean), b(tr('Pop-out'), G.pip, pip, () => !!document.pictureInPictureElement), b(tr('Large player'), G.big, () => { location.href = `/watch?v=${vid()}`; }, () => false));
      document.body.append(rail);
    }
    railing ||= requestAnimationFrame(follow);
    rail.firstChild.c.textContent = `${cfg.sspeed}x`;
    for (const e of rail.children) e.setAttribute('aria-pressed', e.on());
  };

  // ---- panel
  let ui, page = 0;
  const build = p => {
    const syncs = [];
    const range = (label, key, min, max, step, show, done) => {
      const out = el('output'), i = el('input', { type: 'range', className: 'ship-range', min, max, step, 'aria-label': label, oninput: () => { cfg[key] = +i.value; done(); save(); put(); } });
      const put = () => { out.textContent = show(cfg[key]); i.style.setProperty('--p', `${(cfg[key] - min) / (max - min) * 100}%`); };
      syncs.push(() => { i.value = cfg[key]; put(); });
      return [el('div', { className: 'ship-row' }, label, out), i];
    };
    const chips = (label, opts, now, run) => {
      const bs = opts.map(([v, t]) => el('button', { type: 'button', onclick: () => { run(v); save(); ui.sync(); } }, t));
      syncs.push(() => bs.forEach((b, i) => b.setAttribute('aria-pressed', opts[i][0] === now())));
      return [label ? el('div', { className: 'ship-row' }, label) : null, el('div', { className: 'ship-chips', role: 'group', 'aria-label': label || tr('Choices') }, ...bs)];
    };
    const pick = (label, key, opts, done) => chips(label, opts, () => cfg[key], v => { cfg[key] = v; done(); });
    const sw = (label, key, done = () => {}, more) => {
      const i = el('input', { type: 'checkbox', className: 'ship-sw', onchange: () => { cfg[key] = i.checked; save(); done(); } });
      syncs.push(() => { i.checked = cfg[key]; });
      return el('label', { className: 'ship-row' }, el('span', {}, label, more ? el('small', {}, more) : null), i);
    };
    const acts = (...l) => { const bs = l.map(([t, run]) => el('button', { type: 'button', onclick: () => { run(); ui.sync(); } }, t)); syncs.push(() => bs.forEach((b, i) => l[i][2] && b.setAttribute('aria-pressed', l[i][2]()))); return el('div', { className: 'ship-chips' }, ...bs); };
    const colours = ['#ffffff', '#ffe45c', '#8ce8ff', '#a8f0b4', '#ffb3c7'].map(c => el('button', { type: 'button', style: `--c:${c}`, 'aria-label': tr('{0} colour', c), onclick: () => { cfg.subcolor = c; save(); subStyle(); ui.sync(); } }));
    syncs.push(() => colours.forEach(b => b.setAttribute('aria-pressed', b.getAttribute('aria-label').endsWith(cfg.subcolor))));
    const views = [
      [tr('Play'), [
        ...range(tr('Speed'), 'speed', .25, 4, .05, v => `${v}x`, speed), ...chips('', [[1, '1x'], [1.25, '1.25x'], [1.5, '1.5x'], [2, '2x'], [3, '3x']], () => cfg.speed, v => { cfg.speed = v; speed(); }),
        ...pick(tr('Quality'), 'quality', QUALITY, quality), ...pick(tr('Smooth motion (experimental)'), 'smooth', [[0, tr('Off')], [60, '60 fps'], [120, '120 fps'], [-1, tr('Match the screen')]], () => { tired = false; smooth(); }), smoothNote = el('small', { className: 'ship-note' }), ...pick(tr('Codec'), 'codec', [['auto', tr('Automatic')], ['av1', 'AV1'], ['vp9', 'VP9'], ['h264', 'H.264']], () => { location.href = `/watch?v=${vid()}&t=${video()?.currentTime | 0}s`; }),
        acts([tr('Loop video'), () => { const v = video(); if (v) v.loop = !v.loop; }, () => !!video()?.loop], [tr('Loop A–B'), () => {
          const t = video()?.currentTime ?? 0;
          if (loop.a == null) { loop.a = t; say(tr('Point A is set, click again to choose B')); } else if (loop.b == null && t > loop.a) { loop.b = t; say(tr('Looping the chosen part')); } else { loop.a = loop.b = null; say(tr('Loop removed')); }
        }, () => loop.a != null], [tr('Take a picture'), shot], [tr('Picture in picture'), pip, () => !!document.pictureInPictureElement]),
        window.top === window && el('div', { className: 'ship-chips' }, el('button', { type: 'button', onclick: () => { panel.classList.remove('on'); chrome.webview.postMessage({ shipSave: true }); } }, tr('Download video or sound'))),
        sw(tr('Skip sponsored parts'), 'sponsor', () => { segId = '-'; sponsor(); }), sw(tr('Autoplay the next video'), 'next', flags)]],
      [tr('Sound'), [
        el('label', { className: 'ship-row' }, el('span', {}, tr('Listening mode'), el('small', {}, tr('Lyrics that follow the song, sound waves, and a smaller picture to save data. Key N'))), (() => { const i = el('input', { type: 'checkbox', className: 'ship-sw', onchange: () => setMusic(i.checked) }); syncs.push(() => { i.checked = cfg.music; }); return i; })()),
        sw(tr('Turn on for music videos'), 'automusic', () => autoMusic()), ...range(tr('Volume'), 'boost', 0, 4, .1, v => `${Math.round(v * 100)}%`, sound), ...chips(tr('Sound style'), [...Object.entries(EQ).map(([k, v]) => [k, v[0]]), ['own', tr('Mine')]], () => cfg[toneKey()], setTone),
        ...[tr('Bass'), tr('Warm'), tr('Mids'), tr('Treble'), tr('Bright')].flatMap((t, i) => range(t, `b${i}`, -12, 12, .5, v => `${v > 0 ? '+' : ''}${v} dB`, () => { cfg[toneKey()] = 'own'; sound(); ui.sync(); })), ...range(tr('Sound width'), 'width', .4, 1.8, .02, v => `${Math.round(v * 100)}%`, () => { cfg[toneKey()] = 'own'; sound(); ui.sync(); }), sw(tr('Find lyrics on LRCLIB automatically'), 'lrc', () => { if (cfg.lrc) findLrc(); }, tr('Sends the song and channel name to lrclib.net while listening')), sw(tr('Even out loud and quiet parts'), 'level', sound),
        ...chips(tr('Sleep timer'), [[0, tr('Off#nap')], [15, tr('15 min')], [30, tr('30 min')], [60, tr('1 hour')], ['end', tr('End of video')]], () => sleepEnd ? 'end' : sleepAt ? ui.nap : 0, v => { sleepEnd = v === 'end'; sleepAt = v > 0 ? Date.now() + v * 60000 : 0; ui.nap = v; }), sw(tr('Scroll over the video to change the volume'), 'wheel')]],
      [tr('Subtitles'), [
        sw(tr("Use Shifter's subtitles"), 'sub', subStyle, tr('Drag the subtitles to move them, point at them for quick changes')), ...range(tr('Text size'), 'subsize', .6, 2.4, .1, v => `${Math.round(v * 100)}%`, subStyle),
        ...pick(tr('Second, translated line'), 'sublang', LANGS, second), ...pick(tr('Font'), 'subfont', [['soft', tr('Soft')], ['yt', 'YouTube'], ['serif', tr('Serif')], ['round', tr('Bold')]], subStyle), ...pick(tr('Text background'), 'subback', [['glass', tr('Glass')], ['shadow', tr('Shadow')], ['line', tr('Outline')], ['box', tr('Black box')]], subStyle),
        el('div', { className: 'ship-row' }, tr('Text colour'), el('div', { className: 'ship-dots' }, ...colours)), sw(tr('Light up word by word'), 'sing', () => { shown = ''; if (hear) hear.shown = null; }, tr('When subtitles have no time for each word, Shifter estimates it')), ...range(tr('Time shift'), 'sublag', -5, 5, .1, v => tr('{0}{1} s', v > 0 ? '+' : '', v.toFixed(1)), () => {})]],
      [tr('Picture'), [
        sw(tr('Ambient light'), 'glow', light, tr('Colours at the edge of the picture spread over the page')), (() => { const n = el('small', { className: 'ship-note' }, tr('Off while Shifter is in its lightest mode. To use it, open Settings, Appearance and set Performance to Best looking.')); const f = () => { n.hidden = !SHIP_LITE; }; syncs.push(f); f(); return n; })(), sw(tr('Dark background while watching'), 'night', light, tr('The light only shows well on a dark background')), ...range(tr('Strength of the light'), 'glowk', .2, 1, .05, v => `${Math.round(v * 100)}%`, light), sw(tr('Always use the wide player'), 'wide', flags), sw(tr('Video only'), 'focus', flags, tr('Hides suggestions and comments')), sw(tr('Hide end cards'), 'ends', flags), sw(tr('Hide Shorts on YouTube'), 'shorts', flags), sw(tr('Block ads'), 'ads'), sw(tr('Show bitrate and frame rate'), 'stats')]],
    ];
    const body = el('div', { className: 'ship-body' }), tabs = views.map(([n], i) => el('button', { type: 'button', role: 'tab', onclick: () => { page = i; turn(); } }, n));
    const turn = () => { body.replaceChildren(...views[page][1].filter(Boolean)); body.scrollTop = 0; tabs.forEach((t, i) => t.setAttribute('aria-selected', i === page)); };
    turn();
    const panel = el('div', { className: 'ship-panel', role: 'dialog', 'aria-label': tr("Shifter's video tools") }, el('div', { className: 'ship-tabs', role: 'tablist' }, ...tabs), body);
    for (const t of ['click', 'dblclick', 'mousedown', 'keydown', 'wheel']) panel.addEventListener(t, e => e.stopPropagation());
    const btn = el('button', { className: 'ytp-button ship-btn', title: tr("Shifter's video tools"), 'aria-label': tr("Shifter's video tools"), onclick: e => { e.stopPropagation(); ui.sync(); if (panel.classList.toggle('on')) { if (p.classList.contains('ytp-settings-shown') || p.querySelector('.ytp-settings-button[aria-expanded=true]')) p.querySelector('.ytp-settings-button').click(); panel.classList.add('on'); } } }, glyph(G.ship));
    const save = window.top === window ? el('button', { className: 'ytp-button ship-btn', title: tr('Download video or sound'), 'aria-label': tr('Download video or sound'), onclick: e => { e.stopPropagation(); panel.classList.remove('on'); chrome.webview.postMessage({ shipSave: true }); } }, glyph(G.save)) : '';
    p.append(panel);
    toneShow();
    ui = { p, panel, btn, save, nap: 0, sync: () => syncs.forEach(f => f()) };
    ui.sync();
  };
  // Caught on the way down, because YouTube's buttons keep their clicks to themselves.
  document.addEventListener('click', e => { if (ui && !e.target.closest?.('.ship-panel,.ship-btn,.ship-sub')) ui.panel.classList.remove('on'); }, true);
  addEventListener('wheel', e => {
    const p = player(), v = video();
    if (!cfg.wheel || isShorts() || !v || !p.contains(e.target) || e.target.closest('.ship-panel,.ytp-popup')) return;
    e.preventDefault(); e.stopPropagation();
    const n = Math.min(100, Math.max(0, (p.getVolume?.() ?? v.volume * 100) - Math.sign(e.deltaY) * 4));
    p.unMute?.(); p.setVolume?.(n); say(tr('Volume {0}%', Math.round(n)));
  }, { capture: true, passive: false });

  const flags = () => {
    const c = document.documentElement.classList, watch = location.pathname === '/watch';
    c.toggle('ship-lite', SHIP_LITE); c.toggle('ship-noshorts', cfg.shorts); c.toggle('ship-focus', cfg.focus && watch); c.toggle('ship-noends', cfg.ends); c.toggle('ship-sclean', cfg.sclean);
    const b = document.querySelector('.ytp-autonav-toggle-button');
    if (b && (b.getAttribute('aria-checked') === 'true') !== cfg.next) b.click();
    const f = document.querySelector('ytd-watch-flexy');
    if (cfg.wide && watch && f && !f.hasAttribute('theater') && !document.fullscreenElement) player()?.querySelector('.ytp-size-button')?.click();
  };
  let judged = '';
  const autoMusic = () => {
    const id = vid(), r = player()?.getPlayerResponse?.();
    if (!cfg.automusic || judged === id || r?.videoDetails?.videoId !== id) return;
    judged = id;
    const song = r.microformat?.playerMicroformatRenderer?.category === 'Music';
    if (song !== cfg.music) setMusic(song);
  };

  let frames = 0, dropped = 0;
  const stats = p => {
    let s = p.querySelector('.ship-stats');
    if (!cfg.stats) return s?.remove();
    if (!s) { s = el('div', { className: 'ship-stats' }); p.append(s); }
    const v = video(), q = v.getVideoPlaybackQuality(), itag = +(p.getVideoStats?.().fmt ?? 0);
    const f = p.getPlayerResponse?.()?.streamingData?.adaptiveFormats?.find(x => x.itag === itag);
    const ahead = v.buffered.length ? v.buffered.end(v.buffered.length - 1) - v.currentTime : 0;
    const codec = /av01/.test(f?.mimeType) ? 'AV1' : /vp0?9/.test(f?.mimeType) ? 'VP9' : /avc1/.test(f?.mimeType) ? 'H.264' : '';
    s.textContent = [`${v.videoWidth}×${v.videoHeight} ${codec}`, tr('{0} frames/s, {1} dropped', q.totalVideoFrames - frames, q.droppedVideoFrames - dropped), f ? `${(f.bitrate / 1e6).toFixed(1)} Mbps` : '', tr('{0} s buffered', ahead.toFixed(0))].filter(Boolean).join('\n');
    frames = q.totalVideoFrames; dropped = q.droppedVideoFrames;
  };

  let hooked, before = null; // whether the sound was off before an ad
  const tick = () => {
    const p = player(), v = video();
    drawRail(); smooth();
    if (!p || !v) return;
    if (isAd() && cfg.ads) {
      // An ad that slipped through: jump to its end.
      before ??= v.muted; v.muted = true;
      if (Number.isFinite(v.duration)) v.currentTime = v.duration;
      p.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button,.ytp-ad-skip-button-modern')?.click();
      return;
    }
    if (before !== null) { v.muted = before; before = null; }
    if (hooked?.v !== v) {
      hooked = { v };
      if (!v.shipHooked) {
        v.shipHooked = true;
        v.addEventListener('timeupdate', onTime);
        v.addEventListener('play', () => audio?.ctx.resume());
        v.addEventListener('loadedmetadata', () => { quality(); speed(); sound(); sponsor(); music(); });
      }
      quality(); speed(); sound();
    }
    if (!isShorts()) {
      if (ui?.p !== p) build(p);
      const right = p.querySelector('.ytp-right-controls-left') ?? p.querySelector('.ytp-right-controls');
      if (right && !right.contains(ui.btn)) right.prepend(ui.save, ui.btn);
      autoMusic();
      stats(p);
    } else speed();
    music();
    sponsor();
    // "Still watching?" pauses long listening sessions for no reason.
    const ask = document.querySelector('yt-confirm-dialog-renderer');
    if (ask?.offsetParent && v.paused && /tiếp tục xem|still watching|continue watching/i.test(ask.textContent)) ask.querySelector('#confirm-button button')?.click();
  };
  setInterval(tick, 1000);
  addEventListener('resize', drawRail);
  addEventListener('yt-navigate-finish', () => { moved = ''; flags(); tick(); setTimeout(quality, 800); });
  addEventListener('DOMContentLoaded', () => { flags(); tick(); });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    const v = video(), s = cfg[rate()];
    if (e.key === '[') setSpeed(s - .25);
    else if (e.key === ']') setSpeed(s + .25);
    else if (e.key === '\\') setSpeed(1);
    else if (e.key === 'n' && !isShorts() && location.pathname === '/watch') setMusic(!cfg.music);
    else if (isShorts() && v && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { v.currentTime += e.key === 'ArrowLeft' ? -3 : 3; e.preventDefault(); e.stopPropagation(); }
  }, true);
})();
