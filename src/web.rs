//! The web engine: starting it, making views, and the profiles they live in.
use crate::{block, danger, emit, extra, lab, on_ui, prefs::{apply_prefs, CLEAN}, shell::{events, interface}, App};
use serde_json::{json, Value};
use std::{
    cell::{Cell, RefCell},
    rc::Rc,
    sync::atomic::Ordering,
    time::Duration,
};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{
    core::{Error, Interface, Result, BOOL, HSTRING, PWSTR},
    Win32::{Foundation::*, System::Com::IStream, UI::Shell::SHCreateMemStream},
    UI::Composition::{CompositionRoundedRectangleGeometry, ContainerVisual},
};

pub const HOME: &str = "https://ship.local/";

pub struct View {
    pub comp: ICoreWebView2CompositionController,
    pub base: ICoreWebView2Controller,
    pub wv: ICoreWebView2,
    pub rect: Cell<RECT>,
}

pub struct Pane {
    pub view: Rc<View>,
    pub holder: ContainerVisual,
    pub inner: ContainerVisual,
    pub shape: CompositionRoundedRectangleGeometry,
    pub shown: Cell<bool>,
    /// Counts visibility changes, so a late "now hide it" can tell it is out of date.
    pub epoch: Cell<u32>,
    /// Address of the document being loaded, which must never be blocked as an ad.
    pub nav: RefCell<String>,
    pub script: RefCell<Option<String>>,
    /// The colour the page itself is painted on, when it has one.
    pub ground: Cell<Option<i32>>,
    /// The tools for YouTube are in this tab.
    pub tube: Cell<bool>,
    /// The engine's name for those tools, to take them back.
    pub tubed: RefCell<Option<String>>,
    pub lesson: Cell<bool>,
    pub blocked: Cell<u32>,
    pub private: bool,
    /// Host this private page may open without encryption, because the user said so.
    pub plain: RefCell<String>,
    /// The address was changed to https by Shifter.
    pub raised: Cell<bool>,
    /// When it was last looked at, whether it is loading, asleep, or held at low memory usage.
    pub seen: Cell<std::time::Instant>,
    pub busy: Cell<bool>,
    pub asleep: Cell<bool>,
    pub low: Cell<bool>,
    /// The user has typed something here that is still in its field.
    pub typed: Cell<bool>,
    /// Its process was ended to free memory. The view stays, and with it the way back, the way forward and the place on the page.
    pub freed: Cell<bool>,
    /// The last thing pressed on the page, and the site that was caught opening windows nobody asked for.
    pub press: RefCell<Option<Press>>,
    pub pushy: RefCell<String>,
}

/// What the user pressed: the other page it links to, whether it is made for pressing, and whether it has opened a window already.
pub struct Press {
    pub to: String,
    pub hand: bool,
    pub menu: bool,
    pub used: bool,
    pub at: std::time::Instant,
}

pub fn read(f: impl FnOnce(*mut PWSTR) -> Result<()>) -> String {
    let mut p = PWSTR::null();
    match f(&mut p) {
        Ok(()) => take_pwstr(p),
        Err(_) => String::new(),
    }
}

pub fn flag(f: impl FnOnce(*mut BOOL) -> Result<()>) -> bool {
    let mut b = BOOL(0);
    f(&mut b).is_ok() && b.as_bool()
}

pub fn stream(bytes: &[u8]) -> Option<IStream> {
    unsafe { SHCreateMemStream(Some(bytes)) }
}

/// Every item of one of the engine's lists.
macro_rules! every {
    ($list:expr) => {{
        let (list, mut n) = (&$list, 0);
        list.Count(&mut n)?;
        (0..n).map(|i| list.GetValueAtIndex(i)).collect::<windows::core::Result<Vec<_>>>()?
    }};
}
pub(crate) use every;

pub fn later(ms: u64, f: impl FnOnce(&'static App) + Send + 'static) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(ms));
        on_ui(f);
    });
}

pub fn start(a: &'static App, url: String) -> Result<()> {
    unsafe {
        let profile = a.home.join("web");
        std::fs::create_dir_all(&profile).map_err(|_| Error::from_hresult(E_ACCESSDENIED))?;
        let o = CoreWebView2EnvironmentOptions::default();
        o.set_are_browser_extensions_enabled(true);
        o.set_scroll_bar_style(COREWEBVIEW2_SCROLLBAR_STYLE_FLUENT_OVERLAY);
        // Shifter's own tabs and lists replace these; leaving them out saves memory.
        // One engine serves every window, and refuses a second set of switches.
        let few = if light(a) { " --renderer-process-limit=4 --process-per-site" } else { "" };
        // The engine keeps one empty page process in reserve; Shifter does without it.
        // Told that its window is covered, the engine stops drawing and does not always begin again: a frozen interface, or
        // only the glass behind it. Shifter knows itself what is on screen and rests what is not.
        let args = format!("--disable-features=CalculateNativeWinOcclusion,SpareRendererForSitePerProcess,msEdgeShopping,msWebOOUI,msPdfOOUI --autoplay-policy=no-user-gesture-required --force-webrtc-ip-handling-policy=default_public_interface_only --enable-features=msWebView2EnableDraggableRegions{few}");
        let args = if crate::many::open(&a.class).len() > 1 { a.db.get("engine").and_then(|v| v.as_str().map(String::from)).unwrap_or(args) } else { let _ = a.db.set("engine", &json!(args)); args };
        o.set_additional_browser_arguments(args);
        let o: ICoreWebView2EnvironmentOptions = o.into();
        let done = CreateCoreWebView2EnvironmentCompletedHandler::create(Box::new(move |r, env| {
            let env = match (r, env) {
                (Ok(()), Some(e)) => e,
                (r, _) => crate::fatal(&say!("WebView2 couldn't run. {}", "WebView2 không chạy được. {}", r.err().map(|e| e.to_string()).unwrap_or_default())),
            };
            let _ = a.env.set(env);
            usual(a)?;
            create(a, a.comp.ui.clone(), Home::Shifter, Box::new(move |v| interface(a, v, url)))
        }));
        CreateCoreWebView2EnvironmentWithOptions(None, &HSTRING::from(profile.as_path()), &o, &done)?;
    }
    if crate::many::open(&a.class).len() == 1 { extra::forget_private(&a.home); }
    load_filters(a, false);
    Ok(())
}

/// Takes hold of the profile the user's pages live in. The interface has another one, so that no extension
/// can reach the page that commands this computer. The profile only answers while a view of it lives, so this
/// empty one stays, asleep.
fn usual(a: &'static App) -> Result<()> {
    unsafe {
        a.env.get().unwrap().CreateCoreWebView2Controller(a.hwnd, &CreateCoreWebView2ControllerCompletedHandler::create(Box::new(move |r, c| {
            r?;
            let c = c.ok_or(E_POINTER)?;
            let wv = c.CoreWebView2()?;
            let p: ICoreWebView2Profile = wv.cast::<ICoreWebView2_13>()?.Profile()?;
            let prefs = a.db.get("prefs").unwrap_or(Value::Null);
            CLEAN.store(prefs["clean"] != false, Ordering::Relaxed);
            apply_prefs(&p, &prefs)?;
            c.SetIsVisible(false)?;
            let _ = wv.cast::<ICoreWebView2_19>()?.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW);
            let _ = wv.cast::<ICoreWebView2_3>()?.TrySuspend(None);
            let _ = a.usual.set((c, p));
            Ok(())
        })))
    }
}

pub fn load_filters(a: &App, force: bool) {
    let bad = a.home.join("danger.bin");
    if let Ok(b) = std::fs::read(&bad) { a.danger.borrow_mut().load(&b); }
    if force || !block::is_fresh(&bad) {
        // A failure is silent: the old list stays, and the next start tries again.
        std::thread::spawn(move || if let Ok(b) = danger::refresh(&bad) { on_ui(move |app| app.danger.borrow_mut().load(&b)) });
    }
    let cache = a.home.join("filters.bin");
    let ready = |app: &App, bytes: &[u8]| {
        let ok = block::load(bytes).map(|e| *app.engine.borrow_mut() = Some(e)).is_some();
        emit(json!({"t": "filters", "ok": ok}));
        ok
    };
    let cached = std::fs::read(&cache).is_ok_and(|b| ready(a, &b));
    if cached && !force && block::is_fresh(&cache) {
        return;
    }
    std::thread::spawn(move || {
        let r = block::refresh(&cache);
        on_ui(move |app| match r {
            Ok(b) => { ready(app, &b); }
            Err(e) => emit(json!({"t": "filters", "ok": cached, "err": e})),
        });
    });
}

/// Whether Shifter should spare this computer: the user's choice, or a small machine.
pub fn light(a: &App) -> bool {
    match a.db.get("settings").and_then(|s| s["perf"].as_str().map(String::from)).as_deref() {
        Some("lite") => true,
        Some("full") => false,
        _ => { let (cores, ram) = lab::machine(); cores <= 2 || ram < 6_500_000_000 }
    }
}

/// Which profile a view lives in. Extensions, cookies and permissions of one are unknown to the others.
#[derive(PartialEq)]
pub enum Home { Usual, Private, Shifter }

pub fn create(a: &'static App, visual: ContainerVisual, home: Home, then: Box<dyn FnOnce(Rc<View>) -> Result<()>>) -> Result<()> {
    unsafe {
        let env: ICoreWebView2Environment3 = a.env.get().unwrap().cast()?;
        let done = CreateCoreWebView2CompositionControllerCompletedHandler::create(Box::new(move |r, c| {
                r?;
                let comp = c.ok_or(E_POINTER)?;
                comp.SetRootVisualTarget(&visual)?;
                let base: ICoreWebView2Controller = comp.cast()?;
                let c3: ICoreWebView2Controller3 = base.cast()?;
                c3.SetBoundsMode(COREWEBVIEW2_BOUNDS_MODE_USE_RAW_PIXELS)?;
                c3.SetShouldDetectMonitorScaleChanges(false)?;
                c3.SetRasterizationScale(a.scale())?;
                let view = Rc::new(View { wv: base.CoreWebView2()?, comp, base, rect: Default::default() });
                events(a, &view)?;
                then(view)
            }));
        if home != Home::Usual {
            let (env, o) = extra::own_controller(&env, home == Home::Private)?;
            return env.CreateCoreWebView2CompositionControllerWithOptions(a.hwnd, &o, &done);
        }
        env.CreateCoreWebView2CompositionController(a.hwnd, &done)
    }
}

pub fn shutdown(a: &App) {
    for id in a.lab.running() {
        a.lab.stop(&id);
    }
    let _ = a.db.set("blocked", &json!(a.blocked.get()));
    let panes: Vec<_> = a.panes.borrow_mut().drain().collect();
    unsafe {
        for (_, p) in panes {
            let _ = p.view.base.Close();
        }
        if let Some(ui) = a.ui.get() {
            let _ = ui.base.Close();
        }
    }
}
