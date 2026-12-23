//! The other browsers on this machine, and what Shifter can take from them without breaking their locks.
use crate::words::tr;
use crate::import::{read_json, with_copy};
use rusqlite::Connection;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
};

pub struct Source {
    pub id: &'static str,
    pub name: &'static str,
    pub exe: &'static str,
    /// Where `Local State` is, for the Chromium family.
    pub root: PathBuf,
    pub profile: PathBuf,
    pub fox: bool,
}

const CHROMIUM: [(&str, &str, &str, &str); 11] = [
    ("vivaldi", "Vivaldi", "vivaldi.exe", "Local/Vivaldi/User Data"),
    ("chrome", "Chrome", "chrome.exe", "Local/Google/Chrome/User Data"),
    ("edge", "Edge", "msedge.exe", "Local/Microsoft/Edge/User Data"),
    ("coccoc", "Cốc Cốc", "browser.exe", "Local/CocCoc/Browser/User Data"),
    ("brave", "Brave", "brave.exe", "Local/BraveSoftware/Brave-Browser/User Data"),
    ("opera", "Opera", "opera.exe", "Roaming/Opera Software/Opera Stable"),
    ("operagx", "Opera GX", "opera.exe", "Roaming/Opera Software/Opera GX Stable"),
    ("arc", "Arc", "arc.exe", "Arc"),
    ("yandex", "Yandex", "browser.exe", "Local/Yandex/YandexBrowser/User Data"),
    ("thorium", "Thorium", "thorium.exe", "Local/Thorium/User Data"),
    ("chromium", "Chromium", "chrome.exe", "Local/Chromium/User Data"),
];
const FOX: [(&str, &str, &str, &str); 5] = [
    ("firefox", "Firefox", "firefox.exe", "Mozilla/Firefox"),
    ("zen", "Zen", "zen.exe", "zen"),
    ("librewolf", "LibreWolf", "librewolf.exe", "librewolf"),
    ("waterfox", "Waterfox", "waterfox.exe", "Waterfox"),
    ("floorp", "Floorp", "floorp.exe", "Floorp"),
];

/// Local and roaming app data, or a stand-in for tests.
fn base(kind: &str) -> Option<PathBuf> {
    if let Some(p) = std::env::var_os("SHIP_SOURCES") { return Some(PathBuf::from(p).join(kind)); }
    std::env::var_os(if kind == "Local" { "LOCALAPPDATA" } else { "APPDATA" }).map(PathBuf::from)
}
fn newest(dirs: impl Iterator<Item = PathBuf>, file: &str) -> Option<PathBuf> {
    dirs.filter_map(|p| Some((fs::metadata(p.join(file)).ok()?.modified().ok()?, p))).max_by_key(|x| x.0).map(|x| x.1)
}
fn folders(p: &Path) -> impl Iterator<Item = PathBuf> {
    fs::read_dir(p).into_iter().flatten().flatten().map(|e| e.path())
}

pub fn sources() -> Vec<Source> {
    let mut out = vec![];
    for (id, name, exe, at) in CHROMIUM {
        let root = match id {
            "vivaldi" if std::env::var_os("SHIP_VIVALDI").is_some() => std::env::var_os("SHIP_VIVALDI").map(PathBuf::from),
            // Arc is a store app: its folder carries the publisher's code.
            "arc" => base("Local").and_then(|l| folders(&l.join("Packages")).find(|p| p.file_name().is_some_and(|n| n.to_string_lossy().starts_with("TheBrowserCompany.Arc")))).map(|p| p.join("LocalCache/Local/Arc/User Data")),
            _ => at.split_once('/').and_then(|(k, p)| Some(base(k)?.join(p))),
        };
        let Some(root) = root.filter(|r| r.is_dir()) else { continue };
        // The profile used last; Opera keeps its only one in the root itself.
        let last = read_json(&root.join("Local State"))["profile"]["last_used"].as_str().map(|n| root.join(n));
        let Some(profile) = [last, Some(root.join("Default")), Some(root.clone())].into_iter().flatten().find(|p| ["Preferences", "History", "Bookmarks", "Login Data"].iter().any(|f| p.join(f).is_file())) else { continue };
        out.push(Source { id, name, exe, root, profile, fox: false });
    }
    for (id, name, exe, at) in FOX {
        let Some(root) = base("Roaming").map(|r| r.join(at)) else { continue };
        if let Some(profile) = newest(folders(&root.join("Profiles")), "places.sqlite") { out.push(Source { id, name, exe, root, profile, fox: true }); }
    }
    out
}
pub fn source(id: &str) -> Option<Source> {
    sources().into_iter().find(|s| s.id == id)
}

/// Bookmarks, history, cookies and tabs of the Firefox family. It keeps cookies unsealed, so the running engine can take them.
pub fn fox(db: &Connection, d: &Path, tmp: &Path) -> Value {
    let mut errors: Vec<String> = vec![];
    let hist = with_copy(db, &d.join("places.sqlite"), tmp, |c| c.execute(
        "INSERT INTO hist SELECT url, coalesce(title, ''), max(1, visit_count), last_visit_date / 1000000 FROM src.moz_places WHERE last_visit_date IS NOT NULL AND hidden = 0 AND url LIKE 'http%'
         ON CONFLICT(url) DO UPDATE SET visits = max(visits, excluded.visits), last = max(last, excluded.last)", [])).unwrap_or_else(|e| { errors.push(say!("History: {e}", "Lịch sử: {e}")); 0 });
    let rows = with_copy(db, &d.join("places.sqlite"), tmp, |c| {
        c.prepare("SELECT b.id, b.parent, b.type, coalesce(b.title, ''), coalesce(p.url, ''), b.guid FROM src.moz_bookmarks b LEFT JOIN src.moz_places p ON p.id = b.fk ORDER BY b.parent, b.position")?
            .query_map([], |r| Ok((r.get(0)?, (r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?))))?.collect::<rusqlite::Result<Vec<(i64, (i64, i64, String, String, String))>>>()
    }).unwrap_or_else(|e| { errors.push(say!("Bookmarks: {e}", "Dấu trang: {e}")); vec![] });
    let mut kids: HashMap<i64, Vec<&(i64, (i64, i64, String, String, String))>> = HashMap::new();
    for r in &rows { if r.0 != r.1.0 { kids.entry(r.1.0).or_default().push(r); } }
    fn tree(id: i64, title: &str, kids: &HashMap<i64, Vec<&(i64, (i64, i64, String, String, String))>>, deep: u8) -> Value {
        let l: Vec<Value> = kids.get(&id).into_iter().flatten().filter_map(|(i, (_, kind, t, url, _))| match kind {
            1 if url.starts_with("http") => Some(json!({"title": t, "url": url})),
            2 if deep < 40 => Some(tree(*i, t, kids, deep + 1)).filter(|v| v["kids"].as_array().is_some_and(|k| !k.is_empty())),
            _ => None,
        }).collect();
        json!({"title": title, "kids": l})
    }
    let marks: Vec<Value> = [("toolbar_____", tr("Bookmarks bar", "Thanh dấu trang")), ("menu________", tr("Bookmarks menu", "Menu dấu trang")), ("unfiled_____", tr("Other bookmarks", "Dấu trang khác")), ("mobile______", tr("Mobile", "Điện thoại"))].iter()
        .filter_map(|(g, t)| rows.iter().find(|r| r.1.4 == *g).map(|r| tree(r.0, t, &kids, 0))).filter(|v| !v["kids"].as_array().unwrap().is_empty()).collect();
    // Newer versions count a cookie's end in milliseconds.
    let cookies = with_copy(db, &d.join("cookies.sqlite"), tmp, |c| {
        c.prepare("SELECT name, value, host, path, CASE WHEN expiry > 100000000000 THEN expiry / 1000 ELSE expiry END, isSecure, isHttpOnly, sameSite FROM src.moz_cookies WHERE originAttributes = ''")?
            .query_map([], |r| Ok(json!({"name": r.get::<_, String>(0)?, "value": r.get::<_, String>(1)?, "host": r.get::<_, String>(2)?, "path": r.get::<_, String>(3)?, "end": r.get::<_, i64>(4)?, "secure": r.get::<_, i64>(5)? != 0, "http": r.get::<_, i64>(6)? != 0, "same": r.get::<_, i64>(7)?})))?.collect::<rusqlite::Result<Vec<Value>>>()
    }).unwrap_or_else(|e| { errors.push(format!("Cookie: {e}")); vec![] });
    let tabs = ["sessionstore-backups/recovery.jsonlz4", "sessionstore.jsonlz4", "sessionstore-backups/previous.jsonlz4"].iter()
        .filter_map(|f| fs::read(d.join(f)).ok()).filter_map(|b| serde_json::from_slice::<Value>(&unlz4(b.strip_prefix(b"mozLz40\0")?)?).ok()).map(|v| fox_tabs(&v)).find(|t| !t.is_empty()).unwrap_or_default();
    json!({"marks": marks, "notes": [], "tabs": tabs, "hist": hist, "icons": 0, "cookies": cookies, "errors": errors})
}
fn fox_tabs(v: &Value) -> Vec<Value> {
    v["windows"].as_array().into_iter().flatten().flat_map(|w| w["tabs"].as_array().into_iter().flatten()).filter_map(|t| {
        let e = t["entries"].as_array()?;
        let e = e.get((t["index"].as_u64().unwrap_or(1).max(1) - 1) as usize).or(e.last())?;
        e["url"].as_str()?.starts_with("http").then(|| json!({"url": e["url"], "title": e["title"], "pinned": t["pinned"] == true}))
    }).collect()
}
/// One LZ4 block with its size in front, as Firefox writes its session.
fn unlz4(b: &[u8]) -> Option<Vec<u8>> {
    let size = u32::from_le_bytes(b.get(..4)?.try_into().ok()?) as usize;
    if size > 256 << 20 { return None; }
    let (mut o, mut out) = (4, Vec::with_capacity(size));
    let long = |o: &mut usize, n: usize| -> Option<usize> {
        let mut n = n;
        if n == 15 { loop { let x = *b.get(*o)?; *o += 1; n += x as usize; if x != 255 { break; } } }
        Some(n)
    };
    while o < b.len() {
        let t = b[o] as usize; o += 1;
        let n = long(&mut o, t >> 4)?;
        out.extend_from_slice(b.get(o..o.checked_add(n)?)?); o += n;
        if o >= b.len() { break; }
        let back = u16::from_le_bytes([*b.get(o)?, *b.get(o + 1)?]) as usize; o += 2;
        let n = long(&mut o, t & 15)? + 4;
        if back == 0 || back > out.len() || out.len() + n > size { return None; }
        for _ in 0..n { out.push(out[out.len() - back]); }
    }
    Some(out)
}

/// Address, name and password of every row of a file that a browser or a password manager exported.
pub fn passwords(text: &str) -> Result<Vec<[String; 3]>, String> {
    let (mut rows, mut row, mut cell, mut quoted) = (vec![], vec![], String::new(), false);
    let mut it = text.trim_start_matches('\u{feff}').chars().peekable();
    while let Some(c) = it.next() {
        match c {
            '"' if quoted && it.peek() == Some(&'"') => { cell.push('"'); it.next(); }
            '"' if quoted || cell.is_empty() => quoted = !quoted,
            ',' if !quoted => row.push(std::mem::take(&mut cell)),
            '\r' if !quoted => {}
            '\n' if !quoted => { row.push(std::mem::take(&mut cell)); rows.push(std::mem::take(&mut row)); }
            _ => cell.push(c),
        }
    }
    if !cell.is_empty() || !row.is_empty() { row.push(cell); rows.push(row); }
    let head: Vec<String> = rows.first().map(|r| r.iter().map(|c| c.trim().to_lowercase()).collect()).unwrap_or_default();
    let col = |names: &[&str]| head.iter().position(|h| names.contains(&h.as_str()));
    let (Some(u), Some(n), Some(p)) = (col(&["url", "login_uri", "website", "origin"]), col(&["username", "login_username", "user name", "login"]), col(&["password", "login_password"])) else {
        return Err(tr("This file has no url, username and password columns", "File này không có các cột url, username, password").into());
    };
    let get = |r: &Vec<String>, i: usize| r.get(i).cloned().unwrap_or_default();
    Ok(rows.iter().skip(1).map(|r| [get(r, u), get(r, n), get(r, p)]).filter(|r| r[0].starts_with("http") && !r[2].is_empty()).collect())
}

/// Puts exported passwords into Shifter's own vault, sealed with Shifter's own key. Names already there are left alone.
pub fn keep_passwords(data: &Path, list: &[[String; 3]]) -> Result<usize, String> {
    let sealed = read_json(&data.join("Local State"))["os_crypt"]["encrypted_key"].as_str().and_then(unbase64).ok_or(tr("Shifter has no password key yet", "Shifter chưa có khoá mật khẩu"))?;
    // Windows opens the key for the account that made it.
    let key = crate::lab::seal(sealed.strip_prefix(b"DPAPI").ok_or(tr("Shifter's password key has an unknown form", "Khoá mật khẩu của Shifter có dạng lạ"))?, false).ok_or(tr("Windows couldn't open Shifter's password key", "Windows không mở được khoá mật khẩu của Shifter"))?;
    let mut db = Connection::open(data.join("Default/Login Data")).map_err(|e| e.to_string())?;
    let now = (std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs() as i64 + 11_644_473_600) * 1_000_000;
    let run = |db: &mut Connection| -> Result<usize, String> {
        let e = |e: rusqlite::Error| e.to_string();
        let cols: Vec<(String, String, bool)> = db.prepare("PRAGMA table_info(logins)").map_err(e)?.query_map([], |r| Ok((r.get(1)?, r.get::<_, String>(2)?.to_uppercase(), r.get::<_, i64>(3)? != 0 && r.get::<_, Option<String>>(4)?.is_none() && r.get::<_, i64>(5)? == 0))).map_err(e)?.collect::<rusqlite::Result<_>>().map_err(e)?;
        let tx = db.transaction().map_err(e)?;
        let mut n = 0;
        for [url, user, pass] in list {
            let Some(end) = url.find("://").map(|i| i + 3).map(|i| url[i..].find(['/', '?', '#']).map_or(url.len(), |k| i + k)) else { continue };
            let realm = format!("{}/", &url[..end]);
            let have: i64 = tx.query_row("SELECT count(*) FROM logins WHERE signon_realm = ?1 AND username_value = ?2", [&realm, user], |r| r.get(0)).map_err(e)?;
            if have > 0 { continue; }
            let blob = seal(&key, pass.as_bytes()).map_err(|e| e.message())?;
            let mut put: Vec<(&str, rusqlite::types::Value)> = vec![("origin_url", realm.clone().into()), ("signon_realm", realm.into()), ("username_value", user.clone().into()), ("password_value", blob.into()), ("date_created", now.into()), ("date_password_modified", now.into())];
            // Everything else the engine insists on gets its empty value.
            for (c, t, must) in &cols { if *must && !put.iter().any(|x| x.0 == c) { put.push((c, if t.contains("INT") { 0.into() } else if t.contains("BLOB") { vec![0u8; 0].into() } else { String::new().into() })); } }
            put.retain(|x| cols.iter().any(|c| c.0 == x.0));
            let (names, marks): (Vec<_>, Vec<_>) = put.iter().enumerate().map(|(i, x)| (x.0, format!("?{}", i + 1))).unzip();
            n += tx.execute(&format!("INSERT OR IGNORE INTO logins({}) VALUES({})", names.join(","), marks.join(",")), rusqlite::params_from_iter(put.iter().map(|x| &x.1))).map_err(e)?;
        }
        tx.commit().map_err(e)?;
        Ok(n)
    };
    run(&mut db)
}
pub(crate) fn unbase64(s: &str) -> Option<Vec<u8>> {
    let (mut out, mut acc, mut n) = (vec![], 0u32, 0);
    for c in s.bytes().filter(|c| *c != b'=') {
        let v = match c { b'A'..=b'Z' => c - b'A', b'a'..=b'z' => c - b'a' + 26, b'0'..=b'9' => c - b'0' + 52, b'+' => 62, b'/' => 63, _ => return None };
        acc = acc << 6 | v as u32; n += 6;
        if n >= 8 { n -= 8; out.push((acc >> n) as u8); acc &= (1 << n) - 1; }
    }
    Some(out)
}
use windows::{core::Result as Win, Win32::Security::Cryptography::*};
/// AES-GCM in the engine's own layout: `v10`, twelve random bytes, the text, sixteen bytes of proof.
fn seal(key: &[u8], text: &[u8]) -> Win<Vec<u8>> {
    unsafe {
        let (mut nonce, mut tag, mut out, mut n, mut k) = ([0u8; 12], [0u8; 16], vec![0u8; text.len()], 0, BCRYPT_KEY_HANDLE::default());
        BCryptGenRandom(None, &mut nonce, BCRYPT_USE_SYSTEM_PREFERRED_RNG).ok()?;
        BCryptGenerateSymmetricKey(BCRYPT_AES_GCM_ALG_HANDLE, &mut k, None, key, 0).ok()?;
        let info = BCRYPT_AUTHENTICATED_CIPHER_MODE_INFO { cbSize: size_of::<BCRYPT_AUTHENTICATED_CIPHER_MODE_INFO>() as u32, dwInfoVersion: 1, pbNonce: nonce.as_mut_ptr(), cbNonce: 12, pbTag: tag.as_mut_ptr(), cbTag: 16, ..Default::default() };
        let r = BCryptEncrypt(k, Some(text), Some(&info as *const _ as _), None, Some(&mut out), &mut n, BCRYPT_FLAGS(0)).ok();
        let _ = BCryptDestroyKey(k);
        r?;
        Ok([b"v10".as_slice(), &nonce, &out, &tag].concat())
    }
}

#[test]
fn reads_exported_passwords() {
    let l = passwords("\u{feff}name,url,username,password,note\r\na,https://a.vn/login,toi,\"p,\"\"1\",\r\nb,android://x,u,p,\r\n").unwrap();
    assert_eq!(l, vec![["https://a.vn/login".to_string(), "toi".into(), "p,\"1".into()]]);
    assert!(passwords("a,b\n1,2").is_err());
}
#[test]
fn unpacks_a_firefox_session() {
    // "abcabcabcabc!" as three plain letters, a copy of nine, one letter.
    let b = [13u32.to_le_bytes().to_vec(), vec![0x35, b'a', b'b', b'c', 3, 0, 0x10, b'!']].concat();
    assert_eq!(unlz4(&b).unwrap(), b"abcabcabcabc!");
    assert!(unlz4(&[9, 0, 0, 0, 0x01, 5, 0]).is_none());
    assert_eq!(unbase64("U2hpcA==").unwrap(), b"Ship");
}
