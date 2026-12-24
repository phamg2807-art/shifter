//! Choices that live in the engine: colours, tracking, saved passwords, and how private pages differ.
use crate::{web::{read, Pane}, App};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use windows::{
    core::{Interface, Result, BOOL, HSTRING},
    Win32::{Foundation::E_POINTER, Graphics::Dwm::*},
};

/// Every page asks not to be tracked and opens without the tags that follow a visitor, encrypted where it can be. Private pages always do.
pub static CLEAN: AtomicBool = AtomicBool::new(true);
pub static DARK: AtomicBool = AtomicBool::new(false);
pub static OLED: AtomicBool = AtomicBool::new(false);

/// YouTube reads this mark to turn its dark grey into black.
pub const BLACK_ON: &str = "document.documentElement?.setAttribute('ship-oled','')||addEventListener('DOMContentLoaded',()=>document.documentElement.setAttribute('ship-oled',''))";
const BLACK_OFF: &str = "document.documentElement?.removeAttribute('ship-oled')";

pub fn profile(a: &App) -> Result<ICoreWebView2Profile7> {
    a.usual.get().ok_or(E_POINTER)?.1.cast()
}

/// Choices that live in the engine's own profile.
pub fn apply_prefs(p: &ICoreWebView2Profile, v: &Value) -> Result<()> {
    unsafe {
        p.SetPreferredColorScheme(match v["scheme"].as_str() {
            Some("dark") => COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK,
            Some("auto") => COREWEBVIEW2_PREFERRED_COLOR_SCHEME_AUTO,
            Some("light") => COREWEBVIEW2_PREFERRED_COLOR_SCHEME_LIGHT,
            _ if DARK.load(Ordering::Relaxed) => COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK,
            _ => COREWEBVIEW2_PREFERRED_COLOR_SCHEME_LIGHT,
        })?;
        p.cast::<ICoreWebView2Profile3>()?.SetPreferredTrackingPreventionLevel(match v["track"].as_str() {
            Some("none") => COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_NONE,
            Some("strict") => COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_STRICT,
            _ => COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_BALANCED,
        })?;
        let p: ICoreWebView2Profile6 = p.cast()?;
        p.SetIsPasswordAutosaveEnabled(v["passwords"] != false)?;
        p.SetIsGeneralAutofillEnabled(v["forms"] != false)
    }
}

/// Private pages keep nothing and are guarded as strictly as the engine can.
pub fn private_prefs(a: &App, p: &Pane) -> Result<()> {
    unsafe {
        let own = p.view.wv.cast::<ICoreWebView2_13>()?.Profile()?;
        let mut v = a.db.get("prefs").filter(Value::is_object).unwrap_or(json!({}));
        v["track"] = "strict".into();
        v["passwords"] = false.into();
        v["forms"] = false.into();
        apply_prefs(&own, &v)?;
        own.SetDefaultDownloadFolderPath(&HSTRING::from(read(|x| profile(a)?.DefaultDownloadFolderPath(x))))
    }
}

/// Puts on the colours the interface chose: the glass, the window's frame and the pages' own scheme.
pub unsafe fn wear(a: &App, m: &Value) {
    let c: Vec<[u8; 4]> = serde_json::from_value(m["v"].clone()).unwrap_or_default();
    let _ = a.comp.tint(&c);
    let (dark, oled) = (m["dark"] == true, m["oled"] == true);
    a.comp.look.set(if oled { 2 } else { dark as usize });
    let lite = m["lite"] == true;
    if a.comp.lite.replace(lite) != lite { crate::page::lighter(a, lite); }
    let back = if m["lite"] == true { DWMSBT_NONE } else { DWMSBT_TRANSIENTWINDOW };
    let _ = DwmSetWindowAttribute(a.hwnd, DWMWA_SYSTEMBACKDROP_TYPE, &back as *const _ as _, 4);
    if OLED.swap(oled, Ordering::Relaxed) != oled {
        for p in a.panes.borrow().values() {
            let _ = p.view.wv.ExecuteScript(&HSTRING::from(if oled { BLACK_ON } else { BLACK_OFF }), None);
        }
    }
    if DARK.swap(dark, Ordering::Relaxed) != dark || dark {
        let on = BOOL::from(dark);
        let _ = DwmSetWindowAttribute(a.hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, &on as *const _ as _, 4);
        // Sites follow the browser unless told otherwise.
        let _ = profile(a).and_then(|p| apply_prefs(&p.cast()?, &a.db.get("prefs").unwrap_or(Value::Null)));
        if let Some(p) = a.panes.borrow().values().find(|p| p.private) {
            let _ = private_prefs(a, p);
        }
    }
}

/// The colour behind a page before it draws: 0xRRGGBB.
pub const WHITE: i32 = 0xff_ffff;
pub fn theme_ground() -> i32 { if !DARK.load(Ordering::Relaxed) { WHITE } else if OLED.load(Ordering::Relaxed) { 0 } else { 0x17181d } }
pub fn backdrop(v: &ICoreWebView2Controller, rgb: i32) -> Result<()> {
    let [_, r, g, b] = rgb.to_be_bytes();
    unsafe { v.cast::<ICoreWebView2Controller2>()?.SetDefaultBackgroundColor(COREWEBVIEW2_COLOR { A: 255, R: r, G: g, B: b }) }
}
