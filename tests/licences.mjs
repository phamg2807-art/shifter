// node tests/licences.mjs : writes THIRD-PARTY.md from Cargo.lock. With --check it only compares, for the checks.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const root = new URL('..', import.meta.url), file = new URL('THIRD-PARTY.md', root);
const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', 'x86_64-pc-windows-msvc'], { cwd: root, maxBuffer: 1 << 28, encoding: 'utf8' }));
const list = meta.packages.filter(p => p.source).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.version < b.version ? -1 : 1), odd = list.filter(p => !p.license && !p.license_file);
if (odd.length) { console.error('Không rõ giấy phép:', odd.map(p => p.name).join(', ')); process.exit(1); }
const text = `# Phần của người khác

File này do \`node tests/licences.mjs\` viết ra. Đừng sửa tay phần thư viện Rust.

## Đi kèm trong mã nguồn

- Phông chữ **Be Vietnam Pro**, giấy phép SIL Open Font License 1.1, xem [ui/font/LICENSE](ui/font/LICENSE).
- Phông chữ **Imbue**, chỉ dùng ở website, giấy phép SIL Open Font License 1.1, xem [site/font/IMBUE-OFL.txt](site/font/IMBUE-OFL.txt).

## Tải về khi chạy, không nằm trong mã nguồn hay file exe

- **EasyList** và **EasyPrivacy**: GPL-3.0 hoặc CC BY-SA 3.0. https://easylist.to
- **uBlock Origin filters**: GPL-3.0. https://github.com/uBlockOrigin/uAssets
- **ABPVN**: https://github.com/abpvn/abpvn
- **malware-filter** (Phishing, URLhaus): https://gitlab.com/malware-filter
- Dữ liệu **SponsorBlock**: CC BY-NC-SA 4.0. https://sponsor.ajay.app
- Lời bài hát từ **LRCLIB**. https://lrclib.net

## Của Microsoft

Shifter dùng WebView2 Runtime có trong Windows. Phần nối tới nó, WebView2 Loader, được đóng vào file exe theo giấy phép của Microsoft Edge WebView2 SDK.

## Thư viện Rust

\`adblock\` theo MPL-2.0: mã của nó giữ nguyên bản gốc, lấy ở https://github.com/brave/adblock-rust. Các thư viện còn lại cho dùng tự do kèm thông báo bản quyền. Danh sách gồm cả những thư viện chỉ dùng lúc build.

| Thư viện | Phiên bản | Giấy phép |
|---|---|---|
${list.map(p => `| ${p.repository ? `[${p.name}](${p.repository})` : p.name} | ${p.version} | ${p.license ?? 'xem trong gói'} |`).join('\n')}
`;
if (!process.argv.includes('--check')) { fs.writeFileSync(file, text); console.log('ok', list.length, 'thư viện'); }
else if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === text) console.log('ok');
else { console.error('THIRD-PARTY.md đã cũ. Chạy: node tests/licences.mjs'); process.exit(1); }
