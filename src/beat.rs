//! What happens by the clock: pages nobody looks at fall asleep, and workflows start on time. It runs here so the
//! interface itself can rest.
use crate::{emit, on_ui, page, web, App};
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use windows::{core::Interface, Win32::{Foundation::{FILETIME, SYSTEMTIME}, System::SystemInformation::*}};

/// Percent of the computer's memory in use.
const TIGHT: u32 = 88;
const DAY: i64 = 86_400_000;

/// One quiet thread for the life of the window.
pub fn start() {
    std::thread::spawn(|| {
        std::thread::sleep(Duration::from_secs(5));
        loop {
            on_ui(|a| {
                let set = a.db.get("settings").unwrap_or(Value::Null);
                rest(a, &set);
                flows(a, &set);
            });
            std::thread::sleep(Duration::from_secs(15));
        }
    });
}

/// Minutes after which a hidden page sleeps, and after which it gives all its memory back; 0 is never.
fn limits(set: &Value, light: bool) -> (u64, u64) {
    let (s, d) = (set["sleep"].as_u64().unwrap_or(10), set["drop"].as_u64().unwrap_or(15));
    let least = |v: u64, max: u64| if v == 0 { max } else { v.min(max) };
    if light { (least(s, 3), least(d, 10)) } else { (s, d) }
}

fn rest(a: &'static App, set: &Value) {
    let (sleep, drop) = limits(set, web::light(a));
    let (mut due, mut oldest) = (vec![], None);
    let panes: Vec<_> = a.panes.borrow().iter().map(|(k, p)| (k.clone(), p.clone())).collect();
    for (id, p) in panes {
        // A workflow's own page has no tab and closes by itself. Private pages stay as they are.
        if p.shown.get() { p.seen.set(Instant::now()); continue; }
        if p.private || p.busy.get() || id.starts_with("auto-") || page::loud(&p) { continue; }
        let idle = p.seen.get().elapsed().as_secs() / 60;
        // Words the user typed would be lost, and so would a download the page itself makes.
        let keep = p.freed.get() || p.typed.get() || a.downloads.borrow().values().any(|d| d.pane == id);
        if drop > 0 && idle >= drop && !keep {
            due.push(id);
        } else if sleep > 0 && idle >= sleep && !p.asleep.replace(true) {
            unsafe { let _ = p.view.wv.cast::<ICoreWebView2_3>().and_then(|w| w.TrySuspend(None)); }
            emit(json!({"t": "rest", "id": id}));
        } else if drop > 0 && idle >= 3 && !keep && oldest.as_ref().is_none_or(|(_, t)| p.seen.get() < *t) {
            oldest = Some((id, p.seen.get()));
        }
    }
    // Before Windows runs out of memory, the page left alone the longest gives its own back, one at each round.
    if let (true, Some((id, _))) = (due.is_empty() && crate::lab::memory_load() >= TIGHT, oldest) { due.push(id); }
    if !due.is_empty() { page::free(a, due); }
}

/// Now, today's midnight here, both in milliseconds, and the day of the week from Sunday.
struct Now { ms: i64, day: i64, week: i64 }
fn now() -> Now {
    let (t, l): (FILETIME, SYSTEMTIME) = unsafe { (GetSystemTimeAsFileTime(), GetLocalTime()) };
    let ms = (((t.dwHighDateTime as i64) << 32 | t.dwLowDateTime as i64) - 116_444_736_000_000_000) / 10_000;
    let into = ((l.wHour as i64 * 60 + l.wMinute as i64) * 60 + l.wSecond as i64) * 1000 + l.wMilliseconds as i64;
    Now { ms, day: ms - into, week: l.wDayOfWeek as i64 }
}

fn begin(f: &Value) -> Option<&Value> { f["nodes"].as_array()?.iter().find(|n| n["type"] == "start").map(|n| &n["p"]) }
fn num(v: &Value) -> Option<i64> { v.as_i64().or_else(|| v.as_f64().map(|x| x as i64)).or_else(|| v.as_str()?.trim().parse().ok()) }
/// How far into the day a daily workflow runs.
fn at(p: &Value) -> i64 {
    let (h, m) = p["at"].as_str().and_then(|s| s.split_once(':')).unwrap_or(("8", "0"));
    (h.parse::<i64>().unwrap_or(8) * 60 + m.parse::<i64>().unwrap_or(0)) * 60_000
}
fn on_day(p: &Value, week: i64) -> bool { p["days"].as_array().is_none_or(|l| l.is_empty() || l.iter().any(|d| num(d) == Some(week % 7))) }
fn last(f: &Value) -> Option<i64> { num(&f["last"]).or_else(|| num(&f["made"])) }
fn every(p: &Value) -> i64 { num(&p["min"]).filter(|n| *n != 0).unwrap_or(30).max(1) * 60_000 }

/// Whether a workflow should run now. A run missed earlier the same day still happens.
fn due(f: &Value, n: &Now) -> bool {
    let Some(p) = begin(f).filter(|_| f["on"] == true) else { return false };
    let last = last(f).unwrap_or(0);
    match p["when"].as_str() {
        Some("every") => n.ms - last >= every(p),
        Some("daily") => { let t = n.day + at(p); n.ms >= t && last < t && on_day(p, n.week) }
        _ => false,
    }
}

/// When a workflow runs next; nothing when only the user or a page starts it.
fn next(f: &Value, n: &Now) -> Option<i64> {
    let p = begin(f).filter(|_| f["on"] == true)?;
    match p["when"].as_str()? {
        "every" => Some(n.ms.max(last(f).unwrap_or(n.ms) + every(p))),
        "daily" if due(f, n) => Some(n.ms),
        // shortcut: a day is 24 hours here, so where clocks change the shown time is an hour off for that week.
        "daily" => (0..8).map(|i| (n.day + i * DAY + at(p), n.week + i)).find(|(t, w)| *t > n.ms && on_day(p, *w)).map(|x| x.0),
        _ => None,
    }
}
pub fn next_run(f: &Value) -> Value { json!(next(f, &now())) }

fn flows(a: &App, set: &Value) {
    // Schedules belong to the first window, and to people who kept the Lab. Nothing runs during a test.
    if a.who.win != 0 || a.exam.get() || set["packs"].as_array().is_some_and(|l| !l.iter().any(|p| p == "lab")) { return; }
    let n = now();
    for f in a.db.get("flows").iter().filter_map(Value::as_array).flatten().filter(|f| due(f, &n)) {
        // With the last run it was judged by: the interface may know of a newer one not yet written down.
        emit(json!({"t": "due", "flow": f["id"], "last": f["last"]}));
    }
}

#[test]
fn keeps_time() {
    let flow = |p: Value, last: i64| json!({"on": true, "last": last, "nodes": [{"type": "start", "p": p}]});
    // Wednesday, half past nine.
    let n = Now { ms: 100 * DAY + 9 * 3_600_000 + 1_800_000, day: 100 * DAY, week: 3 };
    let hour = 3_600_000;
    let d = |at: &str, days: Value, last: i64| flow(json!({"when": "daily", "at": at, "days": days}), last);
    assert!(due(&d("09:00", json!([]), 0), &n) && due(&d("09:30", json!([3]), 0), &n));
    assert!(!due(&d("09:00", json!([]), n.day + 9 * hour), &n) && !due(&d("10:00", json!([]), 0), &n) && !due(&d("09:00", json!([4]), 0), &n));
    assert_eq!(next(&d("10:00", json!([]), 0), &n), Some(n.day + 10 * hour));
    assert_eq!(next(&d("09:00", json!([]), n.ms), &n), Some(n.day + DAY + 9 * hour));
    assert_eq!(next(&d("08:00", json!([0]), n.ms), &n), Some(n.day + 4 * DAY + 8 * hour));
    assert_eq!(next(&d("09:00", json!([3]), n.ms), &n), Some(n.day + 7 * DAY + 9 * hour));
    let e = |min: Value, last: i64| flow(json!({"when": "every", "min": min}), last);
    assert!(due(&e(json!("30"), n.ms - 30 * 60_000), &n) && !due(&e(json!(30), n.ms - 29 * 60_000), &n) && due(&e(json!(0), n.ms - 30 * 60_000), &n));
    assert_eq!(next(&e(json!(5), n.ms - 60_000), &n), Some(n.ms + 4 * 60_000));
    assert!(!due(&json!({"on": false, "nodes": [{"type": "start", "p": {"when": "every", "min": 1}}]}), &n));
    assert_eq!(next(&flow(json!({"when": "hand"}), 0), &n), None);
    let real = now();
    assert!((real.ms / 1000 - crate::db::now()).abs() <= 1 && (0..DAY).contains(&(real.ms - real.day)));
    assert_eq!((limits(&json!({}), false), limits(&json!({"sleep": 0, "drop": 0}), false), limits(&json!({"sleep": 0, "drop": 60}), true)), ((10, 15), (0, 0), (3, 10)));
}
