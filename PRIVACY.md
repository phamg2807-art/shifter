# Privacy

Updated 23 December 2026, for version 0.5.3. [Tiếng Việt](PRIVACY.vi.md)

Shifter has no server of its own, no accounts, no usage counting and no crash reporting. History, bookmarks, notes, AI chats and settings stay in the data folder on your computer. API keys are encrypted with your Windows account (DPAPI).

## Connections Shifter opens by itself

This table covers what Shifter opens, apart from the pages you visit.

| Sent to | What is sent | When | How to turn it off |
|---|---|---|---|
| Google (`suggestqueries.google.com`) | What you type in the address bar | From the second letter on, never in private tabs. **On by default** | Settings, Search, Suggestions while typing |
| `easylist.to`, `ublockorigin.github.io`, `raw.githubusercontent.com` (ABPVN) | Nothing about you. It only downloads ad blocking lists | When the copy on your computer is older than 3 days | Not possible yet |
| `malware-filter.gitlab.io` | Nothing about you. It only downloads a list of phishing sites, and addresses are checked on your computer | When the copy on your computer is older than 3 days | Not possible yet |
| SponsorBlock (`sponsor.ajay.app`) | The first 4 characters of a hash of the video id, not the id itself | When you open a YouTube video, also in private tabs. **On by default** | YouTube tools, Skip sponsored parts |
| LRCLIB (`lrclib.net`) | The song and channel name | Only when you ask for lyrics, never in private tabs | Do not ask for lyrics |
| Open-Meteo (`open-meteo.com`) | The town you name, then its position to about a kilometre | Only after you choose a town for the weather on the home page, then every half hour while it is shown | Settings, Home, Below the shortcuts |
| BigDataCloud (`api.bigdatacloud.net`) | Your position to about a kilometre, or only your network address when Windows does not share a position, to learn the name of the place | Only after you press My location for the weather, then about every three hours while the weather is shown | In the town chooser: Stop following, or pick a town |
| The sites on your home page | A request for their icon, as any visit makes | When the icon Shifter has is blurry, at most once a week for each site, never in private tabs | Remove the site from the home page |
| GitHub (`yt-dlp`, `FFmpeg-Builds`, `deno`) and YouTube | Nothing about you to GitHub, only the request for the tools. YouTube sees a request for the video from your network, without your sign-in | Only when you download a YouTube video or its sound. The tools are fetched once, and yt-dlp renews itself after a download failed | Do not download videos |
| YouTube (`i.ytimg.com`) | The video id, to fetch its thumbnail | When you open the tab overview or the Cinema home page | Remove the Cinema pack |
| The Chrome and Edge stores | The ids of the extensions you installed | Once a day, if you have extensions from a store | Remove the extensions |
| GitHub (`github.com`) | Shifter requests the latest signed release information and downloads the installer when you choose Update. GitHub receives your network address. | At startup and roughly every 50 minutes, with retries after network errors. **On by default** | Settings, About, Check for new versions |
| AI servers you add | Your questions, and the page text or pictures you let the AI read | When you chat or run a workflow | Do not add a server, or remove the Lab pack |
| `127.0.0.1` | Asks whether LM Studio or Ollama is running | When you open the models page | Remove the Lab pack |

A few menu commands send what you are looking at to Google, and only when you choose them: translating a page sends its address, searching with an image sends the image address, and translating a selection sends the text you selected.

These servers always see your IP address, as any website you open does.

## Microsoft's part

Pages run on Microsoft's WebView2 Runtime. It updates itself and may send diagnostic data according to your Windows settings. From 0.6.18 Shifter leaves SmartScreen at the WebView2 default. Microsoft may receive addresses and download information to check their reputation.

## Private tabs

Private tabs use a separate profile that is deleted when you close the last one. AI, suggestions and lyrics search are off there. Private tabs do not hide you from your network provider or from the sites you visit.

## Deleting your data

Settings, Privacy can clear each kind of data. To remove everything, close Shifter and delete the data folder. Its path is in Settings, About.
