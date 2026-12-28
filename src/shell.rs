//! Shifter's own interface: its files, the one web view it lives in, and the shortcuts every view gives up to it.
use crate::words::tr;
use crate::{command::command, emit, extra, many, page::{place, round}, web::{read, stream, View, HOME}, App};
use serde_json::{json, Value};
use std::{borrow::Cow, rc::Rc};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{
    core::{w, Interface, Result, HSTRING},
    Win32::{Foundation::*, UI::{Input::KeyboardAndMouse::*, WindowsAndMessaging::IsIconic}},
};

/// Everything the interface is made of, built into the program.
static FILES: &[(&str, &str, &[u8])] = {
    macro_rules! ui { ($($name:literal),*) => { &[
        ("", "text/html; charset=utf-8", include_bytes!("../ui/index.html")),
        ("app.css", "text/css; charset=utf-8", include_bytes!("../ui/app.css")),
        ("motion.css", "text/css; charset=utf-8", include_bytes!("../ui/motion.css")),
        ("home.css", "text/css; charset=utf-8", include_bytes!("../ui/home.css")),
        ("library.css", "text/css; charset=utf-8", include_bytes!("../ui/library.css")),
        $(($name, "text/javascript; charset=utf-8", include_bytes!(concat!("../ui/", $name))),)*
        font!("text"), font!("text-vi"), cloud!("far"), cloud!("mid"), cloud!("near"),
    ] } }
    macro_rules! cloud { ($name:literal) => { (concat!("sky/", $name), "image/webp", include_bytes!(concat!("../ui/sky/", $name, ".webp"))) } }
    macro_rules! font { ($name:literal) => { (concat!("font/", $name), "font/woff2", include_bytes!(concat!("../ui/font/", $name, ".woff2"))) } }
    ui!("app.js", "bar.js", "base.js", "board.js", "chat.js", "crop.js", "dev.js", "dock.js", "down.js", "events.js", "ext.js", "extra.js", "float.js", "flow.js", "hands.js", "hello.js", "history.js", "home.js", "hue.js", "hull.js", "icons.js", "island.js", "keys.js", "lab.js", "library.js", "many.js", "marks.js", "math.js", "move.js", "omni.js", "pages.js", "peek.js", "player.js", "quick.js", "read.js", "renew.js", "settings.js", "side.js", "skin.js", "sky.js", "songs.js", "state.js", "studio.js", "strip.js", "study.js", "tabs.js", "talk.js", "tools.js", "tree.js", "tube.js", "vi.js", "weather.js", "widgets.js", "words.js")
};

/// The page the interface starts from: its language, the ground it stands on, and the welcome of a new run. All of it is
/// there with the first frame, so nothing changes colour while the rest loads.
fn first_page(a: &App, html: &str) -> String {
    let set = a.db.get("settings").unwrap_or(Value::Null);
    let look = match set["theme"].as_str().unwrap_or("light") { "oled" => "dark oled", "dark" => "dark", "auto" if crate::system::os_dark() => "dark", _ => "" };
    let look = if set["motion"] == "off" { format!("{look} still") } else { look.into() };
    let html = html.replacen("<html lang=\"en\">", &format!("<html lang=\"{}\" class=\"{look}\">", if crate::words::vi() { "vi" } else { "en" }), 1);
    if a.who.win != 0 || a.hidden.get() || crate::command::asked() { return html; }
    let line = if set["hello"] == 2 { tr("Welcome back to Shifter", "Chào mừng trở lại Shifter") } else { tr("Welcome to Shifter", "Chào mừng đến với Shifter") };
    html.replacen("<!--greet-->", &format!("<div id=\"greet\"><h1>{line}</h1><p>{}</p></div>", tr("By Sipium with love", "Từ Sipium, với tình yêu")), 1)
}

fn asset(a: &App, path: &str) -> Option<(Cow<'static, [u8]>, &'static str)> {
    if let Some(f) = FILES.iter().find(|f| f.0 == path) {
        return Some((if path.is_empty() { first_page(a, &String::from_utf8_lossy(f.2)).into_bytes().into() } else { f.2.into() }, f.1));
    }
    if path == "wall" {
        return Some((std::fs::read(a.home.join("wall")).ok()?.into(), "image/jpeg"));
    }
    if let Some(h) = path.strip_prefix("icon/") {
        let b = extra::ICONS.with_borrow(|i| i.get(h).cloned()).or_else(|| a.db.icon(h))?;
        let kind = extra::picture(&b).unwrap_or("image/png");
        return Some((b.into(), kind));
    }
    // Only pictures the host itself listed can be shown, by number.
    let p = a.pics.borrow().get(path.strip_prefix("pic/")?.parse::<usize>().ok()?)?.clone();
    Some((std::fs::read(&p).ok()?.into(), extra::mime(&p)?))
}

/// Under the data folder: what the user brought for the home page.
pub const MEDIA: &str = "media";

pub fn interface(a: &'static App, v: Rc<View>, url: String) -> Result<()> {
    unsafe {
        let t = &mut 0i64;
        let _ = a.ui.set(v.clone());
        v.base.cast::<ICoreWebView2Controller2>()?.SetDefaultBackgroundColor(COREWEBVIEW2_COLOR { A: 0, R: 0, G: 0, B: 0 })?;
        let s = v.wv.Settings()?;
        s.SetAreDefaultContextMenusEnabled(false)?;
        s.SetIsStatusBarEnabled(false)?;
        s.SetIsZoomControlEnabled(false)?;
        s.cast::<ICoreWebView2Settings3>()?.SetAreBrowserAcceleratorKeysEnabled(false)?;
        s.cast::<ICoreWebView2Settings9>()?.SetIsNonClientRegionSupportEnabled(true)?;
        // The user's own pictures, films and songs. The engine reads them itself, piece by piece, so a long 4K film costs no memory here.
        let media = a.home.join(MEDIA);
        let _ = std::fs::create_dir_all(&media);
        v.wv.cast::<ICoreWebView2_3>()?.SetVirtualHostNameToFolderMapping(w!("media.ship.local"), &HSTRING::from(media.as_path()), COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY_CORS)?;
        v.wv.AddWebResourceRequestedFilter(w!("https://ship.local/*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
        v.wv.add_WebResourceRequested(&WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
            let args = args.ok_or(E_POINTER)?;
            let uri = read(|p| args.Request()?.Uri(p));
            let path = uri.strip_prefix(HOME).unwrap_or("").split('?').next().unwrap_or("");
            let env = a.env.get().unwrap();
            let res = match asset(a, path) {
                Some((b, mime)) => {
                    // The interface commands this computer: nothing written by a page or a model may ever run in it.
                    let only = if path.is_empty() { "\r\nContent-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: http: data: blob:; media-src 'self' https://media.ship.local blob: data:; connect-src 'self' data:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'" } else { "" };
                    let head = format!("Content-Type: {mime}{only}\r\nCache-Control: {}", if path.starts_with("icon/") && extra::ICONS.with_borrow(|i| i.is_empty()) { "max-age=600" } else if path.starts_with("pic/") { "no-store" } else { "no-cache" });
                    env.CreateWebResourceResponse(stream(&b).as_ref(), 200, w!("OK"), &HSTRING::from(head))?
                }
                None => env.CreateWebResourceResponse(None, 404, w!("Not Found"), w!(""))?,
            };
            args.SetResponse(&res)
        })), t)?;
        // Shifter's own picker reads a picture from the clipboard; the interface is the only page here.
        v.wv.add_PermissionRequested(&PermissionRequestedEventHandler::create(Box::new(|_, args| {
            let args = args.ok_or(E_POINTER)?;
            let mut k = Default::default();
            args.PermissionKind(&mut k)?;
            if k == COREWEBVIEW2_PERMISSION_KIND_CLIPBOARD_READ && read(|p| args.Uri(p)).starts_with(HOME) {
                args.SetState(COREWEBVIEW2_PERMISSION_STATE_ALLOW)?;
            }
            Ok(())
        })), t)?;
        // The interface holds every privilege, so it must never show anything but itself.
        v.wv.add_NavigationStarting(&NavigationStartingEventHandler::create(Box::new(|_, args| {
            let args = args.ok_or(E_POINTER)?;
            if !read(|p| args.Uri(p)).starts_with(HOME) {
                args.SetCancel(true)?;
            }
            Ok(())
        })), t)?;
        v.wv.add_WebMessageReceived(&WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
            let args = args.ok_or(E_POINTER)?;
            if read(|p| args.Source(p)).starts_with(HOME) {
                if let Ok(m) = serde_json::from_str::<Value>(&read(|p| args.WebMessageAsJson(p))) {
                    command(a, m, &url);
                }
            }
            Ok(())
        })), t)?;
        v.wv.add_ProcessFailed(&ProcessFailedEventHandler::create(Box::new(move |wv, args| {
            let mut k = Default::default();
            if let Some(x) = args { x.ProcessFailedKind(&mut k)?; crate::system::failed(a, "interface", &x); }
            match k {
                // The whole engine is gone and every page with it: only a new Shifter brings them back.
                COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED => {
                    if a.died.0 >= 3 { crate::fatal(tr("The web engine keeps stopping. Restart the computer, then open Shifter.", "Nhân web liên tục bị dừng. Hãy khởi động lại máy rồi mở Shifter.")); }
                    // The first window brings the others back.
                    if a.who.win == 0 || many::open(&a.class).first().is_none_or(|w| w.0 != 0 && w.1 == a.hwnd) { many::again(false); }
                    std::process::exit(1);
                }
                COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED | COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE => if let Some(wv) = wv { let _ = wv.Reload(); },
                _ => {} // the engine restarts its helpers by itself
            }
            Ok(())
        })), t)?;
        *a.focus.borrow_mut() = Some(v.clone());
        resized(a);
        v.base.SetIsVisible(true)?;
        v.wv.Navigate(&HSTRING::from(HOME))
    }
}

pub fn resized(a: &App) {
    let Some(ui) = a.ui.get() else { return };
    // Minimised, a window without a system frame still reports a size, 160 by 28. Taking it on would shrink the interface.
    if unsafe { IsIconic(a.hwnd) }.as_bool() { return; }
    let r = a.client();
    unsafe {
        let s = a.scale();
        let _ = ui.base.cast::<ICoreWebView2Controller3>().and_then(|c| c.SetRasterizationScale(s));
        ui.rect.set(r);
        let _ = ui.base.SetBounds(r);
        if let Some((id, p)) = a.full.borrow().as_ref().and_then(|id| Some((id.clone(), a.panes.borrow().get(id)?.clone()))) {
            let _ = round(&p, 0.0);
            let _ = place(a, &id, &p, r, 0);
        }
    }
}

// ---------------------------------------------------------------- shortcuts

/// Events every view needs: cursor, focus and keyboard shortcuts.
pub fn events(a: &'static App, v: &Rc<View>) -> Result<()> {
    unsafe {
        let t = &mut 0i64;
        let w = Rc::downgrade(v);
        v.comp.add_CursorChanged(&CursorChangedEventHandler::create(Box::new(move |_, _| {
            if w.upgrade().is_some_and(|v| a.is_hovered(&v)) {
                a.cursor();
            }
            Ok(())
        })), t)?;
        let w = Rc::downgrade(v);
        v.base.add_GotFocus(&FocusChangedEventHandler::create(Box::new(move |_, _| {
            if let Some(v) = w.upgrade() {
                let id = a.panes.borrow().iter().find(|(_, p)| Rc::ptr_eq(&p.view, &v)).map(|(k, _)| k.clone());
                *a.focus.borrow_mut() = Some(v);
                if let Some(id) = id {
                    emit(json!({"t": "focus", "id": id}));
                }
            }
            Ok(())
        })), t)?;
        v.base.add_AcceleratorKeyPressed(&AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut kind = Default::default();
            args.KeyEventKind(&mut kind)?;
            if kind != COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN && kind != COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN {
                return Ok(());
            }
            let mut vk = 0;
            args.VirtualKey(&mut vk)?;
            let down = |k: VIRTUAL_KEY| GetKeyState(k.0 as i32) < 0;
            if let Some(k) = combo(vk as u16, down(VK_CONTROL), down(VK_SHIFT), down(VK_MENU)).filter(|k| known(k) || a.keys.borrow().contains(k)) {
                args.SetHandled(true)?;
                // A key held down counts once, except where going on and on is the point.
                let mut now = COREWEBVIEW2_PHYSICAL_KEY_STATUS::default();
                args.PhysicalKeyStatus(&mut now)?;
                if now.WasKeyDown.as_bool() && !matches!(k.as_str(), "ctrl+tab" | "ctrl+shift+tab" | "f3") { return Ok(()); }
                // During an exam a slip of the hand must not reload, close or change the page.
                if !a.exam.get() || k == "ctrl+shift+e" {
                    emit(json!({"t": "key", "k": k}));
                }
            }
            Ok(())
        })), t)?;
    }
    Ok(())
}

/// Shortcuts Shifter takes from pages. AltGr arrives as Ctrl+Alt and is left alone for typing.
fn combo(vk: u16, ctrl: bool, shift: bool, alt: bool) -> Option<String> {
    let key = match VIRTUAL_KEY(vk) {
        VK_TAB => "tab".to_string(),
        VK_LEFT => "left".into(),
        VK_RIGHT => "right".into(),
        VK_OEM_5 => "\\".into(),
        VK_OEM_COMMA => ",".into(),
        VK_OEM_2 => "/".into(),
        VK_ESCAPE => "esc".into(),
        _ if (VK_F1.0..=VK_F11.0).contains(&vk) => format!("f{}", vk - VK_F1.0 + 1),
        _ if (0x30..=0x39).contains(&vk) || (0x41..=0x5a).contains(&vk) => (vk as u8 as char).to_ascii_lowercase().to_string(),
        _ => return None,
    };
    match (ctrl, shift, alt) {
        (true, false, false) => Some(format!("ctrl+{key}")),
        (true, true, false) => Some(format!("ctrl+shift+{key}")),
        (false, false, true) => Some(format!("alt+{key}")),
        (false, true, true) => Some(format!("alt+shift+{key}")),
        (false, false, false) => Some(key),
        _ => None,
    }
}

/// The combinations Shifter always takes. The interface adds those that fit the open page.
fn known(combo: &str) -> bool {
    matches!(
        combo,
        "ctrl+t" | "ctrl+w" | "ctrl+l" | "ctrl+e" | "ctrl+r" | "ctrl+d" | "ctrl+h" | "ctrl+j" | "ctrl+b" | "ctrl+tab" | "ctrl+shift+tab" | "ctrl+shift+t" | "ctrl+shift+a" | "ctrl+shift+b"
            | "ctrl+f" | "f3" | "f9" | "ctrl+shift+o" | "ctrl+shift+c" | "ctrl+shift+m" | "ctrl+shift+r" | "ctrl+\\" | "ctrl+shift+\\" | "ctrl+shift+i" | "ctrl+shift+n" | "ctrl+n" | "ctrl+shift+s" | "ctrl+shift+e" | "ctrl+/" | "ctrl+," | "alt+left" | "alt+right" | "alt+d" | "f2" | "f5" | "f6" | "f11"
    ) || combo.strip_prefix("ctrl+").is_some_and(|k| k.len() == 1 && (b'1'..=b'9').contains(&k.as_bytes()[0]))
        || combo.strip_prefix("alt+").is_some_and(|k| k.len() == 1 && (b'1'..=b'9').contains(&k.as_bytes()[0]))
}

#[test]
fn takes_only_its_own_shortcuts() {
    let taken = |vk, c, s, a| combo(vk, c, s, a).filter(|k| known(k));
    assert_eq!(taken(b'T' as u16, true, false, false).as_deref(), Some("ctrl+t"));
    assert_eq!(taken(b'3' as u16, true, false, false).as_deref(), Some("ctrl+3"));
    assert_eq!(taken(b'F' as u16, true, false, false).as_deref(), Some("ctrl+f"));
    assert_eq!(taken(b'O' as u16, true, true, false).as_deref(), Some("ctrl+shift+o"));
    assert_eq!(taken(VK_F3.0, false, false, false).as_deref(), Some("f3"));
    assert_eq!(taken(b'C' as u16, true, false, false), None);
    assert_eq!(taken(b'T' as u16, true, false, true), None);
    assert_eq!(taken(b'T' as u16, false, false, false), None);
    assert_eq!(taken(b'N' as u16, true, true, false).as_deref(), Some("ctrl+shift+n"));
    assert_eq!(taken(b'G' as u16, false, false, true), None);
    assert_eq!(combo(b'G' as u16, false, false, true).as_deref(), Some("alt+g"));
    assert_eq!(taken(VK_F5.0, false, false, false).as_deref(), Some("f5"));
}
