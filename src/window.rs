//! The window: which view each mouse event belongs to, dropping files, and every message Windows sends.
use crate::{alive, app, emit, many, page, run_jobs, shell::resized, system::{notify, os_dark, tray_menu, wake}, web::{shutdown, View}, App, SIGNED_OUT, WM_JOBS, WM_TRAY};
use serde_json::json;
use std::{cell::RefCell, rc::Rc};
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use windows::{
    core::*,
    Win32::{
        Foundation::*,
        Graphics::Gdi::*,
        System::{Com::IDataObject, DataExchange::COPYDATASTRUCT, Ole::*, SystemServices::MODIFIERKEYS_FLAGS, Threading::{AttachThreadInput, GetCurrentThreadId}},
        UI::{Controls::*, HiDpi::*, Input::KeyboardAndMouse::*, Shell::*, WindowsAndMessaging::*},
    },
};

/// No WS_SYSMENU: with it, Windows paints its own caption buttons under ours.
pub const FRAME: WINDOW_STYLE = WINDOW_STYLE(WS_OVERLAPPEDWINDOW.0 & !WS_SYSMENU.0);

fn inside(r: &RECT, p: POINT) -> bool {
    p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom
}

impl App {
    /// Loads the interface again, for a new language.
    pub fn fresh(&self) {
        if let Some(v) = self.ui.get() { let _ = unsafe { v.wv.Reload() }; }
    }

    pub fn scale(&self) -> f64 {
        unsafe { GetDpiForWindow(self.hwnd) as f64 / 96.0 }
    }

    pub fn client(&self) -> RECT {
        let mut r = RECT::default();
        unsafe {
            let _ = GetClientRect(self.hwnd, &mut r);
        }
        r
    }

    fn hit(&self, p: POINT) -> Option<Rc<View>> {
        if !self.cover.get() && !self.solid.borrow().iter().any(|r| inside(r, p)) {
            let panes = self.panes.borrow();
            // Only while a page really fills the screen: a page wrongly remembered here would swallow every click.
            if let Some(x) = self.full.borrow().as_ref().filter(|_| self.wide.get() & 2 != 0).and_then(|id| panes.get(id)) {
                return Some(x.view.clone());
            }
            if let Some(x) = self.front.borrow().as_ref().and_then(|id| panes.get(id)) {
                let r = x.view.rect.get();
                if inside(&r, p) {
                    return Some(x.view.clone());
                }
                // The page it floats over is dimmed: a click there closes the floating one. Other pages work as usual.
                if panes.values().any(|y| y.shown.get() && inside(&y.view.rect.get(), p) && inside(&y.view.rect.get(), POINT { x: r.left, y: r.top })) {
                    return self.ui.get().cloned();
                }
            }
            if let Some(x) = panes.values().find(|x| x.shown.get() && inside(&x.view.rect.get(), p)) {
                return Some(x.view.clone());
            }
        }
        self.ui.get().cloned()
    }

    /// What the pointer is over, for Windows: an edge, the maximise button, the caption or the inside.
    unsafe fn part_at(&self, l: LPARAM) -> u32 {
        let mut p = POINT { x: l.0 as i16 as i32, y: (l.0 >> 16) as i16 as i32 };
        let _ = ScreenToClient(self.hwnd, &mut p);
        let c = self.client();
        if self.wide.get() == 0 && !IsZoomed(self.hwnd).as_bool() {
            let b = (6.0 * self.scale()) as i32;
            let (l, r, t, m) = (p.x < b, p.x >= c.right - b, p.y < b, p.y >= c.bottom - b);
            let edge = match (l, r, t, m) {
                (true, _, true, _) => HTTOPLEFT,
                (_, true, true, _) => HTTOPRIGHT,
                (true, _, _, true) => HTBOTTOMLEFT,
                (_, true, _, true) => HTBOTTOMRIGHT,
                (true, ..) => HTLEFT,
                (_, true, ..) => HTRIGHT,
                (_, _, true, _) => HTTOP,
                (_, _, _, true) => HTBOTTOM,
                _ => HTCLIENT,
            };
            if edge != HTCLIENT {
                return edge;
            }
        }
        if let (Some(ui), Some(t)) = (self.ui.get(), self.hit(p)) {
            if Rc::ptr_eq(ui, &t) && self.capture.borrow().is_none() {
                // Named as the maximise button, so Windows offers its snap layouts there.
                if self.on_max(p) {
                    return HTMAXBUTTON;
                }
                let mut k = COREWEBVIEW2_NON_CLIENT_REGION_KIND_CLIENT;
                if let Ok(c4) = ui.comp.cast::<ICoreWebView2CompositionController4>() {
                    let _ = c4.GetNonClientRegionAtPoint(p, &mut k);
                }
                if k == COREWEBVIEW2_NON_CLIENT_REGION_KIND_CAPTION {
                    return HTCAPTION;
                }
            }
        }
        HTCLIENT
    }

    /// The maximise button, at the place the style sheet gives it (`.wc`): 40 wide, left of the 46 wide close button.
    fn on_max(&self, p: POINT) -> bool {
        let (k, right) = (self.scale(), self.client().right as f64);
        let (x, y) = ((right - p.x as f64) / k, p.y as f64 / k);
        self.wide.get() == 0 && !self.exam.get() && x > 46.0 && x <= 86.0 && (0.0..46.0).contains(&y)
    }

    fn mouse(&self, msg: u32, w: WPARAM, l: LPARAM) {
        let mut p = POINT { x: l.0 as i16 as i32, y: (l.0 >> 16) as i16 as i32 };
        let wheel = msg == WM_MOUSEWHEEL || msg == WM_MOUSEHWHEEL;
        if wheel {
            unsafe {
                let _ = ScreenToClient(self.hwnd, &mut p);
            }
        }
        // No button is down, so nothing is held: the release went to somebody else, as after a drag out of the page.
        if msg == WM_MOUSEMOVE && w.0 & 0x73 == 0 && self.capture.borrow().is_some() {
            unsafe { let _ = ReleaseCapture(); }
            *self.capture.borrow_mut() = None;
        }
        let held = self.capture.borrow().clone();
        let Some(t) = held.or_else(|| self.hit(p)) else { return };
        self.enter(Some(t.clone()));
        if self.strokes.get() && !self.ui.get().is_some_and(|u| Rc::ptr_eq(u, &t)) && self.drawn(msg, w, p, &t) {
            return;
        }
        let down = matches!(msg, WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_MBUTTONDOWN | WM_XBUTTONDOWN | WM_LBUTTONDBLCLK | WM_RBUTTONDBLCLK | WM_MBUTTONDBLCLK);
        let up = matches!(msg, WM_LBUTTONUP | WM_RBUTTONUP | WM_MBUTTONUP | WM_XBUTTONUP);
        unsafe {
            if down {
                alive::touched(self);
                SetCapture(self.hwnd);
                *self.capture.borrow_mut() = Some(t.clone());
                self.focus_on(&t);
            }
            let r = t.rect.get();
            let data = if wheel || matches!(msg, WM_XBUTTONDOWN | WM_XBUTTONUP | WM_XBUTTONDBLCLK) { (w.0 >> 16) as i16 as i32 as u32 } else { 0 };
            let _ = t.comp.SendMouseInput(
                COREWEBVIEW2_MOUSE_EVENT_KIND(msg as i32),
                COREWEBVIEW2_MOUSE_EVENT_VIRTUAL_KEYS((w.0 & 0xffff) as i32),
                data,
                POINT { x: p.x - r.left, y: p.y - r.top },
            );
            // MK_LBUTTON | MK_RBUTTON | MK_MBUTTON | MK_XBUTTON1 | MK_XBUTTON2
            if up && w.0 & 0x73 == 0 {
                let _ = ReleaseCapture();
                *self.capture.borrow_mut() = None;
            }
        }
    }

    /// Follows a stroke with the right button over a page. The page hears of the press only once it turns out to be a plain click.
    fn drawn(&self, msg: u32, w: WPARAM, p: POINT, t: &Rc<View>) -> bool {
        match msg {
            WM_RBUTTONDOWN if w.0 & 0x71 == 0 => {
                unsafe { SetCapture(self.hwnd) };
                *self.capture.borrow_mut() = Some(t.clone());
                *self.stroke.borrow_mut() = Some((w, p, p, String::new()));
                self.focus_on(t);
                true
            }
            WM_MOUSEMOVE => {
                let mut s = self.stroke.borrow_mut();
                let Some((_, _, last, path)) = s.as_mut() else { return false };
                let (turn, far) = heading(p.x - last.x, p.y - last.y, (28.0 * self.scale()) as i32);
                if far {
                    *last = p;
                }
                if let Some(c) = turn.filter(|c| !path.ends_with(*c) && path.len() < 4) {
                    path.push(c);
                    emit(json!({"t": "stroke", "d": path}));
                }
                true
            }
            WM_RBUTTONUP => {
                let Some((down, from, _, path)) = self.stroke.borrow_mut().take() else { return false };
                if path.is_empty() {
                    let r = t.rect.get();
                    unsafe {
                        let _ = t.comp.SendMouseInput(COREWEBVIEW2_MOUSE_EVENT_KIND_RIGHT_BUTTON_DOWN, COREWEBVIEW2_MOUSE_EVENT_VIRTUAL_KEYS((down.0 & 0xffff) as i32), 0, POINT { x: from.x - r.left, y: from.y - r.top });
                    }
                    return false;
                }
                unsafe {
                    let _ = ReleaseCapture();
                }
                emit(json!({"t": "stroke", "d": path, "end": true}));
                true
            }
            _ => false,
        }
    }

    /// Moves hover from one view to another, or out of the window.
    fn enter(&self, t: Option<Rc<View>>) {
        let old = self.hover.replace(t.clone());
        let same = match (&old, &t) {
            (Some(a), Some(b)) => Rc::ptr_eq(a, b),
            (None, None) => true,
            _ => false,
        };
        if same {
            return;
        }
        unsafe {
            if let Some(o) = old {
                let _ = o.comp.SendMouseInput(COREWEBVIEW2_MOUSE_EVENT_KIND_LEAVE, COREWEBVIEW2_MOUSE_EVENT_VIRTUAL_KEYS_NONE, 0, POINT::default());
            }
            let mut e = TRACKMOUSEEVENT { cbSize: size_of::<TRACKMOUSEEVENT>() as u32, dwFlags: if self.frame.get() { TME_LEAVE | TME_NONCLIENT } else { TME_LEAVE }, hwndTrack: self.hwnd, dwHoverTime: 0 };
            let _ = TrackMouseEvent(&mut e);
        }
        self.cursor();
    }

    pub fn cursor(&self) {
        if let Some(v) = self.hover.borrow().as_ref() {
            let mut c = HCURSOR::default();
            unsafe {
                if v.comp.Cursor(&mut c).is_ok() {
                    SetCursor(Some(c));
                }
            }
        }
    }

    pub fn is_hovered(&self, v: &View) -> bool {
        self.hover.borrow().as_ref().is_some_and(|h| h.comp == v.comp)
    }

    pub fn focus_on(&self, v: &Rc<View>) {
        *self.focus.borrow_mut() = Some(v.clone());
        unsafe {
            let _ = v.base.MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        }
    }

    fn keep_place(&self) {
        if self.wide.get() != 0 { return; }
        unsafe {
            let mut p = WINDOWPLACEMENT { length: size_of::<WINDOWPLACEMENT>() as u32, ..Default::default() };
            let _ = GetWindowPlacement(self.hwnd, &mut p);
            let r = p.rcNormalPosition;
            let _ = self.db.set(&self.who.key("window"), &json!([r.left, r.top, r.right, r.bottom, IsZoomed(self.hwnd).as_bool()]));
        }
    }

    /// Lets go of a view that is closing, so that no later mouse move or key goes to it.
    pub fn forget(&self, v: &Rc<View>) {
        for held in [&self.hover, &self.capture, &self.focus] {
            if held.borrow().as_ref().is_some_and(|h| Rc::ptr_eq(h, v)) {
                *held.borrow_mut() = None;
            }
        }
    }

    pub fn fullscreen(&self, why: u8, on: bool) {
        let old = self.wide.get();
        let new = if on { old | why } else { old & !why };
        self.wide.set(new);
        if (old == 0) == (new == 0) {
            return;
        }
        unsafe {
            let style = GetWindowLongPtrW(self.hwnd, GWL_STYLE) as u32;
            if on {
                let mut p = WINDOWPLACEMENT { length: size_of::<WINDOWPLACEMENT>() as u32, ..Default::default() };
                let _ = GetWindowPlacement(self.hwnd, &mut p);
                self.placement.set(p);
                let mut m = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
                let _ = GetMonitorInfoW(MonitorFromWindow(self.hwnd, MONITOR_DEFAULTTONEAREST), &mut m);
                let r = m.rcMonitor;
                SetWindowLongPtrW(self.hwnd, GWL_STYLE, (style & !FRAME.0) as isize);
                let _ = SetWindowPos(self.hwnd, Some(HWND_TOP), r.left, r.top, r.right - r.left, r.bottom - r.top, SWP_FRAMECHANGED | SWP_NOOWNERZORDER);
            } else {
                SetWindowLongPtrW(self.hwnd, GWL_STYLE, (style | FRAME.0) as isize);
                let _ = SetWindowPlacement(self.hwnd, &self.placement.get());
                let _ = SetWindowPos(self.hwnd, None, 0, 0, 0, 0, SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER);
            }
        }
    }
}

/// The direction of a movement once it is long enough to mean one, and whether it was long enough.
fn heading(x: i32, y: i32, least: i32) -> (Option<char>, bool) {
    if x.abs().max(y.abs()) < least {
        return (None, false);
    }
    // A slanted movement counts as neither.
    let c = if x.abs() > 2 * y.abs() { Some(if x < 0 { 'L' } else { 'R' }) } else if y.abs() > 2 * x.abs() { Some(if y < 0 { 'U' } else { 'D' }) } else { None };
    (c, true)
}

/// Forwards drags from Explorer and between pages to whichever view is under the pointer.
#[implement(IDropTarget)]
pub struct Drops {
    pub over: RefCell<Option<Rc<View>>>,
    pub data: RefCell<Option<IDataObject>>,
}

impl Drops_Impl {
    fn local(&self, v: &View, pt: &POINTL) -> POINT {
        let mut p = POINT { x: pt.x, y: pt.y };
        unsafe {
            let _ = ScreenToClient(app().unwrap().hwnd, &mut p);
        }
        let r = v.rect.get();
        POINT { x: p.x - r.left, y: p.y - r.top }
    }
    fn step(&self, keys: u32, pt: &POINTL, effect: *mut DROPEFFECT) -> Result<()> {
        let mut p = POINT { x: pt.x, y: pt.y };
        unsafe {
            let _ = ScreenToClient(app().unwrap().hwnd, &mut p);
            let now = app().unwrap().hit(p);
            let old = self.over.replace(now.clone());
            let Some(v) = now else { return Ok(()) };
            let c: ICoreWebView2CompositionController3 = v.comp.cast()?;
            let at = self.local(&v, pt);
            if old.as_ref().is_some_and(|o| Rc::ptr_eq(o, &v)) {
                return c.DragOver(keys, at, effect as *mut u32);
            }
            if let Some(o) = old {
                let _ = o.comp.cast::<ICoreWebView2CompositionController3>()?.DragLeave();
            }
            c.DragEnter(self.data.borrow().as_ref(), keys, at, effect as *mut u32)
        }
    }
}

impl IDropTarget_Impl for Drops_Impl {
    fn DragEnter(&self, d: Ref<IDataObject>, k: MODIFIERKEYS_FLAGS, pt: &POINTL, e: *mut DROPEFFECT) -> Result<()> {
        *self.data.borrow_mut() = d.cloned();
        self.step(k.0, pt, e)
    }
    fn DragOver(&self, k: MODIFIERKEYS_FLAGS, pt: &POINTL, e: *mut DROPEFFECT) -> Result<()> {
        self.step(k.0, pt, e)
    }
    fn DragLeave(&self) -> Result<()> {
        *self.data.borrow_mut() = None;
        match self.over.take() {
            Some(o) => unsafe { o.comp.cast::<ICoreWebView2CompositionController3>()?.DragLeave() },
            None => Ok(()),
        }
    }
    fn Drop(&self, d: Ref<IDataObject>, k: MODIFIERKEYS_FLAGS, pt: &POINTL, e: *mut DROPEFFECT) -> Result<()> {
        *self.data.borrow_mut() = None;
        match self.over.take() {
            Some(o) => unsafe { o.comp.cast::<ICoreWebView2CompositionController3>()?.Drop(d.as_ref(), k.0, self.local(&o, pt), e as *mut u32) },
            None => Ok(()),
        }
    }
}

/// Lets the user drop a file that is on this computer somewhere else, as from Explorer. Copy only, so the file stays where it is.
/// Windows holds the calling thread until the button is let go, so that is a thread of its own, sharing the pointer with this one.
pub fn carry(a: &App, path: &str) {
    // Let go already: Windows would carry the file on until the next movement and drop it wherever that is.
    let down = unsafe { GetAsyncKeyState(VK_LBUTTON.0 as i32) < 0 || GetAsyncKeyState(VK_RBUTTON.0 as i32) < 0 };
    if !down || !std::path::Path::new(path).is_file() {
        return;
    }
    unsafe {
        // The interface sees the button go up outside of itself: the drag is no click.
        if let Some(v) = a.capture.borrow_mut().take() {
            let _ = v.comp.SendMouseInput(COREWEBVIEW2_MOUSE_EVENT_KIND_LEFT_BUTTON_UP, COREWEBVIEW2_MOUSE_EVENT_VIRTUAL_KEYS_NONE, 0, POINT { x: -9, y: -9 });
        }
        let _ = ReleaseCapture();
        let (ui, path) = (GetCurrentThreadId(), HSTRING::from(path));
        std::thread::spawn(move || {
            if OleInitialize(None).is_err() {
                return;
            }
            let me = GetCurrentThreadId();
            let _ = AttachThreadInput(me, ui, true);
            let file: Result<IDataObject> = SHCreateItemFromParsingName::<_, _, IShellItem>(&path, None).and_then(|i| i.BindToHandler(None, &BHID_DataObject));
            if let Ok(d) = file {
                let _ = SHDoDragDrop(None, &d, None, DROPEFFECT_COPY);
            }
            let _ = AttachThreadInput(me, ui, false);
            OleUninitialize();
        });
    }
}

/// Goes to the background while something still has to run, otherwise ends this window.
unsafe fn close(a: &'static App) {
    a.keep_place();
    if a.stay.get() {
        if !a.hidden.replace(true) {
            a.max.set(IsZoomed(a.hwnd).as_bool());
            notify(a, "", "");
            let _ = ShowWindow(a.hwnd, SW_HIDE);
            emit(json!({"t": "hide"}));
        }
        return;
    }
    if a.tray.replace(false) {
        let _ = Shell_NotifyIconW(NIM_DELETE, &NOTIFYICONDATAW { cbSize: size_of::<NOTIFYICONDATAW>() as u32, hWnd: a.hwnd, uID: 1, ..Default::default() });
    }
    shutdown(a);
    many::leave(a);
    if a.who.win == 0 { let _ = std::fs::remove_file(a.home.join("dang-chay")); }
    let _ = DestroyWindow(a.hwnd);
}

/// Takes the hidden border off a maximised window.
unsafe fn fit_screen(hwnd: HWND, r: &mut RECT) {
    let dpi = GetDpiForWindow(hwnd);
    let b = GetSystemMetricsForDpi(SM_CXSIZEFRAME, dpi) + GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi);
    r.left += b;
    r.top += b;
    r.right -= b;
    r.bottom -= b;
    // A window covering every pixel would keep an auto-hidden taskbar from sliding in.
    let mut bar = APPBARDATA { cbSize: size_of::<APPBARDATA>() as u32, ..Default::default() };
    if SHAppBarMessage(ABM_GETSTATE, &mut bar) as u32 & ABS_AUTOHIDE != 0 {
        r.bottom -= 2;
    }
}

pub unsafe extern "system" fn wndproc(hwnd: HWND, msg: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    let Some(a) = app() else { return DefWindowProcW(hwnd, msg, w, l) };
    match msg {
        WM_JOBS => {
            run_jobs(a);
            LRESULT(0)
        }
        WM_NCCALCSIZE if w.0 != 0 => {
            // The interface draws its own frame; a maximised window still hides its border off-screen.
            if IsZoomed(hwnd).as_bool() && a.wide.get() == 0 {
                fit_screen(hwnd, &mut (*(l.0 as *mut NCCALCSIZE_PARAMS)).rgrc[0]);
            }
            LRESULT(0)
        }
        WM_NCHITTEST => LRESULT(a.part_at(l) as isize),
        WM_NCMOUSEMOVE if w.0 == HTMAXBUTTON as usize => {
            let mut p = POINT { x: l.0 as i16 as i32, y: (l.0 >> 16) as i16 as i32 };
            let _ = ScreenToClient(hwnd, &mut p);
            if !a.frame.replace(true) {
                a.enter(None);
            }
            a.mouse(WM_MOUSEMOVE, WPARAM(0), LPARAM((p.y << 16 | p.x & 0xffff) as isize));
            DefWindowProcW(hwnd, msg, w, l)
        }
        WM_NCMOUSELEAVE => {
            a.pressed.set(false);
            if a.frame.replace(false) {
                a.enter(None);
            }
            DefWindowProcW(hwnd, msg, w, l)
        }
        // Left to Windows, a press here would draw its old button over the interface.
        WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK if w.0 == HTMAXBUTTON as usize => {
            a.pressed.set(true);
            LRESULT(0)
        }
        WM_NCLBUTTONUP if w.0 == HTMAXBUTTON as usize => {
            if a.pressed.replace(false) {
                let _ = ShowWindow(hwnd, if IsZoomed(hwnd).as_bool() { SW_RESTORE } else { SW_MAXIMIZE });
            }
            LRESULT(0)
        }
        WM_MOUSEMOVE | WM_LBUTTONDOWN | WM_LBUTTONUP | WM_LBUTTONDBLCLK | WM_RBUTTONDOWN | WM_RBUTTONUP | WM_RBUTTONDBLCLK | WM_MBUTTONDOWN | WM_MBUTTONUP
        | WM_MBUTTONDBLCLK | WM_XBUTTONDOWN | WM_XBUTTONUP | WM_XBUTTONDBLCLK | WM_MOUSEWHEEL | WM_MOUSEHWHEEL => {
            if a.frame.replace(false) {
                a.enter(None);
            }
            a.mouse(msg, w, l);
            LRESULT(matches!(msg, WM_XBUTTONDOWN | WM_XBUTTONUP | WM_XBUTTONDBLCLK) as isize)
        }
        WM_MOUSELEAVE => {
            // A drag keeps its page even when the pointer wanders outside.
            if a.capture.borrow().is_none() {
                a.enter(None);
            }
            LRESULT(0)
        }
        WM_CAPTURECHANGED => {
            *a.capture.borrow_mut() = None;
            if a.stroke.borrow_mut().take().is_some_and(|s| !s.3.is_empty()) {
                emit(json!({"t": "stroke", "d": "", "end": true}));
            }
            LRESULT(0)
        }
        WM_SETCURSOR if (l.0 & 0xffff) as u32 == HTCLIENT => {
            a.cursor();
            LRESULT(1)
        }
        WM_SETFOCUS => {
            let v = a.focus.borrow().clone();
            if let Some(v) = v {
                a.focus_on(&v);
            }
            LRESULT(0)
        }
        WM_SIZE if w.0 == SIZE_MINIMIZED as usize => {
            page::minimised(a, true);
            LRESULT(0)
        }
        WM_SIZE => {
            page::minimised(a, false);
            resized(a);
            emit(json!({"t": "win", "max": IsZoomed(hwnd).as_bool()}));
            LRESULT(0)
        }
        WM_MOVE | WM_MOVING => {
            a.ui.get().into_iter().cloned().chain(a.panes.borrow().values().map(|p| p.view.clone())).for_each(|v| {
                let _ = v.base.NotifyParentWindowPositionChanged();
            });
            DefWindowProcW(hwnd, msg, w, l)
        }
        WM_DPICHANGED => {
            let r = &*(l.0 as *const RECT);
            let _ = SetWindowPos(hwnd, None, r.left, r.top, r.right - r.left, r.bottom - r.top, SWP_NOZORDER | SWP_NOACTIVATE);
            resized(a);
            LRESULT(0)
        }
        WM_GETMINMAXINFO => {
            let m = &mut *(l.0 as *mut MINMAXINFO);
            m.ptMinTrackSize = POINT { x: (720.0 * a.scale()) as i32, y: (460.0 * a.scale()) as i32 };
            LRESULT(0)
        }
        WM_COPYDATA => {
            let Some(d) = (l.0 as *const COPYDATASTRUCT).as_ref() else { return LRESULT(0) };
            // No bytes come as a null pointer, which is not an empty slice.
            let url = if d.lpData.is_null() { String::new() } else { String::from_utf8_lossy(std::slice::from_raw_parts(d.lpData as *const u8, d.cbData as usize)).to_string() };
            if d.dwData == 1 {
                many::heard(a, &url);
                return LRESULT(1);
            }
            wake(a);
            if !url.is_empty() {
                emit(json!({"t": "launch", "url": url}));
            }
            LRESULT(1)
        }
        WM_SETTINGCHANGE => {
            emit(json!({"t": "os", "dark": os_dark()}));
            DefWindowProcW(hwnd, msg, w, l)
        }
        WM_TRAY => {
            match l.0 as u32 & 0xffff {
                WM_LBUTTONUP => wake(a),
                NIN_BALLOONUSERCLICK => {
                    wake(a);
                    let n = a.noted.take();
                    if let Some((id, n)) = n {
                        emit(json!({"t": "noted", "id": id}));
                        let _ = n.ReportClicked();
                    }
                }
                WM_RBUTTONUP => tray_menu(a),
                _ => {}
            }
            LRESULT(0)
        }
        WM_ACTIVATE => {
            // Moving pictures rest while another program is in front.
            emit(json!({"t": "front", "on": w.0 & 0xffff != 0}));
            alive::front(a, w.0 & 0xffff != 0);
            DefWindowProcW(hwnd, msg, w, l)
        }
        WM_ERASEBKGND => LRESULT(1),
        // Windows shuts down or the user signs out: there is no WM_CLOSE. Not a crash, and every window comes back next time.
        WM_ENDSESSION if w.0 != 0 => {
            a.keep_place();
            shutdown(a);
            if a.who.win == 0 { let _ = std::fs::write(a.home.join("dang-chay"), SIGNED_OUT); }
            LRESULT(0)
        }
        WM_CLOSE => {
            close(a);
            LRESULT(0)
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, w, l),
    }
}

#[test]
fn reads_strokes() {
    assert_eq!(heading(10, 3, 28), (None, false));
    assert_eq!(heading(-40, 5, 28), (Some('L'), true));
    assert_eq!(heading(6, 60, 28), (Some('D'), true));
    assert_eq!(heading(30, 30, 28), (None, true));
}
