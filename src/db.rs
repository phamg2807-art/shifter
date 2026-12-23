use crate::words::tr;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::{fs, path::{Path, PathBuf}};

pub struct Db(pub Connection);

/// Lower case without Vietnamese marks, so "dang ky" finds "Đăng ký".
pub fn plain(s: &str) -> String {
    s.chars().flat_map(char::to_lowercase).filter(|c| !('\u{300}'..='\u{36f}').contains(c)).map(|c| match c {
            'à' | 'á' | 'â' | 'ã' | 'ă' | 'ạ' | 'ả' | 'ấ' | 'ầ' | 'ẩ' | 'ẫ' | 'ậ' | 'ắ' | 'ằ' | 'ẳ' | 'ẵ' | 'ặ' => 'a',
            'è' | 'é' | 'ê' | 'ẹ' | 'ẻ' | 'ẽ' | 'ế' | 'ề' | 'ể' | 'ễ' | 'ệ' => 'e',
            'ì' | 'í' | 'ĩ' | 'ỉ' | 'ị' => 'i',
            'ò' | 'ó' | 'ô' | 'õ' | 'ơ' | 'ọ' | 'ỏ' | 'ố' | 'ồ' | 'ổ' | 'ỗ' | 'ộ' | 'ớ' | 'ờ' | 'ở' | 'ỡ' | 'ợ' => 'o',
            'ù' | 'ú' | 'ũ' | 'ư' | 'ụ' | 'ủ' | 'ứ' | 'ừ' | 'ử' | 'ữ' | 'ự' => 'u',
            'ý' | 'ỳ' | 'ỵ' | 'ỷ' | 'ỹ' => 'y',
            'đ' => 'd',
            c => c,
        }).collect()
}

/// Raised when the tables change in a way an older Shifter could not read.
const VERSION: i64 = 1;
const KEPT: usize = 5;

/// The copies in `home/backup`, oldest first.
fn copies(home: &Path) -> Vec<PathBuf> {
    let mut l: Vec<_> = fs::read_dir(home.join("backup")).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "db")).collect();
    l.sort();
    l
}
fn whole(c: &Connection) -> bool { c.query_row("PRAGMA quick_check(1)", [], |r| r.get::<_, String>(0)).is_ok_and(|s| s == "ok") }

/// Copies the data when the newest copy is older than a day. The copy only gets its name once it is complete.
pub fn back_up(home: &Path) -> Result<(), String> {
    let old = copies(home);
    let age = |p: &PathBuf| fs::metadata(p).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).map_or(0, |d| d.as_secs());
    if old.last().is_some_and(|p| age(p) < 86400) { return Ok(()); }
    let (dir, e) = (home.join("backup"), |e: &dyn std::fmt::Display| e.to_string());
    fs::create_dir_all(&dir).map_err(|x| e(&x))?;
    let tmp = dir.join("dang-chep");
    let _ = fs::remove_file(&tmp);
    let c = Connection::open(home.join("ship.db")).map_err(|x| e(&x))?;
    // A damaged source must never push good copies out.
    if !whole(&c) { return Err(tr("the data is damaged", "dữ liệu đang hỏng").into()); }
    c.execute("VACUUM INTO ?1", [tmp.to_string_lossy()]).map_err(|x| e(&x))?;
    fs::rename(&tmp, dir.join(format!("ship-{:012}.db", now()))).map_err(|x| e(&x))?;
    let l = copies(home);
    for p in &l[..l.len().saturating_sub(KEPT)] { let _ = fs::remove_file(p); }
    Ok(())
}

pub fn now() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs() as i64)
}

impl Db {
    /// Opens the user's data. After a crash it is checked first; damaged data is set aside, never deleted, and the
    /// newest whole copy takes its place. The text says what happened, when something did.
    pub fn open_home(home: &Path, crashed: bool) -> Result<(Self, Option<String>), String> {
        let file = home.join("ship.db");
        let why = match Self::open(&file) {
            Ok(db) => {
                let v: i64 = db.0.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap_or(0);
                if v > VERSION { return Err(tr("This data belongs to a newer Shifter. Install the latest version.", "Dữ liệu này thuộc về một bản Shifter mới hơn. Hãy cài bản mới nhất.").into()); }
                if !crashed || whole(&db.0) { let _ = db.0.pragma_update(None, "user_version", VERSION); return Ok((db, None)); }
                tr("was damaged", "bị hỏng").to_string()
            }
            Err(rusqlite::Error::SqliteFailure(e, _)) if matches!(e.code, rusqlite::ErrorCode::NotADatabase | rusqlite::ErrorCode::DatabaseCorrupt) => tr("was damaged", "bị hỏng").into(),
            // Locked, no rights, disk full: the data itself may be fine, so it is left alone.
            Err(e) => return Err(e.to_string()),
        };
        let aside = home.join(format!("ship-hong-{}.db", now()));
        for x in ["", "-wal", "-shm"] {
            let from = home.join(format!("ship.db{x}"));
            if from.exists() { fs::rename(&from, format!("{}{x}", aside.display())).map_err(|e| say!("The data {why} and couldn't be set aside: {e}", "Dữ liệu {why} và không cất đi được: {e}"))?; }
        }
        for p in copies(home).iter().rev() {
            if !Connection::open(p).is_ok_and(|c| whole(&c)) { continue; }
            fs::copy(p, &file).map_err(|e| e.to_string())?;
            let day = p.file_stem().and_then(|s| s.to_str()?.strip_prefix("ship-")?.parse::<i64>().ok()).map_or(0, |t| (now() - t) / 3600);
            return Self::open(&file).map(|d| (d, Some(say!("The data {why}, so Shifter went back to a backup from {day} h ago. The old file is kept at {}", "Dữ liệu {why} nên Shifter đã lấy lại bản sao lưu cách đây {day} giờ. Tệp cũ vẫn giữ ở {}", aside.display())))).map_err(|e| e.to_string());
        }
        Self::open(&file).map(|d| (d, Some(say!("The data {why} and there is no backup yet. The old file is kept at {}", "Dữ liệu {why} và chưa có bản sao lưu nào. Tệp cũ vẫn giữ ở {}", aside.display())))).map_err(|e| e.to_string())
    }
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        let c = Connection::open(path)?;
        c.execute_batch(
            "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA cache_size=-2000;
             CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS hist(url TEXT PRIMARY KEY, title TEXT NOT NULL, visits INT NOT NULL, last INT NOT NULL);
             CREATE INDEX IF NOT EXISTS hist_last ON hist(last DESC);
             CREATE TABLE IF NOT EXISTS icon(host TEXT PRIMARY KEY, png BLOB NOT NULL);
             CREATE TABLE IF NOT EXISTS dl(id INTEGER PRIMARY KEY, path TEXT NOT NULL, url TEXT NOT NULL, size INT NOT NULL, at INT NOT NULL, UNIQUE(path, at));",
        )?;
        use rusqlite::functions::FunctionFlags as F;
        c.create_scalar_function("plain", 1, F::SQLITE_UTF8 | F::SQLITE_DETERMINISTIC, |x| Ok(plain(x.get_raw(0).as_str().unwrap_or(""))))?;
        Ok(Self(c))
    }

    pub fn drop(&self, k: &str) -> rusqlite::Result<usize> {
        self.0.execute("DELETE FROM kv WHERE k=?", [k])
    }

    pub fn get(&self, k: &str) -> Option<Value> {
        serde_json::from_str(&self.text(k)?).ok()
    }
    /// The same as it is written, for those who can tell from it that nothing changed.
    pub fn text(&self, k: &str) -> Option<String> {
        self.0.query_row("SELECT v FROM kv WHERE k=?", [k], |r| r.get(0)).optional().ok()?
    }

    pub fn set(&self, k: &str, v: &Value) -> rusqlite::Result<()> {
        self.0.execute("INSERT INTO kv VALUES(?1,?2) ON CONFLICT(k) DO UPDATE SET v=?2", params![k, v.to_string()])?;
        Ok(())
    }

    pub fn visit(&self, url: &str, title: &str) {
        let _ = self.0.execute(
            "INSERT INTO hist VALUES(?1,?2,1,?3) ON CONFLICT(url) DO UPDATE SET title=CASE WHEN ?2='' THEN title ELSE ?2 END, visits=visits+1, last=?3",
            params![url, title, now()],
        );
    }

    pub fn retitle(&self, url: &str, title: &str) {
        let _ = self.0.execute("UPDATE hist SET title=?2 WHERE url=?1", params![url, title]);
    }

    /// `best` ranks by habit and recency for the address bar; otherwise newest first.
    pub fn history(&self, q: &str, best: bool, until: i64, offset: i64, limit: i64) -> Value {
        let like = format!("%{}%", plain(q).replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_"));
        let order = if best { "visits * 1.0 / (1 + (?4 - last) / 259200) DESC, length(url)" } else { "last DESC" };
        let sql = format!(
            "SELECT url,title,visits,last FROM hist WHERE (url LIKE ?1 ESCAPE '\\' OR plain(title) LIKE ?1 ESCAPE '\\') AND ?4=?4 AND last < ?5 ORDER BY {order} LIMIT ?2 OFFSET ?3"
        );
        let run = || -> rusqlite::Result<Vec<Value>> {
            let mut st = self.0.prepare_cached(&sql)?;
            let rows = st.query_map(params![like, limit, offset, now(), if until > 0 { until } else { i64::MAX }], |r| {
                Ok(json!({"url": r.get::<_, String>(0)?, "title": r.get::<_, String>(1)?, "visits": r.get::<_, i64>(2)?, "last": r.get::<_, i64>(3)?}))
            })?;
            rows.collect()
        };
        Value::Array(run().unwrap_or_default())
    }

    pub fn icon(&self, host: &str) -> Option<Vec<u8>> {
        self.0.query_row("SELECT png FROM icon WHERE host=?", [host], |r| r.get(0)).optional().ok()?
    }

    pub fn set_icon(&self, host: &str, png: &[u8]) {
        let _ = self.0.execute("INSERT INTO icon VALUES(?1,?2) ON CONFLICT(host) DO UPDATE SET png=?2", params![host, png]);
    }

    pub fn add_download(&self, path: &str, url: &str, size: i64) {
        let _ = self.0.execute("INSERT OR IGNORE INTO dl(path,url,size,at) VALUES(?,?,?,?)", params![path, url, size, now()]);
    }

    /// Takes one file off the list, or all of them. The files themselves stay.
    pub fn forget_download(&self, path: Option<&str>) {
        let _ = self.0.execute("DELETE FROM dl WHERE ?1 IS NULL OR path=?1", params![path]);
    }

    pub fn downloads(&self) -> Value {
        let run = || -> rusqlite::Result<Vec<Value>> {
            let mut st = self.0.prepare("SELECT path,url,size,at FROM dl ORDER BY at DESC LIMIT 300")?;
            let rows = st.query_map([], |r| {
                Ok(json!({"path": r.get::<_, String>(0)?, "url": r.get::<_, String>(1)?, "size": r.get::<_, i64>(2)?, "at": r.get::<_, i64>(3)?}))
            })?;
            rows.collect()
        };
        Value::Array(run().unwrap_or_default())
    }
}

#[test]
fn survives_damage() {
    let home = std::env::temp_dir().join(format!("shifter-db-{}", std::process::id()));
    let _ = fs::remove_dir_all(&home);
    fs::create_dir_all(&home).unwrap();
    let file = home.join("ship.db");
    let (db, told) = Db::open_home(&home, false).unwrap();
    assert!(told.is_none());
    db.set("marks", &json!(["a"])).unwrap();
    back_up(&home).unwrap(); back_up(&home).unwrap();
    assert_eq!(copies(&home).len(), 1);
    db.set("marks", &json!(["a", "b"])).unwrap();
    drop(db);
    // A crash that harmed nothing changes nothing.
    let (db, told) = Db::open_home(&home, true).unwrap();
    assert!(told.is_none() && db.get("marks") == Some(json!(["a", "b"])));
    drop(db);
    fs::write(&file, vec![7u8; 9000]).unwrap();
    assert!(back_up(&home).is_ok() && copies(&home).len() == 1);
    let (db, told) = Db::open_home(&home, true).unwrap();
    assert!(told.unwrap().contains("went back to a backup") && db.get("marks") == Some(json!(["a"])));
    assert!(fs::read_dir(&home).unwrap().flatten().any(|f| f.file_name().to_string_lossy().starts_with("ship-hong-")));
    // Data of a newer Shifter is refused and stays as it is.
    db.0.pragma_update(None, "user_version", 99).unwrap();
    drop(db);
    assert!(Db::open_home(&home, false).is_err() && file.exists());
    fs::remove_dir_all(&home).unwrap();
}
#[test]
fn stores_and_ranks() {
    let db = Db::open(Path::new(":memory:")).unwrap();
    db.set("a", &json!({"x": "é"})).unwrap();
    db.set("a", &json!({"x": 2})).unwrap();
    assert_eq!(db.get("a").unwrap()["x"], 2);
    db.visit("https://a.vn/", "A");
    db.visit("https://b.vn/", "B");
    db.visit("https://b.vn/", "");
    db.visit("https://c.net/", "Đăng ký lớp Ươm Mầm");
    for q in ["dang ky", "ĐĂNG KÝ", "uom mam", "Đa\u{306}ng"] { assert_eq!(db.history(q, false, 0, 0, 5)[0]["url"], "https://c.net/", "{q}"); }
    assert_eq!(plain("Trường Nguyễn Huệ, quý ngài ở đó"), "truong nguyen hue, quy ngai o do");
    let h = db.history("vn", true, 0, 0, 5);
    assert_eq!(h[0]["url"], "https://b.vn/");
    assert_eq!(h[0]["title"], "B");
    assert_eq!(db.history("100%", true, 0, 0, 5), json!([]));
    db.0.execute("UPDATE hist SET last=1000 WHERE url='https://a.vn/'", []).unwrap();
    let h = db.history("", false, 1001, 0, 5);
    assert_eq!((h.as_array().unwrap().len(), &h[0]["title"]), (1, &json!("A")));
    assert_eq!(db.history("", false, 1000, 0, 5), json!([]));
}
#[test]
#[ignore = "speed only"]
fn searches_fast() {
    let db = Db::open(Path::new(":memory:")).unwrap();
    db.0.execute("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<50000) INSERT INTO hist SELECT 'https://trang.vn/bai-viet/'||i, 'Đăng ký lớp học trực tuyến số '||i||' cho học sinh', 1, i FROM n", []).unwrap();
    let t = std::time::Instant::now();
    db.history("khong co", true, 0, 0, 6);
    println!("{:?} for 50000 pages", t.elapsed());
}
