//! What Shifter asks of Windows itself: the registry, the tray, dialogs and the list of processes.
use crate::words::tr;
use crate::{emit, many, App, WM_TRAY};
use serde_json::json;
use std::path::Path;
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use windows::{
    core::*,
    Win32::{
        Foundation::*,
        System::{Com::*, Diagnostics::ToolHelp::*, LibraryLoader::GetModuleHandleW, Registry::*},
        UI::{Shell::{Common::COMDLG_FILTERSPEC, *}, WindowsAndMessaging::*},
    },
};

/// Starts a console program without its black window.
pub const NO_WINDOW: u32 = 0x0800_0000;

/// Notes that a part of the web engine failed, for Settings, About. It says what and when, never which page.
pub fn failed(a: &App, whose: &str, args: &ICoreWebView2ProcessFailedEventArgs) {
    let (mut kind, mut why, mut code) = (Default::default(), Default::default(), 0);
    unsafe {
        let _ = args.ProcessFailedKind(&mut kind);
        if let Ok(x) = args.cast::<ICoreWebView2ProcessFailedEventArgs2>() { let _ = x.Reason(&mut why); let _ = x.ExitCode(&mut code); }
    }
    let part = match kind {
        COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED => "engine ended",
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED => "page process ended",
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE => "page process not responding",
        COREWEBVIEW2_PROCESS_FAILED_KIND_FRAME_RENDER_PROCESS_EXITED => "frame process ended",
        COREWEBVIEW2_PROCESS_FAILED_KIND_GPU_PROCESS_EXITED => "graphics process ended",
        _ => "helper process ended",
    };
    note(a, &format!("{whose}: {part}, reason {}, code {code:#x}", why.0));
}

/// One dated line in the list of failures.
pub fn note(a: &App, what: &str) {
    use std::io::Write;
    let t = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
    let line = format!("{:04}-{:02}-{:02} {:02}:{:02}:{:02}  Shifter {}  {what}\n", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond, env!("CARGO_PKG_VERSION"));
    let file = a.home.join(FAILS);
    // A page that fails over and over must not fill the disk: past 64 KB the list starts again.
    let long = std::fs::metadata(&file).is_ok_and(|m| m.len() > 65_536);
    let _ = std::fs::OpenOptions::new().create(true).write(true).append(!long).truncate(long).open(file).and_then(|mut f| f.write_all(line.as_bytes()));
}
const FAILS: &str = "failures.txt";

/// What the user can read and copy: the latest failures of the engine, newest first, then the last crash of Shifter itself.
pub fn report(home: &Path) -> Option<String> {
    let read = |n| std::fs::read_to_string(home.join(n)).ok();
    let fails = read(FAILS).map(|t| t.lines().rev().take(30).collect::<Vec<_>>().join("\n"));
    let all: Vec<_> = [fails, read("crash.txt")].into_iter().flatten().collect();
    (!all.is_empty()).then(|| all.join("\n\n"))
}

#[test]
fn report_puts_the_newest_failure_first() {
    let d = std::env::temp_dir().join(format!("shifter-report-{}", std::process::id()));
    std::fs::create_dir_all(&d).unwrap();
    assert_eq!(report(&d), None);
    std::fs::write(d.join(FAILS), "one\ntwo\n").unwrap();
    std::fs::write(d.join("crash.txt"), "crash").unwrap();
    assert_eq!(report(&d).as_deref(), Some("two\none\n\ncrash"));
    std::fs::remove_dir_all(&d).unwrap();
}

/// Whether Windows is set to dark apps.
pub fn os_dark() -> bool {
    let (mut v, mut n) = (1u32, 4u32);
    unsafe { RegGetValueW(HKEY_CURRENT_USER, w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"), w!("AppsUseLightTheme"), RRF_RT_REG_DWORD, None, Some(&mut v as *mut _ as _), Some(&mut n)).is_ok() && v == 0 }
}

/// Sets text values under HKEY_CURRENT_USER.
pub fn reg_set(key: &str, name: &str, value: &str) -> bool {
    let v: Vec<u16> = value.encode_utf16().chain([0]).collect();
    unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, &HSTRING::from(key), &HSTRING::from(name), REG_SZ.0, Some(v.as_ptr() as _), v.len() as u32 * 2).is_ok() }
}

/// Reads, or changes, whether Shifter starts hidden with Windows.
pub fn autorun(set: Option<bool>) -> bool {
    let key = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    let who = many::Who { win: 0, ..many::Who::current() };
    let name = HSTRING::from(format!("Shifter{}", who.person));
    match set {
        Some(true) => { let _ = std::env::current_exe().is_ok_and(|p| reg_set(key, &name.to_string(), &format!("\"{}\" --hidden {}", p.display(), who.args().join(" ")).trim_end())); }
        Some(false) => unsafe { let _ = RegDeleteKeyValueW(HKEY_CURRENT_USER, &HSTRING::from(key), &name); },
        None => {}
    }
    unsafe { RegGetValueW(HKEY_CURRENT_USER, &HSTRING::from(key), &name, RRF_RT_REG_SZ, None, None, None).is_ok() }
}

/// Tells Windows that the program at `exe` is a browser, so it is listed where the user picks the default one.
pub fn register_browser(exe: &Path) -> bool {
    let (exe, app) = (exe.display().to_string(), "Software\\Clients\\StartMenuInternet\\Shifter");
    let mut ok = true;
    let mut put = |k: String, n: &str, v: &str| ok &= reg_set(&k, n, v);
    put("Software\\Classes\\ShifterHTML".into(), "", tr("Web page", "Trang web"));
    put("Software\\Classes\\ShifterHTML\\DefaultIcon".into(), "", &format!("{exe},0"));
    put("Software\\Classes\\ShifterHTML\\shell\\open\\command".into(), "", &format!("\"{exe}\" \"%1\""));
    put(app.into(), "", "Shifter");
    put(format!("{app}\\DefaultIcon"), "", &format!("{exe},0"));
    put(format!("{app}\\shell\\open\\command"), "", &format!("\"{exe}\""));
    put(format!("{app}\\Capabilities"), "ApplicationName", "Shifter");
    put(format!("{app}\\Capabilities"), "ApplicationDescription", tr("Personal browser", "Trình duyệt cá nhân"));
    for s in ["http", "https"] { put(format!("{app}\\Capabilities\\URLAssociations"), s, "ShifterHTML"); }
    for s in [".htm", ".html", ".pdf", ".svg"] { put(format!("{app}\\Capabilities\\FileAssociations"), s, "ShifterHTML"); }
    put("Software\\RegisteredApplications".into(), "Shifter", &format!("{app}\\Capabilities"));
    unsafe { SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None); }
    ok
}
/// Opens the page of Windows where the user makes Shifter the default. No program may do that by itself.
pub fn pick_default() -> bool {
    let ok = std::env::current_exe().is_ok_and(|e| register_browser(&e));
    unsafe { ShellExecuteW(None, w!("open"), w!("ms-settings:defaultapps?registeredAppUser=Shifter"), None, None, SW_SHOWNORMAL); }
    ok
}
/// Whether a link clicked in another program opens here.
pub fn is_default() -> bool {
    unsafe {
        let Ok(r) = CoCreateInstance::<_, IApplicationAssociationRegistration>(&ApplicationAssociationRegistration, None, CLSCTX_INPROC_SERVER) else { return false };
        let Ok(p) = r.QueryCurrentDefault(w!("https"), AT_URLPROTOCOL, AL_EFFECTIVE) else { return false };
        let is = p.to_string().is_ok_and(|s| s == "ShifterHTML");
        CoTaskMemFree(Some(p.0 as _));
        is
    }
}

/// Shows Shifter's icon beside the clock, with a message when there is one.
pub fn notify(a: &App, title: &str, text: &str) {
    a.noted.take(); // a click now belongs to this one
    let mut n = NOTIFYICONDATAW { cbSize: size_of::<NOTIFYICONDATAW>() as u32, hWnd: a.hwnd, uID: 1, uFlags: NIF_ICON | NIF_MESSAGE | NIF_TIP, uCallbackMessage: WM_TRAY, ..Default::default() };
    let put = |to: &mut [u16], s: &str| { let v: Vec<u16> = s.encode_utf16().take(to.len() - 1).collect(); to[..v.len()].copy_from_slice(&v); };
    put(&mut n.szTip, "Shifter");
    unsafe {
        n.hIcon = GetModuleHandleW(None).ok().and_then(|m| LoadIconW(Some(m.into()), PCWSTR(1 as _)).ok()).unwrap_or_default();
        if !a.tray.replace(true) {
            let _ = Shell_NotifyIconW(NIM_ADD, &n);
        }
        if !title.is_empty() {
            n.uFlags |= NIF_INFO;
            n.dwInfoFlags = NIIF_USER;
            put(&mut n.szInfoTitle, title);
            put(&mut n.szInfo, if text.is_empty() { " " } else { text });
            let _ = Shell_NotifyIconW(NIM_MODIFY, &n);
        }
    }
}

/// Brings the window back from the background.
pub fn wake(a: &App) {
    unsafe {
        if a.hidden.replace(false) {
            if let Some(ui) = a.ui.get() { let _ = ui.base.SetIsVisible(true); }
            let _ = ShowWindow(a.hwnd, if a.max.get() { SW_SHOWMAXIMIZED } else { SW_SHOW });
            emit(json!({"t": "back"}));
        }
        if IsIconic(a.hwnd).as_bool() { let _ = ShowWindow(a.hwnd, SW_RESTORE); }
        let _ = SetForegroundWindow(a.hwnd);
    }
}

pub fn tray_menu(a: &App) {
    unsafe {
        let Ok(m) = CreatePopupMenu() else { return };
        let _ = AppendMenuW(m, MF_STRING, 1, &HSTRING::from(tr("Open Shifter", "Mở Shifter")));
        let _ = AppendMenuW(m, MF_STRING, 2, &HSTRING::from(tr("Quit", "Thoát hẳn")));
        let mut p = POINT::default();
        let _ = GetCursorPos(&mut p);
        // Without this the menu would stay open when the user clicks elsewhere.
        let _ = SetForegroundWindow(a.hwnd);
        let k = TrackPopupMenu(m, TPM_RETURNCMD | TPM_RIGHTBUTTON, p.x, p.y, None, a.hwnd, None);
        let _ = DestroyMenu(m);
        match k.0 {
            1 => wake(a),
            2 => { a.stay.set(false); let _ = PostMessageW(Some(a.hwnd), WM_CLOSE, WPARAM(0), LPARAM(0)); }
            _ => {}
        }
    }
}

pub fn shell_open(target: &str) {
    unsafe {
        ShellExecuteW(None, w!("open"), &HSTRING::from(target), None, None, SW_SHOWNORMAL);
    }
}

/// Every process: its number and the name of its program.
pub fn processes() -> Vec<(u32, String)> {
    let mut out = vec![];
    unsafe {
        let Ok(s) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return out };
        let mut e = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(s, &mut e).is_ok();
        while more {
            let n = e.szExeFile.iter().position(|c| *c == 0).unwrap_or(0);
            out.push((e.th32ProcessID, String::from_utf16_lossy(&e.szExeFile[..n])));
            more = Process32NextW(s, &mut e).is_ok();
        }
        let _ = CloseHandle(s);
    }
    out
}

pub fn running(exe: &str) -> bool {
    processes().iter().any(|p| p.1.eq_ignore_ascii_case(exe))
}

pub fn dir_size(d: &Path) -> u64 {
    std::fs::read_dir(d).into_iter().flatten().flatten().map(|e| match e.metadata() { Ok(m) if m.is_dir() => dir_size(&e.path()), Ok(m) => m.len(), _ => 0 }).sum()
}

/// The system's own dialog for files, or for a folder. Each kind of file has a name and a filter such as `*.png;*.jpg`.
pub fn pick(a: &App, folder: bool, many: bool, kinds: &[(&str, &str)]) -> Vec<String> {
    let run = || -> Result<Vec<String>> {
        unsafe {
            let d: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
            let mut o = d.GetOptions()? | FOS_FORCEFILESYSTEM;
            if folder { o |= FOS_PICKFOLDERS; }
            if many { o |= FOS_ALLOWMULTISELECT; }
            d.SetOptions(o)?;
            let kinds: Vec<_> = kinds.iter().map(|k| (HSTRING::from(k.0), HSTRING::from(k.1))).collect();
            if !folder && kinds.iter().all(|k| !k.1.is_empty()) {
                d.SetFileTypes(&kinds.iter().map(|k| COMDLG_FILTERSPEC { pszName: PCWSTR(k.0.as_ptr()), pszSpec: PCWSTR(k.1.as_ptr()) }).collect::<Vec<_>>())?;
            }
            d.Show(Some(a.hwnd))?;
            let l = d.GetResults()?;
            (0..l.GetCount()?).map(|i| Ok(webview2_com::take_pwstr(l.GetItemAt(i)?.GetDisplayName(SIGDN_FILESYSPATH)?))).collect()
        }
    };
    run().unwrap_or_default()
}
