//! Downloads, which Shifter lists itself. The engine asks before it ends a file of a kind it calls dangerous, such as an
//! .exe, and with its own list hidden nobody can answer: the file stays at 100 % and is thrown away on exit. So every file
//! is written under a name of its own, and Shifter ends it as soon as all of it is there.
use crate::{emit, web::{flag, later, read, Pane}, App};
use serde_json::json;
use std::{cell::Cell, fs, os::windows::fs::OpenOptionsExt, path::Path, rc::Rc};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{core::{Interface, Result, HSTRING}, Win32::Foundation::*};

const PART: &str = ".part";
const TICK: u64 = 250;

pub struct Down {
    pub op: ICoreWebView2DownloadOperation,
    pub path: String,
    /// The page it came from, which has to stay as long as the file is on its way.
    pub pane: String,
    url: String,
    private: bool,
    /// What was told last, so silence means nothing changed.
    told: Cell<(i64, i64, i32, i32)>,
    full: Cell<u8>,
}

/// A name no file has, and no other download is about to have.
fn vacant(wanted: &str, taken: impl Fn(&str) -> bool) -> String {
    let free = |p: &str| !Path::new(p).exists() && !Path::new(&format!("{p}{PART}")).exists() && !taken(p);
    if free(wanted) { return wanted.into(); }
    let p = Path::new(wanted);
    let (dir, stem, ext) = (p.parent().unwrap_or(Path::new("")), p.file_stem().unwrap_or_default().to_string_lossy(), p.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default());
    (1..).map(|n| dir.join(format!("{stem} ({n}){ext}")).to_string_lossy().into_owned()).find(|p| free(p)).unwrap()
}

/// The engine holds a file for as long as it writes to it, also when the server never said how long it is.
fn let_go(part: &str, len: i64) -> bool {
    fs::OpenOptions::new().read(true).share_mode(1).open(part).and_then(|f| f.metadata()).is_ok_and(|m| m.len() as i64 == len)
}

/// Gives the finished file its name, and the mark by which Windows knows that it came from the internet.
fn finish(path: &str, url: Option<&str>) -> std::io::Result<()> {
    let part = format!("{path}{PART}");
    fs::rename(&part, path).or_else(|_| fs::hard_link(&part, path)).or_else(|_| fs::copy(&part, path).map(|_| ()))?;
    let mark = format!("{path}:Zone.Identifier");
    if fs::metadata(&mark).is_err() {
        let _ = fs::write(mark, format!("[ZoneTransfer]\r\nZoneId=3\r\n{}", url.map(|u| format!("HostUrl={u}\r\n")).unwrap_or_default()));
    }
    Ok(())
}

pub fn watch(a: &'static App, id: &str, p: &Rc<Pane>) -> Result<()> {
    unsafe {
        let (private, pane) = (p.private, id.to_string());
        p.view.wv.cast::<ICoreWebView2_4>()?.add_DownloadStarting(&DownloadStartingEventHandler::create(Box::new(move |wv, args| {
            let args = args.ok_or(E_POINTER)?;
            args.SetHandled(true)?;
            let op = args.DownloadOperation()?;
            let url = read(|x| op.Uri(x));
            let path = vacant(&read(|x| args.ResultFilePath(x)), |p| a.downloads.borrow().values().any(|d| d.path.eq_ignore_ascii_case(p)));
            args.SetResultFilePath(&HSTRING::from(format!("{path}{PART}")))?;
            let key = a.next.replace(a.next.get() + 1);
            // A tab that was opened only for this file has never shown a page.
            let bare = wv.is_some_and(|w| matches!(read(|x| w.Source(x)).as_str(), "" | "about:blank"));
            emit(json!({"t": "dl", "key": key, "priv": private, "path": path, "url": url, "got": 0, "all": 0, "state": 0, "why": 0, "more": false, "bare": bare.then_some(&pane)}));
            a.downloads.borrow_mut().insert(key, Down { op, path, url, pane: pane.clone(), private, told: Default::default(), full: Cell::new(0) });
            follow(key);
            Ok(())
        })), &mut 0i64)
    }
}

/// Looks at one download until it has ended. Asked for rather than told, since the engine leaves out its last word.
fn follow(key: i64) {
    later(TICK, move |a| {
        let all = a.downloads.borrow();
        let Some(d) = all.get(&key) else { return };
        let (mut got, mut size, mut st, mut why) = (0i64, 0i64, COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS, Default::default());
        let more = unsafe {
            let _ = (d.op.BytesReceived(&mut got), d.op.TotalBytesToReceive(&mut size), d.op.State(&mut st), d.op.InterruptReason(&mut why));
            flag(|b| d.op.CanResume(b))
        };
        // Whole, but the engine still waits for an answer. Seen twice, so an ordinary file gets to end by itself.
        let whole = st == COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS && got > 0 && (size <= 0 || got >= size) && let_go(&format!("{}{PART}", d.path), got);
        d.full.set(if whole { d.full.get() + 1 } else { 0 });
        let done = st == COREWEBVIEW2_DOWNLOAD_STATE_COMPLETED || d.full.get() > 1;
        let gone = st == COREWEBVIEW2_DOWNLOAD_STATE_INTERRUPTED && !more;
        let now = (got, size, st.0, why.0);
        if !done && d.told.replace(now) != now {
            emit(json!({"t": "dl", "key": key, "priv": d.private, "path": d.path, "url": d.url, "got": got, "all": size, "state": st.0, "why": why.0, "more": more}));
        }
        drop(all);
        if !done && !gone { return follow(key); }
        let Some(d) = a.downloads.borrow_mut().remove(&key) else { return };
        if gone { let _ = fs::remove_file(format!("{}{PART}", d.path)); return crate::page::unstay(a, &d.pane); }
        let (path, url, pane, private) = (d.path, d.url, d.pane, d.private);
        // A disk without links has to copy, which may take a while.
        a.ending.borrow_mut().insert(key, d.op);
        std::thread::spawn(move || {
            let r = finish(&path, (!private).then_some(&url));
            crate::on_ui(move |a| {
                if let Some(op) = a.ending.borrow_mut().remove(&key) { unsafe { let _ = op.Cancel(); } }
                let _ = fs::remove_file(format!("{path}{PART}"));
                crate::page::unstay(a, &pane);
                if r.is_ok() && !private { a.db.add_download(&path, &url, got); }
                emit(json!({"t": "dl", "key": key, "priv": private, "path": path, "url": url, "got": got, "all": got, "state": if r.is_ok() { 2 } else { 1 }, "why": 0, "more": false}));
            });
        });
    });
}

#[test]
fn ends_a_download() {
    let dir = std::env::temp_dir().join(format!("shifter-down-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let at = |n: &str| dir.join(n).to_string_lossy().into_owned();
    assert_eq!(vacant(&at("a.tar.gz"), |_| false), at("a.tar.gz"));
    let mut busy = fs::File::create(at("a.exe.part")).unwrap();
    std::io::Write::write_all(&mut busy, b"whole").unwrap();
    assert!(!let_go(&at("a.exe.part"), 5));
    drop(busy);
    assert!(let_go(&at("a.exe.part"), 5) && !let_go(&at("a.exe.part"), 6));
    assert_eq!(vacant(&at("a.exe"), |p| p == at("a (1).exe")), at("a (2).exe"));
    finish(&at("a.exe"), Some("https://x.test/a.exe")).unwrap();
    assert_eq!(fs::read(at("a.exe")).unwrap(), b"whole");
    assert!(fs::read_to_string(at("a.exe:Zone.Identifier")).unwrap().contains("ZoneId=3\r\nHostUrl=https://x.test/a.exe"));
    assert!(!Path::new(&at("a.exe.part")).exists());
    let _ = fs::remove_dir_all(&dir);
}
