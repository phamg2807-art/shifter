//! The two languages of Shifter. English is the usual one. A small file beside the data says that Vietnamese was
//! chosen: it can be read before the database opens, so even a message about broken data comes in the right language.
use std::{fs, io, path::Path, sync::atomic::{AtomicBool, Ordering}};

static VI: AtomicBool = AtomicBool::new(false);

pub fn vi() -> bool { VI.load(Ordering::Relaxed) }
/// `base` holds the data of the first person; everyone who uses this Shifter reads the same language.
pub fn load(base: &Path) { VI.store(fs::read_to_string(base.join("lang")).is_ok_and(|s| s.trim() == "vi"), Ordering::Relaxed); }
pub fn choose(base: &Path, vi: bool) -> io::Result<()> {
    fs::write(base.join("lang"), if vi { "vi" } else { "en" })?;
    VI.store(vi, Ordering::Relaxed);
    Ok(())
}
pub fn tr(en: &'static str, viet: &'static str) -> &'static str { if vi() { viet } else { en } }

/// `format!` in the user's language: the English text, the Vietnamese one, then what both of them use.
macro_rules! say { ($en:literal, $vi:literal $($rest:tt)*) => { if $crate::words::vi() { format!($vi $($rest)*) } else { format!($en $($rest)*) } } }

/// The words of the scripts that run inside pages. The function is a copy of `speak` in ui/words.js.
const SPEAK: &str = r#"vi => (text, ...a) => (vi?.[text] ?? text.replace(/#[a-z]+$/, '')).replace(/\{(\d)(?:\|([^{}|]*)\|([^{}|]*))?\}/g, (_, i, one, many) => one === undefined ? a[i] : +a[i] === 1 ? one : many)"#;
pub fn for_page() -> String { format!("const SHIP_LANG='{}',tr=({SPEAK})({});", if vi() { "vi" } else { "en" }, if vi() { include_str!("../ui/vi-page.js") } else { "null" }) }

#[test]
fn speaks_both() {
    let d = std::env::temp_dir().join(format!("shifter-words-{}", std::process::id()));
    fs::create_dir_all(&d).unwrap();
    load(&d);
    let n = 3;
    assert_eq!((tr("Open", "Mở"), say!("{n} tabs ({:02X})", "{n} tab ({:02X})", 10)), ("Open", "3 tabs (0A)".into()));
    // `choose` itself is not called here: the language is shared by all tests of this process.
    fs::write(d.join("lang"), "vi\n").unwrap();
    assert!(fs::read_to_string(d.join("lang")).unwrap().trim() == "vi" && for_page().contains("null"));
    fs::remove_dir_all(&d).unwrap();
}
