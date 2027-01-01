//! Pages: where they sit, how they come and go, and everything they report.
use crate::{
    block,
    comp::{Rect, Tongue},
    dev, emit, extra, host,
    prefs::{backdrop, private_prefs, theme_ground, BLACK_ON, CLEAN, OLED, WHITE},
    shell::resized,
    web::{create, flag, later, light, read, Home, Pane, Press},
    words, App,
};
use serde_json::{json, Value};
use std::{cell::Cell, rc::Rc, sync::atomic::Ordering};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{
    core::{h, w, Interface, Result, HSTRING},
    Win32::{Foundation::*, UI::Input::KeyboardAndMouse::*},
};
use windows_numerics::{Vector2, Vector3};

const ERROR_JS: &str = include_str!("../ui/error.js");
const PAGE_JS: &str = include_str!("../ui/page.js");
const CLASS_JS: &str = include_str!("../ui/class.js");
const YOUTUBE_JS: &str = concat!(include_str!("../ui/smooth.js"), "\n", include_str!("../ui/youtube.js"));

pub fn round(p: &Pane, r: f32) -> Result<()> {
    p.shape.SetCornerRadius(Vector2 { X: r, Y: r })
}

/// Moves a page to its place, over `ms` milliseconds when it is on screen.
pub fn place(a: &App, id: &str, p: &Pane, r: RECT, ms: i64) -> Result<()> {
    let old = p.view.rect.replace(r);
    if old == r {
        return Ok(());
    }
    let (at, size) = (Vector3 { X: r.left as f32, Y: r.top as f32, Z: 0.0 }, Vector2 { X: (r.right - r.left) as f32, Y: (r.bottom - r.top) as f32 });
    if ms > 0 && p.shown.get() {
        // A page that gets smaller keeps its size until its frame has closed in on it, so no bare strip shows beside it.
        let (w, h) = (old.right - old.left, old.bottom - old.top);
        if size.X as i32 >= w && size.Y as i32 >= h { unsafe { p.view.base.SetBounds(r)? }; } else {
            let id = id.to_string();
            later(ms as u64, move |app| if let Some(p) = app.panes.borrow().get(&id) { if p.view.rect.get() == r { unsafe { let _ = p.view.base.SetBounds(r); } } });
        }
        a.comp.slide(&p.holder, None, at, ms)?;
        a.comp.grow(&p.holder, size, ms)
    } else {
        unsafe { p.view.base.SetBounds(r)? };
        p.holder.StopAnimation(h!("Offset"))?;
        p.holder.StopAnimation(h!("Size"))?;
        p.holder.SetOffset(at)?;
        p.holder.SetSize(size)
    }
}

/// Whether the page is playing sound.
pub fn loud(p: &Pane) -> bool { p.view.wv.cast::<ICoreWebView2_8>().is_ok_and(|w| flag(|b| unsafe { w.IsDocumentPlayingAudio(b) })) }

/// Whether a page may sit at low memory usage: off-screen (or minimised) and silent, not loading or freed.
fn should_low_memory(shown: bool, minimised: bool, loud: bool, busy: bool, freed: bool) -> bool {
    !freed && !loud && !busy && (!shown || minimised)
}

/// Switches a page's WebView2 memory target level when it differs from the last applied level.
pub fn set_memory(p: &Pane, low: bool) {
    if p.low.get() == low { return; }
    let level = if low { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
    if p.view.wv.cast::<ICoreWebView2_19>().and_then(|m| unsafe { m.SetMemoryUsageTargetLevel(level) }).is_ok() {
        p.low.set(low);
    }
}

/// How long a page stays drawn after it left the screen. Going back and forth between tabs then finds it whole, not blank.
const WARM: u64 = 12_000;

/// Shows or hides a page within `ms`; `dir` is the side it comes from.
fn show(a: &'static App, id: &str, p: &Rc<Pane>, on: bool, dir: f32, covered: bool, ms: i64) -> Result<()> {
    if p.shown.replace(on) == on {
        return Ok(());
    }
    p.seen.set(std::time::Instant::now());
    p.asleep.set(false);
    p.typed.set(false);
    let epoch = p.epoch.get() + 1;
    p.epoch.set(epoch);
    unsafe {
        if on {
            p.view.base.SetIsVisible(true)?;
            set_memory(p, false);
            p.holder.SetIsVisible(true)?;
            let kids = a.comp.pages.Children()?;
            kids.Remove(&p.holder)?;
            kids.InsertAtTop(&p.holder)?;
            a.comp.fade(&p.inner, Some(if ms > 0 { 0.0 } else { 1.0 }), 1.0, ms.max(1))?;
            a.comp.slide(&p.inner, Some(Vector3 { X: 0.0, Y: if ms > 0 { dir * 10.0 } else { 0.0 }, Z: 0.0 }), Vector3::default(), ms.max(1))?;
        } else {
            // Under another page it stays whole until that one has come in: two half-seen pages would let the light glass through.
            if !covered { a.comp.fade(&p.inner, None, 0.0, (ms / 2).max(1))?; }
            let (id, gone) = (id.to_string(), if covered { ms + 60 } else { ms / 2 + 10 } as u64);
            let same = move |app: &App, id: &str| app.panes.borrow().get(id).filter(|p| p.epoch.get() == epoch).cloned();
            let i = id.clone();
            later(gone, move |app| if let Some(p) = same(app, &i) { let _ = p.holder.SetIsVisible(false); });
            later(gone + if light(a) { 0 } else { WARM }, move |app| {
                let Some(p) = same(app, &id) else { return };
                let _ = p.view.base.SetIsVisible(false);
                if should_low_memory(p.shown.get(), SMALL.get(), loud(&p), p.busy.get(), p.freed.get()) {
                    set_memory(&p, true);
                }
            });
        }
    }
    Ok(())
}

thread_local!(static SMALL: Cell<bool> = const { Cell::new(false) });
/// With the window minimised, the open pages rest like any hidden tab; one that plays sound goes on.
pub fn minimised(a: &'static App, on: bool) {
    if SMALL.replace(on) == on { return; }
    let rest = |a: &App, on: bool| for p in a.panes.borrow().values().filter(|p| p.shown.get() && !p.freed.get() && !(on && loud(p))) {
        unsafe { let _ = p.view.base.SetIsVisible(!on); }
        set_memory(p, on);
    };
    if on { later(WARM, move |a| if SMALL.get() { rest(a, true) }) } else { rest(a, false) }
}

/// Adjusts memory mode when background or minimised audio starts or stops.
fn audio_changed(id: &str, p: &Rc<Pane>, on: bool) {
    if p.freed.get() { return; }
    p.seen.set(std::time::Instant::now());
    if on {
        p.asleep.set(false);
        set_memory(p, false);
    } else if !p.shown.get() || SMALL.get() {
        let epoch = p.epoch.get();
        let id = id.to_string();
        // Wait WARM before lowering so short gaps between tracks never thrash memory mode.
        later(WARM, move |app| {
            let Some(p) = app.panes.borrow().get(&id).filter(|p| p.epoch.get() == epoch).cloned() else { return };
            if should_low_memory(p.shown.get(), SMALL.get(), loud(&p), p.busy.get(), p.freed.get()) {
                unsafe { let _ = p.view.base.SetIsVisible(false); }
                set_memory(&p, true);
            }
        });
    }
}

/// Gives back the memory of pages nobody looks at. A process that also draws something else stays, so such a page is closed instead.
pub fn free(a: &'static App, ids: Vec<String>) {
    let done = move |own: Vec<(u32, Vec<u32>)>| {
        let panes: Vec<_> = ids.iter().filter_map(|id| Some((id.clone(), a.panes.borrow().get(id).cloned()?))).filter(|(_, p)| !p.shown.get() && !p.freed.get()).collect();
        let main = |p: &Pane| unsafe { let mut n = 0; p.view.wv.cast::<ICoreWebView2_20>().and_then(|w| w.FrameId(&mut n)).map(|_| n).unwrap_or(0) };
        let ours: Vec<u32> = panes.iter().map(|(_, p)| main(p)).collect();
        // A page can live in several processes: its frames from other sites have their own.
        let (alone, shared): (Vec<_>, Vec<_>) = own.iter().partition(|(_, tops)| tops.iter().all(|t| *t != 0 && ours.contains(t)));
        for ((id, p), frame) in panes.iter().zip(&ours) {
            let mine = |l: &[&(u32, Vec<u32>)]| l.iter().any(|(_, tops)| tops.contains(frame));
            match mine(&alone) && !mine(&shared) {
                true => p.freed.set(true),
                _ => { let gone = a.panes.borrow_mut().remove(id); if let Some(p) = gone { shut(a, id, &p); } }
            }
            emit(json!({"t": "rest", "id": id, "gone": true}));
        }
        for (pid, _) in alone.iter().filter(|(_, tops)| !tops.is_empty()) { dev::end(*pid); }
    };
    dev::drawn(a, Box::new(done));
}

/// A page whose process was ended starts again where it was.
fn wake(p: &Pane, url: &str) {
    p.freed.set(false);
    p.asleep.set(false);
    set_memory(p, false);
    p.seen.set(std::time::Instant::now());
    unsafe { let _ = if read(|x| p.view.wv.Source(x)) == url { p.view.wv.Reload() } else { p.view.wv.Navigate(&HSTRING::from(url)) }; }
}

pub fn open(a: &'static App, id: String, url: String, private: bool, then: Option<Box<dyn FnOnce(&Rc<Pane>)>>) -> Result<()> {
    let old = a.panes.borrow().get(&id).cloned();
    if let Some(p) = old { if p.freed.get() { wake(&p, &url); } return Ok(()); }
    let (holder, inner, shape) = a.comp.page_visual()?;
    let target = inner.clone();
    create(a, target, if private { Home::Private } else { Home::Usual }, Box::new(move |view| unsafe {
        let p = Rc::new(Pane {
            view,
            holder,
            inner,
            shape,
            shown: Cell::new(false),
            epoch: Cell::new(0),
            nav: Default::default(),
            script: Default::default(),
            ground: Default::default(),
            tube: Cell::new(false),
            tubed: Default::default(),
            lesson: Cell::new(false),
            blocked: Cell::new(0),
            private,
            plain: Default::default(),
            raised: Cell::new(false),
            seen: Cell::new(std::time::Instant::now()),
            busy: Cell::new(false),
            asleep: Cell::new(false),
            low: Cell::new(false),
            typed: Cell::new(false),
            freed: Cell::new(false),
            press: Default::default(),
            pushy: Default::default(),
        });
        events(a, &id, &p)?;
        if private {
            private_prefs(a, &p)?;
        }
        let zoom = a.db.get("prefs").and_then(|v| v["zoom"].as_f64()).unwrap_or(1.0);
        if zoom != 1.0 {
            p.view.base.SetZoomFactor(zoom)?;
        }
        p.view.base.SetIsVisible(false)?;
        backdrop(&p.view.base, host(&url).and_then(|h| a.grounds.borrow().get(h).copied()).unwrap_or_else(theme_ground))?;
        let size = a.client();
        p.view.base.SetBounds(RECT { left: 0, top: 0, right: size.right.max(800), bottom: size.bottom.max(600) })?;
        a.panes.borrow_mut().insert(id.clone(), p.clone());
        if let Some(f) = then {
            f(&p);
        }
        if !url.is_empty() {
            let _ = p.view.wv.Navigate(&HSTRING::from(url));
        }
        emit(json!({"t": "opened", "id": id}));
        Ok(())
    }))
}

/// The page that fills the screen, or none.
pub fn whole(a: &'static App, id: Option<String>) -> Result<()> {
    let on = id.is_some();
    // Nothing to do, and a page that is not on screen has nothing to say about it.
    if !on && a.full.borrow().is_none() && a.wide.get() & 2 == 0 { return Ok(()); }
    *a.full.borrow_mut() = id;
    let _ = a.comp.ui.SetIsVisible(!on);
    a.fullscreen(2, on);
    resized(a);
    emit(json!({"t": "full", "on": on}));
    Ok(())
}

pub fn shut(a: &'static App, id: &str, p: &Rc<Pane>) {
    // A page that goes while it fills the screen never says that it stopped filling it.
    if a.full.borrow().as_deref() == Some(id) { let _ = whole(a, None); }
    a.forget(&p.view);
    dev::forget(id);
    let _ = a.comp.pages.Children().and_then(|k| k.Remove(&p.holder));
    // A download stops with the view it came from, so that one stays, empty and unseen, until its files are here.
    if a.downloads.borrow().values().any(|d| d.pane == id) {
        unsafe { let _ = (p.view.base.SetIsVisible(false), p.view.wv.Navigate(w!("about:blank"))); }
        a.staying.borrow_mut().insert(id.to_string(), p.clone());
        return;
    }
    end(a, p);
}

/// Closes a view that only stayed for its downloads, once the last of them has ended.
pub fn unstay(a: &'static App, id: &str) {
    if a.downloads.borrow().values().any(|d| d.pane == id) { return; }
    let gone = a.staying.borrow_mut().remove(id);
    if let Some(p) = gone { end(a, &p); }
}

fn end(a: &'static App, p: &Pane) {
    unsafe { let _ = p.view.base.Close(); }
    let private = |l: &std::collections::HashMap<String, Rc<Pane>>| l.values().any(|x| x.private);
    if p.private && !private(&a.panes.borrow()) && !private(&a.staying.borrow()) { extra::forget_private(&a.home); }
}

fn px(v: &Value, s: f64) -> RECT {
    let n = |k: &str| v[k].as_f64().unwrap_or(0.0);
    RECT { left: (n("x") * s).round() as i32, top: (n("y") * s).round() as i32, right: ((n("x") + n("w")) * s).round() as i32, bottom: ((n("y") + n("h")) * s).round() as i32 }
}

/// `panes` lists every page on screen; all others are hidden.
pub fn layout(a: &'static App, m: &Value) {
    *a.front.borrow_mut() = m["front"].as_str().map(String::from);
    let s = a.scale();
    let want = m["panes"].as_array().cloned().unwrap_or_default();
    let dir = m["dir"].as_f64().unwrap_or(0.0) as f32;
    let (ms, come) = (m["ms"].as_i64().unwrap_or(0), m["come"].as_i64().unwrap_or(0));
    // Another tab came forward while a page filled the screen: the interface comes back, and the page leaves full screen too.
    let hidden = a.full.borrow().clone().filter(|id| !want.iter().any(|w| w["id"] == id.as_str()));
    if let Some(id) = hidden {
        if let Some(p) = a.panes.borrow().get(&id) { unsafe { let _ = p.view.wv.ExecuteScript(w!("document.exitFullscreen().catch(()=>{})"), None); } }
        let _ = whole(a, None);
    }
    let full = a.full.borrow().clone();
    let panes: Vec<_> = a.panes.borrow().iter().map(|(k, v)| (k.clone(), v.clone())).collect();
    let covered = want.len() == 1 && panes.iter().any(|(id, _)| want[0]["id"] == id.as_str());
    for (id, p) in panes {
        let w = want.iter().find(|w| w["id"] == id.as_str());
        if let Some(w) = w {
            if full.as_deref() != Some(&id) {
                let _ = round(&p, (w["r"].as_f64().unwrap_or(0.0) * s) as f32);
                let _ = place(a, &id, &p, px(w, s), ms);
            }
        }
        let _ = show(a, &id, &p, w.is_some(), dir, covered, come);
    }
}

/// Shows the open tab as a live piece of its page. False when that page is not there yet.
pub fn mirror(a: &App, m: &Value) -> bool {
    let page = m["id"].as_str().and_then(|id| a.panes.borrow().get(id).cloned());
    let v: Vec<f32> = m["v"].as_array().into_iter().flatten().filter_map(|v| v.as_f64()).map(|v| (v * a.scale()) as f32).collect();
    let (Some(p), &[x0, x, top, bottom, y0, y1, r, rt, rb, ft, fb, q]) = (page, v.as_slice()) else { let _ = a.comp.mirror(None); return false };
    a.comp.mirror(Some((&p.inner, Tongue { x0, x: x.round(), top: top.round(), bottom: bottom.round(), y0, y1, r, rt, rb, ft, fb, q }))).is_ok()
}

/// What floats above pages: `cover` for menus, `solid` for small pieces, `glass` for blurred panels.
pub fn over(a: &App, m: &Value) {
    let s = a.scale();
    let list = |k: &str| m[k].as_array().cloned().unwrap_or_default();
    a.cover.set(m["cover"] == true);
    *a.solid.borrow_mut() = list("solid").iter().map(|v| px(v, s)).collect();
    let glass = list("glass").into_iter().map(|v| {
        let r = px(&v, s);
        let rect = Rect { x: r.left as f32, y: r.top as f32, w: (r.right - r.left) as f32, h: (r.bottom - r.top) as f32, r: (v["r"].as_f64().unwrap_or(0.0) * s) as f32 };
        (v["k"].as_str().unwrap_or("").to_string(), rect)
    });
    let _ = a.comp.set_glass(glass.collect());
}

// ---------------------------------------------------------------- what pages report

fn kind(c: COREWEBVIEW2_WEB_RESOURCE_CONTEXT) -> &'static str {
    match c {
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT => "sub_frame",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_SCRIPT => "script",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_STYLESHEET => "stylesheet",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FONT => "font",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_MEDIA => "media",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_IMAGE => "image",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_XML_HTTP_REQUEST | COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FETCH => "xmlhttprequest",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_PING => "ping",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_WEBSOCKET => "websocket",
        _ => "other",
    }
}

fn is_trusted(a: &App, url: &str) -> bool {
    host(url).is_some_and(|h| a.trusted.borrow().iter().any(|t| t == h))
}

/// Whether a pack of Shifter's own features is added. Before anyone chose, all of them are.
fn packed(a: &App, k: &str) -> bool {
    a.db.get("settings").and_then(|s| s["packs"].as_array().map(|l| l.iter().any(|x| x == k))).unwrap_or(true)
}
/// The tools for YouTube are most of the code Shifter adds to pages, so a tab only gets them once it meets YouTube.
fn tube(a: &App, p: &Rc<Pane>, url: &str) -> Result<()> {
    if p.tube.get() || !host(url).is_some_and(is_tube) || !packed(a, "youtube") { return Ok(()) }
    p.tube.set(true);
    let js = format!("(()=>{{let SHIP_LITE={};const SHIP_PRIV={};{}\n{YOUTUBE_JS}\n}})()", a.comp.lite.get(), p.private, words::for_page());
    let w = Rc::downgrade(p);
    unsafe {
        p.view.wv.AddScriptToExecuteOnDocumentCreated(&HSTRING::from(js), &AddScriptToExecuteOnDocumentCreatedCompletedHandler::create(Box::new(move |_, id| {
            let Some(p) = w.upgrade() else { return Ok(()) };
            let old = p.tubed.replace(Some(id));
            if let Some(old) = old { let _ = p.view.wv.RemoveScriptToExecuteOnDocumentCreated(&HSTRING::from(old)); }
            Ok(())
        })))
    }
}
/// The light mode was turned on or off: the open video hears of it at once, and the next one starts with it.
pub fn lighter(a: &App, on: bool) {
    for p in a.panes.borrow().values().filter(|p| p.tube.replace(false)) {
        let _ = unsafe { p.view.wv.ExecuteScript(&HSTRING::from(format!("document.dispatchEvent(new CustomEvent('ship-lite',{{detail:{on}}}))")), None) };
        let _ = tube(a, p, "https://www.youtube.com/");
    }
}
/// The tools for the live classroom, given to a tab the first time it goes there.
fn lesson(a: &App, p: &Pane, url: &str) -> Result<()> {
    if p.lesson.get() || host(url) != Some(CLASSROOM) || !packed(a, "study") { return Ok(()) }
    p.lesson.set(true);
    let js = format!("(()=>{{{}\n{CLASS_JS}\n}})()", words::for_page());
    unsafe { p.view.wv.AddScriptToExecuteOnDocumentCreated(&HSTRING::from(js), None) }
}
const CLASSROOM: &str = "lophoc.hocmai.vn";
/// Every address the first line of youtube.js accepts.
fn is_tube(h: &str) -> bool {
    ["youtube.com", "youtube-nocookie.com"].iter().any(|t| h.strip_suffix(t).is_some_and(|rest| rest.is_empty() || rest.ends_with('.')))
}

fn events(a: &'static App, id: &str, p: &Rc<Pane>) -> Result<()> {
    unsafe {
        let wv = &p.view.wv;
        let s = wv.Settings()?;
        s.SetIsStatusBarEnabled(true)?;
        s.cast::<ICoreWebView2Settings6>()?.SetIsSwipeNavigationEnabled(true)?;
        let private = p.private;
        let boot = format!("(()=>{{{}\n{PAGE_JS}\n}})()", if private || CLEAN.load(Ordering::Relaxed) { "Object.defineProperty(Navigator.prototype,'globalPrivacyControl',{get:()=>true,configurable:true});\n" } else { "" });
        wv.AddScriptToExecuteOnDocumentCreated(&HSTRING::from(boot), None)?;
    }
    // Each reports one side of the page.
    for part in [blocking, moving, arrived, facts, state, windows, posts, asks, crate::down::watch] { part(a, id, p)?; }
    Ok(())
}

/// Ads, trackers and dangerous sites are answered here instead of by the network.
fn blocking(a: &'static App, id: &str, p: &Rc<Pane>) -> Result<()> {
    unsafe {
        let t = &mut 0i64;
        let wv = &p.view.wv;
        let private = p.private;
        // One filter for everything: registering contexts one by one makes WebView2 raise no event at all.
        wv.AddWebResourceRequestedFilter(w!("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
        let w = Rc::downgrade(p);
        let id2 = id.to_string();
        wv.add_WebResourceRequested(&WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
            let (Some(p), Some(args)) = (w.upgrade(), args) else { return Ok(()) };
            if private || CLEAN.load(Ordering::Relaxed) {
                let _ = args.Request()?.Headers()?.SetHeader(w!("Sec-GPC"), w!("1"));
            }
            let url = read(|x| args.Request()?.Uri(x));
            let page = p.nav.borrow();
            if url == *page {
                return Ok(());
            }
            let refuse = || args.SetResponse(&a.env.get().unwrap().CreateWebResourceResponse(None, 403, w!("Blocked"), w!(""))?);
            // Dangerous parts stay out even of sites whose ads the user allows.
            if host(&url).is_some_and(|h| a.danger.borrow().has(h)) {
                return refuse();
            }
            let engine = a.engine.borrow();
            let Some(e) = engine.as_ref().filter(|_| !is_trusted(a, &page)) else { return Ok(()) };
            let mut c = COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL;
            args.ResourceContext(&mut c)?;
            if block::blocks(e, &url, &page, kind(c)) {
                refuse()?;
                p.blocked.set(p.blocked.get() + 1);
                a.blocked.set(a.blocked.get() + 1);
                // Busy pages block dozens at once: tell the interface on the first and then every fifth.
                if p.blocked.get() % 5 == 1 {
                    emit(json!({"t": "blocked", "id": id2, "n": p.blocked.get(), "all": a.blocked.get()}));
                }
            }
            Ok(())
        })), t)?;

        // Between two pages the engine shows this colour for a moment. White there is a flash on every dark site, so the
        // next page waits on its own ground if Shifter has seen that site, and otherwise on the ground of the page before.
        let w = Rc::downgrade(p);
        wv.add_ContentLoading(&ContentLoadingEventHandler::create(Box::new(move |_, _| {
            let Some(p) = w.upgrade() else { return Ok(()) };
            backdrop(&p.view.base, awaited(a, &p))
        })), t)?;
        // Sites without a ground of their own count on white; page.js tells which those are, but it is not in every document.
        let w = Rc::downgrade(p);
        wv.cast::<ICoreWebView2_2>()?.add_DOMContentLoaded(&DOMContentLoadedEventHandler::create(Box::new(move |_, _| {
            let Some(p) = w.upgrade() else { return Ok(()) };
            if p.nav.borrow().starts_with("http") { Ok(()) } else { backdrop(&p.view.base, WHITE) }
        })), t)?;
        Ok(())
    }
}

fn awaited(a: &App, p: &Pane) -> i32 {
    host(&p.nav.borrow()).and_then(|h| a.grounds.borrow().get(h).copied()).or_else(|| p.ground.get()).unwrap_or_else(theme_ground)
}

/// Going from address to address.
fn moving(a: &'static App, id: &str, p: &Rc<Pane>) -> Result<()> {
    unsafe {
        let t = &mut 0i64;
        let wv = &p.view.wv;
        let private = p.private;
        let (w, i) = (Rc::downgrade(p), id.to_string());
        wv.add_NavigationStarting(&NavigationStartingEventHandler::create(Box::new(move |wv, args| {
            let (Some(p), Some(args), Some(wv)) = (w.upgrade(), args, wv) else { return Ok(()) };
            let url = read(|x| args.Uri(x));
            if host(&url).is_some_and(|h| a.danger.borrow().has(h)) {
                args.SetCancel(true)?;
                emit(json!({"t": "danger", "id": i, "url": url}));
                return Ok(());
            }
            if (private || CLEAN.load(Ordering::Relaxed)) && !flag(|b| args.IsRedirected(b)) {
                let form = args.RequestHeaders().is_ok_and(|h| flag(|b| h.Contains(w!("Content-Type"), b)));
                if let Some(better) = extra::tidy(&url, &p.plain.borrow()).filter(|_| !form) {
                    args.SetCancel(true)?;
                    p.raised.set(url.starts_with("http:") && better.starts_with("https:"));
                    return wv.Navigate(&HSTRING::from(better));
                }
            }
            emit(json!({"t": "load", "id": i, "url": url}));
            *p.nav.borrow_mut() = url.clone();
            // The page still on screen covers this colour itself, unless it counts on white.
            if p.ground.get().is_some() { backdrop(&p.view.base, awaited(a, &p))?; }
            p.busy.set(true);
            p.blocked.set(0);
            tube(a, &p, &url)?;
            lesson(a, &p, &url)?;
            if let Some(old) = p.script.take() {
                let _ = wv.RemoveScriptToExecuteOnDocumentCreated(&HSTRING::from(old));
            }
            let css = match a.engine.borrow().as_ref() {
                Some(e) if !is_trusted(a, &url) => block::page_css(e, &url),
                _ => String::new(),
            };
            let black = OLED.load(Ordering::Relaxed) && host(&url).is_some_and(|h| h.ends_with("youtube.com"));
            if !css.is_empty() || black {
                // Registered before the document exists, so ads never flash up.
                let js = format!("if(window===top){{window.__shipCss&&__shipCss({});{}}}", Value::from(css), if black { BLACK_ON } else { "" });
                let w = Rc::downgrade(&p);
                wv.AddScriptToExecuteOnDocumentCreated(&HSTRING::from(js), &AddScriptToExecuteOnDocumentCreatedCompletedHandler::create(Box::new(move |_, id| {
                    let Some(p) = w.upgrade() else { return Ok(()) };
                    // The id comes late: by now the page may be on its way to another site, which must not get these rules.
                    let old = if *p.nav.borrow() == url { p.script.replace(Some(id)) } else { Some(id) };
                    if let Some(old) = old {
                        let _ = p.view.wv.RemoveScriptToExecuteOnDocumentCreated(&HSTRING::from(old));
                    }
                    Ok(())
                })))?;
            }
            Ok(())
        })), t)?;
        // Videos of YouTube inside other sites.
        let w = Rc::downgrade(p);
        wv.add_FrameNavigationStarting(&NavigationStartingEventHandler::create(Box::new(move |_, args| {
            if let (Some(p), Some(args)) = (w.upgrade(), args) { tube(a, &p, &read(|x| args.Uri(x)))?; }
            Ok(())
        })), t)?;
        Ok(())
    }
}

/// Where a page has got to: its address, its history, and whether it loaded.
fn arrived(a: &'static App, id: &str, p: &Rc<Pane>) -> Result<()> {
    unsafe {
        let t = &mut 0i64;
        let wv = &p.view.wv;
        let private = p.private;
        let i = id.to_string();
        wv.add_SourceChanged(&SourceChangedEventHandler::create(Box::new(move |wv, _| {
            if let Some(wv) = wv {
                let url = read(|x| wv.Source(x));
                if url.starts_with("http") && !private {
                    a.db.visit(&url, "");
                }
                emit(json!({"t": "url", "id": i, "url": url, "back": flag(|b| wv.CanGoBack(b)), "fwd": flag(|b| wv.CanGoForward(b))}));
            }
            Ok(())
        })), t)?;
        let i = id.to_string();
        wv.add_HistoryChanged(&HistoryChangedEventHandler::create(Box::new(move |wv, _| {
            if let Some(wv) = wv {
                emit(json!({"t": "nav", "id": i, "back": flag(|b| wv.CanGoBack(b)), "fwd": flag(|b| wv.CanGoForward(b))}));
            }
            Ok(())
        })), t)?;
        let (w, i) = (Rc::downgrade(p), id.to_string());
        wv.add_NavigationCompleted(&NavigationCompletedEventHandler::create(Box::new(move |_, args| {
            let ok = args.is_some_and(|x| flag(|b| x.IsSuccess(b)));
            if let Some(p) = w.upgrade() {
                p.busy.set(false);
                p.seen.set(std::time::Instant::now());
                if should_low_memory(p.shown.get(), SMALL.get(), loud(&p), false, p.freed.get()) {
                    set_memory(&p, true);
                }
                if p.raised.replace(false) && !ok {
                    emit(json!({"t": "nohttps", "id": i, "url": *p.nav.borrow()}));
                }
            }
            if let (false, Some(p)) = (ok, w.upgrade()) {
                let _ = p.view.wv.ExecuteScript(&HSTRING::from(format!("{{{}\n{ERROR_JS}}}", words::for_page())), None);
            }
            let n = w.upgrade().map_or(0, |p| p.blocked.get());
            let title = w.upgrade().map_or(String::new(), |p| read(|x| p.view.wv.DocumentTitle(x)));
            emit(json!({"t": "done", "id": i, "ok": ok, "n": n, "all": a.blocked.get(), "title": title}));
            Ok(())
        })), t)?;
        Ok(())
    }
}

/// Every icon a page offers. The engine itself only hands out one of sixteen points, which is a blur on today's screens.
const OFFERS: &str = r#"[...document.querySelectorAll('link[rel~=icon],link[rel^=apple-touch-icon]')].filter(e=>!e.media||matchMedia(e.media).matches).slice(0,20).map(e=>[e.href,Math.max(0,...(e.sizes?.value||'').split(/\s+/).map(x=>parseInt(x)||0)),e.rel.startsWith('apple')])"#;
thread_local! { static SHARP: std::cell::RefCell<std::collections::HashMap<String, Vec<String>>> = Default::default(); }

/// Fetches the best of them once and keeps it for the site; `or` runs when there is none.
fn sharp(wv: &ICoreWebView2, i: String, or: impl FnOnce() + 'static) -> Result<()> {
    let page = read(|x| unsafe { wv.Source(x) });
    unsafe { wv.ExecuteScript(&HSTRING::from(OFFERS), &ExecuteScriptCompletedHandler::create(Box::new(move |_, v| {
        let (offers, Some(h)) = (serde_json::from_str::<Vec<(String, u32, bool)>>(&v).unwrap_or_default(), host(&page).map(String::from)) else { return Ok(()) };
        let urls = extra::rank(&page, offers);
        if urls.is_empty() { or(); return Ok(()); }
        if SHARP.with_borrow(|m| m.get(&h) == Some(&urls)) { return Ok(()); }
        SHARP.with_borrow_mut(|m| m.insert(h.clone(), urls.clone()));
        let or = std::cell::Cell::new(Some(Box::new(or) as Box<dyn FnOnce()>));
        let n = WAIT.with_borrow_mut(|w| { let n = w.0; w.0 += 1; w.1.insert(n, or); n });
        std::thread::spawn(move || {
            let got = extra::best_picture(&urls);
            crate::on_ui(move |a| {
                let or = WAIT.with_borrow_mut(|w| w.1.remove(&n)).and_then(|c| c.take());
                match got {
                    Some(b) => keep_icon(a, &i, &h, &b),
                    None => if let Some(f) = or { f() },
                }
            });
        });
        Ok(())
    }))) }
}
/// Keeps an icon, unless it is a blur and the one already there is not.
fn keep_icon(a: &App, id: &str, h: &str, b: &[u8]) {
    if extra::points(b) >= 48 || a.db.icon(h).is_none_or(|old| extra::points(&old) < extra::points(b)) {
        a.db.set_icon(h, b);
        emit(json!({"t": "icon", "id": id, "host": h}));
    }
}
/// Blocking: looks for a sharp icon of a site on the home page that is not open now.
pub fn fetch_icon(url: &str) -> std::result::Result<Value, String> {
    let h = host(url).ok_or("")?.to_string();
    let b = extra::best_picture(&extra::rank(url, extra::offers(url))).ok_or("")?;
    crate::on_ui(move |a| keep_icon(a, "", &h, &b));
    Ok(json!(true))
}
type Later = std::cell::Cell<Option<Box<dyn FnOnce()>>>;
// What to do when no picture came stays on this thread; the one that downloads only carries its number.
thread_local! { static WAIT: std::cell::RefCell<(u64, std::collections::HashMap<u64, Later>)> = Default::default(); }

/// What the interface shows about a page: its title and icon.
fn facts(a: &'static App, id: &str, p: &Rc<Pane>) -> Result<()> {
    unsafe {
        let t = &mut 0i64;
        let wv = &p.view.wv;
        let private = p.private;
        let i = id.to_string();
        wv.add_DocumentTitleChanged(&DocumentTitleChangedEventHandler::create(Box::new(move |wv, _| {
            if let Some(wv) = wv {
                let title = read(|x| wv.DocumentTitle(x));
                if !private { a.db.retitle(&read(|x| wv.Source(x)), &title); }
                emit(json!({"t": "title", "id": i, "title": title}));
            }
            Ok(())
        })), t)?;
        let i = id.to_string();
        wv.cast::<ICoreWebView2_15>()?.add_FaviconChanged(&FaviconChangedEventHandler::create(Box::new(move |wv, _| {
            let Some(wv) = wv else { return Ok(()) };
            let (i, page, again) = (i.clone(), read(|x| wv.Source(x)), wv.clone());
            let small = { let i = i.clone(); move || -> Result<()> { again.cast::<ICoreWebView2_15>()?.GetFavicon(COREWEBVIEW2_FAVICON_IMAGE_FORMAT_PNG, &GetFaviconCompletedHandler::create(Box::new(move |r, s| {
                r?;
                let (Some(s), Some(h)) = (s, host(&page)) else { return Ok(()) };
                let (mut png, mut buf) = (vec![], [0u8; 4096]);
                loop {
                    let mut n = 0;
                    s.Read(buf.as_mut_ptr() as _, buf.len() as u32, Some(&mut n)).ok()?;
                    if n == 0 { break; }
                    png.extend_from_slice(&buf[..n as usize]);
                }
                if !png.is_empty() {
                    if private { extra::ICONS.with_borrow_mut(|m| m.insert(h.into(), png)); emit(json!({"t": "icon", "id": i, "host": h})); } else { keep_icon(a, &i, h, &png); }
                }
                Ok(())
            }))) } };
            // Nothing outside the engine asks for anything on behalf of a private page.
            if private { return small(); }
            sharp(&wv, i, move || { let _ = small(); })
        })), t)?;
        Ok(())
    }
}

/// Sound, search and zoom.
fn state(_: &'static App, id: &str, p: &Rc<Pane>) -> Result<()> {
    unsafe {
        let t = &mut 0i64;
        let wv = &p.view.wv;
        let (w, i) = (Rc::downgrade(p), id.to_string());
        wv.cast::<ICoreWebView2_8>()?.add_IsDocumentPlayingAudioChanged(&IsDocumentPlayingAudioChangedEventHandler::create(Box::new(move |wv, _| {
            if let Some(w_audio) = wv.and_then(|w| w.cast::<ICoreWebView2_8>().ok()) {
                let on = flag(|b| w_audio.IsDocumentPlayingAudio(b));
                emit(json!({"t": "audio", "id": i, "on": on}));
                if let Some(p) = w.upgrade() {
                    audio_changed(&i, &p, on);
                }
            }
            Ok(())
        })), t)?;

        // Find in page: Shifter draws the box, the engine marks the matches.
        if let Ok(f) = wv.cast::<ICoreWebView2_28>().and_then(|w| w.Find()) {
            let i = id.to_string();
            let tell = move |f: Option<ICoreWebView2Find>| {
                let f = f.ok_or(E_POINTER)?;
                let (mut n, mut at) = (0, 0);
                f.MatchCount(&mut n)?;
                f.ActiveMatchIndex(&mut at)?;
                emit(json!({"t": "found", "id": i, "n": n, "i": at}));
                Ok(())
            };
            let again = tell.clone();
            f.add_MatchCountChanged(&FindMatchCountChangedEventHandler::create(Box::new(move |f, _| tell(f))), t)?;
            f.add_ActiveMatchIndexChanged(&FindActiveMatchIndexChangedEventHandler::create(Box::new(move |f, _| again(f))), t)?;
        }

        let i = id.to_string();
        p.view.base.add_ZoomFactorChanged(&ZoomFactorChangedEventHandler::create(Box::new(move |c, _| {
            let mut z = 1.0;
            if let Some(c) = c { c.ZoomFactor(&mut z)?; }
            emit(json!({"t": "zoom", "id": i, "z": z}));
            Ok(())
        })), t)?;
        Ok(())
    }
}

/// Windows a page opens or closes.
fn windows(a: &'static App, id: &str, p: &Rc<Pane>) -> Result<()> {
    unsafe {
        let t = &mut 0i64;
        let wv = &p.view.wv;
        let private = p.private;
        let (w, i) = (Rc::downgrade(p), id.to_string());
        wv.add_NewWindowRequested(&NewWindowRequestedEventHandler::create(Box::new(move |_, args| {
            let args = args.ok_or(E_POINTER)?;
            args.SetHandled(true)?;
            let url = read(|x| args.Uri(x));
            let refused = w.upgrade().is_some_and(|p| {
                let page = p.nav.borrow();
                if is_trusted(a, &page) { return false; }
                let mut press = p.press.borrow_mut();
                if press.as_ref().is_some_and(|x| x.at.elapsed().as_secs() > 9) { *press = None; }
                let site = site(&page).to_string();
                let listed = a.engine.borrow().as_ref().is_some_and(|e| block::blocks(e, &url, &page, "other"));
                let no = unasked(&page, &url, press.as_ref(), *p.pushy.borrow() == site, listed);
                if let Some(x) = press.as_mut() { x.used = true; }
                if no { p.pushy.replace(site); }
                no
            });
            if refused || !flag(|b| args.IsUserInitiated(b)) {
                emit(json!({"t": "popup", "id": i, "url": url}));
                return Ok(());
            }
            let back = GetKeyState(VK_CONTROL.0 as i32) < 0 || GetKeyState(VK_MBUTTON.0 as i32) < 0;
            // The new page keeps its link to this one, which sign-in windows depend on.
            let hold = args.GetDeferral()?;
            let n = a.next.replace(a.next.get() + 1);
            let new = format!("w{}-{n}", crate::db::now());
            emit(json!({"t": "child", "id": new, "from": i, "url": url, "back": back}));
            open(a, new, String::new(), private, Some(Box::new(move |p| {
                let _ = args.SetNewWindow(&p.view.wv);
                let _ = hold.Complete();
            })))
        })), t)?;
        let i = id.to_string();
        wv.add_WindowCloseRequested(&WindowCloseRequestedEventHandler::create(Box::new(move |_, _| {
            emit(json!({"t": "closeme", "id": i}));
            Ok(())
        })), t)?;
        Ok(())
    }
}

/// The name a site is registered under: `a.b.example.co.uk` is `example.co.uk`.
fn site(url: &str) -> &str {
    let h = host(url).unwrap_or("").split(':').next().unwrap_or("");
    if h.parse::<std::net::Ipv4Addr>().is_ok() { return h; }
    let dots: Vec<usize> = h.rmatch_indices('.').map(|x| x.0).collect();
    let two = dots.first().is_some_and(|&d| h.len() - d == 3) && dots.get(1).is_some_and(|&d| ["co", "com", "org", "net", "gov", "edu", "ac"].contains(&&h[d + 1..dots[0]]));
    dots.get(1 + two as usize).map_or(h, |&d| &h[d + 1..])
}
/// Sign-in windows, which open from a button on any site.
const SIGN_IN: [&str; 6] = ["accounts.google.com", "appleid.apple.com", "facebook.com", "login.microsoftonline.com", "login.live.com", "github.com"];
/// Whether a new window has nothing to do with what the user pressed. `pushy`: this site has tried that before. `listed`: the address is on the ad lists.
fn unasked(page: &str, url: &str, press: Option<&Press>, pushy: bool, listed: bool) -> bool {
    let to = site(url);
    if !to.is_empty() && to == site(page) { return false; }
    let Some(p) = press else { return pushy || listed };
    if p.menu { return false; }
    // One press opens one window.
    if p.used { return true; }
    if !p.to.is_empty() { return site(&p.to) != to; }
    if p.hand && host(url).is_some_and(|h| SIGN_IN.contains(&h)) { return false; }
    pushy || listed || !p.hand
}
#[test]
fn refuses_windows_nobody_asked_for() {
    assert_eq!(["https://a.b.example.co.uk/x", "https://www.shop.vn", "http://127.0.0.1:80/", "https://x.com.vn/", "about:blank"].map(site), ["example.co.uk", "shop.vn", "127.0.0.1", "x.com.vn", ""]);
    let press = |to: &str, hand, menu, used| Press { to: to.into(), hand, menu, used, at: std::time::Instant::now() };
    let (page, ad) = ("https://ytmp3.tube/download/", "https://convergenceclub.org/4/60");
    let no = |url: &str, p: Press, pushy| unasked(page, url, Some(&p), pushy, false);
    assert!(no(ad, press("", false, false, false), false)); // a click on nothing
    assert!(no(ad, press("https://ytmp3.tube/faq", true, false, false), false)); // a link to somewhere else
    assert!(no(ad, press("", true, false, true), false)); // the second window of one press
    assert!(no(ad, press("", true, false, false), true) && no("about:blank", press("", true, false, false), true)); // a button on a site known for it
    assert!(!no(ad, press("", true, false, false), false)); // a button that opens a page
    assert!(!no(ad, press("https://www.convergenceclub.org/", true, false, false), true)); // a link the user sees and presses
    assert!(!no("https://accounts.google.com/o/oauth2", press("", true, false, false), true));
    assert!(!no("https://ytmp3.tube/x", press("", false, false, false), true) && !no(ad, press("", false, true, false), true));
    assert!(!unasked(page, ad, None, false, false) && unasked(page, ad, None, true, false) && unasked(page, ad, None, false, true));
}

/// Anything a page posts is untrusted: it can ask for hiding rules and tell its edge colours, nothing else.
fn posts(a: &'static App, id: &str, p: &Rc<Pane>) -> Result<()> {
    unsafe {
        let t = &mut 0i64;
        let wv = &p.view.wv;
        let (w, from) = (Rc::downgrade(p), id.to_string());
        wv.add_WebMessageReceived(&WebMessageReceivedEventHandler::create(Box::new(move |wv, args| {
            let (Some(p), Some(wv), Some(args)) = (w.upgrade(), wv, args) else { return Ok(()) };
            let Ok(m) = serde_json::from_str::<Value>(&read(|x| args.WebMessageAsJson(x))) else { return Ok(()) };
            // The colours along the page's left edge, which the open tab wears. Numbers only, whatever the page sends.
            let colours = |k: &str| m[k].as_array().map(|l| l.iter().take(16).map(|x| x.as_i64().unwrap_or(-1).clamp(-1, 0xff_ffff)).collect::<Vec<i64>>());
            if let Some(v) = colours("shipEdge") {
                emit(json!({"t": "edge", "id": from, "v": v, "f": colours("shipFoot")}));
                return Ok(());
            }
            // The colour the page is painted on, or -1 when it counts on white.
            if let Some(v) = m["shipGround"].as_i64() {
                let own = (0..=WHITE as i64).contains(&v).then_some(v as i32);
                p.ground.set(own);
                if !p.private {
                    let mut l = a.grounds.borrow_mut();
                    if l.len() > 400 { l.clear(); }
                    if let Some(h) = host(&p.nav.borrow()) { l.insert(h.to_string(), own.unwrap_or(WHITE)); }
                }
                return backdrop(&p.view.base, own.unwrap_or(WHITE));
            }
            // What was just pressed. A page could lie here, and would only win the windows other browsers let it open anyway.
            if let Some(x) = m.get("shipPress") {
                let press = x.is_object().then(|| Press { to: x["to"].as_str().unwrap_or("").to_string(), hand: x["hand"] == true, menu: x["menu"] == true, used: false, at: std::time::Instant::now() });
                p.press.replace(press);
                return Ok(());
            }
            if m["shipTrap"] == true { let s = site(&p.nav.borrow()).to_string(); p.pushy.replace(s); return Ok(()); }
            if let Some(on) = m["shipTyped"].as_bool() { p.typed.set(on); return Ok(()); }
            // A link clicked with Alt. The key is looked at here as well, so a page cannot open one by itself.
            if let Some(url) = m["shipPeek"].as_str() {
                if GetAsyncKeyState(VK_MENU.0 as i32) < 0 && url.starts_with("http") && p.shown.get() {
                    emit(json!({"t": "peek", "id": from, "url": url}));
                }
                return Ok(());
            }
            // The classroom asks for a picture of its board, or for a note. Shifter shows either to the user first.
            if let (Some(what @ ("shot" | "ask" | "note")), Some(CLASSROOM)) = (m["shipClass"].as_str(), host(&p.nav.borrow())) {
                if p.shown.get() {
                    let at: Vec<i64> = m["box"].as_array().into_iter().flatten().take(4).map(|x| x.as_i64().unwrap_or(0).clamp(0, 20_000)).collect();
                    let text: String = m["text"].as_str().unwrap_or("").chars().take(2000).collect();
                    emit(json!({"t": "lesson", "id": from, "what": what, "box": at, "text": text}));
                }
                return Ok(());
            }
            if m["shipSave"] == true {
                if p.shown.get() { emit(json!({"t": "tube", "id": from})); }
                return Ok(());
            }
            if m["shipStore"] == true {
                emit(json!({"t": "store", "id": from}));
                return Ok(());
            }
            let list = |k: &str| -> Vec<String> { m[k].as_array().into_iter().flatten().filter_map(|v| v.as_str()).take(4000).map(String::from).collect() };
            let page = p.nav.borrow().clone();
            if let (Some(e), false) = (a.engine.borrow().as_ref(), is_trusted(a, &page)) {
                let css = block::class_css(e, &page, &list("shipClasses"), &list("shipIds"));
                if !css.is_empty() {
                    wv.ExecuteScript(&HSTRING::from(format!("window.__shipCss&&__shipCss({})", Value::from(css))), None)?;
                }
            }
            Ok(())
        })), t)?;
        Ok(())
    }
}

/// Full screen, crashes, notifications, the menu and file choosers.
fn asks(a: &'static App, id: &str, p: &Rc<Pane>) -> Result<()> {
    unsafe {
        let t = &mut 0i64;
        let wv = &p.view.wv;
        let i = id.to_string();
        wv.add_ContainsFullScreenElementChanged(&ContainsFullScreenElementChangedEventHandler::create(Box::new(move |wv, _| {
            let Some(wv) = wv else { return Ok(()) };
            let on = flag(|b| wv.ContainsFullScreenElement(b));
            // A page behind another one would cover the window with nothing: the interface gone and no page in its place.
            if on && !a.panes.borrow().get(&i).is_some_and(|p| p.shown.get()) {
                return wv.ExecuteScript(w!("document.exitFullscreen().catch(()=>{})"), None);
            }
            if !on && a.full.borrow().as_ref().is_some_and(|f| *f != i) { return Ok(()); }
            whole(a, on.then(|| i.clone()))
        })), t)?;
        let (i, w) = (id.to_string(), Rc::downgrade(p));
        wv.add_ProcessFailed(&ProcessFailedEventHandler::create(Box::new(move |_, args| {
            if w.upgrade().is_some_and(|p| p.freed.get()) { return Ok(()) }
            let mut k = Default::default();
            if let Some(x) = args { x.ProcessFailedKind(&mut k)?; crate::system::failed(a, "page", &x); }
            if k == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED {
                emit(json!({"t": "crash", "id": i}));
            } else if k == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE {
                emit(json!({"t": "stuck", "id": i}));
            }
            Ok(())
        })), t)?;
        // Shown by Shifter, so a click leads to the right tab. The engine has already asked for the permission.
        if let Ok(w) = wv.cast::<ICoreWebView2_24>() {
            let i = id.to_string();
            w.add_NotificationReceived(&NotificationReceivedEventHandler::create(Box::new(move |_, args| {
                let args = args.ok_or(E_POINTER)?;
                let n = args.Notification()?;
                args.SetHandled(true)?;
                let from = read(|p| args.SenderOrigin(p));
                let site = from.split("//").last().unwrap_or("").trim_end_matches('/');
                let (title, body) = (read(|p| n.Title(p)), read(|p| n.Body(p)));
                // In front of the user the island says it; away from Shifter, or under a full-screen page, Windows does.
                if windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow() == a.hwnd && a.full.borrow().is_none() {
                    emit(json!({"t": "note", "id": i, "title": title, "text": body, "host": site}));
                    return n.ReportShown();
                }
                crate::system::notify(a, &title, &if body.is_empty() { site.to_string() } else { format!("{body}\n{site}") });
                n.ReportShown()?;
                a.noted.replace(Some((i.clone(), n)));
                Ok(())
            })), t)?;
        }
        let i = id.to_string();
        wv.cast::<ICoreWebView2_11>()?.add_ContextMenuRequested(&ContextMenuRequestedEventHandler::create(Box::new(move |_, args| {
            // A page filling the screen hides the interface, so there the engine shows its own menu.
            if a.full.borrow().is_some() { Ok(()) } else { extra::menu(&i, args.ok_or(E_POINTER)?) }
        })), t)?;
        if a.db.get("settings").is_none_or(|s| s["pick"] != false) {
            let _ = extra::watch_choosers(id, wv);
        }
        Ok(())
    }
}

#[test]
fn knows_youtube() {
    assert!(["youtube.com", "m.youtube.com", "www.youtube-nocookie.com"].iter().all(|h| is_tube(h)));
    assert!(!["notyoutube.com", "youtube.com.vn", "google.com"].iter().any(|h| is_tube(h)));
}

#[test]
fn lowers_memory_only_for_quiet_offscreen_pages() {
    // Hidden and loaded, silent: lowers memory (including background-opened tabs and post-audio tabs).
    assert!(should_low_memory(false, false, false, false, false));
    // Active tab on a minimised window that is silent: lowers memory.
    assert!(should_low_memory(true, true, false, false, false));
    // Active visible tab stays at normal memory.
    assert!(!should_low_memory(true, false, false, false, false));
    // Playing audio stays at normal memory, whether hidden or minimised.
    assert!(!should_low_memory(false, false, true, false, false));
    assert!(!should_low_memory(true, true, true, false, false));
    // Still loading or already freed: do not touch memory target.
    assert!(!should_low_memory(false, false, false, true, false));
    assert!(!should_low_memory(false, false, false, false, true));
}
