// node tests/tree.test.mjs
import assert from 'node:assert/strict';
import { spot, move, folders, sift, gather, groupAt, meld } from '../ui/tree.js';
const a = { title: 'A', url: 'https://a.vn/?x=1&y="2"' }, b = { title: 'B<b>', url: 'https://b.vn/' }, c = { title: 'C', url: 'https://c.vn/' }, in2 = { title: 'Trong', kids: [c] }, f = { title: 'Mục', kids: [b, in2] }, l = [a, f];
assert.deepEqual(spot(l, c), [in2.kids, 0]); assert.equal(spot(l, {}), null);
assert.ok(move(l, a, c, 'after')); assert.deepEqual([l, in2.kids], [[f], [c, a]]);
assert.ok(move(l, a, f, 'before')); assert.deepEqual(l, [a, f]);
assert.ok(move(l, a, f, 'in')); assert.equal(f.kids.at(-1), a);
assert.ok(!move(l, f, in2, 'in') && !move(l, f, f, 'in') && !move(l, f, c, 'before'), 'a folder never goes inside itself');
assert.ok(move(l, a, b, 'before')); assert.deepEqual(f.kids, [a, b, in2]);
assert.deepEqual(folders(l).map(x => x[1]), ['Mục', 'Mục / Trong']);
const s = sift(l, m => m.title === 'C'); assert.equal(s[0].kids[0].kids[0], c); assert.equal(s[0].from, f); assert.equal(f.kids.length, 3);
const t2 = (n, g, o) => ({ n, g, ws: 1, ...o }), names = l => l.map(x => x.n).join('');
assert.equal(names(gather([t2('a'), t2('b', 1), t2('c'), t2('d', 1), t2('e', 2), t2('f', 1, { ws: 2 }), t2('p', 1, { pin: true })])), 'abdcefp');
assert.equal(groupAt({}, { g: 1 }, { g: 1 }), 1); assert.equal(groupAt({}, { g: 1 }, {}), undefined);
assert.equal(groupAt({ g: 1 }, { g: 1 }, {}), 1); assert.equal(groupAt({ g: 1 }, {}, { g: 2 }), undefined); assert.equal(groupAt({ g: 1 }, {}, {}, true), 1);
{ const x = { id: 1, t: 'cũ', bỏ: 1 }, y = { id: 2, t: 'đang chạy' }, l = [x, y, { id: 3 }];
  meld(l, [{ id: 4 }, { id: 1, t: 'mới' }], { hold: id => id === 2 });
  assert.deepEqual(l, [{ id: 2, t: 'đang chạy' }, { id: 4 }, { id: 1, t: 'mới' }]); assert.ok(l[2] === x && l[0] === y);
  meld(l, [{ id: 1, t: 'của họ' }, { id: 5 }], { late: true }); assert.deepEqual(l.map(o => o.t ?? o.id), ['đang chạy', 4, 'mới', 5]);
  const m = [{ url: 'a' }]; meld(m, [{ url: 'b' }], { late: true }); assert.equal(m[0].url, 'a'); meld(m, [{ url: 'b' }]); assert.deepEqual(m, [{ url: 'b' }]); }
console.log('ok');
