# Shifter

A Windows browser written in Rust on top of the Chromium engine that ships with the system (WebView2). A clear glass frame, a real sky on the home page, and separate spaces for browsing, AI, study and films. The interface is in English, with Vietnamese in Settings.

[Tiếng Việt](README.vi.md)

![The home page by day](docs/anh/trang-chu.webp)

| Night | Library | Settings |
|---|---|---|
| ![Dark look](docs/anh/toi.webp) | ![Bookmarks](docs/anh/thu-vien.webp) | ![Choosing a look](docs/anh/cai-dat.webp) |

## Status

**[Download Shifter](https://sipium-shifter.vercel.app)** or take the installer from [Releases](https://github.com/phamg2807-art/shifter/releases/latest). This is an early version. Read this before making it your daily browser:

- The security review is not finished. [SECURITY.md](SECURITY.md) says what is missing.
- The program has no Windows code signature yet, so Windows may warn when you open the installer. Choose **More info**, then **Run anyway**.
- Windows 10 and 11, 64-bit only.

What has changed is in [CHANGELOG.md](CHANGELOG.md). The road ahead is in [GOALS.md](GOALS.md) (in Vietnamese).

## What it does

- Workspaces with their own colour, home page and tabs, and up to four pages side by side in one tab.
- Ad, tracker and phishing blocking from lists kept on your computer.
- An AI Lab for local models (LM Studio, Ollama) and OpenAI-style servers. With your permission the AI can read and operate a page, and workflows run on a schedule.
- YouTube tools, study tools and developer tools, each a pack you can switch off.
- Reader mode, link peeking, tab groups, private tabs, profiles, and extensions from the Chrome Web Store.
- Import from Vivaldi, Chrome, Edge, Brave, Firefox and their relatives.
- Light, dark and OLED looks, plus a light mode for weak computers and a setting that turns motion off.

## Build

You need Rust (MSVC, built with 1.100.1), the C++ part of Visual Studio Build Tools, and the WebView2 Runtime.

```powershell
cargo build --release --locked
.\target\release\shifter.exe
```

Your data lives in a `data` folder beside the program, or in `%LOCALAPPDATA%\Shifter` when that folder cannot be written.

The Rust host is in `src/`, the interface in `ui/` (plain HTML, CSS and JavaScript, no framework, no build step), the website in `site/`, the tests in `tests/`. An exe whose name contains `Setup` becomes the installer. Some internal names still say `ship`, the project's first name, so that older data keeps working.

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Privacy and licence

Shifter collects nothing and has no server of its own. [PRIVACY.md](PRIVACY.md) lists every connection it opens by itself.

[MIT](LICENSE). Libraries, the font and the filter lists have their own licences: [THIRD-PARTY.md](THIRD-PARTY.md). Shifter is not affiliated with Microsoft, Google, YouTube or the Chromium project.
