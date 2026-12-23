//! Extensions from the Chrome and Edge stores: fetched as signed packages, checked, and unpacked for WebView2.
use crate::words::tr;
use crate::{import, lab};
use serde_json::Value;
use std::{fs, io::Read, os::windows::process::CommandExt, path::Path, process::Command, time::Duration};
use windows::Win32::Security::Cryptography::*;

const LIMIT: u64 = 200 << 20;

pub fn is_id(id: &str) -> bool { id.len() == 32 && id.bytes().all(|b| (b'a'..=b'p').contains(&b)) }

fn address(id: &str, edge: bool, engine: &str, have: Option<&str>) -> String {
    let (how, x) = match have { Some(v) => ("updatecheck", format!("id%3D{id}%26v%3D{v}%26uc")), None => ("redirect", format!("id%3D{id}%26installsource%3Dondemand%26uc")) };
    let host = if edge { "https://edge.microsoft.com/extensionwebstorebase/v1/crx" } else { "https://clients2.google.com/service/update2/crx" };
    format!("{host}?response={how}&os=win&arch=x64&os_arch=x86_64&nacl_arch=x86-64&prod=chromiumcrx&prodchannel=&prodversion={engine}&acceptformat=crx3&x={x}")
}

/// Fetches an extension into `home/ext/new` and tells what it is and what it may do. Nothing runs yet.
pub fn fetch(home: &Path, id: &str, edge: bool, engine: &str) -> Result<Value, String> {
    if !is_id(id) { return Err(tr("This address isn't an extension's", "Địa chỉ này không phải của một tiện ích").into()); }
    let mut r = lab::agent(Some(Duration::from_secs(180))).get(address(id, edge, engine, None)).call().map_err(|_| tr("Couldn't download, check your network", "Không tải được, kiểm tra mạng"))?;
    if r.status() != 200 { return Err(tr("The store has no version that works in Shifter. The extension may be too old or removed.", "Cửa hàng không có bản dùng được cho Shifter. Có thể tiện ích này đã cũ hoặc đã bị gỡ.").into()); }
    let mut b = vec![];
    r.body_mut().as_reader().take(LIMIT).read_to_end(&mut b).map_err(|_| tr("The download was cut off, try again", "Tải dở dang, hãy thử lại"))?;
    let (key, zip) = open(&b, id)?;
    let ext = home.join("ext");
    let to = ext.join("new");
    let io = |e: std::io::Error| say!("Couldn't write to {}: {e}", "Không ghi được vào {}: {e}", ext.display());
    if to.exists() { fs::remove_dir_all(&to).map_err(io)?; }
    fs::create_dir_all(&to).map_err(io)?;
    fs::write(ext.join("new.zip"), zip).map_err(io)?;
    // Windows brings its own unpacker, which refuses paths that lead out of the folder.
    let tar = Path::new(&std::env::var("SystemRoot").unwrap_or("C:\\Windows".into())).join("System32\\tar.exe");
    let ok = Command::new(tar).args(["-xf", "new.zip", "-C", "new"]).current_dir(&ext).creation_flags(crate::system::NO_WINDOW).output().is_ok_and(|o| o.status.success());
    let _ = fs::remove_file(ext.join("new.zip"));
    if !ok { return Err(tr("Couldn't unpack the extension", "Không giải nén được tiện ích").into()); }
    // The key keeps the extension's own id, which its sign-ins and saved data depend on.
    let file = to.join("manifest.json");
    let mut m = import::read_json(&file);
    if !m.is_object() { return Err(tr("This extension has no manifest", "Tiện ích này thiếu tệp mô tả").into()); }
    m["key"] = base64(&key).into();
    fs::write(&file, m.to_string()).map_err(io)?;
    let mut v = import::describe(&to).ok_or(tr("This is a Chrome theme, not an extension", "Đây là giao diện của Chrome, không phải tiện ích"))?;
    v["id"] = id.into();
    Ok(v)
}

/// The newest version the store has, or None when the one at hand is the newest.
pub fn newer(id: &str, edge: bool, engine: &str, have: &str) -> Option<String> {
    if !is_id(id) || !have.bytes().all(|b| b.is_ascii_digit() || b == b'.') { return None; }
    let mut r = lab::agent(Some(Duration::from_secs(20))).get(address(id, edge, engine, Some(have))).call().ok()?;
    let mut s = String::new();
    r.body_mut().as_reader().take(1 << 16).read_to_string(&mut s).ok()?;
    let at = &s[s.find("<updatecheck")?..];
    let at = &at[..at.find('>')?];
    let v = at.split(" version=\"").nth(1)?.split('"').next()?.to_string();
    later(&v, have).then_some(v)
}
/// Whether version `a` came after `b`.
pub fn later(a: &str, b: &str) -> bool {
    let n = |s: &str| s.split('.').map(|x| x.parse().unwrap_or(0u32)).collect::<Vec<_>>();
    n(a) > n(b)
}

/// Takes a CRX3 package apart: the author's key and the archive. The id must be that of the key, and the key must have signed the archive.
fn open<'a>(b: &'a [u8], id: &str) -> Result<(Vec<u8>, &'a [u8]), String> {
    let bad = || tr("The extension package is damaged or its signature is wrong", "Gói tiện ích bị hỏng hoặc không đúng chữ ký").to_string();
    if b.get(..8) != Some(b"Cr24\x03\0\0\0") { return Err(bad()); }
    let n = u32::from_le_bytes(b.get(8..12).ok_or_else(bad)?.try_into().unwrap()) as usize;
    let end = n.checked_add(12).ok_or_else(bad)?;
    let (head, zip) = (b.get(12..end).ok_or_else(bad)?, &b[end..]);
    let parts = fields(head).ok_or_else(bad)?;
    let signed = parts.iter().find(|f| f.0 == 10000).ok_or_else(bad)?.1;
    let mut text = b"CRX3 SignedData\0".to_vec();
    text.extend((signed.len() as u32).to_le_bytes());
    text.extend(signed);
    text.extend(zip);
    let hash = sha256(&text);
    for (_, proof) in parts.iter().filter(|f| f.0 == 2) {
        let p = fields(proof).ok_or_else(bad)?;
        let part = |k| p.iter().find(|f| f.0 == k).map(|f| f.1);
        let (Some(key), Some(sig)) = (part(1), part(2)) else { continue };
        let of: String = sha256(key)[..16].iter().flat_map(|x| [x >> 4, x & 15]).map(|x| (b'a' + x) as char).collect();
        if of == id && signed_by(key, &hash, sig) { return Ok((key.to_vec(), zip)); }
    }
    Err(bad())
}

/// The length-delimited fields of a protobuf message.
fn fields(mut b: &[u8]) -> Option<Vec<(u64, &[u8])>> {
    fn num(b: &mut &[u8]) -> Option<u64> {
        let mut v = 0;
        for i in 0..10 { let (x, rest) = b.split_first()?; *b = rest; v |= u64::from(x & 127).checked_shl(i * 7)?; if x & 128 == 0 { return Some(v); } }
        None
    }
    let mut out = vec![];
    while !b.is_empty() {
        let tag = num(&mut b)?;
        if tag & 7 != 2 { return None; }
        let n = usize::try_from(num(&mut b)?).ok()?;
        out.push((tag >> 3, b.get(..n)?));
        b = &b[n..];
    }
    Some(out)
}
pub fn sha256(b: &[u8]) -> [u8; 32] {
    let mut h = [0; 32];
    unsafe { BCryptHash(BCRYPT_SHA256_ALG_HANDLE, None, b, &mut h).ok().expect("SHA-256") };
    h
}
pub fn signed_by(key: &[u8], hash: &[u8], sig: &[u8]) -> bool {
    unsafe {
        let (mut info, mut n) = (std::ptr::null_mut::<CERT_PUBLIC_KEY_INFO>(), 0);
        if CryptDecodeObjectEx(X509_ASN_ENCODING, X509_PUBLIC_KEY_INFO, key, CRYPT_DECODE_ALLOC_FLAG, None, Some(&mut info as *mut _ as _), &mut n).is_err() { return false; }
        let mut k = BCRYPT_KEY_HANDLE::default();
        let got = CryptImportPublicKeyInfoEx2(X509_ASN_ENCODING, info, CRYPT_IMPORT_PUBLIC_KEY_FLAGS(0), None, &mut k).is_ok();
        let _ = windows::Win32::Foundation::LocalFree(Some(windows::Win32::Foundation::HLOCAL(info as _)));
        if !got { return false; }
        let pad = BCRYPT_PKCS1_PADDING_INFO { pszAlgId: BCRYPT_SHA256_ALGORITHM };
        let ok = BCryptVerifySignature(k, Some(&pad as *const _ as _), hash, sig, BCRYPT_PAD_PKCS1).is_ok();
        let _ = BCryptDestroyKey(k);
        ok
    }
}
fn base64(b: &[u8]) -> String {
    const A: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    b.chunks(3).flat_map(|c| {
        let n = u32::from(c[0]) << 16 | u32::from(*c.get(1).unwrap_or(&0)) << 8 | u32::from(*c.get(2).unwrap_or(&0));
        (0..4).map(move |i| if i > c.len() { '=' } else { A[(n >> (18 - 6 * i) & 63) as usize] as char })
    }).collect()
}

#[test]
fn takes_packages_apart() {
    use crate::browsers::unbase64;
    for s in [&b"a"[..], b"ab", b"abc", b"Shifter"] { assert_eq!(unbase64(&base64(s)).unwrap(), s); }
    assert!(is_id("eimadpbcbfnmbkopoojfekhnkhdbieeh") && !is_id("../../../../../../../../../../../x") && !is_id("eimad"));
    assert_eq!(fields(&[0x0a, 2, 7, 8, 0x82, 0xf1, 0x04, 1, 9]), Some(vec![(1, &[7u8, 8][..]), (10000, &[9][..])]));
    assert!(fields(&[0x0a, 9, 1]).is_none());
    assert!(open(b"Cr24\x03\0\0\0\xff\xff\xff\xff", "x").is_err() && open(b"Cr24\x03\0\0\0\0\0\0\0PK", "x").is_err());
}
/// A package from the store opens, and one changed byte is noticed. Needs a file: set SHIP_CRX to its path and SHIP_CRX_ID.
#[test]
#[ignore]
fn checks_a_real_signature() {
    let mut b = fs::read(std::env::var("SHIP_CRX").unwrap()).unwrap();
    let id = std::env::var("SHIP_CRX_ID").unwrap();
    assert!(open(&b, &id).is_ok());
    assert!(open(&b, "eimadpbcbfnmbkopoojfekhnkhdbieea").is_err());
    let n = b.len(); b[n - 30] ^= 1;
    assert!(open(&b, &id).is_err());
}
