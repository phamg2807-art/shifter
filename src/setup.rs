//! Installs and removes Shifter for the current Windows account, without administrator rights.
//! The installer is this same program under a name with "setup" in it.
use crate::{fatal, many, system::{processes, reg_set, register_browser, NO_WINDOW}};
use std::{fs, os::windows::process::CommandExt, path::{Path, PathBuf}, process::Command};
use webview2_com::Microsoft::Web::WebView2::Win32::GetAvailableCoreWebView2BrowserVersionString;
use windows::{
    core::{w, Interface, Result as Win, HSTRING, PCWSTR, PWSTR},
    Win32::{
        Foundation::{CloseHandle, HWND},
        System::{Com::*, Registry::*, Threading::*},
        UI::{Controls::*, Shell::*, WindowsAndMessaging::*},
    },
};

/// Another name keeps a trial install apart from the real one.
fn name() -> String { std::env::var("SHIP_NAME").ok().filter(|n| !n.is_empty() && n.chars().all(|c| c.is_ascii_alphanumeric())).unwrap_or("Shifter".into()) }
fn uninstall_key() -> String { format!("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{}", name()) }
fn known(id: &windows::core::GUID) -> Option<PathBuf> {
    unsafe { let p = SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None).ok()?; let s = p.to_string().ok(); CoTaskMemFree(Some(p.0 as _)); s.map(PathBuf::from) }
}
fn shortcut() -> Option<PathBuf> { Some(known(&FOLDERID_Programs)?.join(format!("{}.lnk", name()))) }
/// The chosen folder may hold other things, so Shifter always gets one of its own.
fn own(dir: &Path) -> PathBuf { let n = name(); if dir.file_name().is_some_and(|f| f.eq_ignore_ascii_case(&n)) { dir.into() } else { dir.join(n) } }

/// Runs when the program was started to install or remove. Returns whether it was.
pub fn run(args: &[String]) -> bool {
    let has = |k: &str| args.iter().any(|a| a == k);
    let exe = std::env::current_exe().unwrap_or_default();
    unsafe { let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED); }
    if has("--can-run") { return true; }
    if has("--uninstall") { remove(&exe, has("--quiet"), has("--with-data")); return true; }
    if let Some(dir) = args.iter().find_map(|a| a.strip_prefix("--install-to=")) {
        if let Err(e) = install(&exe, &own(Path::new(dir))) { eprintln!("{e}"); std::process::exit(1); }
        return true;
    }
    if !is_setup(&exe) || has("--run") { return false; }
    ask(&exe)
}
pub fn is_setup(exe: &Path) -> bool { exe.file_stem().is_some_and(|s| s.to_string_lossy().to_lowercase().contains("setup")) }

/// One question with named buttons. Gives the number of the button, 0 when closed.
fn choose(title: &str, text: &str, buttons: &[&str]) -> usize {
    let (t, x) = (HSTRING::from(title), HSTRING::from(text));
    let names: Vec<HSTRING> = buttons.iter().map(|b| HSTRING::from(*b)).collect();
    let b: Vec<TASKDIALOG_BUTTON> = names.iter().enumerate().map(|(i, n)| TASKDIALOG_BUTTON { nButtonID: 101 + i as i32, pszButtonText: PCWSTR(n.as_ptr()) }).collect();
    let c = TASKDIALOGCONFIG {
        cbSize: size_of::<TASKDIALOGCONFIG>() as u32, dwFlags: TDF_USE_COMMAND_LINKS | TDF_ALLOW_DIALOG_CANCELLATION, dwCommonButtons: TDCBF_CANCEL_BUTTON,
        pszWindowTitle: w!("Shifter"), pszMainInstruction: PCWSTR(t.as_ptr()), pszContent: PCWSTR(x.as_ptr()), cButtons: b.len() as u32, pButtons: b.as_ptr(), nDefaultButton: 101, ..Default::default()
    };
    let mut hit = 0;
    unsafe { let _ = TaskDialogIndirect(&c, Some(&mut hit), None, None); }
    if hit > 100 { (hit - 100) as usize } else { 0 }
}
fn folder() -> Option<PathBuf> {
    unsafe {
        let d: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER).ok()?;
        d.SetOptions(d.GetOptions().ok()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM).ok()?;
        d.SetTitle(w!("Choose where to install Shifter")).ok()?;
        d.Show(None).ok()?;
        let p = d.GetResult().ok()?.GetDisplayName(SIGDN_FILESYSPATH).ok()?;
        let s = p.to_string().ok();
        CoTaskMemFree(Some(p.0 as _));
        s.map(PathBuf::from)
    }
}
fn has_engine() -> bool {
    let mut v = PWSTR::null();
    unsafe { let ok = GetAvailableCoreWebView2BrowserVersionString(PCWSTR::null(), &mut v).is_ok() && !v.is_null(); if !v.is_null() { CoTaskMemFree(Some(v.0 as _)); } ok }
}

fn ask(exe: &Path) -> bool {
    if !has_engine() {
        if choose("This computer has no WebView2", "Shifter needs Microsoft Edge WebView2 to show web pages. Install it from Microsoft's site, then open this installer again.", &["Get WebView2 from Microsoft"]) == 1 {
            unsafe { ShellExecuteW(None, w!("open"), w!("https://go.microsoft.com/fwlink/p/?LinkId=2124703"), None, None, SW_SHOWNORMAL); }
        }
        return true;
    }
    let old = installed();
    let mut dir = old.clone().unwrap_or_else(|| own(&known(&FOLDERID_LocalAppData).unwrap_or_default().join("Programs")));
    loop {
        let go = if old.is_some() { "Update Shifter" } else { "Install Shifter" };
        match choose(&format!("{go} {}", env!("CARGO_PKG_VERSION")), "Installs for this Windows account only, no administrator rights needed. Your data stays in the same folder and is kept when you update.", &[&format!("{go}\n{}", dir.display()), "Choose another folder", "Run without installing\nData is kept beside this file"]) {
            1 => {
                match install(exe, &dir) { Ok(to) => { let _ = Command::new(to).spawn(); } Err(e) => fatal(&e) }
                return true;
            }
            2 => if let Some(d) = folder() { dir = own(&d); },
            3 => return false,
            _ => return true,
        }
    }
}

fn read_text(key: &str, value: &str) -> Option<String> {
    let mut b = [0u16; 1024];
    let mut n = size_of_val(&b) as u32;
    unsafe { RegGetValueW(HKEY_CURRENT_USER, &HSTRING::from(key), &HSTRING::from(value), RRF_RT_REG_SZ, None, Some(b.as_mut_ptr() as _), Some(&mut n)).ok().ok()?; }
    Some(String::from_utf16_lossy(&b[..(n as usize / 2).saturating_sub(1)]))
}
fn installed() -> Option<PathBuf> { read_text(&uninstall_key(), "InstallLocation").map(PathBuf::from).filter(|d| d.is_dir()) }

/// Puts `new` where `to` is and tells where the one before went. Windows lets the file of a running program be renamed, not replaced.
pub fn swap(new: &Path, to: &Path) -> std::io::Result<PathBuf> {
    let name = |e: &str| { let mut p = to.as_os_str().to_owned(); p.push(e); PathBuf::from(p) };
    let mut old = name(".cu");
    // Still running for another person: that one keeps its file.
    if old.exists() && fs::remove_file(&old).is_err() { old = name(&format!(".cu-{}", std::process::id())); }
    if to.exists() { fs::rename(to, &old)?; }
    if let Err(x) = fs::rename(new, to) { let _ = fs::rename(&old, to); return Err(x); }
    Ok(old)
}
/// Windows' list of programs shows this version, when this copy is the installed one.
pub fn note(exe: &Path, version: &str) {
    if installed().and_then(|d| fs::canonicalize(d).ok()).is_some_and(|d| exe.parent().and_then(|p| fs::canonicalize(p).ok()) == Some(d)) { reg_set(&uninstall_key(), "DisplayVersion", version); }
}

/// Puts the program in place. A Shifter that is running keeps its old file until it closes.
fn install(exe: &Path, dir: &Path) -> Result<PathBuf, String> {
    let e = |x: &dyn std::fmt::Display| format!("Couldn't install to {}\n{x}", dir.display());
    fs::create_dir_all(dir).map_err(|x| e(&x))?;
    let (to, new) = (dir.join("Shifter.exe"), dir.join("Shifter.exe.moi"));
    if fs::canonicalize(exe).ok() != fs::canonicalize(&to).ok() || !to.exists() {
        fs::copy(exe, &new).map_err(|x| e(&x))?;
        let old = swap(&new, &to).map_err(|x| e(&x))?;
        let _ = fs::remove_file(old);
    }
    let (key, path) = (uninstall_key(), to.display().to_string());
    for (k, v) in [("DisplayName", name()), ("DisplayVersion", env!("CARGO_PKG_VERSION").into()), ("Publisher", "Shifter".into()), ("DisplayIcon", format!("{path},0")), ("InstallLocation", dir.display().to_string()),
        ("UninstallString", format!("\"{path}\" --uninstall")), ("QuietUninstallString", format!("\"{path}\" --uninstall --quiet"))] {
        if !reg_set(&key, k, &v) { return Err(e(&"Windows refused to save the uninstall information")); }
    }
    for k in ["NoModify", "NoRepair"] { unsafe { let _ = RegSetKeyValueW(HKEY_CURRENT_USER, &HSTRING::from(&key), &HSTRING::from(k), REG_DWORD.0, Some(&1u32 as *const _ as _), 4); } }
    if let Some(l) = shortcut() { link(&l, &to).map_err(|x| e(&x))?; }
    if name() == "Shifter" { register_browser(&to); }
    Ok(to)
}
/// Whether the Start menu, and so Windows Search, has a Shifter that still exists.
pub fn in_start() -> bool {
    let Some(l) = shortcut().filter(|l| l.exists()) else { return false };
    let to = || -> Win<String> {
        unsafe {
            let s: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
            s.cast::<IPersistFile>()?.Load(&HSTRING::from(l.as_path()), STGM_READ)?;
            let mut b = [0u16; 1024];
            s.GetPath(&mut b, std::ptr::null_mut(), 0)?;
            Ok(String::from_utf16_lossy(&b[..b.iter().position(|c| *c == 0).unwrap_or(0)]))
        }
    };
    to().is_ok_and(|p| Path::new(&p).exists())
}
/// Puts this copy in the Start menu.
pub fn to_start() -> bool { std::env::current_exe().is_ok_and(|e| shortcut().is_some_and(|l| link(&l, &e).is_ok())) }
/// A copy that no installer put here introduces itself to Windows once. The user may take the shortcut away again; only one that leads nowhere is mended.
pub fn settle_in(first: bool) {
    if std::env::current_exe().map_or(true, |e| is_setup(&e)) { return; }
    std::thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        if !in_start() && (first || shortcut().is_some_and(|l| l.exists())) { to_start(); }
        if first { if let Ok(e) = std::env::current_exe() { register_browser(&e); } }
        CoUninitialize();
    });
}
fn link(at: &Path, to: &Path) -> Win<()> {
    unsafe {
        let l: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        l.SetPath(&HSTRING::from(to))?;
        l.SetWorkingDirectory(&HSTRING::from(to.parent().unwrap_or(to)))?;
        l.SetDescription(w!("Shifter browser"))?;
        l.cast::<IPersistFile>()?.Save(&HSTRING::from(at), true)
    }
}

/// Other running copies of this very file.
fn running(exe: &Path) -> bool {
    processes().iter().any(|(pid, _)| *pid != std::process::id() && unsafe {
        let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, *pid) else { return false };
        let (mut b, mut n) = ([0u16; 1024], 1024);
        let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(b.as_mut_ptr()), &mut n).is_ok();
        let _ = CloseHandle(h);
        ok && String::from_utf16_lossy(&b[..n as usize]).eq_ignore_ascii_case(&exe.to_string_lossy())
    })
}

fn remove(exe: &Path, quiet: bool, with_data: bool) {
    let Some(dir) = exe.parent() else { return };
    // Only the installed copy may take itself away, never one that is merely carried around.
    if installed().and_then(|d| fs::canonicalize(d).ok()) != fs::canonicalize(dir).ok() { if quiet { std::process::exit(1) } fatal("This Shifter wasn't installed by the installer. To remove it, delete its folder."); }
    if running(exe) { if quiet { std::process::exit(2) } fatal("Shifter is running. Close every window and its icon near the clock, then uninstall again."); }
    let data = dir.join("data");
    let with_data = if quiet { with_data } else {
        match choose("Uninstall Shifter", &format!("Your data is the tabs, bookmarks, history, passwords and all profiles in {}", data.display()), &["Uninstall and keep the data\nInstall to the same folder later and everything is still there", "Uninstall and delete the data\nThe data goes to the Windows Recycle Bin"]) { 1 => false, 2 => true, _ => return }
    };
    if with_data && data.exists() { if let Err(e) = many::bin(&data) { if quiet { std::process::exit(3) } fatal(&e); } }
    let mine = |cmd: Option<String>| cmd.is_some_and(|c| c.to_lowercase().contains(&exe.to_string_lossy().to_lowercase()));
    let tree = |k: &str| unsafe { let _ = RegDeleteTreeW(HKEY_CURRENT_USER, &HSTRING::from(k)); };
    // Entries of another copy of Shifter stay.
    if mine(read_text("Software\\Classes\\ShifterHTML\\shell\\open\\command", "")) {
        tree("Software\\Classes\\ShifterHTML");
        tree("Software\\Clients\\StartMenuInternet\\Shifter");
        unsafe { let _ = RegDeleteKeyValueW(HKEY_CURRENT_USER, w!("Software\\RegisteredApplications"), w!("Shifter")); }
    }
    let run = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    for v in values(run) { if mine(read_text(run, &v)) { unsafe { let _ = RegDeleteKeyValueW(HKEY_CURRENT_USER, &HSTRING::from(run), &HSTRING::from(v)); } } }
    if let Some(l) = shortcut() { let _ = fs::remove_file(l); }
    tree(&uninstall_key());
    for f in ["Shifter.exe.cu", "Shifter.exe.moi"] { let _ = fs::remove_file(dir.join(f)); }
    // A program cannot delete its own file, so a helper does once this one has ended. `rmdir` leaves a folder that still holds something.
    let _ = Command::new("cmd.exe").raw_arg("/d /c ping -n 3 127.0.0.1 >nul & del /f /q \"%SHIFTER_EXE%\" & rmdir \"%SHIFTER_DIR%\"").env("SHIFTER_EXE", exe).env("SHIFTER_DIR", dir).current_dir(std::env::temp_dir()).creation_flags(NO_WINDOW).spawn();
    if !quiet { unsafe { MessageBoxW(Some(HWND::default()), &HSTRING::from(if with_data { "Shifter is uninstalled." } else { "Shifter is uninstalled. Your data is still there." }), w!("Shifter"), MB_ICONINFORMATION); } }
}
fn values(key: &str) -> Vec<String> {
    let (mut k, mut out) = (HKEY::default(), vec![]);
    unsafe {
        if RegOpenKeyExW(HKEY_CURRENT_USER, &HSTRING::from(key), None, KEY_READ, &mut k).is_err() { return out; }
        for i in 0.. {
            let (mut b, mut n) = ([0u16; 256], 256);
            if RegEnumValueW(k, i, Some(PWSTR(b.as_mut_ptr())), &mut n, None, None, None, None).is_err() { break; }
            out.push(String::from_utf16_lossy(&b[..n as usize]));
        }
        let _ = RegCloseKey(k);
    }
    out
}

#[test]
fn swaps_files() {
    let d = std::env::temp_dir().join(format!("shifter-thay-{}", std::process::id()));
    fs::create_dir_all(&d).unwrap();
    let (new, to, put) = (d.join("a.moi"), d.join("a"), |p: &Path, t: &str| fs::write(p, t).unwrap());
    let text = |p: &Path| fs::read_to_string(p).unwrap();
    for (n, before) in [("1", None), ("2", Some("1")), ("3", Some("2"))] {
        put(&new, n);
        let old = swap(&new, &to).unwrap();
        assert_eq!((text(&to).as_str(), old.exists().then(|| text(&old))), (n, before.map(String::from)));
    }
    assert!(swap(&new, &to).is_err() && text(&to) == "3"); // nothing to put in place: the one there stays
    fs::remove_dir_all(&d).unwrap();
}
#[test]
fn chooses_its_own_folder() {
    assert_eq!(own(Path::new("D:\\App")), Path::new("D:\\App\\Shifter"));
    assert_eq!(own(Path::new("D:\\shifter")), Path::new("D:\\shifter"));
    assert!(is_setup(Path::new("D:\\Shifter-0.4.0-Setup.exe")) && !is_setup(Path::new("D:\\Setup\\Shifter.exe")));
}
