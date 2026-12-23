// node tests/youtube.test.mjs : lyrics must take their word times from what YouTube heard.
import fs from 'node:fs'; import assert from 'node:assert';
const src = fs.readFileSync(new URL('../ui/youtube.js', import.meta.url), 'utf8').split('// <align>')[1].split('// </align>')[0];
const align = new Function(`${src};return align`)();
const line = (a, b, text) => { const l = text.match(/\S+\s*/g); return { a, b, text, words: l.map((t, i) => ({ t, at: a + (b - a) * i / l.length })), guess: true }; };
const heardOf = (t0, step, text) => text.split(' ').map((t, i) => ({ t, at: t0 + step * i }));
// The written lines start 1.2 s early; the singer is slow in the first and fast in the second. One word was misheard, one missed.
const cues = [line(10, 14, 'Never gonna give you up'), line(14, 18, 'Never gonna let you down'), line(18, 22, 'Oh la la hey')];
const heard = [...heardOf(11.2, .7, 'never gona give you up'), ...heardOf(15.3, .2, 'never gonna let down')];
const r = align(cues, heard);
assert.ok(r.hit > .5);
assert.ok(Math.abs(r.cues[0].words[2].at - 12.6) < .01, 'give');
assert.ok(Math.abs(r.cues[0].words[1].at - 11.9) < .01, 'misheard gonna');
assert.ok(Math.abs(r.cues[1].a - 15.3) < .01, 'line start');
const you = r.cues[1].words[3].at; assert.ok(you > 15.7 && you < 15.9, 'word nobody heard lies between its neighbours');
assert.equal(r.cues[2].guess, true, 'an unheard line gets no invented word times');
assert.equal(align(cues, heardOf(10, .5, 'mot hai ba bon nam sau bay tam chin')).hit, 0, 'other language');
const jp = align([{ a: 5, b: 9, text: '夜に駆ける今日も明日', words: [...'夜に駆ける今日も明日'].map((t, i) => ({ t, at: 5 + i * .3 })) }], [{ t: '夜に', at: 6 }, { t: '駆ける', at: 7 }, { t: '今日も', at: 8 }, { t: '明日', at: 9 }]);
assert.ok(Math.abs(jp.cues[0].words[2].at - 7) < .01, 'signs');
// Lyrics from automatic captions: no "[âm nhạc]" or ">>", and lines end where the singer stops.
const text = fs.readFileSync(new URL('../ui/youtube.js', import.meta.url), 'utf8').split('// <verses>')[1].split('// </verses>')[0], verses = new Function(`${text};return verses`)();
const seg = (a, step, s) => s.split(' ').map((t, i) => ({ t: ` ${t}`, at: a + i * step }));
const v = verses([
  { a: 10, b: 13, words: seg(10, .3, '>> Sao ai kia không quan tâm. Thằng kia có') }, { a: 13, b: 16, words: seg(13, .3, 'hứa sẽ chăm lo đưa đón [âm nhạc] em mỗi') },
  { a: 16, b: 19, words: seg(16, .3, 'chiều. [âm nhạc] Rất nhiều [ca hát] ngày') }, { a: 30, b: 33, words: seg(30, .3, '[âm nhạc]') }], true);
assert.deepEqual(v.map(c => c.text), ['Sao ai kia không quan tâm', 'Thằng kia có hứa sẽ chăm', 'Lo đưa đón em mỗi chiều', 'Rất nhiều ngày']);
assert.ok(v.every((c, i) => c.words[0].at === c.a && c.b > c.a && (!v[i + 1] || c.b <= v[i + 1].a)), 'times in order');
assert.deepEqual(verses([{ a: 1, b: 3, words: seg(1, .2, '♪ (Yeah) come on ♪') }, { a: 4, b: 6, words: seg(4, .2, '[Music]') }]).map(c => c.text), ['(Yeah) come on']);
const t0 = performance.now(); align(Array.from({ length: 90 }, (_, i) => line(i * 3, i * 3 + 3, 'we are going to sing it again')), Array.from({ length: 90 }, (_, i) => heardOf(i * 3 + .5, .3, 'we are going to sing it again')).flat());
console.log('ok', Math.round(performance.now() - t0), 'ms for 630 words');
