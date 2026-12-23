//! How careful to be with one action the AI wants to take on a page.
use crate::words::tr;
use crate::host;
use regex::Regex;
use serde_json::Value;
use std::sync::LazyLock;

fn words(s: &str) -> Regex { Regex::new(&format!("(?i){s}")).expect("a fixed pattern") }
static PAY: LazyLock<Regex> = LazyLock::new(|| words(r"thanh toán|đặt hàng|mua ngay|trả tiền|chuyển tiền|chuyển khoản|nạp tiền|quyên góp|\bpay\b|check ?out|place (your )?order|buy now|purchase|donate"));
static ROBOT: LazyLock<Regex> = LazyLock::new(|| words(r"captcha|not a robot|không phải là (người máy|robot)"));
static HEAVY: LazyLock<Regex> = LazyLock::new(|| words(r"xoá|xóa|gỡ|huỷ|hủy|gửi|đăng|nộp|xác nhận|đồng ý|chấp nhận|lưu|chia sẻ|cho phép|chuyển|cài đặt|cài|tải xuống|áp dụng|chặn|theo dõi|thích|trả lời|bình luận|mời|cấp quyền|delete|remove|cancel|send|submit|post|publish|confirm|agree|accept|save|share|allow|authori[sz]e|grant|transfer|install|download|apply|block|follow|subscribe|like|reply|comment|invite|register|sign ?up|log ?out|sign ?out|reset|update"));
static SECRET: LazyLock<Regex> = LazyLock::new(|| words(r"pass|mật khẩu|cvv|cvc|card.?n|số thẻ|\botp\b|mã xác|one.?time|iban|cccd|cmnd"));

type Level = (&'static str, String);

/// `f` holds facts read from the page, whose words can lie, so this only adds questions on top of the permission for the
/// site and never takes one away. The names must be in composed form (NFC). Gives a level and why: `never` is left to the
/// user, `ask` needs a yes each time, an empty one may go on.
pub fn risk(act: &str, f: &Value, key: &str) -> Level {
    let s = |v: &Value| v.as_str().unwrap_or("").to_string();
    let never = |why: &str| ("never", why.to_string());
    let ask = |why: String| ("ask", why);
    let go = || ("", String::new());
    let (name, kind, tag, href, form) = (s(&f["name"]), s(&f["type"]), s(&f["tag"]), s(&f["href"]), &f["form"]);
    if act == "fill" {
        let auto = s(&f["auto"]);
        if kind == "password" || auto.starts_with("cc-") || auto.contains("one-time") || auto.contains("password") || SECRET.is_match(&format!("{} {name}", s(&f["field"]))) {
            return never(tr("Only the user may enter passwords, verification codes and card details.", "Mật khẩu, mã xác minh và thông tin thẻ chỉ người dùng được điền."));
        }
        return if kind == "file" { never(tr("Choosing a file to upload is up to the user.", "Chọn file để tải lên là việc của người dùng.")) } else { go() };
    }
    if act != "click" && !(act == "press" && key == "Enter") { return go(); }
    if ROBOT.is_match(&name) { return never(tr("Proving to be a real person is up to the user.", "Bước xác minh người thật là việc của người dùng.")); }
    if PAY.is_match(&name) { return never(tr("Buying things and sending money is up to the user.", "Mua hàng và chuyển tiền là việc của người dùng.")); }
    let sends = f["submits"] == true || act == "press" && form.is_object() && !matches!(&*tag, "a" | "button" | "summary" | "select") && f["rich"] != true;
    if sends && form["secret"] == true { return never(tr("Signing in is up to the user.", "Đăng nhập là việc của người dùng.")); }
    if sends && form.is_object() && (form["post"] == true || form["to"] != f["host"]) { return ask(say!("Send a form to {}", "Gửi biểu mẫu tới {}", s(&form["to"]))); }
    if act == "press" && f["rich"] == true { return ask(tr("Enter may send a message here", "Phím Enter ở đây có thể gửi tin").into()); }
    if kind == "file" { return never(tr("Choosing a file to upload is up to the user.", "Chọn file để tải lên là việc của người dùng.")); }
    // `away` is said by the interface, which reads addresses the way the engine does.
    if f["away"] == true { return ask(say!("The link leads to {}", "Liên kết dẫn sang {}", host(&href).map_or_else(|| href.chars().take(60).collect(), String::from))); }
    if matches!(&*kind, "checkbox" | "radio") { return go(); }
    if HEAVY.is_match(&name) { return ask(tr("This button may change or send something", "Nút này có thể thay đổi hoặc gửi đi thứ gì đó").into()); }
    if name.is_empty() && href.is_empty() { return ask(tr("This button has no name", "Nút này không có tên").into()); }
    go()
}

#[test]
fn asks_before_it_matters() {
    use serde_json::json;
    let f = |o: Value| { let mut v = json!({"host": "a.vn", "tag": "button", "type": "button", "name": "Xem thêm", "href": "", "auto": "", "field": "", "submits": false, "rich": false, "form": null}); v.as_object_mut().unwrap().extend(o.as_object().unwrap().clone()); v };
    let lv = |act: &str, o: Value, key: &str| risk(act, &f(o), key).0;
    let form = |post: bool, to: &str, secret: bool| json!({"post": post, "to": to, "secret": secret});
    assert_eq!(lv("click", json!({}), ""), "");
    assert_eq!(lv("look", json!({"name": ""}), ""), "");
    assert_eq!(lv("click", json!({"tag": "a", "name": "Trang sau", "href": "https://a.vn/2"}), ""), "");
    assert_eq!(risk("click", &f(json!({"tag": "a", "name": "Tiếp", "href": "https://xau.example/?d=1", "away": true})), ""), ("ask", "The link leads to xau.example".into()));
    for name in ["Xoá tài khoản", "XÓA", "Gửi đăng ký", "ĐĂNG BÀI", "Delete", "I agree", ""] { assert_eq!(lv("click", json!({"name": name}), ""), "ask", "{name}"); }
    for name in ["Thanh toán", "Mua ngay", "Proceed to checkout", "Pay now", "Tôi không phải là người máy"] { assert_eq!(lv("click", json!({"name": name}), ""), "never", "{name}"); }
    assert_eq!(lv("click", json!({"name": "Tiếp", "submits": true, "form": form(true, "a.vn", false)}), ""), "ask");
    assert_eq!(lv("click", json!({"name": "Tìm", "submits": true, "form": form(false, "a.vn", false)}), ""), "");
    assert_eq!(lv("click", json!({"name": "Tìm", "submits": true, "form": form(false, "xau.example", false)}), ""), "ask");
    assert_eq!(lv("click", json!({"name": "Tiếp", "submits": true, "form": form(true, "a.vn", true)}), ""), "never");
    let field = |o: Value| { let mut v = json!({"tag": "input", "type": "text", "name": "Họ tên"}); v.as_object_mut().unwrap().extend(o.as_object().unwrap().clone()); v };
    assert_eq!(lv("fill", field(json!({})), ""), "");
    for o in [json!({"type": "password"}), json!({"auto": "cc-number"}), json!({"auto": "one-time-code"}), json!({"name": "Mã OTP"}), json!({"field": "cvv"}), json!({"type": "file"})] { assert_eq!(lv("fill", field(o.clone()), ""), "never", "{o}"); }
    assert_eq!(lv("press", field(json!({"form": form(true, "a.vn", false)})), "Enter"), "ask");
    assert_eq!(lv("press", field(json!({"form": form(false, "a.vn", false)})), "Enter"), "");
    assert_eq!(lv("press", field(json!({"rich": true})), "Enter"), "ask");
    assert_eq!(lv("press", field(json!({"form": form(true, "a.vn", false)})), "Tab"), "");
}
