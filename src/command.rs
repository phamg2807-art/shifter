//! The commands the interface may send. Each has a name `c`, and `r` when it waits for an answer.
use crate::words::tr;
use crate::{
    beat, browsers, care, dev, emit, ext, extra, host, import, lab, many, marks, on_ui, page,
    prefs::{self, profile},
    renew,
    sum,
    shell::MEDIA,
    system::{self, NO_WINDOW},
    web::{every, flag, light, load_filters, read, Pane},
    App,
};
use serde_json::{json, Value};
use std::{
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    rc::Rc,
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{
    core::{w, Interface, Result, BOOL, HSTRING},
    Win32::{
        Foundation::*,
        System::Power::*,
        UI::WindowsAndMessaging::*,
    },
};

type Answer = std::result::Result<Value, String>;
fn readable_command(cmd: &str, cwd: &str) -> bool {
    !cmd.trim().is_empty() && cmd.len() + cwd.len() <= 600 &&
        !cmd.chars().chain(cwd.chars()).any(|c| c.is_control() ||
            matches!(c, '\u{2028}'..='\u{202e}' | '\u{2066}'..='\u{2069}' | '\u{200e}' | '\u{200f}'))
}

fn confirm_command(a: &App, cmd: &str, cwd: &str, input: Option<&str>) -> std::result::Result<(), String> {
    static PROMPT: AtomicBool = AtomicBool::new(false);
    if !a.db.get("settings").is_some_and(|s| s["localCommands"] == true) {
        return Err(tr("Local commands are off in Settings > AI and extensions.", "Lệnh cục bộ đang tắt trong Cài đặt > AI và tiện ích.").into());
    }
    if !readable_command(cmd, cwd) {
        return Err(tr("Use a short, single-line command and folder.", "Hãy dùng lệnh và đường dẫn ngắn, trên một dòng.").into());
    }
    if a.hidden.get() || unsafe { IsIconic(a.hwnd).as_bool() } || PROMPT.swap(true, Ordering::AcqRel) {
        return Err(tr("Open Shifter and finish any pending confirmation.", "Mở Shifter và hoàn tất xác nhận đang chờ.").into());
    }
    let folder = if cwd.is_empty() { std::env::current_dir().unwrap_or_default().display().to_string() } else { cwd.to_owned() };
    let warning = tr("Run this command once? It can change files or send data.", "Chạy lệnh này một lần? Lệnh có thể thay đổi tệp hoặc gửi dữ liệu.");
    let bytes = input.map_or(0, str::len);
    let text = format!("{warning}\n\ncmd.exe /S /C\n{cmd}\n\n{}\n{folder}\n\nstdin: {bytes} bytes", tr("Folder", "Thư mục"));
    let choice = unsafe { MessageBoxW(Some(a.hwnd), &HSTRING::from(text), w!("Shifter · Lab"), MB_YESNO | MB_DEFBUTTON2 | MB_ICONWARNING) };
    PROMPT.store(false, Ordering::Release);
    if choice == IDYES { Ok(()) } else { Err(tr("Command cancelled", "Đã hủy lệnh").into()) }
}

#[test]
fn command_prompt_rejects_ambiguous_text() {
    assert!(readable_command("echo hello", "D:\\My Files"));
    for cmd in ["", "   ", "a\nb", "a\0b", "a\u{202e}b", &"x".repeat(601)] {
        assert!(!readable_command(cmd, ""));
    }
    assert!(!readable_command("echo hello", "a\rb"));
}
static ASKED: AtomicBool = AtomicBool::new(false);
/// Whether the interface has started before in this run.
pub fn asked() -> bool { ASKED.load(Ordering::Relaxed) }

/// One command with what it needs.
struct Ask {
    a: &'static App,
    m: Value,
    r: Value,
}
impl Ask {
    fn s(&self, k: &str) -> String { self.m[k].as_str().unwrap_or("").to_string() }
    fn pane(&self) -> Option<Rc<Pane>> { self.a.panes.borrow().get(self.m["id"].as_str().unwrap_or("")).filter(|p| !p.freed.get()).cloned() }
    fn reply(&self, v: Value) { self.result(Ok(v)) }
    fn result(&self, v: Answer) { tell(self.r.clone(), v) }
    /// A call to the engine answers through its own handler. One that could not even start answers here, so the interface never waits for nothing.
    fn or_tell(&self, x: Result<()>) {
        if let Err(e) = x { self.result(Err(say!("The web engine is not ready (code {:08X})", "Nhân web chưa sẵn sàng (mã {:08X})", e.code().0))); }
    }
}

fn tell(r: Value, v: Answer) {
    emit(match v { Ok(v) => json!({"r": r, "v": v}), Err(e) => json!({"r": r, "e": e}) });
}

/// Runs slow work on a thread and answers request `r` with the result.
fn answer(r: Value, f: impl FnOnce() -> Value + Send + 'static) {
    outcome(r, move || Ok(f()));
}

/// The same for work that can fail with a reason.
fn outcome(r: Value, f: impl FnOnce() -> Answer + Send + 'static) {
    std::thread::spawn(move || {
        let v = f();
        on_ui(move |_| tell(r, v));
    });
}

pub fn command(a: &'static App, m: Value, url: &str) {
    let q = Ask { a, r: m["r"].clone(), m };
    let c = q.m["c"].as_str().unwrap_or("");
    unsafe {
        if c == "ready" { return ready(&q, url); }
        let _ = [pages, windows, stored, moving, extensions, choices, lab].iter().any(|f| f(&q, c));
    }
}

/// Everything the interface needs to start, asked for each time it loads.
unsafe fn ready(q: &Ask, url: &str) {
    let a = q.a;
    // A reloaded interface starts from nothing, so pages it no longer knows must go.
    let old: Vec<_> = a.panes.borrow_mut().drain().collect();
    for (id, p) in old { page::shut(a, &id, &p); }
    crate::alive::ready();
    // What starts Shifter only counts for the first time the interface asks.
    let first = !ASKED.swap(true, Ordering::Relaxed);
    let mut kv = json!({});
    for k in ["state", "settings", "marks", "notes", "tasks", "jobs", "autos", "chat", "chats", "flows", "cards", "study", "import_sealed"] {
        kv[k] = a.db.get(&if k == "state" { a.who.key(k) } else { k.into() }).unwrap_or(Value::Null);
    }
    let shut = a.db.get("shut").filter(|_| a.who.win == 0);
    if shut.is_some() { let _ = a.db.drop("shut"); }
    q.reply(json!({
        "kv": kv, "url": if first { url } else { "" }, "blocked": a.blocked.get(), "trusted": *a.trusted.borrow(), "filters": a.engine.borrow().is_some(),
        "sources": browsers::sources().iter().map(|s| json!({"id": s.id, "name": s.name, "fox": s.fox})).collect::<Vec<_>>(), "wall": a.home.join("wall").exists(), "home": a.home, "win": a.who.win, "who": many::name(a), "shut": shut,
        "version": env!("CARGO_PKG_VERSION"), "died": if first { a.died.0 } else { 0 }, "told": a.died.1.as_ref().filter(|_| first), "hidden": a.hidden.get(), "autorun": system::autorun(None), "light": light(a), "weak": lab::machine(),
        "dark": system::os_dark(), "max": IsZoomed(a.hwnd).as_bool(),
    }));
}

/// Pages: opening, moving, showing.
unsafe fn pages(q: &Ask, c: &str) -> bool {
    let (a, m, r) = (q.a, &q.m, q.r.clone());
    match c {
        "open" => {
            if let Err(e) = page::open(a, q.s("id"), q.s("url"), m["priv"] == true, None) {
                emit(json!({"t": "toast", "text": say!("Couldn't open the page: {e}", "Không mở được trang: {e}")}));
            }
        }
        "nav" => if let Some(p) = q.pane() {
            let _ = p.view.wv.Navigate(&HSTRING::from(q.s("url")));
        },
        "pong" => crate::alive::answered(m["n"].as_u64().unwrap_or(0) as u32),
        "free" => page::free(a, m["ids"].as_array().into_iter().flatten().filter_map(|x| x.as_str().map(String::from)).collect()),
        "close" => {
            // Taken out in a statement of its own: inside the `if let` the list would stay borrowed, and the check for other private pages below would panic.
            let gone = a.panes.borrow_mut().remove(&q.s("id"));
            if let Some(p) = gone {
                page::shut(a, &q.s("id"), &p);
            }
        }
        "plain" => if let Some(p) = q.pane() {
            *p.plain.borrow_mut() = host(&q.s("url")).unwrap_or("").into();
            let _ = p.view.wv.Navigate(&HSTRING::from(q.s("url")));
        },
        "risk" => if let Some(p) = q.pane() {
            a.danger.borrow_mut().allowed.extend(host(&q.s("url")).map(|h| h.split(':').next().unwrap_or("").to_string()));
            let _ = p.view.wv.Navigate(&HSTRING::from(q.s("url")));
        },
        "ctx" => extra::menu_done(m["cmd"].as_i64().map(|c| (a, c as i32))),
        "act" => if let Some(p) = q.pane() {
            let wv = &p.view.wv;
            let _ = match q.s("a").as_str() {
                "back" => wv.GoBack(),
                "fwd" => wv.GoForward(),
                "reload" => wv.Reload(),
                "hard" => wv.CallDevToolsProtocolMethod(w!("Page.reload"), w!("{\"ignoreCache\":true}"), None),
                "stop" => wv.Stop(),
                "dev" => wv.OpenDevToolsWindow(),
                "print" => wv.cast::<ICoreWebView2_16>().and_then(|w| w.ShowPrintUI(COREWEBVIEW2_PRINT_DIALOG_KIND_BROWSER)),
                "mute" => wv.cast::<ICoreWebView2_8>().and_then(|w| w.SetIsMuted(true)),
                "unmute" => wv.cast::<ICoreWebView2_8>().and_then(|w| w.SetIsMuted(false)),
                "focus" => { a.focus_on(&p.view); Ok(()) }
                _ => Ok(()),
            };
        },
        "find" => if let Some(p) = q.pane() {
            let _ = find(a, &p.view.wv, &q.s("a"), &q.s("q"));
        },
        "text" => match q.pane() {
            Some(p) => {
                let js = w!("(document.querySelector('article,main')||document.body).innerText.slice(0,24000)");
                let _ = p.view.wv.ExecuteScript(js, &ExecuteScriptCompletedHandler::create(Box::new(move |_, out| {
                    tell(r, Ok(serde_json::from_str(&out).unwrap_or(Value::Null)));
                    Ok(())
                })));
            }
            None => q.reply(Value::Null),
        },
        "zoom" => if let Some(p) = q.pane() {
            let _ = p.view.base.SetZoomFactor(m["z"].as_f64().unwrap_or(1.0).clamp(0.25, 5.0));
        },
        "layout" => page::layout(a, m),
        "over" => page::over(a, m),
        "mirror" => q.reply(json!(page::mirror(a, m))),
        "cdp" => match q.pane() {
            Some(p) => dev::call(&p.view.wv, &q.s("m"), &m["p"], r),
            None => q.result(Err(tr("The page is asleep", "Trang đang ngủ").into())),
        },
        "watch" => if let Some(p) = q.pane() {
            let _ = dev::watch(&q.s("id"), &p.view.wv, m["on"] == true);
        },
        "strokes" => a.strokes.set(m["on"] == true),
        "keys" => *a.keys.borrow_mut() = serde_json::from_value(m["v"].clone()).unwrap_or_default(),
        _ => return false,
    }
    true
}

/// The window itself, further windows and the people who use Shifter.
unsafe fn windows(q: &Ask, c: &str) -> bool {
    let (a, m) = (q.a, &q.m);
    match c {
        "save" => {
            let k = q.s("k");
            match a.db.set(&if k == "state" { a.who.key(&k) } else { k.clone() }, &m["v"]) {
                Err(e) => emit(json!({"t": "toast", "text": say!("Couldn't save: {e}", "Không lưu được: {e}")})),
                Ok(_) => if many::SHARED.contains(&k.as_str()) { many::share(a, &k) },
            }
        }
        "win" => {
            let _ = match q.s("a").as_str() {
                "min" => ShowWindow(a.hwnd, SW_MINIMIZE),
                "max" => ShowWindow(a.hwnd, if IsZoomed(a.hwnd).as_bool() { SW_RESTORE } else { SW_MAXIMIZE }),
                "full" => { a.fullscreen(1, m["on"] == true); BOOL(1) }
                "ui" => { if let Some(ui) = a.ui.get() { a.focus_on(ui); } BOOL(1) }
                _ => { let _ = PostMessageW(Some(a.hwnd), WM_CLOSE, WPARAM(0), LPARAM(0)); BOOL(1) }
            };
        }
        "exam" => {
            let on = m["on"] == true;
            a.exam.set(on);
            a.fullscreen(4, on);
            SetThreadExecutionState(if on { ES_CONTINUOUS | ES_DISPLAY_REQUIRED | ES_SYSTEM_REQUIRED } else { ES_CONTINUOUS });
        }
        // Leaves the window out of screenshots, recordings and Windows Recall.
        "unseen" => q.reply(json!(SetWindowDisplayAffinity(a.hwnd, if m["on"] == true { WDA_EXCLUDEFROMCAPTURE } else { WDA_NONE }).is_ok())),
        "tint" => prefs::wear(a, m),
        "notify" => system::notify(a, &q.s("title"), &q.s("text")),
        "stay" => a.stay.set(m["on"] == true),
        "autorun" => q.reply(json!(system::autorun(Some(m["on"] == true)))),
        "default" => q.reply(json!(system::pick_default())),
        "usual" => q.reply(json!({"def": system::is_default(), "start": crate::setup::in_start()})),
        "tostart" => q.reply(json!(crate::setup::to_start())),
        "window" => q.result(many::window(a, &m["state"], m["x"].as_f64().zip(m["y"].as_f64()).map(|(x, y)| ((x * a.scale() as f64) as i32, (y * a.scale() as f64) as i32)))),
        "windows" => q.reply(many::others(a)),
        "give" => q.result(many::give(a, m["n"].as_u64().unwrap_or(0) as u32, &m["tabs"])),
        "people" => q.reply(many::people(a)),
        "person" => q.result(match m["do"].as_str().unwrap_or("") {
            "add" => many::add_person(a, &q.s("name"), &q.s("tint")),
            "open" => many::enter(a, &q.s("id")).map(|_| json!(true)),
            "name" => many::rename(a, &q.s("id"), &q.s("name"), &q.s("tint")).map(|_| json!(true)),
            "drop" => many::remove(a, &q.s("id")).map(|_| json!(true)),
            _ => Err("?".into()),
        }),
        _ => return false,
    }
    true
}

/// History, downloads, pictures and files.
unsafe fn stored(q: &Ask, c: &str) -> bool {
    let (a, m, r) = (q.a, &q.m, q.r.clone());
    match c {
        "hist" => q.reply(a.db.history(&q.s("q"), m["best"] == true, m["until"].as_i64().unwrap_or(0), m["at"].as_i64().unwrap_or(0), m["n"].as_i64().unwrap_or(80))),
        // Everything the address bar can answer on this computer, in one go.
        "seek" => {
            let t = q.s("q");
            q.reply(json!({"hist": a.db.history(&t, true, 0, 0, m["n"].as_i64().unwrap_or(6)), "marks": marks::find(&a.db, &t, 3), "sum": sum::sum(&t)}));
        }
        "markfile" => {
            let dir = profile(a).map(|p| PathBuf::from(read(|x| p.DefaultDownloadFolderPath(x)))).unwrap_or_else(|_| a.home.clone());
            let path = dir.join(format!("{}-{}.html", tr("shifter-bookmarks", "dau-trang-shifter"), q.s("day")));
            q.result(std::fs::write(&path, marks::html(&m["marks"])).map(|_| json!(path)).map_err(|e| e.to_string()));
        }
        "histdel" => {
            let r = if m["all"] == true { a.db.0.execute("DELETE FROM hist", []) } else { a.db.0.execute("DELETE FROM hist WHERE url=?", [q.s("url")]) };
            q.reply(json!(r.is_ok()));
        }
        "suggest" => { let q = q.s("q"); answer(r, move || lab::suggest(&q)) }
        "weather" => { let (t, at) = (q.s("q"), m["lat"].as_f64().zip(m["lon"].as_f64())); outcome(r, move || lab::weather(&t, at)) }
        "tubeget" => {
            let folder = profile(a).map(|p| read(|x| p.DefaultDownloadFolderPath(x))).unwrap_or_default();
            q.result(crate::tube::start(a, &q.s("id"), &q.s("kind"), &q.s("q"), &q.s("title"), &folder, m["priv"] == true));
        }
        "tubetools" => { let d = a.home.clone(); outcome(r, move || crate::tube::fetch(&d)) }
        "here" => outcome(r, lab::here),
        "icon" => { let u = q.s("url"); outcome(r, move || page::fetch_icon(&u)) }
        "report" => q.reply(json!(system::report(&a.home))),
        "dls" => q.reply(a.db.downloads()),
        "dlsdel" => { a.db.forget_download(m["path"].as_str()); q.reply(json!(true)); }
        "dl" => {
            if q.s("a") == "cancel" && crate::tube::stop(a, m["key"].as_i64().unwrap_or(-1)) { return true; }
            let op = a.downloads.borrow().get(&m["key"].as_i64().unwrap_or(-1)).map(|d| d.op.clone());
            if let Some(op) = op {
                let _ = match q.s("a").as_str() { "cancel" => op.Cancel(), "pause" => op.Pause(), _ => op.Resume() };
            }
        }
        "carry" => { let path = q.s("path"); crate::on_ui(move |a| crate::window::carry(a, &path)); }
        "file" => {
            let p = q.s("path");
            q.reply(json!(Path::new(&p).exists()));
            if m["show"] == true {
                let _ = std::process::Command::new("explorer").raw_arg(format!("/select,\"{p}\"")).spawn();
            } else {
                system::shell_open(&p);
            }
        }
        "trust" => {
            let h = q.s("host");
            a.trusted.borrow_mut().retain(|x| *x != h);
            if m["on"] == true { a.trusted.borrow_mut().push(h); }
            let _ = a.db.set("trusted", &json!(*a.trusted.borrow()));
            many::share(a, "trusted");
        }
        "filters" => load_filters(a, true),
        "pics" => {
            let mut dirs = vec![a.home.join("captures"), a.home.join("captures").join("an-danh")];
            dirs.extend(profile(a).map(|p| PathBuf::from(read(|x| p.DefaultDownloadFolderPath(x)))));
            if let Some(u) = std::env::var_os("USERPROFILE") { dirs.push(Path::new(&u).join("Pictures").join("Screenshots")); }
            std::thread::spawn(move || {
                let l = extra::recent(&dirs);
                on_ui(move |app| {
                    *app.pics.borrow_mut() = l.iter().map(|x| x.0.clone()).collect();
                    tell(r, Ok(json!(l.iter().map(|(p, n, at)| json!({"path": p, "size": n, "at": at})).collect::<Vec<_>>())));
                });
            });
        }
        "files" => q.reply(json!(system::pick(a, m["dir"] == true, m["multi"] == true, &[(tr("Types this page accepts", "Loại trang này nhận"), &q.s("exts")), (tr("All files", "Mọi file"), "*.*")]))),
        "keep" => q.result(extra::keep(&a.home, &q.s("name"), &q.s("data"), m["priv"] == true).map(|p| json!(p))),
        "wall" => {
            let to = a.home.join("wall");
            if m["clear"] == true {
                let _ = std::fs::remove_file(&to);
                q.reply(json!(false));
                return true;
            }
            q.result(match system::pick(a, false, false, &[(tr("Images", "Ảnh"), "*.jpg;*.jpeg;*.png;*.webp;*.avif")]).first() {
                Some(p) => std::fs::copy(p, to).map(|_| json!(true)).map_err(|e| e.to_string()),
                None => Ok(Value::Null),
            });
        }
        // Pictures, videos and songs for the home page are copied, so they stay when the original moves away.
        "media" => {
            let song = m["song"] == true;
            let kinds = if song { [(tr("Music", "Nhạc"), "*.mp3;*.m4a;*.aac;*.flac;*.wav;*.ogg;*.opus")] } else { [(tr("Pictures and videos", "Ảnh và video"), "*.jpg;*.jpeg;*.png;*.webp;*.avif;*.gif;*.mp4;*.webm;*.m4v;*.mov;*.mkv")] };
            let (l, to) = (system::pick(a, false, song, &kinds), a.home.join(MEDIA));
            outcome(r, move || l.iter().enumerate().map(|(i, p)| extra::take_in(&to, Path::new(p), i)).collect::<std::result::Result<Vec<_>, String>>().map(|v| json!(v)));
        }
        // Copies no look and no song list holds any more.
        "sweep" => {
            let keep: Vec<String> = m["keep"].as_array().into_iter().flatten().filter_map(|x| x.as_str().map(String::from)).collect();
            for f in std::fs::read_dir(a.home.join(MEDIA)).into_iter().flatten().flatten() {
                if !keep.iter().any(|k| f.file_name() == k.as_str()) { let _ = std::fs::remove_file(f.path()); }
            }
        }
        "folder" => {
            let d = system::pick(a, true, false, &[]).pop();
            if let (Some(d), Ok(p)) = (&d, profile(a)) {
                let _ = p.SetDefaultDownloadFolderPath(&HSTRING::from(d));
            }
            q.reply(json!(d));
        }
        "newest" => { let d = a.home.clone(); outcome(r, move || renew::look(&d).map(|n| json!(n))) }
        "renew" => { let d = a.home.clone(); outcome(r, move || renew::fetch(&d)) }
        // The windows that were open come back too.
        "anew" => { let _ = a.db.set("reopen", &json!(true)); many::over(a); }
        "disk" => { let d = a.home.clone(); answer(r, move || json!(system::dir_size(&d))) }
        _ => return false,
    }
    true
}

/// Bringing data over from another browser.
unsafe fn moving(q: &Ask, c: &str) -> bool {
    let (a, m, r) = (q.a, &q.m, q.r.clone());
    match c {
        "import" => q.result(import::open_data(&a.db, &a.home, &q.s("from")).map(|mut v| {
            if let Some(l) = v["cookies"].as_array().cloned() { v["cookies"] = json!(put_cookies(a, &l)); }
            v
        }).inspect(|v| {
            // The engine remembers the folder in its own profile.
            if let (Some(d), Ok(p)) = (v["folder"].as_str().filter(|d| Path::new(d).is_dir()), profile(a)) {
                let _ = p.SetDefaultDownloadFolderPath(&HSTRING::from(d));
            }
        })),
        "check" => q.reply(import::check(&a.home.join("web"), &a.home.join("check.tmp"), &q.s("from"))),
        "csv" => q.result(std::fs::read_to_string(q.s("path")).map_err(|_| tr("Couldn't read this file", "Không đọc được file này").to_string()).and_then(|t| browsers::passwords(&t)).map(|l| json!(l.len()))),
        // Asks the browser's windows to close, as its own close button would, then waits for it to be gone.
        "shut" => if let Some(b) = browsers::source(&q.s("from")) {
            answer(r, move || {
                let _ = std::process::Command::new("taskkill").args(["/IM", b.exe]).creation_flags(NO_WINDOW).output();
                json!((0..40).any(|_| { std::thread::sleep(Duration::from_millis(250)); !system::running(b.exe) }))
            });
        } else { q.reply(json!(false)) }
        "sealed" => {
            let _ = a.db.set("import_pending", &json!({"from": m["from"], "csv": m["csv"]}));
            // The first window does the work, with the data to itself.
            many::over(a);
        }
        _ => return false,
    }
    true
}

/// Browser extensions.
unsafe fn extensions(q: &Ask, c: &str) -> bool {
    let (a, m, r) = (q.a, &q.m, q.r.clone());
    match c {
        "exts" => {
            let done = ProfileGetBrowserExtensionsCompletedHandler::create(Box::new(move |_, list| {
                let mut have = vec![];
                for x in list.map(|l| -> Result<_> { Ok(every!(l)) }).transpose()?.unwrap_or_default() {
                    let id = read(|p| x.Id(p));
                    // Two parts of Edge itself, which nobody added.
                    if matches!(id.as_str(), "dgiklkfkllikcanfonkcabmbdfmgleag" | "mhjfbmdgcfjbbpaeojofohoefgiehjai") { continue; }
                    let mut v = import::describe(&a.home.join("ext").join(&id)).unwrap_or(json!({}));
                    v["name"] = read(|p| x.Name(p)).into();
                    v["on"] = flag(|b| x.IsEnabled(b)).into();
                    v["id"] = id.into();
                    have.push(v);
                }
                tell(r, Ok(json!({"have": have, "others": import::extensions()})));
                Ok(())
            }));
            q.or_tell(profile(a).and_then(|p| p.GetBrowserExtensions(&done)));
        }
        "extadd" => {
            let to = a.home.join("ext").join(Path::new(&q.s("id")).file_name().unwrap_or_default());
            if let Err(e) = import::copy_extension(Path::new(&q.s("dir")), &to) {
                q.result(Err(e.to_string()));
                return true;
            }
            let done = ProfileAddBrowserExtensionCompletedHandler::create(Box::new(move |res, _| {
                tell(r, res.map(|_| json!(true)).map_err(|e| say!("The web engine refused this extension (code {:08X})", "Nhân web không nhận tiện ích này (mã {:08X})", e.code().0)));
                Ok(())
            }));
            q.or_tell(profile(a).and_then(|p| p.AddBrowserExtension(&HSTRING::from(to.as_path()), &done)));
        }
        "extget" | "extnew" => {
            let (id, edge, have, look) = (q.s("id"), m["edge"] == true, q.s("have"), m["c"] == "extnew");
            let engine = a.env.get().map(|e| read(|x| e.BrowserVersionString(x))).unwrap_or_default().split(' ').next().unwrap_or("").to_string();
            let home = a.home.clone();
            outcome(r, move || if look { Ok(json!(ext::newer(&id, edge, &engine, &have))) } else { ext::fetch(&home, &id, edge, &engine) });
        }
        "extdel" | "exton" => {
            let (want, set) = (q.s("id"), m["on"].as_bool());
            if set.is_none() && ext::is_id(&want) { let _ = std::fs::remove_dir_all(a.home.join("ext").join(&want)); }
            let done = ProfileGetBrowserExtensionsCompletedHandler::create(Box::new(move |_, list| {
                let Some(l) = list else { return Ok(()) };
                for x in every!(l) {
                    if read(|p| x.Id(p)) == want { match set { Some(on) => x.Enable(on, None)?, None => x.Remove(None)? } }
                }
                Ok(())
            }));
            let _ = profile(a).and_then(|p| p.GetBrowserExtensions(&done));
            q.reply(json!(true));
        }
        _ => return false,
    }
    true
}

/// Choices and data kept by the engine.
unsafe fn choices(q: &Ask, c: &str) -> bool {
    let (a, m, r) = (q.a, &q.m, q.r.clone());
    match c {
        // Everything on screen is written anew, here and in the other windows. The answer comes only when it failed.
        "lang" => match crate::words::choose(&a.base, m["vi"] == true) {
            Ok(()) => { many::share(a, "lang"); a.fresh(); }
            Err(e) => q.result(Err(say!("Couldn't save: {e}", "Không lưu được: {e}"))),
        },
        "prefs" => {
            let now = m["set"].is_object().then(|| {
                let mut v = a.db.get("prefs").filter(Value::is_object).unwrap_or(json!({}));
                for (k, x) in m["set"].as_object().into_iter().flatten() { v[k] = x.clone(); }
                let _ = a.db.set("prefs", &v);
                v
            }).or_else(|| a.db.get("prefs")).unwrap_or(json!({}));
            prefs::CLEAN.store(now["clean"] != false, Ordering::Relaxed);
            let folder = profile(a).and_then(|p| { prefs::apply_prefs(&p.cast()?, &now)?; Ok(read(|x| p.DefaultDownloadFolderPath(x))) }).unwrap_or_default();
            q.reply(json!({"set": now, "folder": folder, "engine": a.env.get().map(|e| read(|x| e.BrowserVersionString(x))), "version": env!("CARGO_PKG_VERSION")}));
        }
        "perms" => {
            let done = GetNonDefaultPermissionSettingsCompletedHandler::create(Box::new(move |_, list| {
                let mut out = vec![];
                for x in every!(list.ok_or(E_POINTER)?) {
                    let (mut kind, mut state) = Default::default();
                    x.PermissionKind(&mut kind)?;
                    x.PermissionState(&mut state)?;
                    out.push(json!({"kind": kind.0, "state": state.0, "site": read(|p| x.PermissionOrigin(p))}));
                }
                tell(r, Ok(json!(out)));
                Ok(())
            }));
            q.or_tell(profile(a).and_then(|p| p.GetNonDefaultPermissionSettings(&done)));
        }
        "permset" => {
            let done = SetPermissionStateCompletedHandler::create(Box::new(move |x| { tell(r, Ok(json!(x.is_ok()))); Ok(()) }));
            q.or_tell(profile(a).and_then(|p| p.SetPermissionState(COREWEBVIEW2_PERMISSION_KIND(m["kind"].as_i64().unwrap_or(0) as i32), &HSTRING::from(q.s("site")), COREWEBVIEW2_PERMISSION_STATE(m["state"].as_i64().unwrap_or(0) as i32), &done)));
        }
        "clear" => {
            let mut kinds = COREWEBVIEW2_BROWSING_DATA_KINDS(0);
            for k in m["kinds"].as_array().into_iter().flatten().filter_map(Value::as_str) {
                kinds.0 |= match k {
                    "cookies" => COREWEBVIEW2_BROWSING_DATA_KINDS_COOKIES.0 | COREWEBVIEW2_BROWSING_DATA_KINDS_ALL_DOM_STORAGE.0,
                    "cache" => COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE.0 | COREWEBVIEW2_BROWSING_DATA_KINDS_CACHE_STORAGE.0,
                    "passwords" => COREWEBVIEW2_BROWSING_DATA_KINDS_PASSWORD_AUTOSAVE.0,
                    "forms" => COREWEBVIEW2_BROWSING_DATA_KINDS_GENERAL_AUTOFILL.0,
                    _ => 0,
                };
                if k == "history" {
                    let _ = a.db.0.execute("DELETE FROM hist WHERE last >= ?", [m["since"].as_i64().unwrap_or(0)]);
                }
            }
            let done = ClearBrowsingDataCompletedHandler::create(Box::new(move |x| { tell(r, Ok(json!(x.is_ok()))); Ok(()) }));
            if kinds.0 == 0 {
                let _ = done.Invoke(S_OK);
            } else {
                q.or_tell(profile(a).and_then(|p| p.ClearBrowsingDataInTimeRange(kinds, m["since"].as_f64().unwrap_or(0.0), crate::db::now() as f64 + 60.0, &done)));
            }
        }
        _ => return false,
    }
    true
}

/// Developer tools and the Lab.
unsafe fn lab(q: &Ask, c: &str) -> bool {
    let (a, m, r) = (q.a, &q.m, q.r.clone());
    match c {
        "procs" => q.or_tell(dev::processes(a, r)),
        "endproc" => {
            let pid = m["pid"].as_u64().unwrap_or(0) as u32;
            q.reply(json!(dev::is_page(a, pid) && dev::end(pid)));
        }
        "stats" => q.reply(a.lab.stats(&dev::pids(a))),
        "gpu" => answer(r, lab::gpu),
        "care" => { let (level, why) = care::risk(&q.s("act"), &m["f"], &q.s("key")); q.reply(json!([level, why])) }
        "next" => q.reply(beat::next_run(&m["flow"])),
        "models" => {
            let own: Vec<_> = m["servers"].as_array().into_iter().flatten().filter_map(|x| Some((x["id"].as_str()?.to_string(), x["base"].as_str()?.to_string()))).map(|(id, base)| { let key = lab::key_for(&a.db, &id, &base); (id, base, key) }).collect();
            answer(r, move || lab::models(own))
        }
        "ai" => { let key = lab::key_for(&a.db, &q.s("srv"), &q.s("base")); a.lab.chat(&q.s("id"), &q.s("base"), key, m["body"].clone()) }
        "aistop" => a.lab.stop_chat(&q.s("id")),
        "keyset" => q.result(lab::set_key(&a.db, &q.s("srv"), &q.s("base"), &q.s("key")).map(|_| json!(true))),
        "keyhas" => q.reply(json!(lab::key_for(&a.db, &q.s("srv"), &q.s("base")).is_some())),
        "http" => { let m = m.clone(); outcome(r, move || lab::http(&m)) }
        "write" => q.result(lab::write(&q.s("path"), &q.s("text"), m["append"] == true).map(|_| json!(true))),
        "run" => {
            let (id, cmd, cwd) = (q.s("id"), q.s("cmd"), q.s("cwd"));
            let input = m["input"].as_str().map(String::from);
            // Leave the WebView callback before opening a modal Windows dialog.
            on_ui(move |app| {
                let result = confirm_command(app, &cmd, &cwd, input.as_deref())
                    .and_then(|_| app.lab.start(&id, &cmd, &cwd, input)).map(|_| Value::Null);
                tell(r, result);
            });
        }
        "kill" => a.lab.stop(&q.s("id")),
        "running" => q.reply(json!(a.lab.running())),
        _ => return false,
    }
    true
}

fn find(a: &App, wv: &ICoreWebView2, step: &str, q: &str) -> Result<()> {
    unsafe {
        let f = wv.cast::<ICoreWebView2_28>()?.Find()?;
        match step {
            "next" => f.FindNext(),
            "prev" => f.FindPrevious(),
            "stop" => f.Stop(),
            _ => {
                f.Stop()?;
                let o = a.env.get().ok_or(E_POINTER)?.cast::<ICoreWebView2Environment15>()?.CreateFindOptions()?;
                o.SetFindTerm(&HSTRING::from(q))?;
                o.SetShouldHighlightAllMatches(true)?;
                o.SetSuppressDefaultFindDialog(true)?;
                f.Start(&o, &FindStartCompletedHandler::create(Box::new(|_| Ok(()))))
            }
        }
    }
}

/// Gives cookies that were never sealed to the running engine. Returns how many it took.
unsafe fn put_cookies(a: &App, list: &[Value]) -> usize {
    // The profile of the pages, not the one the interface lives in.
    let Ok(m) = profile(a).and_then(|p| p.cast::<ICoreWebView2Profile5>()?.CookieManager()) else { return 0 };
    list.iter().filter(|c| (|| -> Result<()> {
        let t = |k: &str| HSTRING::from(c[k].as_str().unwrap_or(""));
        let k = m.CreateCookie(&t("name"), &t("value"), &t("host"), &t("path"))?;
        let secure = c["secure"] == true;
        k.SetExpires(c["end"].as_f64().unwrap_or(-1.0))?;
        k.SetIsSecure(secure)?;
        k.SetIsHttpOnly(c["http"] == true)?;
        k.SetSameSite(match c["same"].as_i64() { Some(2) => COREWEBVIEW2_COOKIE_SAME_SITE_KIND_STRICT, Some(0) if secure => COREWEBVIEW2_COOKIE_SAME_SITE_KIND_NONE, _ => COREWEBVIEW2_COOKIE_SAME_SITE_KIND_LAX })?;
        m.AddOrUpdateCookie(&k)
    })().is_ok()).count()
}
