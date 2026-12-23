//! Bookmarks as the address bar and other browsers need them. The tree itself is edited by the interface.
use crate::db::{plain, Db};
use serde_json::{json, Value};
use std::cell::RefCell;

/// Every bookmark with its words ready to search, and the text they were read from.
type Ready = (String, Vec<(String, Value)>);
thread_local!(static READY: RefCell<Ready> = const { RefCell::new((String::new(), vec![])) });

fn flat(l: &Value, out: &mut Vec<(String, Value)>) {
    for m in l.as_array().into_iter().flatten() {
        if m["kids"].is_array() { flat(&m["kids"], out); continue; }
        let (t, u) = (m["title"].as_str().unwrap_or(""), m["url"].as_str().unwrap_or(""));
        out.push((plain(&format!("{t} {u}")), json!({"title": t, "url": u})));
    }
}

/// The first `n` bookmarks that hold every word of `q`. The tree is read again only after it changed.
pub fn find(db: &Db, q: &str, n: usize) -> Vec<Value> {
    let q = plain(q);
    let words: Vec<_> = q.split_whitespace().collect();
    if words.is_empty() { return vec![]; }
    READY.with_borrow_mut(|(was, l)| {
        let now = db.text("marks").unwrap_or_default();
        if *was != now {
            l.clear();
            flat(&serde_json::from_str(&now).unwrap_or_default(), l);
            *was = now;
        }
        l.iter().filter(|(t, _)| words.iter().all(|w| t.contains(w))).take(n).map(|x| x.1.clone()).collect()
    })
}

/// The file every browser can import.
pub fn html(l: &Value) -> String {
    fn safe(v: &Value) -> String { v.as_str().unwrap_or("").replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;") }
    fn rows(l: &Value, pad: &str) -> String {
        l.as_array().into_iter().flatten().map(|m| if m["kids"].is_array() {
            format!("{pad}<DT><H3>{}</H3>\n{pad}<DL><p>\n{}{pad}</DL><p>\n", safe(&m["title"]), rows(&m["kids"], &format!("{pad}    ")))
        } else {
            format!("{pad}<DT><A HREF=\"{}\">{}</A>\n", safe(&m["url"]), safe(if m["title"].as_str().is_some_and(|t| !t.is_empty()) { &m["title"] } else { &m["url"] }))
        }).collect()
    }
    format!("<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n{}</DL><p>\n", rows(l, "    "))
}

#[test]
fn finds_and_writes() {
    let db = Db::open(std::path::Path::new(":memory:")).unwrap();
    let mut l = json!([{"title": "Học", "kids": [{"title": "Đăng ký <lớp>", "url": "https://a.vn/?x=1&y=\"2\""}]}, {"title": "", "url": "https://b.vn/"}]);
    db.set("marks", &l).unwrap();
    assert_eq!(find(&db, "lop dang", 3)[0]["url"], "https://a.vn/?x=1&y=\"2\"");
    assert!(find(&db, "", 3).is_empty() && find(&db, "c.vn", 3).is_empty() && find(&db, "vn", 1).len() == 1);
    l[1]["url"] = "https://c.vn/".into();
    db.set("marks", &l).unwrap();
    assert_eq!(find(&db, "c.vn", 3).len(), 1);
    let t = html(&l);
    assert!(t.contains("HREF=\"https://a.vn/?x=1&amp;y=&quot;2&quot;\">Đăng ký &lt;lớp&gt;<") && t.contains(">https://c.vn/</A>"));
    assert_eq!(t.matches("<DL>").count(), t.matches("</DL>").count());
}
