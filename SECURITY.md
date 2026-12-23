# Security

[Tiếng Việt](SECURITY.vi.md)

## Reporting a vulnerability

Please do not open a public issue. On the project's GitHub page, open **Security** and choose **Report a vulnerability** to write to the maintainer privately. Include the version, the steps to reproduce, and what an attacker could do.

One person maintains this project. You will get an answer as soon as possible, but there is no promised number of days.

## Supported versions

Only the newest version on the `main` branch. There is no stable release yet.

## What is known to be missing

This list is here so that you can decide whether to use Shifter now.

- **SmartScreen is off.** Phishing sites are still blocked with a list on your computer, but harmful downloads are not flagged.
- **The interface has broad powers.** The Lab and workflows can run commands on your computer. The Rust side does not check each of these permissions separately yet, and the confirmation box is drawn by the interface.
- **History, notes and chats are not encrypted** on disk. Anyone who can read the data folder can read them. API keys are encrypted.
- **The program has no Windows code signature**, so Windows may warn you when you first open the installer.
- **Nobody outside the project has reviewed the code.**

## What is in place

- Updates are signed with a private key held by the maintainer. Shifter checks the signature and the hash before it replaces any file, refuses older versions, and goes back to the previous version if the new one crashes twice in a row.
- The interface runs in a profile separate from websites, with a content security policy that keeps foreign code out.
- Extensions are checked against the store's signature before they are installed, and you see their permissions first.
- The AI cannot fill in passwords or cards, or press payment buttons. Buttons that send, delete or post ask you every time. A Stop button stays on every page while the AI is in control.
- Workflow commands written by AI need your permission before their first run.
