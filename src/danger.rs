//! Sites known to cheat or to spread harmful programs. The lists are downloaded whole and looked up here,
//! so no address the user visits is ever sent anywhere.
use crate::words::tr;
use std::{path::Path, time::Duration};

const LISTS: [&str; 2] = [
    "https://malware-filter.gitlab.io/malware-filter/phishing-filter-domains.txt",
    "https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains-online.txt",
];

/// Sorted hashes of host names: seventeen thousand sites fit in 140 KB.
#[derive(Default)]
pub struct Danger {
    hosts: Vec<u64>,
    /// Sites the user opened anyway, until Shifter closes.
    pub allowed: Vec<String>,
}

fn hash(s: &str) -> u64 {
    s.bytes().fold(0xcbf29ce484222325, |h, b| (h ^ b.to_ascii_lowercase() as u64).wrapping_mul(0x100000001b3))
}

/// Host names, one a line, with `#` before remarks.
fn parse(text: &str) -> Vec<u64> {
    let mut v: Vec<u64> = text.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#') && l.contains('.')).map(hash).collect();
    v.sort_unstable();
    v.dedup();
    v
}

impl Danger {
    pub fn load(&mut self, bytes: &[u8]) {
        self.hosts = bytes.as_chunks::<8>().0.iter().map(|b| u64::from_le_bytes(*b)).collect();
    }
    /// Whether the host or a name above it is listed. A bare ending such as `com` is never looked up.
    pub fn has(&self, host: &str) -> bool {
        let name = host.split(':').next().unwrap_or("").trim_end_matches('.');
        if self.hosts.is_empty() || self.allowed.iter().any(|a| a == name) { return false; }
        let mut rest = Some(name);
        while let Some(n) = rest.filter(|n| n.contains('.')) {
            if self.hosts.binary_search(&hash(n)).is_ok() { return true; }
            // Half an IP address is not a name above it.
            if name.parse::<std::net::Ipv4Addr>().is_ok() { return false; }
            rest = n.split_once('.').map(|x| x.1);
        }
        false
    }
}

/// Blocking. A list that cannot be read, or looks empty, keeps what is there already.
pub fn refresh(cache: &Path) -> Result<Vec<u8>, String> {
    let agent = crate::lab::agent(Some(Duration::from_secs(40)));
    let mut all = String::new();
    for l in LISTS { all += &crate::block::fetch(&agent, l)?; all.push('\n'); }
    let hosts = parse(&all);
    if hosts.len() < 500 { return Err(tr("the list of dangerous sites is empty", "danh sách trang nguy hiểm trống").into()); }
    let bytes: Vec<u8> = hosts.iter().flat_map(|h| h.to_le_bytes()).collect();
    let tmp = cache.with_extension("tmp");
    std::fs::write(&tmp, &bytes).and_then(|_| std::fs::rename(&tmp, cache)).map_err(|e| e.to_string())?;
    Ok(bytes)
}

#[test]
fn knows_dangerous_sites() {
    let bytes: Vec<u8> = parse("# tên\nxau.vn\nA.lua-dao.com\n1.2.3.4\n\ncom\n").iter().flat_map(|h| h.to_le_bytes()).collect();
    let mut d = Danger::default();
    assert!(!d.has("xau.vn"));
    d.load(&bytes);
    for h in ["xau.vn", "www.XAU.vn", "xau.vn:8080", "xau.vn.", "a.lua-dao.com", "1.2.3.4"] { assert!(d.has(h), "{h}"); }
    for h in ["khongxau.vn", "lua-dao.com", "vn", "a.com", "9.1.2.3", "3.4", ""] { assert!(!d.has(h), "{h}"); }
    d.allowed.push("xau.vn".into());
    assert!(!d.has("xau.vn"));
}
