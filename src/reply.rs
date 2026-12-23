//! Joins the pieces of a model's answer as they come in: words, thinking aloud, and the tools it wants to use.
use serde_json::{json, Value};

const OPEN: &str = "<think>";
const CLOSE: &str = "</think>";

#[derive(Default)]
pub struct Reply {
    calls: Vec<Value>,
    /// Text that may be the first letters of a tag, kept until the next piece tells.
    held: String,
    thinking: bool,
    /// Something other than blank space has been said.
    begun: bool,
}

impl Reply {
    /// What of a piece can be shown now: `d` new words, `think` new thoughts, `back` when the server wants its thoughts returned.
    pub fn take(&mut self, m: Value) -> Option<Value> {
        self.join(&m["calls"]);
        let (mut said, mut thought) = (String::new(), m["think"].as_str().unwrap_or("").to_string());
        if let Some(d) = m["d"].as_str() { self.held.push_str(d); self.split(&mut said, &mut thought, false); }
        self.show(said, thought, &m["back"])
    }
    /// What was still held, and every call in full.
    pub fn end(&mut self) -> Value {
        let (mut said, mut thought) = (String::new(), String::new());
        self.split(&mut said, &mut thought, true);
        let mut o = self.show(said, thought, &Value::Null).unwrap_or(json!({}));
        o["end"] = true.into();
        o["calls"] = std::mem::take(&mut self.calls).into_iter().filter(|c| c["name"].as_str().is_some_and(|n| !n.is_empty())).collect();
        o
    }

    fn show(&mut self, said: String, thought: String, back: &Value) -> Option<Value> {
        let said = if self.begun { &said } else { said.trim_start() };
        self.begun |= !said.is_empty();
        let mut o = json!({});
        if !said.is_empty() { o["d"] = said.into(); }
        if !thought.is_empty() { o["think"] = thought.into(); if back == true { o["back"] = true.into(); } }
        o.as_object().is_some_and(|o| !o.is_empty()).then_some(o)
    }
    /// Some models think aloud between two tags inside the answer, and a tag can arrive in parts.
    fn split(&mut self, said: &mut String, thought: &mut String, all: bool) {
        loop {
            let tag = if self.thinking { CLOSE } else { OPEN };
            let to = if self.thinking { &mut *thought } else { &mut *said };
            if let Some(i) = self.held.find(tag) {
                to.push_str(&self.held[..i]);
                self.held.drain(..i + tag.len());
                self.thinking = !self.thinking;
                continue;
            }
            let keep = if all { 0 } else { (1..tag.len()).rev().find(|n| self.held.ends_with(&tag[..*n])).unwrap_or(0) };
            to.extend(self.held.drain(..self.held.len() - keep));
            return;
        }
    }
    fn join(&mut self, pieces: &Value) {
        for (i, p) in pieces.as_array().into_iter().flatten().enumerate() {
            let i = p["index"].as_u64().map_or(i, |n| n as usize);
            if i > 200 { continue; } // the number comes from a server
            while self.calls.len() <= i { self.calls.push(json!({"id": "", "name": "", "args": ""})); }
            let c = &mut self.calls[i];
            let mut add = |k: &str, t: &str| c[k] = format!("{}{t}", c[k].as_str().unwrap_or("")).into();
            if let Some(n) = p["function"]["name"].as_str() { add("name", n); }
            match &p["function"]["arguments"] { Value::Null => {} Value::String(s) => add("args", s), v => add("args", &v.to_string()) }
            if let Some(id) = p["id"].as_str().filter(|s| !s.is_empty()) { c["id"] = id.into(); }
            if !p["extra_content"].is_null() { c["extra"] = p["extra_content"].clone(); } // some servers want their own mark back with the result
        }
    }
}

#[test]
fn joins_pieces() {
    let run = |l: &[&str]| {
        let (mut r, mut said, mut thought) = (Reply::default(), String::new(), String::new());
        let mut add = |v: &Value| { said += v["d"].as_str().unwrap_or(""); thought += v["think"].as_str().unwrap_or(""); };
        for d in l { if let Some(v) = r.take(json!({"d": d})) { add(&v); } }
        add(&r.end());
        (said, thought)
    };
    let is = |a: &str, b: &str| (a.to_string(), b.to_string());
    assert_eq!(run(&["<think>a</think>b"]), is("b", "a"));
    assert_eq!(run(&["<th", "ink>một ", "hai</thi", "nk>\n\n", "xin", " chào"]), is("xin chào", "một hai"));
    assert_eq!(run(&["<think>a"]), is("", "a"));
    assert_eq!(run(&["1 <", " 2 và <b"]), is("1 < 2 và <b", ""));
    let mut r = Reply::default();
    assert_eq!(r.take(json!({"think": "a", "back": true, "calls": [{"index": 0, "id": "x", "function": {"name": "read_tab", "arguments": "{\"id\""}}]})), Some(json!({"think": "a", "back": true})));
    assert_eq!(r.take(json!({"calls": [{"index": 0, "function": {"arguments": ":\"1\"}"}}, {"index": 2, "id": "y", "function": {"name": "list_tabs", "arguments": {"n": 1}}, "extra_content": 5}]})), None);
    assert_eq!(r.end(), json!({"end": true, "calls": [{"id": "x", "name": "read_tab", "args": "{\"id\":\"1\"}"}, {"id": "y", "name": "list_tabs", "args": "{\"n\":1}", "extra": 5}]}));
}
