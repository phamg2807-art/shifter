//! Saves a YouTube video or its sound. The work is done by yt-dlp, FFmpeg and Deno, free tools that Shifter does not
//! carry: they come from their own releases on GitHub once the user agreed, and their checksums are compared.
use crate::{emit, ext::sha256, lab::{agent, leash}, on_ui, system::NO_WINDOW, words::tr, App};
use serde_json::{json, Value};
use std::{collections::HashMap, fs, io::{BufRead, BufReader, Read, Write}, os::windows::process::CommandExt, path::{Path, PathBuf}, process::{Command, Stdio}, time::Duration};
use windows::Win32::{Foundation::{CloseHandle, HANDLE}, System::JobObjects::TerminateJobObject};

pub type Jobs = std::cell::RefCell<HashMap<i64, HANDLE>>;

/// Name, address of the release, the file in it, the file with its checksum, rough size in bytes.
const TOOLS: [(&str, &str, &str, &str, u64); 3] = [
    ("yt-dlp", "https://github.com/yt-dlp/yt-dlp/releases/latest/download", "yt-dlp.exe", "SHA2-256SUMS", 24_000_000),
    ("ffmpeg", "https://github.com/yt-dlp/FFmpeg-Builds/releases/latest/download", "ffmpeg-master-latest-win64-gpl-shared.zip", "checksums.sha256", 93_000_000),
    ("deno", "https://github.com/denoland/deno/releases/latest/download", "deno-x86_64-pc-windows-msvc.zip", "deno-x86_64-pc-windows-msvc.zip.sha256sum", 45_000_000),
];
const MOST: u64 = 400_000_000;

fn dir(home: &Path) -> PathBuf { home.join("tools") }
/// Shifter's own copy, or the one the user already has.
fn tool(home: &Path, name: &str) -> Option<PathBuf> {
    let file = format!("{name}.exe");
    let own = dir(home).join(&file);
    if own.is_file() { return Some(own); }
    if name == "yt-dlp" { return None; } // it has to be new enough, and Shifter keeps its own up to date
    std::env::split_paths(&std::env::var_os("PATH")?).filter(|p| p.is_absolute()).map(|p| p.join(&file)).find(|p| p.is_file())
}
/// What is still to be fetched.
pub fn need(home: &Path) -> Value {
    let l: Vec<_> = TOOLS.iter().filter(|t| tool(home, t.0).is_none()).collect();
    json!({"names": l.iter().map(|t| t.0).collect::<Vec<_>>(), "size": l.iter().map(|t| t.4).sum::<u64>()})
}

/// The checksum of `file` in a list of them, or the only one there is.
fn sum_of(list: &str, file: &str) -> Option<String> {
    let hex = |l: &str| l.split(|c: char| !c.is_ascii_hexdigit()).find(|w| w.len() == 64).map(str::to_lowercase);
    list.lines().find(|l| l.split([' ', '*']).any(|w| w == file)).and_then(hex).or_else(|| (list.matches('\n').count() < 8).then(|| list.lines().find_map(hex)).flatten())
}
fn cut() -> String { tr("The download was cut off, try again", "Tải dở dang, hãy thử lại").into() }
fn get(url: &str, secs: u64) -> Result<ureq::Body, String> {
    let r = agent(Some(Duration::from_secs(secs))).get(url).call().map_err(|_| tr("Couldn't download, check your network", "Không tải được, kiểm tra mạng"))?;
    if r.status() != 200 { return Err(say!("The download site answered with code {}", "Nơi tải trả lời mã {}", r.status().as_u16())); }
    Ok(r.into_body())
}

/// Blocking: fetches what is missing, checks it and unpacks it.
pub fn fetch(home: &Path) -> Result<Value, String> {
    let to = dir(home);
    let io = |e: std::io::Error| say!("Couldn't write to {}: {e}", "Không ghi được vào {}: {e}", to.display());
    fs::create_dir_all(&to).map_err(io)?;
    let l: Vec<_> = TOOLS.iter().filter(|t| tool(home, t.0).is_none()).collect();
    let (all, mut before) = (l.iter().map(|t| t.4).sum::<u64>(), 0);
    for (name, base, file, sums, about) in l {
        let mut list = String::new();
        get(&format!("{base}/{sums}"), 30)?.as_reader().take(1 << 16).read_to_string(&mut list).map_err(|_| cut())?;
        let want = sum_of(&list, file).ok_or_else(cut)?;
        let mut body = get(&format!("{base}/{file}"), 3600)?;
        let (mut r, mut b, mut part, mut told) = (body.as_reader().take(MOST), Vec::with_capacity(*about as usize), vec![0u8; 1 << 16], 0);
        loop {
            let k = r.read(&mut part).map_err(|_| cut())?;
            if k == 0 { break; }
            b.extend(&part[..k]);
            if b.len() - told > 400_000 { told = b.len(); let got = (before + b.len() as u64).min(all); on_ui(move |_| emit(json!({"t": "tubeset", "got": got, "all": all}))); }
        }
        if sha256(&b).iter().map(|x| format!("{x:02x}")).collect::<String>() != want { return Err(say!("The downloaded {name} is not intact. Try again.", "File {name} tải về không nguyên vẹn. Hãy thử lại.")); }
        before += about;
        let new = to.join(format!("{file}.new"));
        fs::write(&new, &b).map_err(io)?;
        if file.ends_with(".zip") {
            let tar = Path::new(&std::env::var("SystemRoot").unwrap_or("C:\\Windows".into())).join("System32\\tar.exe");
            let mut c = Command::new(tar);
            c.arg("-xf").arg(&new).current_dir(&to).creation_flags(NO_WINDOW);
            if *name == "ffmpeg" { c.args(["--strip-components=2", "--exclude=*/ffplay.exe", "*/bin/*"]); }
            let ok = c.output().is_ok_and(|o| o.status.success());
            let _ = fs::remove_file(&new);
            if !ok || !to.join(format!("{name}.exe")).is_file() { return Err(say!("Couldn't unpack {name}", "Không giải nén được {name}")); }
        } else { fs::rename(&new, to.join(file)).map_err(io)?; }
    }
    Ok(json!(true))
}

pub fn is_id(id: &str) -> bool { id.len() == 11 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') }

/// What yt-dlp is told, apart from where things are. `q` is a height for a picture and a kind of file for sound.
fn wish(kind: &str, q: &str) -> Option<Vec<String>> {
    let s = |l: &[&str]| l.iter().map(|x| x.to_string()).collect::<Vec<_>>();
    if kind == "video" {
        let h: u32 = q.parse().ok().filter(|h| (100..=4320).contains(h))?;
        // H.264 and AAC open everywhere, but YouTube has them up to 1080p only; above that the size comes first.
        let mut l = s(&["-f", "bv*+ba/b", "-S"]);
        l.push(format!("res:{h},fps,vcodec:h264,acodec:aac"));
        l.extend(s(&["--merge-output-format", "mp4", "--embed-metadata", "-o"]));
        l.push(format!("%(title).140B ({h}p).%(ext)s"));
        return Some(l);
    }
    if kind != "audio" { return None; }
    let mut l = match q {
        "best" => s(&["-f", "ba/b", "-x"]),
        "m4a" => s(&["-f", "ba[ext=m4a]/ba/b", "-x", "--audio-format", "m4a", "--audio-quality", "0"]),
        "mp3" => s(&["-f", "ba/b", "-x", "--audio-format", "mp3", "--audio-quality", "320K"]),
        _ => return None,
    };
    l.extend(s(&["--embed-metadata", "--embed-thumbnail", "-o", "%(title).140B.%(ext)s"]));
    Some(l)
}

struct Line { got: u64, all: u64 }
/// One report of progress: bytes there, bytes in all, or a guess of them.
fn progress(l: &str) -> Option<Line> {
    let mut p = l.strip_prefix("SHP|")?.split('|').map(|x| x.trim().parse::<f64>().unwrap_or(0.) as u64);
    let (got, all, guess) = (p.next()?, p.next()?, p.next()?);
    Some(Line { got, all: if all > 0 { all } else { guess } })
}
/// yt-dlp's last complaint in a sentence for people.
fn why(err: &str) -> String {
    let e = err.lines().rev().find(|l| l.starts_with("ERROR:")).unwrap_or("").to_lowercase();
    let has = |l: &[&str]| l.iter().any(|x| e.contains(x));
    if has(&["private video", "members-only", "sign in to confirm your age", "available to this channel"]) { tr("This video needs an account, so it can't be downloaded", "Video này cần tài khoản nên không tải được") }
    else if has(&["drm"]) { tr("This video is protected and can't be downloaded", "Video này được bảo vệ, không tải được") }
    else if has(&["live event", "is live", "premieres"]) { tr("A live video can be downloaded after it ends", "Video trực tiếp chỉ tải được sau khi kết thúc") }
    else if has(&["not a bot", "429"]) { tr("YouTube is refusing downloads from your network for now. Try again later.", "YouTube đang tạm từ chối tải từ mạng của bạn. Hãy thử lại sau.") }
    else if has(&["no space"]) { tr("The disk is full", "Ổ đĩa đã đầy") }
    else if has(&["video unavailable", "not available"]) { tr("This video isn't available", "Video này không xem được") }
    else { tr("YouTube didn't hand over the video. Try again later.", "Không lấy được video từ YouTube. Hãy thử lại sau.") }.into()
}

struct Task { key: i64, id: String, kind: String, q: String, title: String, folder: String, private: bool }
impl Task {
    fn tell(&self, path: &str, got: u64, all: u64, state: i32, err: Option<String>) {
        let v = json!({"t": "dl", "key": self.key, "priv": self.private, "path": path, "url": format!("https://www.youtube.com/watch?v={}", self.id), "got": got, "all": all, "state": state, "why": 0, "more": false, "err": err, "tube": {"id": self.id, "kind": self.kind, "q": self.q, "title": self.title}});
        let key = self.key;
        // News that was still on its way when the user cancelled would bring the row back.
        on_ui(move |a| if state != 0 || a.tubes.borrow().contains_key(&key) { emit(v) });
    }
}

/// Starts one download. It shows up among the others, and `stop` ends it.
pub fn start(a: &'static App, id: &str, kind: &str, q: &str, title: &str, folder: &str, private: bool) -> Result<Value, String> {
    let bad = || tr("This video can't be downloaded", "Không tải được video này").to_string();
    if !is_id(id) { return Err(bad()); }
    let wish = wish(kind, q).ok_or_else(bad)?;
    let (Some(ytdlp), Some(ffmpeg), Some(deno)) = (tool(&a.home, "yt-dlp"), tool(&a.home, "ffmpeg"), tool(&a.home, "deno")) else { return Ok(json!({"need": need(&a.home)})) };
    if a.tubes.borrow().len() > 5 { return Err(tr("Wait until one of the videos is done", "Hãy đợi một video tải xong đã").into()); }
    let key = a.next.replace(a.next.get() + 1);
    let title: String = title.chars().filter(|c| !c.is_control() && !r#"\/:*?"<>|"#.contains(*c)).take(120).collect();
    let t = Task { key, id: id.into(), kind: kind.into(), q: q.into(), title, folder: folder.into(), private };
    let tmp = dir(&a.home).join(format!("part-{}-{key}", crate::db::now()));
    let mut c = Command::new(&ytdlp);
    c.args(["--ignore-config", "--no-playlist", "--no-warnings", "--newline", "--progress", "--no-simulate", "--encoding", "utf-8", "--windows-filenames", "--no-overwrites", "--concurrent-fragments", "4", "--retries", "5", "--socket-timeout", "20",
        "--progress-template", "download:SHP|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s",
        "--print", "before_dl:SHA|%(filesize_approx)s", "--print", "after_move:SHF|%(filepath)s"]);
    c.arg("--js-runtimes").arg(format!("deno:{}", deno.display())).arg("--ffmpeg-location").arg(&ffmpeg).arg("--cache-dir").arg(dir(&a.home).join("cache")).arg("-P").arg(&t.folder).arg("-P").arg(format!("temp:{}", tmp.display()));
    c.args(wish).arg("--").arg(format!("https://www.youtube.com/watch?v={id}"));
    c.creation_flags(NO_WINDOW).env("PYTHONIOENCODING", "utf-8").stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = c.spawn().map_err(|e| say!("Couldn't run it: {e}", "Không chạy được: {e}"))?;
    a.tubes.borrow_mut().insert(key, leash(&mut child)?);
    let (out, err) = (child.stdout.take().unwrap(), child.stderr.take().unwrap());
    let shown = Path::new(folder).join(format!("{}.{}", t.title, if kind == "video" { "mp4" } else if q == "best" { "opus" } else { q })).to_string_lossy().into_owned();
    t.tell(&shown, 0, 0, 0, None);
    std::thread::spawn(move || {
        let e = std::thread::spawn(move || { let mut s = String::new(); let _ = BufReader::new(err).take(1 << 20).read_to_string(&mut s); s });
        // Picture and sound come one after the other, and count as one.
        let (mut done, mut last, mut all, mut file, mut told) = (0u64, 0u64, 0u64, None, std::time::Instant::now());
        for l in BufReader::new(out).split(b'\n').map_while(Result::ok) {
            let l = String::from_utf8_lossy(&l); let l = l.trim();
            if let Some(n) = l.strip_prefix("SHA|") { all = n.parse::<f64>().unwrap_or(0.) as u64; }
            else if let Some(p) = l.strip_prefix("SHF|") { file = Some(p.to_string()); }
            else if let Some(p) = progress(l) {
                if p.got < last { done += last; }
                last = p.got;
                let now = done + last;
                if told.elapsed().as_millis() > 240 || p.got == p.all { told = std::time::Instant::now(); t.tell(&shown, now, all.max(done + p.all).max(now), 0, None); }
            }
        }
        let ok = child.wait().is_ok_and(|s| s.success());
        let complaint = e.join().unwrap_or_default();
        let _ = fs::remove_dir_all(&tmp);
        let size = file.as_deref().and_then(|f| fs::metadata(f).ok()).map(|m| m.len());
        // YouTube changes often. After a failure the tool renews itself, at most twice a day, so that the next try may work.
        if !ok { refresh(&ytdlp); }
        on_ui(move |a| {
            let stopped = a.tubes.borrow_mut().remove(&t.key).map(|j| unsafe { let _ = CloseHandle(j); }).is_none();
            match (file, size) {
                (Some(f), Some(n)) if ok => {
                    if !t.private { a.db.add_download(&f, &format!("https://www.youtube.com/watch?v={}", t.id), n as i64); }
                    t.tell(&f, n, n, 2, None);
                }
                _ if stopped => {}
                _ => t.tell(&shown, done + last, all, 1, Some(why(&complaint))),
            }
        });
    });
    Ok(json!({"key": key}))
}

/// Ends a download of this kind. False when the key belongs to an ordinary one.
pub fn stop(a: &App, key: i64) -> bool {
    let Some(j) = a.tubes.borrow_mut().remove(&key) else { return false };
    unsafe { let _ = (TerminateJobObject(j, 1), CloseHandle(j)); }
    true
}

fn refresh(ytdlp: &Path) {
    let mark = ytdlp.with_file_name("renewed");
    let fresh = |p: &Path| fs::metadata(p).and_then(|m| m.modified()).is_ok_and(|t| t.elapsed().is_ok_and(|d| d.as_secs() < 43_200));
    if fresh(&mark) || !ytdlp.exists() { return; }
    let _ = fs::File::create(&mark).and_then(|mut f| f.write_all(b"1"));
    let _ = Command::new(ytdlp).args(["--ignore-config", "-U"]).creation_flags(NO_WINDOW).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status();
}

#[test]
fn asks_for_the_right_thing() {
    assert!(is_id("dQw4w9WgXcQ") && !is_id("--exec=calc") && !is_id("dQw4w9WgXc") && !is_id("dQw4w9WgXc&"));
    assert!(wish("video", "1080").unwrap().iter().any(|x| x.starts_with("res:1080,")));
    assert!(wish("video", "99999").is_none() && wish("video", "1080,x").is_none() && wish("audio", "exe").is_none() && wish("x", "best").is_none());
    let h = "4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6";
    let other = "5c7f6f4e4a3be743b9e3bbf13f46a281e8441b8d921a4c4a55d639c0849b4949";
    assert_eq!(sum_of(&format!("{other}  yt-dlp\n{h}  yt-dlp.exe\n"), "yt-dlp.exe").as_deref(), Some(h));
    assert_eq!(sum_of(&format!("\r\nAlgorithm : SHA256\r\nHash      : {}\r\nPath      : C:\\deno.zip\r\n", h.to_uppercase()), "deno-x.zip").as_deref(), Some(h));
    let p = progress("SHP|1024|NA|2048.5").unwrap();
    assert!((p.got, p.all) == (1024, 2048) && progress("[download] 5%").is_none());
    assert_eq!(why("WARNING: x\nERROR: [youtube] abc: Private video. Sign in"), why("ERROR: This video is available to this channel's members"));
}
