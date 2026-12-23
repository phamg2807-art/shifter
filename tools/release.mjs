// node tools/release.mjs <shifter.exe> <key.pem> [out] : signs a build. Gives Shifter-Setup.exe and ban-moi.json, the two files of a release.
// The version and the notes come from the newest section of CHANGELOG.md; the key stays outside the source.
import fs from 'node:fs'; import path from 'node:path'; import { createHash, createPublicKey, sign } from 'node:crypto';
const [exe, pem, out = 'target/phat-hanh'] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '..');
if (!pem) { console.error('Cần: node tools/release.mjs <shifter.exe> <khoá.pem> [thư mục ra]'); process.exit(1); }
const key = fs.readFileSync(pem), [, version, body] = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').match(/^## ([\d.]+)[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
const cargo = fs.readFileSync(path.join(root, 'Cargo.toml'), 'utf8').match(/^version = "(.+)"/m)[1], bytes = fs.readFileSync(exe);
if (cargo !== version) throw Error(`Cargo.toml ghi ${cargo}, CHANGELOG.md ghi ${version}`);
if (!bytes.includes(Buffer.from(version, 'utf16le'))) throw Error(`${exe} không phải bản ${version}`);
if (!createPublicKey(key).export({ type: 'spki', format: 'der' }).equals(fs.readFileSync(path.join(root, 'src/renew.der')))) throw Error('Khoá này không khớp với src/renew.der');
const notes = [...body.matchAll(/^- (.+)$/gm)].slice(0, 4).map(m => m[1].match(/^.*?[.!?](?= |$)|^.+$/)[0]);
const n = { version, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), notes };
n.sig = sign('sha256', Buffer.from(['Shifter', version, n.size, n.sha256, notes.join('\n')].join('\n')), key).toString('base64');
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(exe, path.join(out, 'Shifter-Setup.exe'));
fs.writeFileSync(path.join(out, 'ban-moi.json'), JSON.stringify(n, null, 1));
fs.writeFileSync(path.join(out, 'ghi-chu.md'), body.trim() + '\n');
// The website names the version it hands out.
const MB = Math.round(bytes.length / 1048576);
for (const f of ['site/index.html', 'site/vi/index.html']) {
  const file = path.join(root, f), lang = f.includes('vi/') ? 'vi-VN' : 'en-GB', day = new Date();
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/(<b class="ver">)[^<]*/g, `$1${version}`).replace(/(<time datetime=")[^"]*(">)[^<]*/g, `$1${day.toISOString().slice(0, 10)}$2${day.toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' })}`).replace(/\b\d+ MB/g, `${MB} MB`));
}
console.log('ok', version, (n.size / 1048576).toFixed(1), 'MB', n.sha256);
