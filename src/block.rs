//! Ad and tracker blocking with Brave's engine. Lists are parsed off the UI thread and cached.
use adblock::{
    lists::{FilterSet, ParseOptions},
    request::Request,
    Engine,
};
use std::{collections::HashSet, path::Path, time::Duration};

const LISTS: [&str; 6] = [
    "https://easylist.to/easylist/easylist.txt",
    "https://easylist.to/easylist/easyprivacy.txt",
    "https://ublockorigin.github.io/uAssets/filters/filters.txt",
    "https://ublockorigin.github.io/uAssets/filters/privacy.txt",
    "https://ublockorigin.github.io/uAssets/filters/quick-fixes.txt",
    "https://raw.githubusercontent.com/abpvn/abpvn/master/filter/abpvn.txt",
];
const MAX_AGE: Duration = Duration::from_secs(3 * 24 * 3600);

pub fn compile(lists: Vec<String>) -> Vec<u8> {
    let mut set = FilterSet::new(false);
    for l in lists {
        set.add_filter_list(l, ParseOptions::default());
    }
    Engine::new_with_filter_set(set).serialize()
}

pub fn load(bytes: &[u8]) -> Option<Engine> {
    let mut e = Engine::new_with_filter_set(FilterSet::new(false));
    e.deserialize(bytes).ok()?;
    Some(e)
}

pub fn is_fresh(cache: &Path) -> bool {
    cache.metadata().and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|age| age < MAX_AGE)
}

pub fn fetch(agent: &ureq::Agent, url: &str) -> Result<String, String> {
    let mut res = agent.get(url).call().map_err(|e| format!("{url}: {e}"))?;
    res.body_mut().with_config().limit(40 << 20).read_to_string().map_err(|e| format!("{url}: {e}"))
}

/// Downloads every list and rebuilds the cache. A partial download keeps the old cache.
pub fn refresh(cache: &Path) -> Result<Vec<u8>, String> {
    let agent = crate::lab::agent(Some(Duration::from_secs(40)));
    let jobs: Vec<_> = LISTS
        .iter()
        .map(|url| {
            let agent = agent.clone();
            std::thread::spawn(move || -> Result<String, String> {
                let mut text = fetch(&agent, url)?;
                // uBlock's lists are split into parts pulled in with `!#include name.txt`.
                let base = url.rsplit_once('/').map_or("", |x| x.0);
                let parts: Vec<String> = text.lines().filter_map(|l| l.strip_prefix("!#include ")).map(|n| format!("{base}/{}", n.trim())).collect();
                for p in parts {
                    text.push('\n');
                    text.push_str(&fetch(&agent, &p)?);
                }
                Ok(text)
            })
        })
        .collect();
    let mut lists = vec![];
    for j in jobs {
        lists.push(j.join().map_err(|_| "list thread panicked".to_string())??);
    }
    let bytes = compile(lists);
    let tmp = cache.with_extension("tmp");
    std::fs::write(&tmp, &bytes).and_then(|_| std::fs::rename(&tmp, cache)).map_err(|e| e.to_string())?;
    Ok(bytes)
}

pub fn blocks(e: &Engine, url: &str, page: &str, kind: &str) -> bool {
    Request::new(url, page, kind, "get").is_ok_and(|r| e.check_network_request(&r).should_block())
}

fn css(selectors: impl IntoIterator<Item = String>) -> String {
    // One rule per selector: a selector this engine cannot parse must not void the others.
    selectors.into_iter().map(|s| format!("{s}{{display:none!important}}\n")).collect()
}

pub fn page_css(e: &Engine, url: &str) -> String {
    css(e.url_cosmetic_resources(url).hide_selectors)
}

pub fn class_css(e: &Engine, url: &str, classes: &[String], ids: &[String]) -> String {
    let r = e.url_cosmetic_resources(url);
    if r.generichide {
        return String::new();
    }
    let exceptions: HashSet<String> = r.exceptions;
    css(e.hidden_class_id_selectors(classes, ids, &exceptions))
}

#[test]
fn blocks_and_hides() {
    let list = "||ads.example^\n@@||ads.example/ok.js\nsite.vn##.banner\n##.ad-box\n";
    let e = load(&compile(vec![list.into()])).unwrap();
    assert!(blocks(&e, "https://ads.example/a.js", "https://site.vn/", "script"));
    assert!(!blocks(&e, "https://ads.example/ok.js", "https://site.vn/", "script"));
    assert!(!blocks(&e, "https://site.vn/a.js", "https://site.vn/", "script"));
    assert!(page_css(&e, "https://site.vn/").contains(".banner{"));
    assert!(class_css(&e, "https://x.vn/", &["ad-box".into()], &[]).contains(".ad-box{"));
}

#[test]
#[ignore = "needs the cache a running Shifter downloads; path in SHIP_FILTERS"]
fn real_lists_block_real_ads() {
    let e = load(&std::fs::read(std::env::var("SHIP_FILTERS").unwrap()).unwrap()).unwrap();
    let page = "https://dantri.com.vn/";
    for (u, k) in [("https://securepubads.g.doubleclick.net/tag/js/gpt.js", "script"), ("https://cdn.dtadnetwork.com/creatives/a.html", "sub_frame"), ("https://googleads.g.doubleclick.net/pagead/ads?x=1", "sub_frame"), ("https://www.googletagmanager.com/gtm.js?id=1", "script")] {
        println!("{u} {}", blocks(&e, u, page, k));
    }
    println!("css bytes {}", page_css(&e, page).len());
    let t = std::time::Instant::now();
    for i in 0..1000 { blocks(&e, &format!("https://cdn.site{i}.com/a/b.js"), page, "script"); }
    println!("1000 checks {:?}", t.elapsed());
}
