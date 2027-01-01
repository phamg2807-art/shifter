// Force a frame between a layout change and ResizeObserver delivery.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve(specifier, context, next) {
  if (specifier === './app.js') return { shortCircuit: true, url: 'data:text/javascript,export const info={},lite=()=>false,set={}' };
  return next(specifier, context);
} });
const { sky } = await import('../ui/sky.js');
let frame, clipped = false;
const draws = [], noop = () => {};
Object.assign(globalThis, {
  devicePixelRatio: 1, document: new EventTarget(), addEventListener: noop, removeEventListener: noop,
  matchMedia: () => ({ matches: false }), requestAnimationFrame: f => { frame = f; return 1; },
  cancelAnimationFrame: noop, ResizeObserver: class { observe() {} disconnect() {} },
  Image: class { width = 640; height = 1080; async decode() {} }
});
const gl = new Proxy({
  getShaderParameter: () => true, enable: () => { clipped = true; }, disable: () => { clipped = false; },
  drawArrays: () => draws.push(clipped)
}, { get: (obj, k) => obj[k] ?? noop });
const canvas = { getContext: () => gl, clientWidth: 900, clientHeight: 600, classList: { add: noop } };
const stop = sky(canvas);
await new Promise(resolve => setImmediate(resolve));
frame(100); frame(120);
assert.equal(draws.at(-1), true);
canvas.clientWidth = 1920; canvas.clientHeight = 1080;
frame(140);
assert.equal(draws.at(-1), false);
frame(160);
assert.equal(draws.at(-1), true);
document.dispatchEvent(new Event('visibilitychange'));
frame(180);
assert.equal(draws.at(-1), false);
stop();
