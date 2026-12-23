//! Import from Vivaldi and its Chromium relatives. Bookmarks, notes, history, icons, downloads and tabs are read straight away.
//! Cookies, passwords, form data and site storage move while no web engine runs, still encrypted:
//! both browsers seal them with a key only this Windows account can open, and Shifter's profile is
//! seeded with the other browser's sealed key, so nothing is ever decrypted here.
use crate::words::tr;
use crate::{browsers::{fox, source, sources, Source}, db::Db};
use rusqlite::Connection;
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
};

/// Seconds between 1601 (Chromium's clock) and 1970.
const EPOCH: i64 = 11_644_473_600;

pub fn vivaldi() -> Option<PathBuf> {
    let root = std::env::var_os("SHIP_VIVALDI").map(PathBuf::from).or_else(|| Some(PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("Vivaldi/User Data")))?;
    root.join("Default").is_dir().then_some(root)
}

pub fn read_json(p: &Path) -> Value {
    fs::read(p).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null)
}

/// Gives a brand-new profile the same sealed key as Vivaldi.
pub fn seed_key(profile: &Path) {
    let target = profile.join("EBWebView/Local State");
    if target.exists() {
        return;
    }
    // The whole block: without its audit flag the engine would wrap the same key anew and the two would no longer look alike.
    let Some(key) = vivaldi().map(|v| read_json(&v.join("Local State"))["os_crypt"].clone()).filter(|k| k["encrypted_key"].is_string()) else { return };
    if fs::create_dir_all(target.parent().unwrap()).is_ok() {
        let _ = fs::write(target, json!({"os_crypt": key}).to_string());
    }
}

/// How many passwords two vaults hold in exactly the same sealed bytes. Sealing is never repeatable, so one is proof
/// that both open with the same key, however Windows has wrapped that key since.
fn twins(theirs: &Path, ours: &Path, tmp: &Path) -> i64 {
    Connection::open_in_memory().map_err(|e| e.to_string()).and_then(|db| with_copy(&db, ours, tmp, |c| c.execute_batch("CREATE TABLE mine AS SELECT password_value FROM src.logins WHERE length(password_value) > 3")).map(|_| db))
        .and_then(|db| with_copy(&db, theirs, tmp, |c| c.query_row("SELECT count(*) FROM mine WHERE password_value IN (SELECT password_value FROM src.logins)", [], |r| r.get(0)))).unwrap_or(0)
}

/// Makes Shifter open its vault with the other browser's key, unless that would lock away passwords saved in Shifter.
fn share_key(s: &Source, ship: &Path, tmp: &Path, write: bool) -> Result<(), String> {
    let viv = &s.root;
    let (theirs, path) = (read_json(&viv.join("Local State"))["os_crypt"].clone(), ship.join("Local State"));
    let mut state = read_json(&path);
    if !theirs["encrypted_key"].is_string() { return Err(say!("Couldn't read the encryption key of {}", "Không đọc được khoá mã hoá của {}", s.name)); }
    if state["os_crypt"]["encrypted_key"] == theirs["encrypted_key"] { return Ok(()); }
    if twins(&s.profile.join("Login Data"), &ship.join("Default/Login Data"), tmp) > 0 { return Ok(()); }
    let own: i64 = Connection::open_in_memory().map_err(|e| e.to_string()).and_then(|db| with_copy(&db, &ship.join("Default/Login Data"), tmp, |c| c.query_row("SELECT count(*) FROM src.logins WHERE length(password_value) > 3", [], |r| r.get(0)))).unwrap_or(0);
    if own > 0 { return Err(say!("Shifter keeps {own} passwords under another key than {}, and merging would lose them. Use a password file instead", "Shifter đang giữ {own} mật khẩu bằng khoá khác với {}, gộp vào sẽ làm mất chúng. Hãy dùng file mật khẩu", s.name)); }
    if !write { return Ok(()); }
    if !state.is_object() { state = json!({}); }
    state["os_crypt"] = theirs;
    let tmp = ship.join("Local State.new");
    fs::write(&tmp, state.to_string()).and_then(|_| fs::rename(&tmp, &path)).map_err(|e| e.to_string())
}

fn bookmarks(n: &Value) -> Value {
    if n["type"] == "url" {
        return json!({"title": n["name"], "url": n["url"]});
    }
    let kids: Vec<Value> = n["children"].as_array().into_iter().flatten().filter(|c| c["type"] == "folder" || c["type"] == "url").map(bookmarks).collect();
    json!({"title": n["name"], "kids": kids})
}

fn notes(n: &Value, out: &mut Vec<Value>) {
    if n["type"] == "note" {
        out.push(json!({"title": n["subject"], "text": n["content"], "url": n["url"]}));
    }
    for c in n["children"].as_array().into_iter().flatten() {
        notes(c, out);
    }
}

/// Finishes an import that had to wait for the engine to be shut: the sealed cookies, passwords and forms.
pub fn pending(db: &Db, home: &Path) {
    let profile = home.join("web");
    if let Some(p) = db.get("import_pending").filter(Value::is_object) {
        // Cleared first: an import that fails must not be tried again at every start.
        let _ = db.set("import_pending", &json!(false));
        let first = db.get("import_sealed").is_none_or(|v| v["site"] != true);
        let moved = p["from"].as_str().map(|from| sealed_data(&profile, &home.join("import.tmp"), first, from));
        let r = match p["csv"].as_str() {
            Some(f) => {
                let had = moved.as_ref().map_or(!first, |v| v["site"] == true);
                wait_free(&profile.join("EBWebView/Default"), 60);
                let mut r = match std::fs::read_to_string(f).map_err(|e| e.to_string()).and_then(|t| crate::browsers::passwords(&t)).and_then(|l| crate::browsers::keep_passwords(&profile.join("EBWebView"), &l)) {
                    Ok(n) => json!({"csv": true, "logins": n, "site": had, "errors": []}),
                    Err(e) => json!({"csv": true, "site": had, "errors": [e]}),
                };
                if let Some(m) = moved {
                    for k in ["cookies", "forms"] { r[k] = m[k].clone(); }
                    r["logins"] = json!(r["logins"].as_u64().unwrap_or(0) + m["logins"].as_u64().unwrap_or(0));
                    if let (Some(a), Some(b)) = (r["errors"].as_array_mut(), m["errors"].as_array()) { a.extend(b.iter().cloned()); }
                }
                r
            }
            None => moved.unwrap_or_default(),
        };
        let _ = db.set("import_sealed", &r);
    }
}

/// Copies a database Vivaldi may still be writing to, then attaches the copy as `src`.
pub fn with_copy<T>(db: &Connection, from: &Path, tmp: &Path, run: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> Result<T, String> {
    let wal = |p: &Path| PathBuf::from(format!("{}-wal", p.display()));
    fs::copy(from, tmp).map_err(|e| e.to_string())?;
    // Firefox keeps its newest changes beside the database.
    if wal(from).exists() { let _ = fs::copy(wal(from), wal(tmp)); }
    let r = (|| {
        db.execute("ATTACH ?1 AS src", [tmp.to_string_lossy()])?;
        let r = run(db);
        let _ = db.execute("DETACH src", []);
        r
    })();
    let _ = (fs::remove_file(tmp), fs::remove_file(wal(tmp)), fs::remove_file(format!("{}-shm", tmp.display())));
    r.map_err(|e| e.to_string())
}

/// Everything that needs no restart. Returns bookmarks, notes and tabs for the UI, plus counts.
pub fn open_data(db: &Db, home: &Path, from: &str) -> Result<Value, String> {
    let s = source(from).ok_or(tr("This browser was not found on this computer", "Không tìm thấy trình duyệt này trên máy"))?;
    let d = s.profile;
    if s.fox { return Ok(fox(&db.0, &d, &home.join("import.tmp"))); }
    let roots = read_json(&d.join("Bookmarks"));
    let marks: Vec<Value> = ["bookmark_bar", "other", "synced"].iter().map(|k| bookmarks(&roots["roots"][k])).filter(|b| b["kids"].as_array().is_some_and(|k| !k.is_empty())).collect();
    let mut ns = vec![];
    notes(&read_json(&d.join("Notes")), &mut ns);

    let tmp = home.join("import.tmp");
    let mut errors = vec![];
    let mut take = |what: &str, r: Result<usize, String>| r.unwrap_or_else(|e| { errors.push(format!("{what}: {e}")); 0 });
    let hist = take(tr("History", "Lịch sử"), with_copy(&db.0, &d.join("History"), &tmp, |c| {
        let n = c.execute(
            "INSERT INTO hist SELECT url, title, max(1, visit_count), max(0, last_visit_time / 1000000 - ?1) FROM src.urls WHERE hidden = 0 AND url LIKE 'http%'
             ON CONFLICT(url) DO UPDATE SET visits = max(visits, excluded.visits), last = max(last, excluded.last)", [EPOCH])?;
        c.execute("INSERT OR IGNORE INTO dl(path,url,size,at) SELECT target_path, tab_url, total_bytes, start_time / 1000000 - ?1 FROM src.downloads WHERE state = 1 AND target_path <> ''", [EPOCH])?;
        Ok(n)
    }));
    let icons = take(tr("Icons", "Biểu tượng"), with_copy(&db.0, &d.join("Favicons"), &tmp, |c| {
        let mut st = c.prepare("SELECT m.page_url, b.image_data FROM src.icon_mapping m JOIN src.favicon_bitmaps b ON b.icon_id = m.icon_id WHERE b.width BETWEEN 16 AND 256 AND length(b.image_data) > 0 ORDER BY b.width")?;
        let mut rows = st.query([])?;
        let mut best = std::collections::HashMap::new();
        while let Some(r) = rows.next()? {
            if let Some(h) = crate::host(&r.get::<_, String>(0)?) { best.insert(h.to_string(), r.get::<_, Vec<u8>>(1)?); }
        }
        let tx = c.unchecked_transaction()?;
        for (h, png) in &best { c.execute("INSERT OR IGNORE INTO icon VALUES(?1,?2)", rusqlite::params![h, png])?; }
        tx.commit()?;
        Ok(best.len())
    }));
    let tabs = open_tabs(&d.join("Sessions"));
    let folder = read_json(&d.join("Preferences"))["download"]["default_directory"].clone();
    Ok(json!({"folder": folder, "marks": marks, "notes": ns, "tabs": tabs, "hist": hist, "icons": icons, "errors": errors}))
}

fn open_tabs(dir: &Path) -> Vec<Value> {
    let mut files: Vec<PathBuf> = fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.path())
        .filter(|p| p.file_name().is_some_and(|n| n.to_string_lossy().starts_with("Session_"))).collect();
    files.sort();
    // The newest file is locked while Vivaldi runs, so fall back to the one before it.
    files.iter().rev().filter_map(|f| fs::read(f).ok()).map(|b| parse_session(&b)).find(|t| !t.is_empty()).unwrap_or_default()
}

/// Reads Chromium's SNSS log: a list of `size:u16, command:u8, payload` records.
fn parse_session(b: &[u8]) -> Vec<Value> {
    use std::collections::BTreeMap;
    let i32_at = |p: &[u8], o: usize| p.get(o..o + 4).map(|x| i32::from_le_bytes(x.try_into().unwrap()));
    let mut navs: BTreeMap<i32, BTreeMap<i32, (String, String)>> = BTreeMap::new();
    let mut at: BTreeMap<i32, i32> = BTreeMap::new();
    let mut pinned = std::collections::BTreeSet::new();
    let mut o = 8;
    while let Some(sz) = b.get(o..o + 2).map(|x| u16::from_le_bytes([x[0], x[1]]) as usize) {
        let Some(rec) = b.get(o + 2..o + 2 + sz).filter(|r| !r.is_empty()) else { break };
        o += 2 + sz;
        let p = &rec[1..];
        match rec[0] {
            6 => {
                let mut read = || -> Option<()> {
                    let (tab, idx, n) = (i32_at(p, 4)?, i32_at(p, 8)?, i32_at(p, 12)? as usize);
                    let url = String::from_utf8_lossy(p.get(16..16usize.checked_add(n)?)?).to_string();
                    let t = 16 + n.next_multiple_of(4);
                    let len = i32_at(p, t)? as usize;
                    let u16s: Vec<u16> = p.get(t + 4..(t + 4).checked_add(len.checked_mul(2)?)?)?.chunks(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
                    navs.entry(tab).or_default().insert(idx, (url, String::from_utf16_lossy(&u16s)));
                    Some(())
                };
                read();
            }
            7 => if let (Some(t), Some(i)) = (i32_at(p, 0), i32_at(p, 4)) { at.insert(t, i); },
            12 => if let Some(t) = i32_at(p, 0) { if p.get(4) == Some(&1) { pinned.insert(t); } else { pinned.remove(&t); } },
            16 => if let Some(t) = i32_at(p, 0) { navs.remove(&t); },
            _ => {}
        }
    }
    navs.iter().filter_map(|(t, n)| {
        let (url, title) = at.get(t).and_then(|i| n.get(i)).or_else(|| n.values().last())?;
        url.starts_with("http").then(|| json!({"url": url, "title": title, "pinned": pinned.contains(t)}))
    }).collect()
}

/// Inserts every column both tables share; existing rows win or lose by the table's own keys.
fn merge(db: &Connection, table: &str) -> rusqlite::Result<usize> {
    let cols = |schema: &str| -> rusqlite::Result<Vec<String>> {
        db.prepare(&format!("PRAGMA {schema}.table_info({table})"))?.query_map([], |r| r.get(1))?.collect()
    };
    let theirs = cols("src")?;
    // `id` is a local counter on logins; copying it would overwrite unrelated rows.
    let shared = cols("main")?.into_iter().filter(|c| c != "id" && theirs.contains(c)).collect::<Vec<_>>().join(",");
    if shared.is_empty() { return Ok(0); }
    // What was signed in or changed later in Shifter stays. Rows sealed for one program alone are of no use anywhere else.
    let has = |c: &str| shared.split(',').any(|x| x == c);
    let (sealed, age, keys) = match table {
        "cookies" => ("encrypted_value", "last_update_utc", "host_key,name,path,top_frame_site_key"),
        "logins" => ("password_value", "date_password_modified", "origin_url,signon_realm,username_element,username_value,password_element"),
        _ => ("", "", ""),
    };
    let mut only = vec!["1".to_string()];
    if has(sealed) { only.push(format!("substr(hex(s.{sealed}), 1, 6) <> '763230'")); }
    if has(age) { only.push(format!("NOT EXISTS(SELECT 1 FROM main.{table} m WHERE m.{age} > s.{age} AND {})", keys.split(',').filter(|k| has(k)).map(|k| format!("m.{k} IS s.{k}")).collect::<Vec<_>>().join(" AND "))); }
    // The engine renames a login's fields once it has used it, so the same login may stand there under other field names.
    if table == "logins" && has("signon_realm") && has("username_value") { only.push("NOT EXISTS(SELECT 1 FROM main.logins m WHERE m.signon_realm = s.signon_realm AND m.username_value = s.username_value AND m.password_value = s.password_value)".into()); }
    db.execute(&format!("INSERT OR REPLACE INTO main.{table}({shared}) SELECT {shared} FROM src.{table} s WHERE {}", only.join(" AND ")), [])
}

fn copy_dir(from: &Path, to: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for e in fs::read_dir(from)? {
        let e = e?;
        let dst = to.join(e.file_name());
        if e.file_type()?.is_dir() { copy_dir(&e.path(), &dst)?; } else if e.file_name() != "LOCK" { fs::copy(e.path(), dst)?; }
    }
    Ok(())
}

/// Waits until nobody holds the profile's databases: an engine that just closed lets go of them one by one.
pub fn wait_free(default: &Path, tries: u32) -> bool {
    use std::os::windows::fs::OpenOptionsExt;
    let free = |f: &str| match fs::OpenOptions::new().read(true).write(true).share_mode(0).open(default.join(f)) {
        Err(e) => e.kind() == std::io::ErrorKind::NotFound,
        Ok(_) => true,
    };
    for i in 0..tries {
        if ["Network/Cookies", "Login Data", "Web Data", "Local Storage/leveldb/LOCK"].iter().all(|f| free(f)) { return true; }
        if i + 1 < tries { std::thread::sleep(std::time::Duration::from_millis(250)); }
    }
    false
}

/// Everything that could stop the sealed import, found out while Shifter is still open: a restart must never end in an error
/// that was known before it.
pub fn check(profile: &Path, tmp: &Path, from: &str) -> Value {
    let Some(s) = source(from) else { return json!({"why": tr("This browser was not found on this computer", "Không tìm thấy trình duyệt này trên máy")}) };
    if s.fox { return json!({"why": ""}); }
    let ship = profile.join("EBWebView");
    if !ship.join("Default/Login Data").exists() { return json!({"why": tr("Shifter's password store is not ready. Open a web page and try again", "Kho mật khẩu của Shifter chưa sẵn sàng. Mở một trang web rồi thử lại")}); }
    if let Err(e) = share_key(&s, &ship, tmp, false) { return json!({"why": e}); }
    // Chrome, Edge and Brave seal new secrets so that only they can open them.
    let (free, shut): (i64, i64) = Connection::open_in_memory().map_err(|e| e.to_string()).and_then(|db| with_copy(&db, &s.profile.join("Login Data"), tmp, |c| c.query_row(
        "SELECT coalesce(sum(substr(hex(password_value), 1, 6) = '763130'), 0), coalesce(sum(substr(hex(password_value), 1, 6) = '763230'), 0) FROM src.logins", [], |r| Ok((r.get(0)?, r.get(1)?))))).unwrap_or((0, 0));
    let bound = shut > 0 || read_json(&s.root.join("Local State"))["os_crypt"]["app_bound_encrypted_key"].is_string();
    if bound && free == 0 { return json!({"why": say!("{} locks its cookies and passwords so only it can open them. Export the passwords to a file and choose it below", "{} khoá cookie và mật khẩu để chỉ riêng nó mở được. Hãy xuất mật khẩu ra file rồi chọn ở dưới", s.name)}); }
    json!({"ok": true, "free": free, "shut": shut, "bound": bound, "busy": crate::system::running(s.exe) || !wait_free(&s.profile, 1)})
}

/// Runs at start-up, before the web engine opens the profile.
pub fn sealed_data(profile: &Path, tmp: &Path, first: bool, from: &str) -> Value {
    let Some(s) = source(from) else { return json!({"errors": [tr("The browser to import from was not found", "Không tìm thấy trình duyệt để nhập")]}) };
    let (d, ship) = (s.profile.clone(), profile.join("EBWebView/Default"));
    let mut errors: Vec<String> = vec![];
    let mut out = json!({"from": s.name, "cookies": 0, "logins": 0, "forms": 0});
    for (dir, who) in [(&ship, "Shifter"), (&d, s.name)] {
        if !wait_free(dir, 60) {
            out["errors"] = json!([say!("{who} is still running in the background and holds the data. Quit {who} and try again", "{who} vẫn còn chạy ngầm và giữ dữ liệu. Đóng hẳn {who} rồi thử lại")]);
            return out;
        }
    }
    match share_key(&s, &profile.join("EBWebView"), tmp, true) {
        Ok(()) => for (name, file, table) in [("cookies", "Network/Cookies", "cookies"), ("logins", "Login Data", "logins"), ("forms", "Web Data", "autofill")] {
            if !d.join(file).exists() { continue; }
            let r = Connection::open(ship.join(file)).map_err(|e| e.to_string()).and_then(|db| with_copy(&db, &d.join(file), tmp, |c| merge(c, table)));
            match r { Ok(n) => out[name] = n.into(), Err(e) => errors.push(format!("{name}: {e}")) }
        },
        Err(e) => errors.push(e),
    }
    // Local storage is one shared database that cannot be merged, so only the first import takes it.
    let ls = ship.join("Local Storage/leveldb");
    let r = (|| {
        if first && d.join("Local Storage/leveldb").is_dir() {
            // Copy first and swap last, so a failure leaves Shifter's own storage as it was.
            let new = ship.join("Local Storage/leveldb.new");
            if new.is_dir() { fs::remove_dir_all(&new)?; }
            copy_dir(&d.join("Local Storage/leveldb"), &new)?;
            if ls.is_dir() { fs::remove_dir_all(&ls)?; }
            fs::rename(new, &ls)?;
        }
        for e in fs::read_dir(d.join("IndexedDB")).into_iter().flatten().flatten() {
            let to = ship.join("IndexedDB").join(e.file_name());
            if e.file_name().to_string_lossy().starts_with("http") && !to.exists() { copy_dir(&e.path(), &to)?; }
        }
        std::io::Result::Ok(())
    })();
    match r { Ok(()) => out["site"] = true.into(), Err(e) => errors.push(say!("Site data: {e}", "Dữ liệu trang: {e}")) }
    out["errors"] = json!(errors);
    out
}

/// Extensions installed in the Chromium family: id, name and folder of the newest version, each once.
pub fn extensions() -> Vec<Value> {
    let mut seen = std::collections::HashSet::new();
    sources().iter().filter(|s| !s.fox).flat_map(|s| extensions_of(&s.profile.join("Extensions")).into_iter().map(|mut x| { x["from"] = s.name.into(); x })).filter(|x| seen.insert(x["id"].as_str().unwrap_or("").to_string())).collect()
}
fn extensions_of(dir: &Path) -> Vec<Value> {
    fs::read_dir(dir).into_iter().flatten().flatten().filter_map(|e| {
        let newest = fs::read_dir(e.path()).ok()?.flatten().filter(|v| v.path().join("manifest.json").exists()).max_by_key(|v| v.metadata().and_then(|m| m.modified()).ok())?.path();
        let mut m = describe(&newest)?;
        m["id"] = e.file_name().to_string_lossy().into();
        Some(m)
    }).collect()
}

/// Name, version, wishes and pages of an unpacked extension. None for themes.
pub fn describe(dir: &Path) -> Option<Value> {
    let m = read_json(&dir.join("manifest.json"));
    if m.get("theme").is_some() { return None; }
    let mut name = m["name"].as_str()?.to_string();
    if let Some(k) = name.strip_prefix("__MSG_").and_then(|k| k.strip_suffix("__")) {
        let loc = read_json(&dir.join("_locales").join(m["default_locale"].as_str().unwrap_or("en")).join("messages.json"));
        name = loc.as_object().and_then(|l| l.iter().find(|(x, _)| x.eq_ignore_ascii_case(k))).and_then(|(_, v)| v["message"].as_str()).unwrap_or(k).to_string();
    }
    let list = |k: &str| m[k].as_array().cloned().unwrap_or_default();
    let mut hosts = list("host_permissions");
    hosts.extend(list("content_scripts").iter().flat_map(|c| c["matches"].as_array().cloned().unwrap_or_default()));
    let page = m["options_ui"]["page"].as_str().or(m["options_page"].as_str());
    Some(json!({"name": name, "dir": dir, "mv": m["manifest_version"], "version": m["version"], "perms": list("permissions"), "hosts": hosts,
        "popup": m["action"]["default_popup"], "options": page, "edge": m["update_url"].as_str().is_some_and(|u| u.contains("edge.microsoft.com"))}))
}

/// Copies an extension without `_metadata`, which unpacked extensions may not contain.
pub fn copy_extension(from: &Path, to: &Path) -> std::io::Result<()> {
    if to.exists() { fs::remove_dir_all(to)?; }
    copy_dir(from, to)?;
    let meta = to.join("_metadata");
    if meta.exists() { fs::remove_dir_all(meta)?; }
    Ok(())
}

#[test]
fn reads_session_log() {
    let mut b = b"SNSS\x03\0\0\0".to_vec();
    let mut rec = |id: u8, p: Vec<u8>| { b.extend((p.len() as u16 + 1).to_le_bytes()); b.push(id); b.extend(p); };
    let nav = |tab: i32, idx: i32, url: &str, title: &str| {
        let mut p = vec![0; 4];
        p.extend(tab.to_le_bytes()); p.extend(idx.to_le_bytes()); p.extend((url.len() as i32).to_le_bytes()); p.extend(url.bytes());
        while p.len() % 4 != 0 { p.push(0); }
        let t: Vec<u16> = title.encode_utf16().collect();
        p.extend((t.len() as i32).to_le_bytes()); t.iter().for_each(|c| p.extend(c.to_le_bytes()));
        p
    };
    rec(6, nav(1, 0, "https://a.vn/", "Một"));
    rec(6, nav(1, 1, "https://a.vn/x", "Hai"));
    rec(7, [1i32.to_le_bytes(), 0i32.to_le_bytes()].concat());
    rec(6, nav(2, 0, "https://b.vn/", "Đóng"));
    rec(16, 2i32.to_le_bytes().to_vec());
    rec(6, vec![1, 2]); // damaged record
    assert_eq!(parse_session(&b), vec![json!({"url": "https://a.vn/", "title": "Một", "pinned": false})]);
}

#[test]
fn moves_sealed_rows_without_touching_them() {
    let t = std::env::temp_dir().join(format!("ship-test-{}", std::process::id()));
    let (viv, prof) = (t.join("viv"), t.join("prof"));
    for p in [viv.join("Default/Network"), viv.join("Default/Local Storage/leveldb"), prof.join("EBWebView/Default/Network")] { fs::create_dir_all(p).unwrap(); }
    fs::write(viv.join("Local State"), r#"{"os_crypt":{"encrypted_key":"K","audit_enabled":true}}"#).unwrap();
    fs::write(viv.join("Default/Local Storage/leveldb/1.log"), "x").unwrap();
    let logins = |extra: &str| format!("CREATE TABLE logins(id INTEGER PRIMARY KEY, origin_url TEXT UNIQUE, password_value BLOB{extra})");
    let sql = |p: &Path, q: &str| Connection::open(p).unwrap().execute_batch(q).unwrap();
    let own = prof.join("EBWebView/Default/Login Data");
    sql(&viv.join("Default/Login Data"), &format!("{}; INSERT INTO logins VALUES(1,'https://a.vn',x'76313001','v');", logins(", only_vivaldi TEXT")));
    sql(&own, &format!("{}; INSERT INTO logins VALUES(1,'https://ship.vn',x'763130ff');", logins("")));
    std::env::set_var("SHIP_VIVALDI", &viv);
    seed_key(&prof);
    let state = prof.join("EBWebView/Local State");
    assert_eq!(read_json(&state)["os_crypt"], json!({"encrypted_key": "K", "audit_enabled": true}));
    // Another key: passwords already in Shifter win, an empty vault takes Vivaldi's key and keeps other settings.
    fs::write(&state, r#"{"os_crypt":{"encrypted_key":"other"},"x":1}"#).unwrap();
    assert!(sealed_data(&prof, &t.join("tmp"), false, "vivaldi")["errors"][0].as_str().unwrap().contains("1 passwords"));
    sql(&own, "DELETE FROM logins");
    let from = source("vivaldi").unwrap();
    share_key(&from, &prof.join("EBWebView"), &t.join("tmp"), false).unwrap();
    assert_eq!(read_json(&state)["os_crypt"]["encrypted_key"], "other", "a check changes nothing");
    share_key(&from, &prof.join("EBWebView"), &t.join("tmp"), true).unwrap();
    assert_eq!((read_json(&state)["os_crypt"]["encrypted_key"].clone(), read_json(&state)["x"].clone()), (json!("K"), json!(1)));
    sql(&own, "INSERT INTO logins VALUES(1,'https://ship.vn',x'763130ff')");
    let r = sealed_data(&prof, &t.join("tmp"), true, "vivaldi");
    // The same key in another wrapping: rows Shifter took earlier are proof enough, and Shifter's key stays as it is.
    fs::write(&state, r#"{"os_crypt":{"encrypted_key":"K wrapped anew"}}"#).unwrap();
    let again = sealed_data(&prof, &t.join("tmp"), false, "vivaldi");
    assert!(again["errors"].as_array().unwrap().is_empty(), "{again}");
    assert_eq!(read_json(&state)["os_crypt"]["encrypted_key"], "K wrapped anew");
    std::env::remove_var("SHIP_VIVALDI");
    assert_eq!(r["logins"], 1, "{r}");
    let all: Vec<(String, Vec<u8>)> = Connection::open(&own).unwrap().prepare("SELECT origin_url, password_value FROM logins ORDER BY 1").unwrap().query_map([], |r| Ok((r.get(0)?, r.get(1)?))).unwrap().flatten().collect();
    assert_eq!(all, vec![("https://a.vn".into(), vec![0x76, 0x31, 0x30, 1]), ("https://ship.vn".into(), vec![0x76, 0x31, 0x30, 0xff])]);
    assert!(prof.join("EBWebView/Default/Local Storage/leveldb/1.log").exists());
    let open = fs::File::open(&own).unwrap();
    assert!(!wait_free(&prof.join("EBWebView/Default"), 1));
    drop(open);
    assert!(wait_free(&prof.join("EBWebView/Default"), 1));
    fs::remove_dir_all(t).unwrap();
}
