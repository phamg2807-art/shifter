# Contributing

Bugs and ideas: open an issue, in English or Vietnamese. Vulnerabilities: see [SECURITY.md](SECURITY.md).

## Before you send a pull request

1. For anything large, open an issue first. [GOALS.md](GOALS.md) (in Vietnamese) says where the project is going.
2. Run `.\check.ps1`. It runs the JavaScript tests, the Rust tests and a build, then drives a real Shifter with temporary data. You need Node 24 or newer.
3. One pull request does one thing.

`check.ps1` never touches the data of the Shifter you use.

## House rules

- **Rust holds the logic and the permissions**, JavaScript only draws and takes input. The interface is plain JavaScript, with no libraries and no build step.
- A feature must not cost the home page more than 10 MB of RAM while unused, or slow the start by more than 30 ms.
- No new button on the main bar unless another one is merged or removed.
- Every text people see exists in English and Vietnamese. In `ui/`, write `tr('English text')` and add the Vietnamese to `ui/vi.js`. In Rust, write `tr("English", "Tiếng Việt")` or `say!`. `tests/wires.test.mjs` finds missing translations.
- Code comments are in English.
- If you change how data is stored, old data must still open. Old names such as `ship.db` and `ship.local` stay for that reason.
- Any new connection Shifter opens by itself must be listed in [PRIVACY.md](PRIVACY.md) and [PRIVACY.vi.md](PRIVACY.vi.md).

## Icons

Each icon in `ui/icons.js` is a list of at most five strokes in a 24 x 24 frame. The first stroke has the class `a`, the second `b`, and so on. `ui/motion.css` says what each stroke does when you point at its button. A new icon needs a motion there, and the motion should tell what the button does.

## New libraries

Run `node tests/licences.mjs` after changing `Cargo.lock` to update [THIRD-PARTY.md](THIRD-PARTY.md).

## Releasing (key holder only)

1. Raise `version` in `Cargo.toml` and add a section with the same number at the top of `CHANGELOG.md`.
2. `cargo build --release --locked`
3. `node tools/release.mjs target/release/shifter.exe <key.pem>`
4. Create the release `v<version>` on GitHub with the two files from `target/phat-hanh`.

By sending code you agree that the project may use it under the [MIT licence](LICENSE).
