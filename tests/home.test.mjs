// node tests/home.test.mjs : the colours a theme is made of, and what the home page shows for old or broken choices.
import assert from 'node:assert/strict';
import { isHex, rgbOf, hexOf, lchOf, tintFrom, skyFrom, pale } from '../ui/hue.js';
assert(isHex('#1b4dff') && !isHex('red') && !isHex('#12') && !isHex(undefined));
for (const c of ['#1b4dff', '#f5a98f', '#000000', '#ffffff', '#5fbf8f']) {
  const back = hexOf(lchOf(c)), a = rgbOf(c), b = rgbOf(back);
  assert(a.every((v, i) => Math.abs(v - b[i]) < (a[0] <= 1 ? .02 : 4)), `${c} came back as ${back}`);
}
assert(pale('#ffe9d6') && !pale('#1b1035'));
const s = skyFrom(['#1b1035', '#8d4a86']);
assert.equal(s.length, 6); assert(s.slice(0, 5).every(c => c.length === 3 && c.every(v => v >= 0 && v <= 1)));
assert(tintFrom('#7a55c7', '', 'x').flat(3).every(v => v !== undefined && !Number.isNaN(v)));
console.log('ok home');
