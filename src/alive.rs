//! Sees to it that the interface is there and draws. The engine can stop drawing it without reporting any failure: the
//! window then shows a dead picture, or only its glass. Asking for one drawn frame is the only way to know.
use crate::{dev, emit, page, system, web::later, App};
use serde_json::json;
use std::{cell::Cell, time::{Duration, Instant}};
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use windows::{core::Interface, Win32::UI::WindowsAndMessaging::IsIconic};

/// How long one frame may take, and how many in a row may fail before the interface starts again.
const WAIT: u64 = 3000;
const TRIES: u32 = 3;

#[derive(Default)]
struct State {
    /// The interface has started; before that it owes no answer.
    ready: Cell<bool>,
    front: Cell<bool>,
    touched: Cell<Option<Instant>>,
    asked: Cell<u32>,
    seen: Cell<u32>,
    missed: Cell<u32>,
    waiting: Cell<bool>,
}
thread_local!(static S: State = State::default());

pub fn ready() { S.with(|s| { s.ready.set(true); s.missed.set(0); }) }
pub fn answered(n: u32) { S.with(|s| s.seen.set(n)) }

/// The window came to the front or left it.
pub fn front(a: &App, on: bool) {
    S.with(|s| s.front.set(on));
    if on { touched(a); }
}

/// The user did something here, so somebody is looking.
pub fn touched(a: &App) {
    S.with(|s| s.touched.set(Some(Instant::now())));
    look(a);
}

fn watched(a: &App) -> bool {
    S.with(|s| s.ready.get() && s.front.get() && s.touched.get().is_some_and(|t| t.elapsed() < Duration::from_secs(20)))
        && !a.hidden.get() && !unsafe { IsIconic(a.hwnd) }.as_bool()
}

fn look(a: &App) {
    if !watched(a) || S.with(|s| s.waiting.replace(true)) { return; }
    let n = S.with(|s| { s.asked.set(s.asked.get() + 1); s.asked.get() });
    emit(json!({"t": "ping", "n": n}));
    later(WAIT, move |a| judge(a, n));
}

fn judge(a: &'static App, n: u32) {
    S.with(|s| s.waiting.set(false));
    if S.with(|s| s.seen.get()) >= n { return S.with(|s| s.missed.set(0)); }
    // With the screen off or another program in front, no frame is no fault.
    if !watched(a) { return; }
    let missed = S.with(|s| { s.missed.set(s.missed.get() + 1); s.missed.get() });
    if missed < TRIES {
        revive(a);
        return look(a);
    }
    system::note(a, "interface: did not draw, started again");
    S.with(|s| { s.ready.set(false); s.missed.set(0); });
    restart(a);
}

/// Hangs the interface into the window anew, which costs nothing when it was well.
fn revive(a: &App) {
    let Some(ui) = a.ui.get() else { return };
    unsafe {
        let _ = ui.base.SetIsVisible(false);
        let _ = ui.comp.SetRootVisualTarget(&a.comp.ui);
        let _ = ui.base.SetIsVisible(true);
    }
    let _ = a.comp.ui.SetIsVisible(a.full.borrow().is_none());
    crate::shell::resized(a);
}

/// Ends the process of the interface. The engine reports that, and the interface loads again.
fn restart(a: &'static App) {
    let _ = page::whole(a, None);
    dev::drawn(a, Box::new(move |all| {
        let Some(ui) = a.ui.get() else { return };
        let mut own = 0;
        let _ = unsafe { ui.wv.cast::<ICoreWebView2_20>().and_then(|w| w.FrameId(&mut own)) };
        match all.iter().find(|(_, tops)| own != 0 && tops.contains(&own)) {
            Some((pid, _)) if dev::end(*pid) => {}
            _ => { let _ = unsafe { ui.wv.Reload() }; }
        }
    }));
}
