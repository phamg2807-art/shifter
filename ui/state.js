// What Shifter knows: spaces, tabs, choices and data, and the questions asked of them.
import { tr } from './words.js';
import { post, isWeb, hostOf } from './base.js';
import { PRIV } from './extra.js';
import { tintFrom, isHex } from './hue.js';
import { peek } from './peek.js';
import { dock } from './dock.js';

// A workspace has an icon and a colour that washes over the whole frame.
export const SPACE_ICONS = ['home', 'lab', 'play', 'code', 'book', 'brush', 'chat', 'cart', 'globe', 'star', 'bolt', 'moon', 'cap'];
export const TINTS = {
  sea: [tr('Sea'), '#1b4dff', [[214, 250, 252, 255], [196, 232, 241, 254], [206, 206, 224, 252]], '#7fa2ff', '#6b92ff', ['#007bd1', '#4fd2ff']],
  iris: [tr('Iris'), '#6a3de8', [[214, 252, 251, 255], [198, 240, 235, 254], [208, 222, 212, 252]], '#ae95ff', '#a084ff', ['#a326d1', '#e08bff']],
  coral: [tr('Coral'), '#e0402c', [[214, 255, 251, 250], [198, 254, 238, 234], [208, 251, 216, 210]], '#ff8f7d', '#ff7762', ['#c25a00', '#ffb84d']],
  sun: [tr('Sun'), '#a86200', [[214, 255, 253, 247], [198, 254, 245, 226], [208, 251, 230, 190]], '#f0b355', '#ffb83d', ['#8f7400', '#ffe066']],
  leaf: [tr('Leaf'), '#0b7f57', [[214, 250, 255, 252], [198, 230, 247, 239], [208, 200, 233, 219]], '#55d3a3', '#3fdca0', ['#3c7d0e', '#b4ec51']],
  mist: [tr('Mist'), '#3d4f6b', [[214, 252, 253, 254], [198, 240, 243, 247], [208, 222, 227, 235]], '#aebbd6', '#b9c6e2', ['#57749f', '#dfe8f7']],
};
/** What a workspace is for. It decides the home page, the sidebar and the light. */
export const MODES = { web: [tr('Browsing'), 'globe', tr('A tidy home page and the full sidebar')], lab: [tr('AI workshop'), 'lab', tr('The home page is an AI board you arrange')], study: [tr('Study#mode'), 'cap', tr('Focus timer, flashcards, exam dates')], cinema: [tr('Cinema#mode'), 'play', tr('Dark background, self-hiding sidebar')] };
/** Shifter's own features that can be added and removed. Nothing of one that is away shows or runs. */
export const PACKS = {
  lab: [tr('AI Lab'), 'lab', tr('Chat with AI, let it read and act on pages, run workflows by themselves, run models on this computer.')],
  youtube: [tr('Better YouTube'), 'play', tr("No ads in videos, Shifter's own subtitles, a listening mode with lyrics, ambient light, sound controls.")],
  cinema: [tr('Cinema#mode'), 'full', tr('A kind of space with a dark background, a self-hiding sidebar and a home page full of things to watch.')],
  study: [tr('Study#mode'), 'cap', tr('A focus timer, flashcards, exam dates and exam mode.')],
  dev: ['Dev Tools', 'pulse', tr('Network requests, console, runtime and processes beside the page you are viewing.')],
};
export const has = k => !PACKS[k] || !Array.isArray(set.packs) || set.packs.includes(k);
export const mode = () => { const m = space().mode; return has(m) ? m : 'web'; };
export const space = () => S.ws.find(w => w.id === S.cur) ?? S.ws[0];
export const oled = () => set.theme === 'oled';
/** Small machines get still pictures, plain panels and earlier sleep. The user can overrule it. */
export const lite = () => set.perf === 'lite' || set.perf !== 'full' && !!info.light;
const calmer = matchMedia('(prefers-reduced-motion: reduce)');
/** How long a movement takes: whole, short in Quick, none when motion is off. Page and frame use the same, so they never part. */
export const pace = ms => !ms || calmer.matches || set.motion === 'off' ? 0 : set.motion === 'calm' || lite() ? Math.min(ms, 190) : ms;
/** A test is being sat: nothing of Shifter may show, sound or run. `held` keeps messages for afterwards. */
export const exam = { on: false, held: [] };
/** The first run takes the whole window; the frame arrives when it is over. */
export const intro = () => { const t = cur(); return t?.panes.length === 1 && t.panes[0].url === 'ship:hello'; };
export const secret = () => S.cur === PRIV;
export const atHome = () => { const t = cur(); return t.panes.length === 1 && t.panes[0].url === 'ship:start' && mode() === 'web' && !secret(); };
export const dark = () => secret() || mode() === 'cinema' || oled() || set.theme === 'dark' || (set.theme === 'auto' && !!info.dark);
/** A colour of the list, or one the user mixed. */
const mixed = new Map();
export const tintOf = (k, frame = set.frame) => TINTS[k] ?? (isHex(k) ? mixed.get(k + frame) ?? (mixed.size > 60 && mixed.clear(), mixed.set(k + frame, tintFrom(k, frame || k)).get(k + frame)) : TINTS.sea);
export const accent = k => tintOf(k)[dark() ? oled() ? 4 : 3 : 1];

export const PAGES = { exts: [tr('Extensions'), 'puzzle'], start: [tr('Home#tab'), 'plus'], lab: ['Lab', 'lab'], history: [tr('History'), 'clock'], marks: [tr('Bookmarks'), 'book'], downloads: [tr('Downloads'), 'down'], dev: ['Dev Tools', 'pulse'], settings: [tr('Settings'), 'gear'], hello: [tr('Set up Shifter'), 'brush'] };
export const ENGINES = { google: ['Google', 'https://www.google.com/search?q='], duck: ['DuckDuckGo', 'https://duckduckgo.com/?q='], bing: ['Bing', 'https://www.bing.com/search?q='], brave: ['Brave Search', 'https://search.brave.com/search?q='] };

export const S = { ws: [{ id: 'main', mode: 'web', icon: 'home', tint: 'sea', name: tr('Main') }], cur: 'main', tabs: [], active: {}, rail: false, side: 236 };
export const set = { engine: 'google', sleep: 10, drop: 60, suggest: true, aiBase: '', welcomed: false, boot: 'last', glass: 'soft', motion: 'full', round: 18, oneTint: '', frame: '', hue: true, themes: [], home: {}, tiles: null, theme: 'light', hello: false, card: true, servers: [] };
export const store = { marks: [], notes: [], tasks: [], jobs: [], autos: [], flows: [], chats: [], cards: [], study: {} };
export const info = {};
export const live = new Map(); // pane id -> { load, audio, muted, back, fwd, blocked, asleep, seen }
export const closed = [];
export const dls = new Map();
/** The window: maximised, filling the screen, and in front of the user at all. */
export const win = { max: false, full: false, awake: true };

/** What may be written down: private tabs never are. */
export const saved = () => S.ws.some(w => w.id === PRIV) ? { ...S, ws: S.ws.filter(w => w.id !== PRIV), tabs: S.tabs.filter(t => t.ws !== PRIV), active: { ...S.active, [PRIV]: undefined }, cur: secret() ? S.ws[0].id : S.cur } : S;
export const timers = {};
export const save = (k = 'state') => { clearTimeout(timers[k]); timers[k] = setTimeout(() => { timers[k] = 0; post('save', { k, v: k === 'state' ? saved() : k === 'settings' ? set : store[k] }); }, 250); };
/** Things being worked on in this window, which another window's copy must not replace. */
export const held = new Set();

export const cur = () => S.tabs.find(t => t.id === S.active[S.cur]);
export const paneOf = t => t?.panes[t.focus] ?? t?.panes[0];
export const curPane = () => paneOf(cur());
export const findPane = id => { for (const t of [...S.tabs, peek, dock]) if (t) { const p = t.panes.find(p => p.id === id); if (p) return [t, p]; } return []; };
export const title = p => isWeb(p.url) ? (p.title || hostOf(p.url) || p.url) : PAGES[p.url.slice(5)]?.[0] ?? 'Shifter';
export const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
export const marked = p => isWeb(p.url) && allMarks().some(m => m.url === p.url);
export const allMarks = (n = store.marks, out = []) => { for (const m of n) m.kids ? allMarks(m.kids, out) : out.push(m); return out; };
