// node tools/clouds.mjs <folder out> [scale] : paints the cloud plates with tools/clouds.html in a hidden Edge, then packs them with ffmpeg.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawn, execFileSync } from 'node:child_process'; import { pathToFileURL } from 'node:url';
const [out = 'ui/sky', k = '1', passes = '10'] = process.argv.slice(2), rest = ms => new Promise(r => setTimeout(r, ms));
// name: width, height, [lowest y, highest y, how much tops vary, how full], [seed, lumps, tilt, detail]
const PLATES = {
  far: [2560, 448, [-.35, 1.05, .55, .12], [3.3, .62, .10, 1.1]],
  mid: [2560, 832, [-.75, 1.85, 1.05, .10], [11.7, .95, .16, 1]],
  near: [2560, 832, [-.95, 1.65, .95, .02], [27.2, 1.1, .24, 1]],
};
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync), home = fs.mkdtempSync(path.join(os.tmpdir(), 'clouds-')), port = 9371;
const p = spawn(edge, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${home}`, '--no-first-run', '--use-angle=d3d11', pathToFileURL(path.resolve(import.meta.dirname, 'clouds.html')).href], { stdio: 'ignore' });
try {
  let t; for (let i = 0; i < 100 && !t; i++) { await rest(150); t = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(x => x.url.includes('clouds.html'))).catch(() => null); }
  const ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(); let id = 0;
  ws.onmessage = e => { const m = JSON.parse(e.data); wait.get(m.id)?.(m.result ?? m); };
  await new Promise(r => ws.onopen = r);
  const js = async x => { const r = await new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: x, awaitPromise: true, returnByValue: true } })); }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description); return r.result.value; };
  for (let i = 0; i < 100 && await js('document.title') !== 'ready'; i++) await rest(200);
  fs.mkdirSync(out, { recursive: true });
  for (const [n, [w, h, a, b]] of Object.entries(PLATES)) {
    const t0 = Date.now(), png = path.join(home, `${n}.png`);
    fs.writeFileSync(png, Buffer.from(await js(`plate(${Math.round(w * k / 16) * 16},${Math.round(h * k / 16) * 16},${JSON.stringify(a)},${JSON.stringify(b)},${passes})`), 'base64'));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', path.join(out, `${n}.webp`)]);
    console.log(n, ((Date.now() - t0) / 1000).toFixed(1), 's', (fs.statSync(path.join(out, `${n}.webp`)).size / 1024).toFixed(0), 'KB');
  }
  ws.close();
} finally { p.kill(); await rest(600); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }); }
