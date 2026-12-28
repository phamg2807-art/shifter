//! Shifter's own developer tools: which process runs which page, and a DevTools-protocol line to any page.
use crate::words::tr;
use crate::{emit, web::{every, read}, App};
use serde_json::{json, Value};
use std::{
    cell::RefCell,
    collections::{HashMap, HashSet},
    time::Instant,
};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::{
    core::{Interface, Result, HSTRING},
    Win32::{
        Foundation::*,
        System::{ProcessStatus::*, Threading::*},
    },
};

const EVENTS: [&str; 7] = [
    "Network.requestWillBeSent",
    "Network.responseReceived",
    "Network.loadingFinished",
    "Network.loadingFailed",
    "Runtime.consoleAPICalled",
    "Runtime.exceptionThrown",
    "Log.entryAdded",
];

thread_local! {
    /// Processor time of each process at the last reading, for the load since then.
    static TIMES: RefCell<HashMap<u32, (u64, Instant)>> = Default::default();
    /// Pages whose protocol events already have a listener.
    static HEARD: RefCell<HashSet<String>> = Default::default();
}

pub fn private_bytes(pid: u32) -> u64 {
    usage(pid).map_or(0, |u| u.0)
}

/// Private memory and total processor time in 100 ns units.
fn usage(pid: u32) -> Option<(u64, u64)> {
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut m = PROCESS_MEMORY_COUNTERS_EX2 { cb: size_of::<PROCESS_MEMORY_COUNTERS_EX2>() as u32, ..Default::default() };
        let _ = K32GetProcessMemoryInfo(h, &mut m as *mut _ as _, m.cb);
        let (mut born, mut dead, mut kernel, mut user) = Default::default();
        let _ = GetProcessTimes(h, &mut born, &mut dead, &mut kernel, &mut user);
        let _ = CloseHandle(h);
        let t = |f: FILETIME| (f.dwHighDateTime as u64) << 32 | f.dwLowDateTime as u64;
        Some((m.PrivateWorkingSetSize as u64, t(kernel) + t(user)))
    }
}

/// Share of the whole processor, the way Task Manager counts it.
fn load(before: (u64, f64), now: (u64, f64), cores: usize) -> f64 {
    let span = (now.1 - before.1) * 1e7 * cores as f64;
    if span <= 0.0 { 0.0 } else { (100.0 * now.0.saturating_sub(before.0) as f64 / span).min(100.0) }
}


fn top_frame(f: &ICoreWebView2FrameInfo) -> u32 {
    let mut at = f.clone();
    unsafe {
        while let Ok(up) = at.cast::<ICoreWebView2FrameInfo2>().and_then(|x| x.ParentFrameInfo()) {
            at = up;
        }
        let mut id = 0;
        let _ = at.cast::<ICoreWebView2FrameInfo2>().and_then(|x| x.FrameId(&mut id));
        id
    }
}

fn row(pid: u32, kind: &str, frames: Vec<Value>, cores: usize) -> Value {
    let (mem, cpu) = usage(pid).unwrap_or_default();
    let now = Instant::now();
    let share = TIMES.with_borrow_mut(|t| t.insert(pid, (cpu, now)).map_or(0.0, |(c, at)| load((c, 0.0), (cpu, (now - at).as_secs_f64()), cores)));
    json!({"pid": pid, "kind": kind, "mem": mem, "cpu": share, "frames": frames})
}

/// Every process of the browser with its load and the pages and frames living in it.
pub fn processes(a: &'static App, r: Value) -> Result<()> {
    unsafe {
        let env: ICoreWebView2Environment13 = a.env.get().ok_or(E_POINTER)?.cast()?;
        env.GetProcessExtendedInfos(&GetProcessExtendedInfosCompletedHandler::create(Box::new(move |_, list| {
            let cores = std::thread::available_parallelism().map_or(1, |n| n.get());
            let id_of = |wv: &ICoreWebView2| {
                let mut id = 0;
                let _ = wv.cast::<ICoreWebView2_20>().and_then(|w| w.FrameId(&mut id));
                id
            };
            let mut owners: HashMap<u32, String> = a.panes.borrow().iter().map(|(k, p)| (id_of(&p.view.wv), k.clone())).collect();
            if let Some(ui) = a.ui.get() {
                owners.insert(id_of(&ui.wv), "ship".into());
            }
            let mut out = vec![row(std::process::id(), "host", vec![], cores)];
            for x in every!(list.ok_or(E_POINTER)?) {
                let info = x.ProcessInfo()?;
                let (mut pid, mut kind) = (0, COREWEBVIEW2_PROCESS_KIND_BROWSER);
                info.ProcessId(&mut pid)?;
                info.Kind(&mut kind)?;
                let mut frames = vec![];
                if let Ok(it) = x.AssociatedFrameInfos().and_then(|c| c.GetIterator()) {
                    let mut more = windows::core::BOOL(0);
                    it.HasCurrent(&mut more)?;
                    while more.as_bool() {
                        let f = it.GetCurrent()?;
                        frames.push(json!({"url": read(|p| f.Source(p)), "pane": owners.get(&top_frame(&f))}));
                        it.MoveNext(&mut more)?;
                    }
                }
                let kind = match kind {
                    COREWEBVIEW2_PROCESS_KIND_BROWSER => "browser",
                    COREWEBVIEW2_PROCESS_KIND_RENDERER => "page",
                    COREWEBVIEW2_PROCESS_KIND_GPU => "gpu",
                    COREWEBVIEW2_PROCESS_KIND_UTILITY => "utility",
                    _ => "helper",
                };
                out.push(row(pid as u32, kind, frames, cores));
            }
            let alive: HashSet<u64> = out.iter().filter_map(|v| v["pid"].as_u64()).collect();
            TIMES.with_borrow_mut(|t| t.retain(|k, _| alive.contains(&(*k as u64))));
            emit(json!({"r": r, "v": out}));
            Ok(())
        })))
    }
}

/// Sends one protocol call to a page and answers request `r` with its result.
pub fn call(wv: &ICoreWebView2, method: &str, params: &Value, r: Value) {
    let back = r.clone();
    let done = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |res, out| {
        emit(match (res, serde_json::from_str::<Value>(&out)) {
            (Ok(()), Ok(v)) => json!({"r": back, "v": v}),
            _ => json!({"r": back, "e": tr("The page did not answer this command", "Trang không trả lời lệnh này")}),
        });
        Ok(())
    }));
    let args = if params.is_object() { params.to_string() } else { "{}".into() };
    if unsafe { wv.CallDevToolsProtocolMethod(&HSTRING::from(method), &HSTRING::from(args), &done) }.is_err() {
        emit(json!({"r": r, "e": tr("The page refused this command", "Trang không nhận lệnh này")}));
    }
}

/// Turns the flow of network and console events of a page on or off.
pub fn watch(id: &str, wv: &ICoreWebView2, on: bool) -> Result<()> {
    unsafe {
        if on && HEARD.with_borrow_mut(|h| h.insert(id.to_string())) {
            for name in EVENTS {
                let i = id.to_string();
                let mut tok = 0;
                wv.GetDevToolsProtocolEventReceiver(&HSTRING::from(name))?.add_DevToolsProtocolEventReceived(
                    &DevToolsProtocolEventReceivedEventHandler::create(Box::new(move |_, args| {
                        let args = args.ok_or(E_POINTER)?;
                        let p: Value = serde_json::from_str(&read(|x| args.ParameterObjectAsJson(x))).unwrap_or(Value::Null);
                        emit(json!({"t": "cdp", "id": i, "m": name, "p": p}));
                        Ok(())
                    })),
                    &mut tok,
                )?;
            }
        }
        for domain in ["Network", "Runtime", "Log", "Performance"] {
            wv.CallDevToolsProtocolMethod(&HSTRING::from(format!("{domain}.{}", if on { "enable" } else { "disable" })), &HSTRING::from("{}"), None)?;
        }
    }
    Ok(())
}

pub fn forget(id: &str) {
    HEARD.with_borrow_mut(|h| h.remove(id));
}

/// The engine's processes and what each is for.
fn engine(a: &App) -> Result<Vec<(u32, COREWEBVIEW2_PROCESS_KIND)>> {
    unsafe {
        every!(a.env.get().ok_or(E_POINTER)?.cast::<ICoreWebView2Environment8>()?.GetProcessInfos()?).iter().map(|x| {
            let (mut pid, mut kind) = (0, COREWEBVIEW2_PROCESS_KIND_BROWSER);
            x.ProcessId(&mut pid)?;
            x.Kind(&mut kind)?;
            Ok((pid as u32, kind))
        }).collect()
    }
}

/// Every process that draws pages, with the numbers of the pages it draws a part of.
pub fn drawn(a: &App, then: Box<dyn FnOnce(Vec<(u32, Vec<u32>)>)>) {
    let env = a.env.get().and_then(|e| e.cast::<ICoreWebView2Environment13>().ok());
    let Some(env) = env else { return then(vec![]) };
    let _ = unsafe { env.GetProcessExtendedInfos(&GetProcessExtendedInfosCompletedHandler::create(Box::new(move |_, list| {
        then(list.map_or(Ok(vec![]), |l| tops(&l)).unwrap_or_default());
        Ok(())
    }))) };
}

fn tops(list: &ICoreWebView2ProcessExtendedInfoCollection) -> Result<Vec<(u32, Vec<u32>)>> {
    let mut all = vec![];
    unsafe {
        for x in every!(list) {
            let (info, frames) = (x.ProcessInfo()?, x.AssociatedFrameInfos()?.GetIterator()?);
            let (mut pid, mut kind, mut more, mut own) = (0, COREWEBVIEW2_PROCESS_KIND_BROWSER, Default::default(), vec![]);
            info.ProcessId(&mut pid)?;
            info.Kind(&mut kind)?;
            if kind != COREWEBVIEW2_PROCESS_KIND_RENDERER { continue }
            frames.HasCurrent(&mut more)?;
            while more.as_bool() {
                own.push(top_frame(&frames.GetCurrent()?));
                frames.MoveNext(&mut more)?;
            }
            all.push((pid as u32, own));
        }
    }
    Ok(all)
}

pub fn pids(a: &App) -> Vec<u32> {
    std::iter::once(std::process::id()).chain(engine(a).unwrap_or_default().into_iter().map(|x| x.0)).collect()
}

/// Only processes that draw pages may be ended from the interface.
pub fn is_page(a: &App, pid: u32) -> bool {
    engine(a).is_ok_and(|l| l.contains(&(pid, COREWEBVIEW2_PROCESS_KIND_RENDERER)))
}

/// Ends one page process. Only processes the caller has listed as Shifter's own pages may be passed.
pub fn end(pid: u32) -> bool {
    unsafe {
        let Ok(h) = OpenProcess(PROCESS_TERMINATE, false, pid) else { return false };
        let ok = TerminateProcess(h, 1).is_ok();
        let _ = CloseHandle(h);
        ok
    }
}

#[test]
fn load_is_a_share_of_all_cores() {
    // One core busy for a full second on a four-core machine.
    assert_eq!(load((0, 0.0), (10_000_000, 1.0), 4), 25.0);
    assert_eq!(load((5, 0.0), (0, 1.0), 4), 0.0);
    assert_eq!(load((0, 1.0), (10, 1.0), 4), 0.0);
}
