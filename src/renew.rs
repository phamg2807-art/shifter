//! Newer versions of Shifter itself. A release carries a note signed with a key that never leaves its maker, so even
//! somebody who takes over the download page cannot hand out a program that this one would accept.
use crate::words::tr;
use crate::{browsers::unbase64, emit, ext, lab, on_ui, setup};
use serde_json::{json, Value};
use std::{fs, io::Read, path::{Path, PathBuf}, process::Command, time::Duration};

const FROM: &str = "https://github.com/phamg2807-art/shifter/releases";
const KEY: &[u8] = include_bytes!("renew.der");
const MOST: u64 = 200 << 20;
const HERE: &str = env!("CARGO_PKG_VERSION");

#[test]
fn compares_release_numbers_numerically() {
    for old in ["0.6.4", "0.6.12", "0.6.17"] {
        assert!(ext::later("0.6.18", old));
        assert!(!ext::later(old, "0.6.18"));
    }
    assert!(!ext::later("0.6.18", "0.6.18"));
}

/// Tests serve releases of their own; those need the maker's signature like any other.
fn from() -> String { std::env::var("SHIP_UPDATE").unwrap_or(FROM.into()) }

/// What the maker signed: version, size, hash and the notes, so none of them can be swapped alone.
fn signed(n: &Value) -> Option<String> {
    let notes: Vec<&str> = n["notes"].as_array()?.iter().filter_map(Value::as_str).collect();
    Some(format!("Shifter\n{}\n{}\n{}\n{}", n["version"].as_str()?, n["size"].as_u64()?, n["sha256"].as_str()?, notes.join("\n")))
}
fn check(n: &Value, key: &[u8]) -> bool {
    let plain = n["version"].as_str().is_some_and(|v| !v.is_empty() && v.bytes().all(|b| b.is_ascii_digit() || b == b'.'));
    plain && signed(n).zip(n["sig"].as_str().and_then(unbase64)).is_some_and(|(t, s)| ext::signed_by(key, &ext::sha256(t.as_bytes()), &s))
}

fn get(url: &str, secs: u64) -> Result<ureq::Body, String> {
    let r = lab::agent(Some(Duration::from_secs(secs))).get(url).call().map_err(|_| tr("Couldn't reach the download site, check your network", "Không nối được tới nơi tải, kiểm tra mạng"))?;
    if r.status() != 200 { return Err(say!("The download site answered with code {}", "Nơi tải trả lời mã {}", r.status().as_u16())); }
    Ok(r.into_body())
}

/// The newest release when it is newer than this program and was not given up on here.
pub fn look(home: &Path) -> Result<Option<Value>, String> {
    let mut t = String::new();
    get(&format!("{}/latest/download/ban-moi.json", from()), 30)?.as_reader().take(1 << 16).read_to_string(&mut t).map_err(|_| tr("The download was cut off, try again", "Tải dở dang, hãy thử lại"))?;
    let n: Value = serde_json::from_str(&t).unwrap_or_default();
    if !check(&n, KEY) { return Err(tr("The new version has a wrong signature, so Shifter ignored it", "Thông tin bản mới không đúng chữ ký, Shifter đã bỏ qua").into()); }
    let v = n["version"].as_str().unwrap_or("");
    let broken = fs::read_to_string(home.join("ban-hong")).is_ok_and(|b| b == v);
    Ok((ext::later(v, HERE) && !broken).then_some(n))
}

fn beside(exe: &Path, end: &str) -> PathBuf { let mut p = exe.as_os_str().to_owned(); p.push(end); p.into() }

/// Downloads, checks and puts in place the newest version. It runs from the next start on.
pub fn fetch(home: &Path) -> Result<Value, String> {
    let n = look(home)?.ok_or(tr("You have the latest version", "Bạn đang dùng bản mới nhất"))?;
    let (v, all) = (n["version"].as_str().unwrap_or(""), n["size"].as_u64().unwrap_or(0));
    if all == 0 || all > MOST { return Err(tr("The size of the new version is not valid", "Kích thước bản mới không hợp lệ").into()); }
    let mut body = get(&format!("{}/download/v{v}/Shifter-Setup.exe", from()), 1800)?;
    let (mut r, mut b, mut part, mut told) = (body.as_reader().take(all + 1), Vec::with_capacity(all as usize), vec![0u8; 1 << 16], 0);
    loop {
        let k = r.read(&mut part).map_err(|_| tr("The download was cut off, try again", "Tải dở dang, hãy thử lại"))?;
        if k == 0 { break; }
        b.extend(&part[..k]);
        let got = b.len() as u64;
        if got - told > 200_000 || got == all { told = got; on_ui(move |_| emit(json!({"t": "renew", "got": got, "all": all}))); }
    }
    let hash: String = ext::sha256(&b).iter().map(|x| format!("{x:02x}")).collect();
    if b.len() as u64 != all || Some(hash.as_str()) != n["sha256"].as_str() { return Err(tr("The downloaded file is not intact. Nothing was changed, try again.", "File tải về không nguyên vẹn, chưa có gì bị thay đổi. Hãy thử lại.").into()); }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let new = beside(&exe, ".moi");
    fs::write(&new, &b).map_err(|e| say!("Couldn't write to Shifter's folder: {e}. Download the installer from the website.", "Không ghi được vào thư mục của Shifter: {e}. Hãy tải bộ cài từ website."))?;
    // A program Windows refuses to run must never take the place of one that works.
    if !Command::new(&new).arg("--can-run").status().is_ok_and(|s| s.success()) { let _ = fs::remove_file(&new); return Err(tr("Windows didn't let the new version run, so Shifter keeps the current one", "Windows không cho chạy bản mới, Shifter giữ bản đang dùng").into()); }
    setup::swap(&new, &exe).map_err(|e| say!("Couldn't replace Shifter's file: {e}", "Không thay được file của Shifter: {e}"))?;
    setup::note(&exe, v);
    Ok(json!(v))
}

/// The version now running has proved itself: the one before it can go.
pub fn settle() {
    let Ok(exe) = std::env::current_exe() else { return };
    let (Some(dir), Some(name)) = (exe.parent(), exe.file_name()) else { return };
    let name = name.to_string_lossy();
    for f in fs::read_dir(dir).into_iter().flatten().flatten() {
        let n = f.file_name();
        if n.to_string_lossy().strip_prefix(&*name).is_some_and(|e| e.starts_with(".cu") || e == ".hong") { let _ = fs::remove_file(f.path()); }
    }
}
/// A version that keeps ending suddenly right after an update gives way to the one before it.
pub fn back(home: &Path) -> bool {
    let Ok(exe) = std::env::current_exe() else { return false };
    let (old, bad) = (beside(&exe, ".cu"), beside(&exe, ".hong"));
    if !old.exists() { return false; }
    let _ = fs::remove_file(&bad);
    if fs::rename(&exe, &bad).is_err() { return false; }
    if fs::rename(&old, &exe).is_err() { let _ = fs::rename(&bad, &exe); return false; }
    let _ = fs::write(home.join("ban-hong"), HERE);
    true
}

#[test]
fn takes_only_signed_releases() {
    // Signed once with the real key; the key itself is not in the source.
    let good: Value = serde_json::from_str(include_str!("../tests/ban-moi.json")).unwrap();
    assert!(check(&good, KEY));
    for (k, v) in [("version", json!("9.9.9")), ("size", json!(1)), ("sha256", json!("00")), ("notes", json!(["khác"])), ("sig", json!("AAAA")), ("sig", json!(null))] {
        let mut n = good.clone();
        n[k] = v;
        assert!(!check(&n, KEY), "{k}");
    }
    assert!(!check(&Value::Null, KEY));
    assert!(ext::later("0.10.0", "0.9.9") && ext::later("1.0", "0.9.9") && !ext::later("0.4.1", "0.4.1") && !ext::later("0.4.0", "0.4.1"));
}
