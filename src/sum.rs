//! Sums typed in the address bar.

/// The answer to a sum, or nothing when the text is not one. Written the Vietnamese way: in 1.500 the point
/// groups thousands, in 1,5 the comma starts the decimals.
pub fn sum(q: &str) -> Option<f64> {
    let q: String = q.chars().filter(|c| !c.is_whitespace()).collect();
    let q = q.strip_suffix('=').unwrap_or(&q);
    let digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    // A date or a phone number is not a sum.
    if ['.', '/', '-'].iter().any(|a| ['.', '/', '-'].iter().any(|b| q.split_once(*a).and_then(|(x, r)| Some((x, r.split_once(*b)?))).is_some_and(|(x, (y, z))| digits(x) && digits(y) && digits(z)))) { return None; }
    let mut p = Parser { s: q.as_bytes(), text: q, at: 0, ops: 0 };
    let v = p.add(0)?;
    (p.at == q.len() && p.ops > 0 && v.is_finite()).then(|| format!("{v:.11e}").parse().unwrap_or(v))
}

struct Parser<'a> { s: &'a [u8], text: &'a str, at: usize, ops: u32 }
impl Parser<'_> {
    /// Takes the first of these signs that comes next.
    fn eat(&mut self, l: &[&str]) -> Option<usize> {
        let i = l.iter().position(|x| self.text.get(self.at..).is_some_and(|t| t.starts_with(x)))?;
        self.at += l[i].len();
        Some(i)
    }
    /// `deep` keeps a long run of brackets from using up the stack.
    fn add(&mut self, deep: u32) -> Option<f64> {
        let mut v = self.mul(deep)?;
        while let Some(i) = self.eat(&["+", "-"]) { self.ops += 1; let w = self.mul(deep)?; v = if i == 0 { v + w } else { v - w }; }
        Some(v)
    }
    fn mul(&mut self, deep: u32) -> Option<f64> {
        let mut v = self.sign(deep)?;
        while let Some(i) = self.eat(&["*", "x", "×", "/", ":", "÷"]) { self.ops += 1; let w = self.sign(deep)?; v = if i < 3 { v * w } else { v / w }; }
        Some(v)
    }
    fn sign(&mut self, deep: u32) -> Option<f64> {
        if deep > 60 { return None; }
        match self.eat(&["-", "+"]) { Some(0) => Some(-self.sign(deep + 1)?), Some(_) => self.sign(deep + 1), None => self.pow(deep) }
    }
    fn pow(&mut self, deep: u32) -> Option<f64> {
        let mut v = if self.eat(&["("]).is_some() { let v = self.add(deep + 1)?; self.eat(&[")"])?; v } else { self.number()? };
        while self.eat(&["%"]).is_some() { self.ops += 1; v /= 100.0; }
        if self.eat(&["^"]).is_some() { self.ops += 1; v = v.powf(self.sign(deep + 1)?); }
        Some(v)
    }
    fn number(&mut self) -> Option<f64> {
        let from = self.at;
        while self.s.get(self.at).is_some_and(|b| b.is_ascii_digit() || matches!(b, b'.' | b',')) { self.at += 1; }
        let t = &self.text[from..self.at];
        let (whole, rest) = t.split_once(',').map_or((t, None), |(a, b)| (a, Some(b)));
        let mut l = whole.split('.');
        let grouped = l.next().is_some_and(|x| (1..=3).contains(&x.len())) && whole.contains('.') && l.all(|x| x.len() == 3);
        let whole = if grouped { whole.replace('.', "") } else { whole.into() };
        match rest { Some(r) => format!("{whole}.{r}"), None => whole }.parse().ok()
    }
}

#[test]
fn adds_up() {
    for (q, v) in [("12*(3+4)", 84.0), ("1.500 x 2", 3000.0), ("1.234.567+1", 1234568.0), ("1,5*2", 3.0), ("0,1+0,2", 0.3), ("200*10%", 20.0), ("2^10", 1024.0), ("2^3^2", 512.0), ("-5+3=", -2.0), ("10:4", 2.5), ("2*-3", -6.0), ("1234.567*2", 2469.134), ("(1+2)*(3-1)", 6.0)] {
        assert_eq!(sum(q), Some(v), "{q}");
    }
    for q in ["", "12", "abc", "23/12/2026", "2026-12-23", "1.2.3", "1/0", "(1+2", "1+", "1//2", "a+1", "192.168.1.1", "ă+1"] { assert_eq!(sum(q), None, "{q}"); }
    assert_eq!(sum(&"(".repeat(100_000)), None);
    assert_eq!(sum(&"-".repeat(100_000)), None);
}
