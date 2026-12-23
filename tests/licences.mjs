// node tests/licences.mjs : writes THIRD-PARTY.md from Cargo.lock. With --check it only compares, for the checks.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const root = new URL('..', import.meta.url), file = new URL('THIRD-PARTY.md', root);
const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', 'x86_64-pc-windows-msvc'], { cwd: root, maxBuffer: 1 << 28, encoding: 'utf8' }));
const list = meta.packages.filter(p => p.source).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.version < b.version ? -1 : 1), odd = list.filter(p => !p.license && !p.license_file);
if (odd.length) { console.error('Không rõ giấy phép:', odd.map(p => p.name).join(', ')); process.exit(1); }
const text = `# Third-party work

\`node tests/licences.mjs\` writes this file. Do not edit it by hand.

## Included in the source

- The **Google Sans Flex** font, SIL Open Font License 1.1, see [ui/font/LICENSE](ui/font/LICENSE). The website uses it too.

## Downloaded while running, not part of the source or the exe

- **EasyList** và **EasyPrivacy**: GPL-3.0 or CC BY-SA 3.0. https://easylist.to
- **uBlock Origin filters**: GPL-3.0. https://github.com/uBlockOrigin/uAssets
- **ABPVN**: https://github.com/abpvn/abpvn
- **malware-filter** (Phishing, URLhaus): https://gitlab.com/malware-filter
- **SponsorBlock** data: CC BY-NC-SA 4.0. https://sponsor.ajay.app
- Weather from **Open-Meteo**, CC BY 4.0. https://open-meteo.com
- Lyrics from **LRCLIB**. https://lrclib.net
- Towns and districts from **BigDataCloud**, only when you let the weather follow you. https://www.bigdatacloud.com
- To save YouTube videos, once you agree: **yt-dlp** (Unlicense, its Windows file GPL-3.0-or-later, https://github.com/yt-dlp/yt-dlp), **FFmpeg** (GPL-3.0, https://github.com/yt-dlp/FFmpeg-Builds) and **Deno** (MIT, https://github.com/denoland/deno). They run as programs of their own.

## From Microsoft

Shifter uses the WebView2 Runtime found in Windows. The part that connects to it, WebView2 Loader, is built into the exe under the licence of the Microsoft Edge WebView2 SDK.

## Rust libraries

\`adblock\` is under MPL-2.0. Its code is unchanged and available at https://github.com/brave/adblock-rust. The other libraries are free to use with their copyright notices. The list includes libraries used only for building.

| Library | Version | Licence |
|---|---|---|
${list.map(p => `| ${p.repository ? `[${p.name}](${p.repository})` : p.name} | ${p.version} | ${p.license ?? 'see the package'} |`).join('\n')}
`;
if (!process.argv.includes('--check')) { fs.writeFileSync(file, text); console.log('ok', list.length, 'thư viện'); }
else if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === text) console.log('ok');
else { console.error('THIRD-PARTY.md đã cũ. Chạy: node tests/licences.mjs'); process.exit(1); }
