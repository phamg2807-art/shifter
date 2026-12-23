// node tests/talk.test.mjs
import assert from 'node:assert/strict';
import { toApi, fork, flip, needs, urlsIn, byDay, paint, stuck, planOf, json } from '../ui/talk.js';


// Only the newest page travels whole, and every call is followed by its result.
const big = 'x'.repeat(9000), u = (content, more) => ({ role: 'user', content, ...more });
const api = toApi([u('một', { pages: [{ title: 'A', url: 'https://a/', text: big }] }), { role: 'assistant', content: 'r', rounds: [{ say: '', calls: [{ id: '1', name: 't', args: '', out: big }] }] }, u('hai', { pages: [{ title: 'B', url: 'https://b/', text: big }], pics: ['data:x'] }), { role: 'assistant', content: 'lỗi', bad: true }], 'S', true);
assert.deepEqual(api.map(m => m.role), ['system', 'user', 'assistant', 'tool', 'assistant', 'user']);
assert.ok(api[1].content.length < 2000 && api[3].content.length < 2000 && api[5].content[0].text.length > 9000);
assert.equal(api[2].tool_calls[0].function.arguments, '{}');
assert.ok(!toApi([u('a'), { role: 'assistant', content: 'b', rounds: [{ calls: [] }] }], '', false).some(m => m.tool_calls));
assert.equal(toApi(Array.from({ length: 200 }, (_, i) => i % 2 ? { role: 'assistant', content: 'b' } : u('a')), '')[0].role, 'user');

// Versions of a message survive going back and forth, and saving.
const l = [u('1'), { role: 'assistant', content: 'a' }, u('2')];
Object.assign(l[l.push(u('1b')) - 1], {}); l.pop();
const v = fork(l, 0); l.push({ ...u('1b'), ...v });
assert.equal(l.length, 1);
flip(l, 0, 0); assert.deepEqual(l.map(m => m.content), ['1', 'a', '2']);
JSON.stringify(l);
flip(l, 0, 1); assert.deepEqual(l.map(m => m.content), ['1b']); assert.equal(l[0].at, 1);
flip(l, 0, 1); assert.equal(l.length, 1);

// An address the user never gave is asked about, even after reading was allowed.
const known = ['https://shop.vn/a'];
assert.equal(needs('read', undefined, false, known), 'read');
assert.equal(needs('read', 'https://shop.vn/a', true, known), '');
assert.equal(needs('read', 'https://shop.vn/a?q=bi-mat', true, known), 'url');
assert.equal(needs('make', 'https://xau.example/?d=1', true, known), 'url');
assert.equal(needs('make', 'không phải địa chỉ', true, known), 'url');
assert.equal(needs('make', undefined, false, known), '');
assert.deepEqual(urlsIn('xem https://a.vn/b, và (https://c.vn/d).'), ['https://a.vn/b', 'https://c.vn/d']);

const now = new Date(2026, 11, 23, 12).getTime();
assert.deepEqual(byDay([{ at: now - 9 * 864e5 }, { at: now }, { at: now - 864e5 }], now).map(g => g[0]), ['Hôm nay', 'Hôm qua', 'Cũ hơn']);

const src = 'let a = "x // y"; // z\nif (1) {}';
assert.equal(paint(src).map(p => p[1]).join(''), src);
assert.deepEqual(paint(src).filter(p => p[0]).map(p => p.join(':')), ['k:let', 's:"x // y"', 'c:// z', 'k:if', 'n:1']);
const same3 = Array.from({ length: 3 }, () => ({ calls: [{ name: 'click', args: '1', out: 'x' }] }));
assert.ok(stuck(same3) && !stuck(same3.slice(1)) && !stuck([...same3.slice(1), { calls: [{ name: 'click', args: '1', out: 'y' }] }]));
assert.deepEqual(planOf('[x] Mở trang\n- [>] Điền\nGửi'), [['x', 'Mở trang'], ['>', 'Điền'], ['', 'Gửi']]);
// Only the newest picture is sent, and a word from the user in the middle keeps its place.
const work = toApi([u('làm'), { role: 'assistant', content: '', rounds: [{ calls: [{ id: '1', name: 'look', out: 'a', shot: 'data:1' }], note: 'nhanh lên' }, { calls: [{ id: '2', name: 'look', out: 'b', shot: 'data:2' }] }] }], '', true, true);
assert.deepEqual(work.map(m => m.role), ['user', 'assistant', 'tool', 'user', 'assistant', 'tool', 'user']);
assert.equal(work[3].content, 'nhanh lên'); assert.equal(work[6].content[1].image_url.url, 'data:2');
console.log('ok');

assert.deepEqual(json('Đây:\n```json\n[{"q":"1","a":"2"},{"q":"3","a":"4"}]\n```'), [{ q: '1', a: '2' }, { q: '3', a: '4' }]);
assert.deepEqual(json('{"nodes":[{"id":"1"}],"links":[]} xong'), { nodes: [{ id: '1' }], links: [] });
assert.throws(() => json('không có gì'));
