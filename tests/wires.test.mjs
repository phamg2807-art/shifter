// node tests/wires.test.mjs : everything the interface sends has a receiver in Rust, everything Rust sends has one in the interface,
// and every file and import of the interface exists.
import fs from 'node:fs'; import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
const at = p => new URL(`../${p}`, import.meta.url), read = p => fs.readFileSync(at(p), 'utf8');
const rust = fs.readdirSync(at('src')).map(f => read(`src/${f}`)).join('\n'), names = fs.readdirSync(at('ui')).filter(f => f.endsWith('.js')), js = names.map(f => read(`ui/${f}`));
const all = (t, r) => new Set([...t.matchAll(r)].map(m => m[1])), lack = (a, b) => [...a].filter(x => !b.has(x));

// Commands: arms of the groups in command.rs, all at one depth, and `ready`.
const body = read('src/command.rs'), arms = new Set(['ready', ...body.matchAll(/^ {8}((?:"\w+"(?: \| )?)+) =>/gm)].flatMap(m => m === 'ready' ? m : m[1].match(/\w+/g)));
const page = new Set(['page.js', 'youtube.js', 'class.js', 'smooth.js', 'error.js', 'vi-page.js']), ui = js.filter((_, i) => !page.has(names[i])).join('\n'), sent = all(ui, /\b(?:post|ask)\('(\w+)'/g);
assert(arms.size > 60 && sent.size > 60, 'the way commands are written changed: adjust this test');
assert.deepEqual(lack(sent, arms), [], 'sent by the interface, unknown to Rust');
assert.deepEqual(lack(arms, new Set([...sent, ...all(ui, /'(\w+)'/g)])), [], 'known to Rust, never sent');

// Events: `EV` for an open page, `HOST` for the rest.
const app = read('ui/events.js'), part = n => app.split(`const ${n} = {`)[1].split('\n};')[0], heard = new Set([...all(part('EV'), /^ {2}(\w+)\(m/gm), ...all(part('HOST'), /(?:^|[ ,])(\w+): m =>/gm)]);
const told = all(rust, /"t": "(\w+)"/g);
assert.deepEqual(lack(told, heard), [], 'sent by Rust, unheard');
assert.deepEqual(lack(heard, told), [], 'heard, never sent by Rust');

// Files: each is built in, and each import names something that is exported.
for (const f of [...names, 'app.css', 'motion.css', 'library.css', 'index.html']) assert(rust.includes(`"../ui/${f}"`) || read('src/shell.rs').split('ui!(').at(-1).includes(`"${f}"`), `${f} is not built in`);
const out = Object.fromEntries(names.map((f, i) => [f, new Set([...all(js[i], /export (?:async )?(?:const|let|function\*?|class) ([\w$]+)/g), ...[...js[i].matchAll(/^export const (\w+ = \d+(?:, \w+ = \d+)+);/gm)].flatMap(m => m[1].match(/[A-Z]\w*/g)), ...[...js[i].matchAll(/export \{([^}]*)\}/g)].flatMap(m => m[1].split(',').map(x => x.trim().split(' as ').at(-1)))])]));
// app.js hands on all its parts.
for (const f of all(js[names.indexOf('app.js')], /export \* from '\.\/([\w.]+)'/g)) out[f].forEach(x => out['app.js'].add(x));
names.forEach((f, i) => { for (const [, l, from] of js[i].matchAll(/import \{([^}]*)\} from '\.\/([\w.]+)'/g)) for (const x of l.split(',').map(x => x.trim().split(' as ')[0]).filter(Boolean)) assert(out[from]?.has(x), `${f} imports ${x}, which ${from} does not export`); });
// And each function of another file that is called here is imported, or it only fails once the user gets there.
const shared = new Set(names.filter(f => !page.has(f)).flatMap(f => [...out[f]]).filter(x => x.length > 2));
names.forEach((f, i) => {
  if (page.has(f) || /^vi|^sky/.test(f)) return; // sky.js holds shaders, which have functions of their own
  const bare = js[i].replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''), has = x => new RegExp(`import[^;]*\\b${x}\\b[^;]*from|(?:const|let|var|function\\*?|class|async)\\s+(?:[^;=]*,\\s*)?${x}\\b|[,{(\\[]\\s*(?:\\w+: )?${x}\\s*(?:[,})\\]]|=[^=])|\\b${x}\\s*=>|[,;]\\s*${x}\\s*=[^=]`).test(bare);
  assert.deepEqual([...new Set([...bare.matchAll(/(?<![\w$.'"`])([A-Za-z_$][\w$]*)\((?![^()\n]*\) \{)/g)].map(m => m[1]))].filter(x => shared.has(x) && !has(x)), [], `${f} calls what it does not import`);
});
// Languages: every text has its Vietnamese, no Vietnamese is left without a text, and both ask for the same values.
const { default: VI } = await import('../ui/vi.js'), { speak } = await import('../ui/words.js'), PAGE = eval(read('ui/vi-page.js')), slots = t => [...new Set(t.match(/\{\d/g))].sort().join();
const text = eval, used = [new Set([...read('ui/omni.js').split('COMMANDS = ')[1].split('\n')[0].matchAll(/\[('(?:[^'\\]|\\.)*'|"[^"]*"), '/g)].map(m => text(m[1]))), new Set()];
names.forEach((f, i) => { for (const m of js[i].matchAll(/\btr\(('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g)) used[+page.has(f)].add(text(m[1])); });
['Main', 'AI Lab', 'Study', 'Cinema'].forEach(n => used[0].add(n)); used[0].delete('Lab');
[VI, PAGE].forEach((d, i) => { assert(used[i].size > 100); assert.deepEqual(lack(used[i], new Set(Object.keys(d))), [], 'has no Vietnamese'); assert.deepEqual(lack(Object.keys(d), used[i]), [], 'Vietnamese nobody uses'); assert.deepEqual(Object.entries(d).filter(([a, b]) => slots(a) !== slots(b)).map(x => x[0]), [], 'other values in Vietnamese'); });
assert.deepEqual(names.filter((f, i) => !/^vi/.test(f) && f !== 'youtube.js' && /[àảãáạăằẳẵắặầẩẫấậèẻẽẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/i.test(js[i].replace(/^.*(const FIRST|const NAMED|const dates|'vào'|'Tiếng Việt').*$/gm, '').replace(/\/\[ăđ[^/]*\//, ''))), [], 'Vietnamese in the code');
assert(read('src/words.rs').includes(speak.toString()), 'src/words.rs has another `speak` than ui/words.js');
assert.equal(speak(null)('{0} {0|tab|tabs}#x', 1) + speak(null)('{0} {0|tab|tabs}', 2) + speak({ a: 'b {0}' })('a', 3), '1 tab2 tabsb 3');
// Looks: a class with a rule of its own must not double as a state of something else, or that rule lands where nobody meant it.
const css = ['app.css', 'library.css', 'motion.css'].map(f => read(`ui/${f}`)).join('\n').replace(/\/\*[\s\S]*?\*\//g, ''), picks = [...css.matchAll(/(?:^|[{}])\s*([^{}@]+)(?=\{)/g)].flatMap(m => m[1].split(',').map(x => x.trim()));
const own = all(picks.join('\n'), /^\.([\w-]+)$/gm), looks = [...css.matchAll(/(?:^|[{}])\s*\.([\w-]+)\{([^}]*)\}/g)];
assert.deepEqual(picks.flatMap(p => [...p.matchAll(/\.([\w-]+)\.([\w-]+)/g)].filter(m => own.has(m[1]) && own.has(m[2])).map(m => m[0])), [], 'a state that is also a look of its own');
const states = all(ui, /classList\.toggle\('(\w+)'/g);
assert.deepEqual(looks.filter(([, c, r]) => states.has(c) && r.split(';').some(x => x && !x.startsWith('--'))).map(m => m[1]), [], 'a state that is also a look of its own');
// Each file can be read at all: a name declared twice stops the whole interface.
await Promise.all(names.map((f, i) => new Promise((ok, no) => { const p = execFile(process.execPath, page.has(f) ? ['--check', '-'] : ['--input-type=module', '--check'], (e, _, err) => e ? no(Error(`${f}: ${err.slice(0, 400)}`)) : ok()); p.stdin.end(js[i]); })));
console.log('ok', arms.size, 'commands,', told.size, 'events,', names.length, 'files');
