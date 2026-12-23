//! Several windows and several people. Each window past the first is a small Shifter of its own that shares the
//! engine, the cookies and the database of the first. Each person has a data folder of their own.
use crate::words::tr;
use crate::{emit, App};
use serde_json::{json, Value};
use std::{fs, os::windows::process::CommandExt, path::{Path, PathBuf}, process::Command};
use windows::{
    core::{BOOL, HSTRING, PCWSTR},
    Win32::{
        Foundation::{HWND, LPARAM, POINT, WPARAM},
        Graphics::Gdi::ClientToScreen,
        System::DataExchange::COPYDATASTRUCT,
        UI::{Shell::*, WindowsAndMessaging::*},
    },
};

const MOST: u32 = 20;

/// What the command line asks for: which person, which window.
#[derive(Clone, Default, Debug, PartialEq)]
pub struct Who { pub person: String, pub win: u32 }

impl Who {
    pub fn read(args: &[String]) -> Self {
        let get = |k: &str| args.iter().find_map(|a| a.strip_prefix(k)).unwrap_or("").to_string();
        let person = get("--profile=");
        Self { person: if is_id(&person) { person } else { String::new() }, win: get("--window=").parse().ok().filter(|n| (2..=MOST).contains(n)).unwrap_or(0) }
    }
    pub fn current() -> Self { Self::read(&std::env::args().skip(1).collect::<Vec<_>>()) }
    pub fn args(&self) -> Vec<String> {
        let mut v = vec![];
        if !self.person.is_empty() { v.push(format!("--profile={}", self.person)); }
        if self.win > 0 { v.push(format!("--window={}", self.win)); }
        v
    }
    pub fn home(&self, base: &Path) -> PathBuf { if self.person.is_empty() { base.into() } else { base.join("ho-so").join(&self.person) } }
    /// The key of what only this window has: its tabs, its place on the screen.
    pub fn key(&self, k: &str) -> String { if self.win > 0 { format!("{k}~{}", self.win) } else { k.into() } }
}

/// Becomes a folder name and part of a command line, so nothing but small letters and digits.
fn is_id(s: &str) -> bool { (1..=16).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit()) }

fn spawn(who: &Who, more: &[&str]) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    // Under the installer's name it would ask to install instead of opening.
    let run = crate::setup::is_setup(&exe).then_some("--run");
    Command::new(exe).args(more).args(who.args()).args(run).creation_flags(0).spawn().map(|_| ()).map_err(|e| e.to_string())
}
/// This same window again, or the first one, after the old one is gone.
pub fn again(first: bool) { let who = Who::current(); let _ = spawn(&if first { Who { win: 0, ..who } } else { who }, &["--restarted"]); }

/// Every window with this data closes, and the first opens again.
pub fn over(a: &App) {
    share(a, "close");
    a.stay.set(false);
    a.told_to_close.set(true);
    again(true);
    unsafe { let _ = PostMessageW(Some(a.hwnd), WM_CLOSE, WPARAM(0), LPARAM(0)); }
}

/// Class names: `ShipWindow`, `ShipWindow-p-<person>`, and `~n` after either for further windows.
pub fn class(base: &str, who: &Who) -> String {
    let c = if who.person.is_empty() { base.to_string() } else { format!("{base}-p-{}", who.person) };
    who.key(&c)
}

/// The open windows with this data, as (number, window). The first is number 0.
pub fn open(class: &str) -> Vec<(u32, HWND)> {
    struct Look<'a>(&'a str, Vec<(u32, HWND)>);
    unsafe extern "system" fn each(h: HWND, l: LPARAM) -> BOOL {
        let (look, mut b) = (unsafe { &mut *(l.0 as *mut Look) }, [0u16; 128]);
        let len = unsafe { GetClassNameW(h, &mut b) } as usize;
        let name = String::from_utf16_lossy(&b[..len]);
        if let Some(n) = number(look.0, &name) { look.1.push((n, h)); }
        true.into()
    }
    let mut l = Look(class.split('~').next().unwrap_or(class), vec![]);
    unsafe { let _ = EnumWindows(Some(each), LPARAM(&mut l as *mut _ as isize)); }
    l.1.sort_by_key(|x| x.0);
    l.1
}
fn number(first: &str, name: &str) -> Option<u32> {
    if name == first { return Some(0); }
    name.strip_prefix(first)?.strip_prefix('~')?.parse().ok()
}

/// Tells another window what to look at in the database. Never waits long for one that hangs.
fn tell(h: HWND, what: &str) -> bool {
    let d = COPYDATASTRUCT { dwData: 1, cbData: what.len() as u32, lpData: what.as_ptr() as _ };
    unsafe { SendMessageTimeoutW(h, WM_COPYDATA, WPARAM(0), LPARAM(&d as *const _ as isize), SMTO_ABORTIFHUNG, 1000, None).0 != 0 }
}
/// Something every window shows has changed.
pub fn share(a: &App, key: &str) { for (_, h) in open(&a.class) { if h != a.hwnd { tell(h, key); } } }

/// Another window spoke.
pub fn heard(a: &App, what: &str) {
    match what {
        "close" => { a.told_to_close.set(true); a.stay.set(false); unsafe { let _ = PostMessageW(Some(a.hwnd), WM_CLOSE, WPARAM(0), LPARAM(0)); } }
        "moved" | "shut" => {
            let k = if what == "moved" { a.who.key(what) } else { what.into() };
            if let Some(v) = a.db.get(&k) { let _ = a.db.drop(&k); emit(json!({"t": "tabs", "how": what, "tabs": v})); }
        }
        "trusted" => {
            *a.trusted.borrow_mut() = a.db.get(what).and_then(|v| serde_json::from_value(v).ok()).unwrap_or_default();
            emit(json!({"t": "sync", "k": what, "v": *a.trusted.borrow()}));
        }
        "lang" => { crate::words::load(&a.base); a.fresh(); }
        k if SHARED.contains(&k) => emit(json!({"t": "sync", "k": k, "v": a.db.get(k)})),
        _ => {}
    }
}
/// What the interface keeps for all windows together.
pub const SHARED: [&str; 10] = ["settings", "marks", "notes", "tasks", "jobs", "chats", "flows", "cards", "study", "autos"];

fn append(a: &App, k: &str, tabs: &Value) -> Result<(), String> {
    let mut l = a.db.get(k).and_then(|v| v.as_array().cloned()).unwrap_or_default();
    l.extend(tabs.as_array().cloned().unwrap_or_default());
    a.db.set(k, &json!(l)).map_err(|e| e.to_string())
}

/// Opens a further window with this state, at a point of this one when given.
pub fn window(a: &App, state: &Value, at: Option<(i32, i32)>) -> Result<Value, String> {
    let live = open(&a.class);
    let n = (2..=MOST).find(|n| !live.iter().any(|(m, _)| m == n) && a.db.get(&format!("state~{n}")).is_none()).ok_or(tr("Too many windows are open", "Đã mở quá nhiều cửa sổ"))?;
    let who = Who { win: n, ..a.who.clone() };
    a.db.set(&who.key("state"), state).map_err(|e| e.to_string())?;
    let mut p = WINDOWPLACEMENT { length: size_of::<WINDOWPLACEMENT>() as u32, ..Default::default() };
    unsafe { let _ = GetWindowPlacement(a.hwnd, &mut p); }
    let r = p.rcNormalPosition;
    let (x, y) = match at {
        Some((x, y)) => { let mut p = POINT { x, y }; unsafe { let _ = ClientToScreen(a.hwnd, &mut p); } (p.x - 60, p.y - 20) }
        None => (r.left + 36, r.top + 36),
    };
    let _ = a.db.set(&who.key("window"), &json!([x, y, x + r.right - r.left, y + r.bottom - r.top, false]));
    if let Err(e) = spawn(&who, &[]) { let _ = a.db.drop(&who.key("state")); return Err(e); }
    Ok(json!(n))
}
/// Hands tabs to a window that is already open.
pub fn give(a: &App, n: u32, tabs: &Value) -> Result<Value, String> {
    let h = open(&a.class).into_iter().find(|x| x.0 == n && x.1 != a.hwnd).ok_or(tr("That window is closed", "Cửa sổ đó đã đóng"))?.1;
    append(a, &Who { win: n, ..a.who.clone() }.key("moved"), tabs)?;
    if !tell(h, "moved") { return Err(tr("That window is not responding", "Cửa sổ đó không phản hồi").into()); }
    unsafe { let _ = SetForegroundWindow(h); }
    Ok(json!(true))
}
pub fn others(a: &App) -> Value {
    json!(open(&a.class).into_iter().filter(|x| x.1 != a.hwnd).map(|(n, _)| json!({"n": n, "state": a.db.get(&Who { win: n, ..Default::default() }.key("state"))})).collect::<Vec<_>>())
}
/// A further window closes for good: its tabs become ones that were just closed.
pub fn leave(a: &App) {
    if a.who.win == 0 { return; }
    let k = a.who.key("state");
    if let Some(s) = a.db.get(&k) { let _ = append(a, "shut", &s["tabs"]); }
    for k in [k, a.who.key("moved")] { let _ = a.db.drop(&k); }
    // When everything closes together the first window is going too: the next start picks the tabs up from the database.
    if a.told_to_close.get() { return; }
    if let Some((0, h)) = open(&a.class).first() { tell(*h, "shut"); }
}

/// Windows that were open when everything ended suddenly. Tabs of any that cannot open again are kept as closed ones.
pub fn restore(a: &App, reopen: bool) {
    let live = open(&a.class);
    for n in (2..=MOST).filter(|n| !live.iter().any(|(m, _)| m == n)) {
        let who = Who { win: n, ..a.who.clone() };
        let Some(s) = a.db.get(&who.key("state")) else { continue };
        if reopen && spawn(&who, &[]).is_ok() { continue; }
        if append(a, "shut", &s["tabs"]).is_ok() { let _ = a.db.drop(&who.key("state")); }
    }
}

// ---------------------------------------------------------------- people
fn card(base: &Path, id: &str) -> Value {
    fs::read_to_string(base.join("ho-so").join(id).join("ten.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(json!({"name": id, "tint": "sea"}))
}
pub fn people(a: &App) -> Value {
    let base = &a.root;
    let mut l: Vec<Value> = fs::read_dir(a.base.join("ho-so")).into_iter().flatten().flatten().filter_map(|e| e.file_name().into_string().ok()).filter(|n| is_id(n)).map(|id| {
        let c = card(&a.base, &id);
        json!({"id": id, "name": c["name"], "tint": c["tint"], "open": !open(&class(base, &Who { person: id.clone(), win: 0 })).is_empty()})
    }).collect();
    l.sort_by_key(|v| v["name"].as_str().unwrap_or("").to_lowercase());
    l.insert(0, json!({"id": "", "name": tr("Main profile", "Hồ sơ chính"), "tint": "sea", "open": !open(base).is_empty()}));
    json!({"now": a.who.person, "list": l})
}
pub fn name(a: &App) -> Option<String> { (!a.who.person.is_empty()).then(|| card(&a.base, &a.who.person)["name"].as_str().unwrap_or("").to_string()) }

pub fn add_person(a: &App, name: &str, tint: &str) -> Result<Value, String> {
    let dir = a.base.join("ho-so");
    let id = (0..).map(|i| format!("h{}", crate::db::now() + i)).find(|n| !dir.join(n).exists()).unwrap();
    rename(a, &id, name, tint)?;
    enter(a, &id)?;
    Ok(json!(id))
}
pub fn rename(a: &App, id: &str, name: &str, tint: &str) -> Result<(), String> {
    if !is_id(id) || name.trim().is_empty() { return Err(tr("The profile needs a name", "Hồ sơ cần có tên").into()); }
    let dir = a.base.join("ho-so").join(id);
    fs::create_dir_all(&dir).and_then(|_| fs::write(dir.join("ten.json"), json!({"name": name.trim(), "tint": tint}).to_string())).map_err(|e| e.to_string())
}
pub fn enter(a: &App, id: &str) -> Result<(), String> {
    if !id.is_empty() && !(is_id(id) && a.base.join("ho-so").join(id).is_dir()) { return Err(tr("This profile no longer exists", "Không còn hồ sơ này").into()); }
    unsafe { let _ = AllowSetForegroundWindow(u32::MAX); }
    spawn(&Who { person: id.into(), win: 0 }, &[])
}
/// Goes to the recycle bin, so a mistake can be undone.
pub fn remove(a: &App, id: &str) -> Result<(), String> {
    if !is_id(id) { return Err(tr("This profile can't be deleted", "Không xoá được hồ sơ này").into()); }
    if !open(&class(&a.root, &Who { person: id.into(), win: 0 })).is_empty() { return Err(tr("Close all windows of this profile first", "Hãy đóng mọi cửa sổ của hồ sơ này trước").into()); }
    bin(&a.base.join("ho-so").join(id))
}
pub fn bin(p: &Path) -> Result<(), String> {
    let from: Vec<u16> = p.to_string_lossy().encode_utf16().chain([0, 0]).collect();
    let mut o = SHFILEOPSTRUCTW { wFunc: FO_DELETE, pFrom: PCWSTR(from.as_ptr()), fFlags: (FOF_ALLOWUNDO | FOF_WANTNUKEWARNING | FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI).0 as u16, ..Default::default() };
    let r = unsafe { SHFileOperationW(&mut o) };
    if r == 0 && !o.fAnyOperationsAborted.as_bool() && !p.exists() { Ok(()) } else { Err(tr("Couldn't delete it yet, because a program is using the folder. Try again in a few seconds.", "Chưa xoá được vì còn chương trình đang dùng thư mục này. Thử lại sau ít giây.").into()) }
}
/// Gives each person a button of their own on the taskbar.
pub fn stand_apart(who: &Who) {
    if !who.person.is_empty() { unsafe { let _ = SetCurrentProcessExplicitAppUserModelID(&HSTRING::from(format!("Shifter.{}", who.person))); } }
}

#[test]
fn knows_who_and_which() {
    let v = |l: &[&str]| Who::read(&l.iter().map(|s| s.to_string()).collect::<Vec<_>>());
    let w = v(&["--restarted", "--profile=h12", "--window=3", "https://a.vn"]);
    assert_eq!(w, Who { person: "h12".into(), win: 3 });
    assert_eq!(v(&w.args().iter().map(String::as_str).collect::<Vec<_>>()), w);
    for bad in ["--profile=../x", "--profile=A", "--profile=", "--window=1", "--window=99", "--window=x"] { assert_eq!(v(&[bad]), Who::default(), "{bad}"); }
    assert_eq!(class("ShipWindow", &w), "ShipWindow-p-h12~3");
    assert_eq!(w.key("state"), "state~3");
    assert_eq!(w.home(Path::new("d")), Path::new("d").join("ho-so").join("h12"));
    assert_eq!([number("S", "S"), number("S", "S~2"), number("S", "S-p-a~2"), number("S-p-a", "S-p-a~2"), number("S", "S-t3")], [Some(0), Some(2), None, Some(2), None]);
}
