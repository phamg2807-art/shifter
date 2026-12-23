// node tests/math.test.mjs
import assert from 'node:assert/strict';
import { tree, lift } from '../ui/math.js';
const s = t => typeof t === 'string' ? t : `${t[0]}(${t.slice(2).map(s).join(' ')})`, m = x => s(tree(x));

assert.equal(m('C_n^k'), 'msubsup(mi(C) mi(n) mi(k))');
assert.equal(m('2^{n+1}'), 'msup(mn(2) mrow(mi(n) mo(+) mn(1)))');
assert.equal(m('2^10'), 'msup(mn(2) mn(10))');
assert.equal(m('\\frac12'), 'mfrac(mn(1) mn(2))');
assert.equal(m('0{,}301'), 'mn(0,301)');
assert.equal(m('\\sum_{i=1}^n i'), 'mrow(munderover(mo(∑) mrow(mi(i) mo(=) mn(1)) mi(n)) mi(i))');
assert.equal(m('\\sqrt[3]{x}'), 'mroot(mi(x) mn(3))');
assert.equal(m("f'(x)"), 'mrow(msup(mi(f) mo(′)) mo(() mi(x) mo()))');
assert.equal(m('\\{3319,\\ 3320\\}'), 'mrow(mo({) mn(3319) mo(,) mspace() mn(3320) mo(}))');
assert.equal(m('\\mathbb{R}'), 'mi(ℝ)');
assert.equal(m('\\text{ nếu } x'), 'mrow(mtext(\u00a0nếu\u00a0) mi(x))');
assert.match(m('\\begin{cases} 1 & x>0 \\\\ 0 & x\\le 0 \\end{cases}'), /^mrow\(mo\({\) mtable\(mtr\(mtd\(mn\(1\)\) mtd\(.*\)\) mtr\(.*\)\)\)$/);
assert.match(m('\\boxed{2^{n+1}}'), /^mrow\(msup/);
assert.equal(m('\\left(\\frac{a}{b}\\right)^2'), 'msup(mrow(mo(() mfrac(mi(a) mi(b)) mo())) mn(2))');
assert.equal(m('\\unknown x'), 'mrow(mtext(\\unknown) mi(x))');
// Anything half written or broken ends, and does not throw.
const whole = '\\frac{999}{0{,}301} \\le \\left[ \\sqrt[3]{x_{1}} \\begin{pmatrix} a & b \\\\ c \\end{pmatrix} \\right] \\text{ab} \\not= \\vec{u}^{2}_1';
for (let i = 0; i <= whole.length; i++) tree(whole.slice(0, i));
for (const x of ['}', '^', '_', '{', '\\', '\\left', '\\right', '\\begin', '&', "'", '\\not', '\\sqrt[', '^^', '\\\\']) tree(x);
assert.throws(() => tree('{'.repeat(500)));

const of = t => { const [o, l] = lift(t); return [o.replace(/[\uE000\uE001]/g, '#'), ...l.map(f => f[0] + (f[1] ? '!' : ''))]; };
assert.deepEqual(of('a $x^2$ b $$y$$ c'), ['a #0# b #1# c', 'x^2', 'y!']);
assert.deepEqual(of('It costs $5 and $10.'), ['It costs $5 and $10.']);
assert.deepEqual(of('giá 5$ và 10$ nhé'), ['giá 5$ và 10$ nhé']);
assert.deepEqual(of('`$x$` \\(a\\) \\[\nb\n\\]'), ['`$x$` #0# #1#', 'a', '\nb\n!']);
assert.deepEqual(of('đang $$\\frac{1}'), ['đang #0#', '\\frac{1}!']);
