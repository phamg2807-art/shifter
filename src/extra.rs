//! Private pages, pictures for uploads and captures, and the page menu Shifter draws itself.
use crate::words::tr;
use crate::{browsers::unbase64, emit, web::{every, flag, read}, App};
use serde_json::{json, Value};
use std::{
    cell::RefCell,
    collections::HashMap,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{
    core::{Interface, Result, PWSTR},
    Win32::Foundation::{E_POINTER, POINT},
};


// ---------------------------------------------------------------- private pages

thread_local! {
    /// Site icons seen in private pages. They never reach the database.
    pub static ICONS: RefCell<HashMap<String, Vec<u8>>> = Default::default();
    static MENU: RefCell<Option<(ICoreWebView2ContextMenuRequestedEventArgs, ICoreWebView2Deferral, String)>> = Default::default();
}

/// Everything private that Shifter itself holds, dropped with the last private page.
pub fn forget_private(home: &Path) {
    ICONS.with_borrow_mut(|i| i.clear());
    let _ = std::fs::remove_dir_all(home.join("captures").join("an-danh"));
}

/// What kind of picture this is, told by its first bytes.
pub fn picture(b: &[u8]) -> Option<&'static str> {
    Some(match b {
        [0x89, b'P', b'N', b'G', ..] => "image/png",
        [0, 0, 1, 0, ..] => "image/x-icon",
        [0xff, 0xd8, 0xff, ..] => "image/jpeg",
        [b'G', b'I', b'F', b'8', ..] => "image/gif",
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => "image/webp",
        _ if String::from_utf8_lossy(&b[..b.len().min(4096)]).contains("<svg") => "image/svg+xml",
        _ => return None,
    })
}
/// Downloads a small picture, or nothing at all.
pub fn get_picture(url: &str) -> Option<Vec<u8>> {
    let mut b = vec![];
    let r = crate::lab::agent(Some(std::time::Duration::from_secs(12))).get(url).call().ok().filter(|r| r.status() == 200)?;
    std::io::Read::read_to_end(&mut std::io::Read::take(r.into_body().as_reader(), 300_000), &mut b).ok()?;
    (b.len() < 300_000 && picture(&b).is_some()).then_some(b)
}
/// How many points wide a picture is, told by its first bytes. A drawing fits any size.
pub fn points(b: &[u8]) -> u32 {
    let n = |i: usize| b.get(i).map_or(0, |v| *v as u32);
    match picture(b) {
        Some("image/svg+xml") => 4096,
        Some("image/png") => n(16) << 24 | n(17) << 16 | n(18) << 8 | n(19),
        Some("image/x-icon") => (0..n(4) as usize).map(|i| b.get(6 + i * 16).map_or(0, |v| if *v == 0 { 256 } else { *v as u32 })).max().unwrap_or(0),
        Some("image/gif") => n(6) | n(7) << 8,
        // JPEG and WebP are only ever used for the large ones.
        Some(_) => 96,
        None => 0,
    }
}
/// Icon addresses in the order to try them: drawings, then the site's own icon in a good size, then the one for phones, then the rest.
pub fn rank(page: &str, offers: Vec<(String, u32, bool)>) -> Vec<String> {
    let Some(origin) = page.strip_prefix("https://").map(|r| format!("https://{}", r.split(['/', '?', '#']).next().unwrap_or(""))) else { return vec![] };
    let mut l: Vec<(u32, u32, String)> = offers.into_iter().filter(|o| o.0.starts_with("https://")).map(|(u, s, apple)| {
        let svg = u.split(['?', '#']).next().is_some_and(|p| p.ends_with(".svg"));
        if svg { (0, 0, u) } else if !apple && s >= 48 { (1, s, u) } else if apple { (2, s, u) } else { (4, 999u32.saturating_sub(s), u) }
    }).collect();
    l.extend([(3, 0, format!("{origin}/apple-touch-icon.png")), (5, 0, format!("{origin}/favicon.ico"))]);
    l.sort();
    let mut seen = std::collections::HashSet::new();
    l.into_iter().map(|x| x.2).filter(|u| seen.insert(u.clone())).take(8).collect()
}
/// Blocking: the first picture that is sharp on any screen, or else the largest there is.
pub fn best_picture(urls: &[String]) -> Option<Vec<u8>> {
    let mut best: Option<Vec<u8>> = None;
    for u in urls {
        let Some(b) = get_picture(u) else { continue };
        if points(&b) >= 64 { return Some(b); }
        if best.as_ref().is_none_or(|x| points(x) < points(&b)) { best = Some(b); }
    }
    best
}
/// Blocking: the icons named in the head of a site's page.
pub fn offers(url: &str) -> Vec<(String, u32, bool)> {
    let read = || -> Option<String> {
        let r = crate::lab::agent(Some(std::time::Duration::from_secs(12))).get(url).call().ok().filter(|r| r.status() == 200)?;
        let mut b = vec![];
        std::io::Read::read_to_end(&mut std::io::Read::take(r.into_body().as_reader(), 400_000), &mut b).ok()?;
        Some(String::from_utf8_lossy(&b).into_owned())
    };
    read().map_or(vec![], |t| links(url, &t))
}
fn links(page: &str, html: &str) -> Vec<(String, u32, bool)> {
    let (tag, attr) = (regex::Regex::new(r"(?is)<link\b[^>]*>").unwrap(), regex::Regex::new(r#"(?is)\b(rel|href|sizes|media)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))"#).unwrap());
    let origin = page.split('/').take(3).collect::<Vec<_>>().join("/");
    tag.find_iter(html).filter_map(|t| {
        let mut m: HashMap<String, String> = HashMap::new();
        for c in attr.captures_iter(t.as_str()) { m.insert(c[1].to_lowercase(), c.get(2).or(c.get(3)).or(c.get(4)).map_or("", |v| v.as_str()).replace("&amp;", "&")); }
        let rel = m.get("rel")?.to_lowercase();
        let apple = rel.starts_with("apple-touch-icon");
        if m.contains_key("media") || !apple && !rel.split_whitespace().any(|r| r == "icon") { return None; }
        let u = m.get("href")?.trim();
        let u = if u.contains("://") { u.into() } else if u.starts_with("//") { format!("https:{u}") } else if u.contains(':') { return None } else { format!("{origin}/{}", u.trim_start_matches('/')) };
        Some((u, m.get("sizes").and_then(|s| s.to_lowercase().split(['x', ' ']).next()?.parse().ok()).unwrap_or(0), apple))
    }).take(20).collect()
}
#[test]
fn finds_the_sharp_icon() {
    let l = links("https://a.vn/x/y", r#"<LINK rel="shortcut icon" href="/f.ico"><link rel=icon sizes=32x32 href=s.png><link href='//c.vn/b.png?a=1&amp;b=2' sizes="192x192" rel='icon'><link rel="apple-touch-icon" href="https://a.vn/t.png"><link rel="stylesheet" href="/x.css"><link rel="icon" href="data:,">"#);
    assert_eq!(l, vec![("https://a.vn/f.ico".into(), 0, false), ("https://a.vn/s.png".into(), 32, false), ("https://c.vn/b.png?a=1&b=2".into(), 192, false), ("https://a.vn/t.png".into(), 0, true)]);
    assert_eq!(rank("https://a.vn/x", l), ["https://c.vn/b.png?a=1&b=2", "https://a.vn/t.png", "https://a.vn/apple-touch-icon.png", "https://a.vn/s.png", "https://a.vn/f.ico", "https://a.vn/favicon.ico"]);
    assert!(rank("http://a.vn/", vec![]).is_empty());
    assert_eq!(points(&[0, 0, 1, 0, 2, 0, 16, 16, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 256);
    assert_eq!(points(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\xb4\0\0\0\xb4"), 180);
}
#[test]
fn tells_pictures_apart() {
    assert_eq!(picture(b"<?xml version='1.0'?>\n<svg xmlns='x'/>"), Some("image/svg+xml"));
    assert_eq!(picture(b"\0\0\x01\0\x02\0"), Some("image/x-icon"));
    assert_eq!(picture(b"<!doctype html><title>404</title>"), None);
}

/// Copies a file the user picked for the home page; the answer tells the page how to ask for it.
pub fn take_in(to: &Path, from: &Path, i: usize) -> std::result::Result<Value, String> {
    let ext = from.extension().map(|e| e.to_string_lossy().to_lowercase()).filter(|e| e.bytes().all(|b| b.is_ascii_alphanumeric())).ok_or(tr("Shifter can't use this kind of file", "Shifter không dùng được loại file này"))?;
    let at = std::time::SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis());
    let f = format!("{at}-{i}.{ext}");
    let _ = std::fs::create_dir_all(to);
    std::fs::copy(from, to.join(&f)).map_err(|e| e.to_string())?;
    Ok(json!({"f": f, "name": from.file_stem().map(|n| n.to_string_lossy()), "film": matches!(ext.as_str(), "mp4" | "webm" | "m4v" | "mov" | "mkv")}))
}

const TRACKERS: [&str; 24] = [
    "fbclid", "gclid", "gclsrc", "dclid", "gbraid", "wbraid", "gad_source", "gad_campaignid", "msclkid", "yclid", "twclid", "ttclid", "igshid", "igsh", "li_fat_id", "mc_eid", "mc_cid", "_hsenc", "_hsmi",
    "vero_id", "oly_anon_id", "oly_enc_id", "wickedid", "srsltid",
];

/// A better address for a private page: encrypted, and without the tags that tell who sent the visitor.
/// `plain` is a host the user chose to open without encryption.
pub fn tidy(url: &str, plain: &str) -> Option<String> {
    if !url.starts_with("http") {
        return None;
    }
    let (rest, hash) = url.split_once('#').map_or((url, None), |(a, b)| (a, Some(b)));
    let (base, query) = rest.split_once('?').map_or((rest, None), |(a, b)| (a, Some(b)));
    let mut out = base.to_string();
    if let Some(r) = base.strip_prefix("http://") {
        let h = crate::host(url).unwrap_or("");
        let name = h.split(':').next().unwrap_or("");
        let local = h.contains(':') || !name.contains('.') || name.parse::<std::net::Ipv4Addr>().is_ok() || name.ends_with(".local") || name.ends_with(".test");
        if !local && h != plain {
            out = format!("https://{r}");
        }
    }
    if let Some(q) = query {
        let keep: Vec<&str> = q.split('&').filter(|p| { let k = p.split('=').next().unwrap_or(""); !k.starts_with("utm_") && !TRACKERS.contains(&k) }).collect();
        if !keep.is_empty() {
            out = format!("{out}?{}", keep.join("&"));
        }
    }
    if let Some(h) = hash {
        out = format!("{out}#{h}");
    }
    // An empty query says nothing and is no reason to load again.
    (out != url && out != url.replacen("?#", "#", 1) && format!("{out}?") != url).then_some(out)
}

// ---------------------------------------------------------------- the page menu

fn items(list: &ICoreWebView2ContextMenuItemCollection, deep: bool) -> Result<Vec<Value>> {
    unsafe {
        let mut out = vec![];
        for x in every!(list) {
            let (mut id, mut kind) = (0, COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_COMMAND);
            x.CommandId(&mut id)?;
            x.Kind(&mut kind)?;
            if kind == COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SEPARATOR {
                out.push(json!({"sep": true}));
                continue;
            }
            let kids = if deep && kind == COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SUBMENU { items(&x.Children()?, false)? } else { vec![] };
            out.push(json!({"id": id, "name": read(|p| x.Name(p)), "label": read(|p| x.Label(p)).replace('&', ""), "key": read(|p| x.ShortcutKeyDescription(p)), "on": flag(|b| x.IsEnabled(b)), "check": flag(|b| x.IsChecked(b)), "kids": kids}));
        }
        Ok(out)
    }
}

/// Holds the engine's menu back and lets the interface draw it. One of its own commands may be chosen later.
pub fn menu(id: &str, args: ICoreWebView2ContextMenuRequestedEventArgs) -> Result<()> {
    unsafe {
        menu_done(None);
        // The engine keeps its spelling suggestions to itself, so a misspelt word gets the engine's own menu.
        let list = items(&args.MenuItems()?, true)?;
        if list.iter().any(|x| x["name"] == "spellcheck" && x["label"] == "") {
            return Ok(());
        }
        let t = args.ContextMenuTarget()?;
        let some = |has: bool, f: &dyn Fn(*mut PWSTR) -> Result<()>| if has { Value::from(read(f)) } else { Value::Null };
        let mut at = POINT::default();
        args.Location(&mut at)?;
        let mut kind = Default::default();
        t.Kind(&mut kind)?;
        let v = json!({"t": "ctx", "id": id, "x": at.x, "y": at.y, "kind": kind.0, "edit": flag(|b| t.IsEditable(b)),
            "link": some(flag(|b| t.HasLinkUri(b)), &|p| t.LinkUri(p)), "linkText": some(flag(|b| t.HasLinkText(b)), &|p| t.LinkText(p)),
            "src": some(flag(|b| t.HasSourceUri(b)), &|p| t.SourceUri(p)), "sel": some(flag(|b| t.HasSelection(b)), &|p| t.SelectionText(p)),
            "items": list});
        args.SetHandled(true)?;
        let hold = args.GetDeferral()?;
        MENU.set(Some((args, hold, id.into())));
        emit(v);
    }
    Ok(())
}

/// Ends the held menu, running one of the engine's commands when the user picked it.
pub fn menu_done(pick: Option<(&App, i32)>) {
    if let Some((args, hold, id)) = MENU.take() {
        unsafe {
            if let Some((a, cmd)) = pick {
                let view = a.panes.borrow().get(&id).map(|p| p.view.clone());
                if let Some(v) = view {
                    a.focus_on(&v);
                }
                let _ = args.SetSelectedCommandId(cmd);
            }
            let _ = hold.Complete();
        }
    }
}

// ---------------------------------------------------------------- pictures

const SHOWN: [&str; 7] = ["png", "jpg", "jpeg", "webp", "gif", "avif", "bmp"];

pub fn mime(p: &Path) -> Option<&'static str> {
    Some(match p.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "avif" => "image/avif",
        "bmp" => "image/bmp",
        _ => return None,
    })
}

/// The newest pictures in the given folders, newest first.
pub fn recent(dirs: &[PathBuf]) -> Vec<(PathBuf, u64, u64)> {
    let mut l: Vec<_> = dirs
        .iter()
        .filter_map(|d| std::fs::read_dir(d).ok())
        .flat_map(|d| d.flatten())
        .filter(|e| e.path().extension().and_then(|x| x.to_str()).is_some_and(|x| SHOWN.contains(&x.to_ascii_lowercase().as_str())))
        .filter_map(|e| { let m = e.metadata().ok()?; let at = m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_secs(); (m.is_file() && m.len() < 30_000_000).then(|| (e.path(), m.len(), at)) })
        .collect();
    l.sort_by_key(|x| std::cmp::Reverse(x.2));
    l.truncate(23);
    l
}


/// Writes a capture into Shifter's own folder and gives its path back.
pub fn keep(home: &Path, name: &str, data: &str, private: bool) -> std::result::Result<PathBuf, String> {
    let bytes = unbase64(data).ok_or(tr("The image is damaged", "Ảnh bị hỏng"))?;
    let mut dir = home.join("captures");
    if private { dir = dir.join("an-danh"); }
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = Path::new(name).file_name().ok_or(tr("The file name is not valid", "Tên file không hợp lệ"))?;
    if mime(Path::new(name)).is_none() { return Err(tr("Only images can be saved", "Chỉ lưu được ảnh").into()); }
    let mut to = dir.join(name);
    for n in 2.. {
        if !to.exists() { break; }
        to = dir.join(format!("{} ({n}).{}", Path::new(name).file_stem().unwrap_or_default().to_string_lossy(), Path::new(name).extension().unwrap_or_default().to_string_lossy()));
    }
    std::fs::write(&to, bytes).map_err(|e| e.to_string())?;
    Ok(to)
}

/// File choosers of a page come to Shifter first, which can offer a crop, the clipboard or recent pictures.
pub fn watch_choosers(id: &str, wv: &ICoreWebView2) -> Result<()> {
    use windows::core::{w, HSTRING};
    unsafe {
        let i = id.to_string();
        let mut tok = 0;
        wv.GetDevToolsProtocolEventReceiver(w!("Page.fileChooserOpened"))?.add_DevToolsProtocolEventReceived(
            &DevToolsProtocolEventReceivedEventHandler::create(Box::new(move |_, args| {
                let args = args.ok_or(E_POINTER)?;
                let p: Value = serde_json::from_str(&read(|x| args.ParameterObjectAsJson(x))).unwrap_or(Value::Null);
                emit(json!({"t": "pick", "id": i, "p": p}));
                Ok(())
            })),
            &mut tok,
        )?;
        wv.CallDevToolsProtocolMethod(w!("Page.enable"), w!("{}"), None)?;
        wv.CallDevToolsProtocolMethod(w!("Page.setInterceptFileChooserDialog"), &HSTRING::from("{\"enabled\":true}"), None)
    }
}

pub fn own_controller(env: &ICoreWebView2Environment3, private: bool) -> Result<(ICoreWebView2Environment10, ICoreWebView2ControllerOptions)> {
    use windows::core::w;
    unsafe {
        let env: ICoreWebView2Environment10 = env.cast()?;
        let o = env.CreateCoreWebView2ControllerOptions()?;
        // A profile of its own: no saved passwords, permissions or cookies of the normal one can show up here.
        o.SetProfileName(if private { w!("an-danh") } else { w!("shifter") })?;
        o.SetIsInPrivateModeEnabled(private)?;
        Ok((env, o))
    }
}

#[test]
fn tidies_private_addresses() {
    let t = |u: &str| tidy(u, "");
    assert_eq!(t("http://a.vn/x?utm_source=z&id=3&fbclid=9#h").as_deref(), Some("https://a.vn/x?id=3#h"));
    assert_eq!(t("https://a.vn/x?utm_source=z").as_deref(), Some("https://a.vn/x"));
    for same in ["https://a.vn/x?id=3", "https://a.vn/?", "https://a.vn/?#x", "http://localhost/a", "http://192.168.1.4/a", "http://a.vn:8080/", "about:blank"] {
        assert_eq!(t(same), None, "{same}");
    }
    assert_eq!(tidy("http://a.vn/", "a.vn"), None);
    // Doing it twice must change nothing, or the page would load for ever.
    assert_eq!(t(&t("http://a.vn/?gclid=1&b=2").unwrap()), None);
}

#[test]
fn keeps_pictures_inside_its_folder() {
    assert_eq!(unbase64("U2hpcA==").as_deref(), Some(&b"Ship"[..]));
    assert_eq!(unbase64("a$"), None);
    let d = std::env::temp_dir().join(format!("ship-test-pic-{}", std::process::id()));
    let p = keep(&d, "..\\..\\a.png", "U2hpcA==", false).unwrap();
    assert_eq!(p, d.join("captures").join("a.png"));
    assert_eq!(keep(&d, "a.png", "U2hpcA==", false).unwrap(), d.join("captures").join("a (2).png"));
    assert!(keep(&d, "a.exe", "U2hpcA==", false).is_err());
    assert!(keep(&d, "b.png", "U2hpcA==", true).unwrap().starts_with(d.join("captures").join("an-danh")));
    forget_private(&d);
    assert!(!d.join("captures").join("an-danh").exists() && d.join("captures").join("a.png").exists());
    let _ = std::fs::remove_dir_all(&d);
}
