#![windows_subsystem = "windows"]
//! Start-up and the state everything shares. Pages and the interface are separate web views composed
//! into one window.
#[macro_use]
mod words;
mod alive;
mod beat;
mod block;
mod browsers;
mod care;
mod command;
mod comp;
mod danger;
mod db;
mod dev;
mod down;
mod ext;
mod extra;
mod import;
mod lab;
mod many;
mod marks;
mod page;
mod prefs;
mod renew;
mod reply;
mod setup;
mod shell;
mod sum;
mod system;
mod tube;
mod web;
mod window;

use serde_json::Value;
use std::{
    cell::{Cell, OnceCell, RefCell},
    collections::HashMap,
    path::{Path, PathBuf},
    rc::Rc,
    sync::{atomic::{AtomicIsize, Ordering}, Mutex},
};
use web::{Pane, View};
use window::{wndproc, Drops, FRAME};
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use windows::{
    core::*,
    Win32::{
        Foundation::*,
        Graphics::{Dwm::*, Gdi::*},
        System::{DataExchange::COPYDATASTRUCT, LibraryLoader::GetModuleHandleW, Ole::*, Threading::*, WinRT::*},
        UI::{Controls::*, HiDpi::*, WindowsAndMessaging::*},
    },
};

pub struct App {
    pub hwnd: HWND,
    pub home: PathBuf,
    /// Which person and which window this is; `base` holds the data of the first person.
    pub who: many::Who,
    pub base: PathBuf,
    pub root: String,
    pub class: String,
    pub comp: comp::Comp,
    pub db: db::Db,
    /// How many runs in a row ended suddenly, and what had to be done to the data.
    pub died: (u32, Option<String>),
    pub lab: lab::Lab,
    pub env: OnceCell<ICoreWebView2Environment>,
    pub ui: OnceCell<Rc<View>>,
    /// The profile of ordinary pages, and the empty view that keeps it.
    pub usual: OnceCell<(ICoreWebView2Controller, ICoreWebView2Profile)>,
    pub panes: RefCell<HashMap<String, Rc<Pane>>>,
    pub engine: RefCell<Option<adblock::Engine>>,
    /// Hosts where the user turned blocking off.
    pub trusted: RefCell<Vec<String>>,
    pub danger: RefCell<danger::Danger>,
    /// The ground of each site seen since the start, to wait on while its next page loads.
    pub grounds: RefCell<HashMap<String, i32>>,
    pub blocked: Cell<u64>,
    /// A menu or the address bar is open: every click belongs to the interface.
    pub cover: Cell<bool>,
    /// The page floating over another one, whose clicks go to the interface meanwhile.
    pub front: RefCell<Option<String>>,
    /// Whether strokes with the right button are on, and the one being drawn: start message, last turn, path so far.
    pub strokes: Cell<bool>,
    pub stroke: RefCell<Option<(WPARAM, POINT, POINT, String)>>,
    /// Interface pieces floating above pages.
    pub solid: RefCell<Vec<RECT>>,
    pub full: RefCell<Option<String>>,
    pub placement: Cell<WINDOWPLACEMENT>,
    pub hover: RefCell<Option<Rc<View>>>,
    pub capture: RefCell<Option<Rc<View>>>,
    pub focus: RefCell<Option<Rc<View>>>,
    pub downloads: RefCell<HashMap<i64, down::Down>>,
    /// Videos being saved from YouTube.
    pub tubes: tube::Jobs,
    /// Closed pages that still have a file on its way.
    pub staying: RefCell<HashMap<String, Rc<web::Pane>>>,
    /// Downloads whose file is getting its name.
    pub ending: RefCell<HashMap<i64, ICoreWebView2DownloadOperation>>,
    pub next: Cell<i64>,
    /// Closing the window keeps Shifter running for its schedules.
    pub stay: Cell<bool>,
    pub hidden: Cell<bool>,
    pub told_to_close: Cell<bool>,
    pub max: Cell<bool>,
    pub tray: Cell<bool>,
    /// The page notification on show: which page, and what to tell it when clicked.
    pub noted: RefCell<Option<(String, ICoreWebView2Notification)>>,
    /// Why the window fills the screen: 1 the user, 2 a page's video, 4 an exam.
    pub wide: Cell<u8>,
    pub exam: Cell<bool>,
    /// The pointer is over the maximise button, which Windows treats as part of the frame.
    pub frame: Cell<bool>,
    pub pressed: Cell<bool>,
    /// Shortcuts that fit the open page, told by the interface.
    pub keys: RefCell<std::collections::HashSet<String>>,
    /// Pictures listed last for the picker.
    pub pics: RefCell<Vec<PathBuf>>,
}

thread_local!(static APP: Cell<Option<&'static App>> = const { Cell::new(None) });
type Job = Box<dyn FnOnce(&'static App) + Send>;
static JOBS: Mutex<Vec<Job>> = Mutex::new(vec![]);
static HWND_UI: AtomicIsize = AtomicIsize::new(0);
pub const WM_JOBS: u32 = WM_APP + 1;
pub const WM_TRAY: u32 = WM_APP + 2;

/// The app, on the UI thread once it has started.
pub fn app() -> Option<&'static App> {
    APP.get()
}

pub fn run_jobs(a: &'static App) {
    // One at a time: a job may hand out messages itself, and the jobs behind it are then done from there.
    loop {
        let next = { let mut l = JOBS.lock().unwrap(); if l.is_empty() { None } else { Some(l.remove(0)) } };
        let Some(j) = next else { return };
        j(a);
    }
}

/// Queues work from any thread onto the UI thread.
pub fn on_ui(f: impl FnOnce(&'static App) + Send + 'static) {
    JOBS.lock().unwrap().push(Box::new(f));
    unsafe {
        let _ = PostMessageW(Some(HWND(HWND_UI.load(Ordering::Relaxed) as _)), WM_JOBS, WPARAM(0), LPARAM(0));
    }
}

/// Sends an event to the interface.
pub fn emit(v: Value) {
    if let Some(ui) = app().expect("called off the UI thread").ui.get() {
        unsafe {
            let _ = ui.wv.PostWebMessageAsJson(&HSTRING::from(v.to_string()));
        }
    }
}

pub fn host(url: &str) -> Option<&str> {
    let rest = url.split_once("://")?.1;
    let h = rest.split(['/', '?', '#']).next()?.rsplit('@').next()?;
    let h = h.strip_prefix("www.").unwrap_or(h);
    (!h.is_empty()).then_some(h)
}

/// Left in the file `dang-chay` when Windows itself ended Shifter.
pub const SIGNED_OUT: &str = "tat may";

fn fatal(text: &str) -> ! {
    unsafe {
        MessageBoxW(None, &HSTRING::from(text), w!("Shifter"), MB_ICONERROR);
    }
    std::process::exit(1)
}

fn main() {
    if let Err(e) = run() {
        fatal(&say!("Shifter couldn't start.\n{e}", "Shifter không khởi động được.\n{e}"));
    }
}

/// Data lives beside the program, so Shifter can be carried around. Where that folder cannot be written
/// (Program Files), it goes to the user's own folder.
fn home_for(dir: &Path, local: Option<PathBuf>) -> PathBuf {
    let beside = dir.join("data");
    let probe = beside.join(format!("ghi-thu-{}", std::process::id()));
    let fits = std::fs::create_dir_all(&beside).and_then(|_| std::fs::write(&probe, "")).is_ok();
    let _ = std::fs::remove_file(&probe);
    // Data already there is never left behind in silence: Shifter then reports that it cannot write.
    match local { Some(l) if !fits && !beside.join("ship.db").exists() => l.join("Shifter"), _ => beside }
}

unsafe fn make_window(class: &HSTRING) -> Result<HWND> {
    let module: HINSTANCE = GetModuleHandleW(None)?.into();
    RegisterClassExW(&WNDCLASSEXW {
        cbSize: size_of::<WNDCLASSEXW>() as u32,
        style: CS_DBLCLKS,
        lpfnWndProc: Some(wndproc),
        hInstance: module,
        hIcon: LoadIconW(Some(module), PCWSTR(1 as _)).unwrap_or_default(),
        lpszClassName: PCWSTR(class.as_ptr()),
        ..Default::default()
    });
    let hwnd = CreateWindowExW(WS_EX_NOREDIRECTIONBITMAP, class, &HSTRING::from("Shifter"), FRAME, CW_USEDEFAULT, CW_USEDEFAULT, 1440, 900, None, None, Some(module), None)?;
    let m = MARGINS { cxLeftWidth: -1, cxRightWidth: -1, cyTopHeight: -1, cyBottomHeight: -1 };
    DwmExtendFrameIntoClientArea(hwnd, &m)?;
    let _ = DwmSetWindowAttribute(hwnd, DWMWA_SYSTEMBACKDROP_TYPE, &DWMSBT_TRANSIENTWINDOW as *const _ as _, 4);
    let _ = DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, &DWMWCP_ROUND as *const _ as _, 4);
    Ok(hwnd)
}

/// Puts the window back where it was. Returns how to show it.
unsafe fn settle(a: &App, place: Option<&Value>) -> SHOW_WINDOW_CMD {
    let mut show = SW_SHOWNORMAL;
    if let Some([x, y, r, b, max]) = place.and_then(|v| v.as_array()).and_then(|v| <&[Value; 5]>::try_from(v.as_slice()).ok()) {
        let n = |v: &Value| v.as_i64().unwrap_or(0) as i32;
        let rc = RECT { left: n(x), top: n(y), right: n(r), bottom: n(b) };
        // Ignore a position on a monitor that is no longer there.
        if !MonitorFromRect(&rc, MONITOR_DEFAULTTONULL).is_invalid() {
            let _ = SetWindowPos(a.hwnd, None, rc.left, rc.top, rc.right - rc.left, rc.bottom - rc.top, SWP_NOZORDER | SWP_NOACTIVATE);
        }
        if max == true {
            a.max.set(true);
            show = SW_SHOWMAXIMIZED;
        }
    }
    show
}

fn run() -> Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if setup::run(&args) { return Ok(()); }
    let custom = std::env::var_os("SHIP_HOME").map(PathBuf::from);
    let trial = custom.is_some();
    // Each data folder is a Shifter of its own, with its own window.
    let who = many::Who::read(&args);
    let root = match custom.as_ref().and_then(|h| h.file_name()) { Some(n) => format!("ShipWindow-{}", n.to_string_lossy()), None => "ShipWindow".to_string() };
    let class = HSTRING::from(many::class(&root, &who));
    let base = custom.unwrap_or_else(|| home_for(std::env::current_exe().ok().as_deref().and_then(Path::parent).unwrap_or(Path::new("")), std::env::var_os("LOCALAPPDATA").map(PathBuf::from)));
    let home = who.home(&base);
    words::load(&base);
    many::stand_apart(&who);
    let restarted = args.first().is_some_and(|a| a == "--restarted");
    let quiet = args.iter().any(|a| a == "--hidden");
    let url = args.iter().find(|a| !a.starts_with("--")).cloned().unwrap_or_default();

    unsafe {
        let lock = CreateMutexW(None, false, &HSTRING::from(format!("{class}Lock")))?;
        // After an import restart the old window is still closing: wait for it instead of joining it.
        if WaitForSingleObject(lock, if restarted { 15000 } else { 0 }) == WAIT_TIMEOUT {
            if let Ok(w) = FindWindowW(&class, None) {
                let _ = AllowSetForegroundWindow(u32::MAX);
                let d = COPYDATASTRUCT { dwData: 0, cbData: url.len() as u32, lpData: url.as_ptr() as _ };
                SendMessageW(w, WM_COPYDATA, None, Some(LPARAM(&d as *const _ as isize)));
            }
            return Ok(());
        }
        std::fs::create_dir_all(&home).map_err(|_| Error::from_hresult(E_ACCESSDENIED))?;
        let crash = home.join("crash.txt");
        std::panic::set_hook(Box::new(move |e| _ = std::fs::write(&crash, format!("Shifter {}, at {}\n{e}\n{}", env!("CARGO_PKG_VERSION"), db::now(), std::backtrace::Backtrace::force_capture()))));
        // Gone after a proper close. Still here means the last run ended suddenly; it holds how many in a row did.
        let mark = home.join("dang-chay");
        let left = std::fs::read_to_string(&mark).ok().filter(|_| who.win == 0);
        let signed_out = left.as_deref() == Some(SIGNED_OUT);
        let died = left.filter(|_| !signed_out).map_or(0, |s| s.trim().parse::<u32>().unwrap_or(0) + 1);
        if died >= 2 && renew::back(&home) { many::again(true); return Ok(()); }
        let (db, told) = db::Db::open_home(&home, died > 0).unwrap_or_else(|e| fatal(&say!("Couldn't open the data at {}\n{e}", "Không mở được dữ liệu ở {}\n{e}", home.display())));
        let copy = home.clone();
        if who.win == 0 {
            let _ = std::fs::write(&mark, died.to_string());
            std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_secs(90)); let _ = std::fs::write(copy.join("dang-chay"), "0"); let _ = db::back_up(&copy); renew::settle(); });
        }
        let profile = home.join("web");
        import::seed_key(&profile);
        if who.win == 0 { import::pending(&db, &home); }

        SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2)?;
        OleInitialize(None)?;
        let _queue = CreateDispatcherQueueController(DispatcherQueueOptions {
            dwSize: size_of::<DispatcherQueueOptions>() as u32,
            threadType: DQTYPE_THREAD_CURRENT,
            apartmentType: DQTAT_COM_NONE,
        })?;
        let hwnd = make_window(&class)?;
        HWND_UI.store(hwnd.0 as isize, Ordering::Relaxed);

        let get = |k: &str| db.get(k);
        let (place, trusted, blocked) = (get(&who.key("window")), get("trusted"), get("blocked"));
        let a: &'static App = Box::leak(Box::new(App {
            hwnd,
            home,
            class: class.to_string(),
            who,
            base,
            root,
            comp: comp::Comp::new(hwnd)?,
            db,
            died: (died, told),
            lab: Default::default(),
            env: OnceCell::new(),
            ui: OnceCell::new(),
            usual: OnceCell::new(),
            panes: Default::default(),
            engine: RefCell::new(None),
            trusted: RefCell::new(trusted.and_then(|v| serde_json::from_value(v).ok()).unwrap_or_default()),
            blocked: Cell::new(blocked.and_then(|v| v.as_u64()).unwrap_or(0)),
            danger: Default::default(),
            grounds: Default::default(),
            cover: Cell::new(false),
            solid: Default::default(),
            full: RefCell::new(None),
            placement: Default::default(),
            hover: RefCell::new(None),
            capture: RefCell::new(None),
            focus: RefCell::new(None),
            downloads: Default::default(),
            tubes: Default::default(),
            staying: Default::default(),
            ending: Default::default(),
            next: Cell::new(1),
            stay: Cell::new(quiet),
            hidden: Cell::new(quiet),
            told_to_close: Cell::new(false),
            max: Cell::new(false),
            tray: Cell::new(false),
            noted: RefCell::new(None),
            wide: Cell::new(0),
            exam: Cell::new(false),
            frame: Cell::new(false),
            pressed: Cell::new(false),
            keys: Default::default(),
            front: Default::default(),
            strokes: Cell::new(false),
            stroke: Default::default(),
            pics: Default::default(),
        }));
        APP.set(Some(a));
        // A trial copy with data of its own leaves Windows alone.
        if !trial && a.who.win == 0 { let first = a.db.get("known").is_none(); if first { let _ = a.db.set("known", &true.into()); } setup::settle_in(first); }
        if let Some(n) = many::name(a) { let _ = SetWindowTextW(hwnd, &HSTRING::from(format!("Shifter, {n}"))); }
        // Must run after the app exists, so the frame is computed by our own handler.
        let _ = SetWindowPos(hwnd, None, 0, 0, 0, 0, SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER);
        let show = settle(a, place.as_ref());
        let drops: IDropTarget = Drops { over: RefCell::new(None), data: RefCell::new(None) }.into();
        RegisterDragDrop(hwnd, &drops)?;
        web::start(a, url)?;
        beat::start();
        if a.who.win == 0 { many::restore(a, signed_out || a.died.0 == 1 || a.db.get("reopen").is_some()); let _ = a.db.drop("reopen"); }
        if quiet { system::notify(a, "", "") } else { let _ = ShowWindow(hwnd, show); }

        let mut m = MSG::default();
        while GetMessageW(&mut m, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&m);
            DispatchMessageW(&m);
        }
        let _ = ReleaseMutex(lock);
    }
    Ok(())
}

#[test]
fn picks_a_home() {
    let t = std::env::temp_dir().join(format!("shifter-nha-{}", std::process::id()));
    let (ok, no, local) = (t.join("mang-theo"), t.join("khong-ghi"), t.join("local"));
    std::fs::create_dir_all(&ok).unwrap();
    std::fs::write(&no, "").unwrap(); // a file where a folder should be: nothing can be written in it
    assert_eq!(home_for(&ok, Some(local.clone())), ok.join("data"));
    assert_eq!(std::fs::read_dir(ok.join("data")).unwrap().count(), 0);
    assert_eq!(home_for(&no, Some(local.clone())), local.join("Shifter"));
    std::fs::remove_dir_all(&t).unwrap();
}

#[test]
fn finds_hosts() {
    assert_eq!(host("https://www.youtube.com/watch?v=1"), Some("youtube.com"));
    assert_eq!(host("http://me@localhost:3000"), Some("localhost:3000"));
    assert_eq!(host("about:blank"), None);
}
