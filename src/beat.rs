//! What happens by the clock: pages nobody looks at fall asleep, and workflows start on time. It runs here so the
//! interface itself can rest.
use crate::{emit, on_ui, page, web::{self, Pane}, App};
use serde_json::{json, Value};
use std::{rc::Rc, time::{Duration, Instant}};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, TrySuspendCompletedHandler};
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

/// Snapshot of one page for a rest pass.
struct Tab {
    shown: bool,
    private: bool,
    busy: bool,
    auto: bool,
    loud: bool,
    freed: bool,
    typed: bool,
    downloading: bool,
    asleep: bool,
    idle_min: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Rest {
    /// Active on screen or playing media: refresh idle timer so pausing media does not drop it right away.
    Touch,
    /// Leave alone this round.
    Keep,
    /// Quiet background tab past `sleep`: lower memory target and suspend renderer (preserves DOM, forms and private session).
    Sleep,
    /// Quiet background tab past `drop` without typed text, private session or downloads: free renderer process.
    Drop,
}

/// Decides what to do with one page, and whether it can be freed early if Windows runs short of memory.
fn plan(t: &Tab, sleep: u64, drop: u64) -> (Rest, bool) {
    if t.shown || t.loud {
        return (Rest::Touch, false);
    }
    if t.private || t.freed || t.busy || t.auto || t.downloading {
        return (Rest::Keep, false);
    }
    // Sleeping preserves unsent text. Dropping the renderer would lose it.
    let keep_data = t.typed;
    if drop > 0 && t.idle_min >= drop && !keep_data {
        return (Rest::Drop, false);
    }
    let pressure_drop = drop > 0 && t.idle_min >= 3 && !keep_data;
    if sleep > 0 && t.idle_min >= sleep && !t.asleep {
        return (Rest::Sleep, pressure_drop);
    }
    (Rest::Keep, pressure_drop)
}

/// Suspends a quiet hidden renderer and records it asleep only once WebView2 confirms suspension.
fn suspend(id: String, p: Rc<Pane>) {
    unsafe { let _ = p.view.base.SetIsVisible(false); }
    page::set_memory(&p, true);
    let Ok(wv) = p.view.wv.cast::<ICoreWebView2_3>() else { return };
    let w = Rc::downgrade(&p);
    let done = TrySuspendCompletedHandler::create(Box::new(move |res, ok| {
        let Some(p) = w.upgrade() else { return Ok(()) };
        if res.is_ok() && ok {
            if p.shown.get() || page::loud(&p) {
                if let Ok(wv) = p.view.wv.cast::<ICoreWebView2_3>() {
                    unsafe { let _ = wv.Resume(); }
                }
            } else if !p.freed.get() && !p.asleep.replace(true) {
                emit(json!({"t": "rest", "id": id}));
            }
        }
        Ok(())
    }));
    unsafe { let _ = wv.TrySuspend(&done); }
}

fn rest(a: &'static App, set: &Value) {
    let (sleep, drop) = limits(set, web::light(a));
    let (mut due, mut to_sleep, mut oldest) = (vec![], vec![], None);
    let panes: Vec<_> = a.panes.borrow().iter().map(|(k, p)| (k.clone(), p.clone())).collect();
    for (id, p) in panes {
        let tab = Tab {
            shown: p.shown.get(),
            private: p.private,
            busy: p.busy.get(),
            auto: id.starts_with("auto-"),
            loud: page::loud(&p),
            freed: p.freed.get(),
            typed: p.typed.get(),
            downloading: a.downloads.borrow().values().any(|d| d.pane == id),
            asleep: p.asleep.get(),
            idle_min: p.seen.get().elapsed().as_secs() / 60,
        };
        let (act, pressure_drop) = plan(&tab, sleep, drop);
        match act {
            Rest::Touch => p.seen.set(Instant::now()),
            Rest::Drop => due.push(id.clone()),
            Rest::Sleep => to_sleep.push((id.clone(), p.clone())),
            Rest::Keep => {}
        }
        if pressure_drop && oldest.as_ref().is_none_or(|(_, t)| p.seen.get() < *t) {
            oldest = Some((id, p.seen.get()));
        }
    }
    // Before Windows runs out of memory, the page left alone the longest gives its own back, one at each round.
    if let (true, Some((id, _))) = (due.is_empty() && crate::lab::memory_load() >= TIGHT, oldest) { due.push(id); }
    for (id, p) in to_sleep {
        if !due.contains(&id) { suspend(id, p); }
    }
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

#[test]
fn rests_background_tabs_without_losing_data_or_media() {
    let base = || Tab { shown: false, private: false, busy: false, auto: false, loud: false, freed: false, typed: false, downloading: false, asleep: false, idle_min: 0 };
    // Shown and audio-playing tabs refresh idle time and are never slept or dropped.
    assert_eq!(plan(&Tab { shown: true, idle_min: 60, ..base() }, 10, 15), (Rest::Touch, false));
    assert_eq!(plan(&Tab { loud: true, idle_min: 60, ..base() }, 10, 15), (Rest::Touch, false));
    // Loading, workflow, freed and downloading tabs are left alone (never slept or dropped).
    assert_eq!(plan(&Tab { busy: true, idle_min: 60, ..base() }, 10, 15), (Rest::Keep, false));
    assert_eq!(plan(&Tab { auto: true, idle_min: 60, ..base() }, 10, 15), (Rest::Keep, false));
    assert_eq!(plan(&Tab { freed: true, idle_min: 60, ..base() }, 10, 15), (Rest::Keep, false));
    assert_eq!(plan(&Tab { downloading: true, idle_min: 60, ..base() }, 10, 15), (Rest::Keep, false));
    // Ordinary idle tab progresses from keep -> pressure-eligible -> sleep (still pressure-eligible) -> drop.
    assert_eq!(plan(&Tab { idle_min: 2, ..base() }, 10, 15), (Rest::Keep, false));
    assert_eq!(plan(&Tab { idle_min: 3, ..base() }, 10, 15), (Rest::Keep, true));
    assert_eq!(plan(&Tab { idle_min: 10, ..base() }, 10, 15), (Rest::Sleep, true));
    assert_eq!(plan(&Tab { idle_min: 10, asleep: true, ..base() }, 10, 15), (Rest::Keep, true));
    assert_eq!(plan(&Tab { idle_min: 15, asleep: true, ..base() }, 10, 15), (Rest::Drop, false));
    // Preserve unsent forms and leave private sessions alone, even under memory pressure.
    assert_eq!(plan(&Tab { typed: true, idle_min: 30, ..base() }, 10, 15), (Rest::Sleep, false));
    assert_eq!(plan(&Tab { typed: true, asleep: true, idle_min: 30, ..base() }, 10, 15), (Rest::Keep, false));
    assert_eq!(plan(&Tab { private: true, idle_min: 30, ..base() }, 10, 15), (Rest::Keep, false));
    assert_eq!(plan(&Tab { private: true, asleep: true, idle_min: 30, ..base() }, 10, 15), (Rest::Keep, false));
    // Zero disables sleep or drop independently.
    assert_eq!(plan(&Tab { idle_min: 10, ..base() }, 0, 15), (Rest::Keep, true));
    assert_eq!(plan(&Tab { idle_min: 30, ..base() }, 10, 0), (Rest::Sleep, false));
}
