//! Local machine services for the Lab: AI servers, processes, hardware stats.
use crate::words::tr;
use crate::{db::Db, emit, on_ui, system::NO_WINDOW};
use serde_json::{json, Value};
use std::{
    cell::RefCell,
    collections::HashMap,
    io::{BufRead, BufReader, Read, Write},
    os::windows::{io::AsRawHandle, process::CommandExt},
    process::{Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::Duration,
};
use windows::{
    core::PCWSTR,
    Win32::{
        Foundation::*,
        System::{JobObjects::*, SystemInformation::*, Threading::*},
    },
};


pub fn agent(total: Option<Duration>) -> ureq::Agent {
    use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
    let tls = TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build();
    ureq::Agent::config_builder().tls_config(tls).http_status_as_error(false).timeout_connect(Some(Duration::from_secs(10))).timeout_global(total).build().into()
}

#[derive(Default)]
pub struct Lab {
    jobs: RefCell<HashMap<String, HANDLE>>,
    chats: RefCell<HashMap<String, Arc<AtomicBool>>>,
    cpu: RefCell<(u64, u64)>,
}

/// Ties a program to a job, which takes its whole process tree with it when it is stopped or Shifter ends.
pub fn leash(child: &mut std::process::Child) -> Result<HANDLE, String> {
    unsafe {
        let job = CreateJobObjectW(None, PCWSTR::null()).map_err(|e| { let _ = child.kill(); e.to_string() })?;
        let mut info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        let _ = SetInformationJobObject(job, JobObjectExtendedLimitInformation, &info as *const _ as _, size_of_val(&info) as u32);
        if let Err(e) = AssignProcessToJobObject(job, HANDLE(child.as_raw_handle())) {
            // Without it nothing could stop the command later. One that is already over has nothing to stop.
            if !matches!(child.try_wait(), Ok(Some(_))) {
                let _ = (child.kill(), CloseHandle(job));
                return Err(say!("Couldn't run it: {}", "Không chạy được: {}", e.message()));
            }
        }
        Ok(job)
    }
}

impl Lab {
    /// Runs a command line; every output line and the exit code reach the UI as `proc` events.
    /// `input` goes to the command's standard input, never into the command line, so text from a page cannot become a command.
    pub fn start(&self, id: &str, cmd: &str, cwd: &str, input: Option<String>) -> Result<(), String> {
        if self.jobs.borrow().contains_key(id) {
            return Err(tr("This process is already running", "Tiến trình này đang chạy").into());
        }
        let mut c = Command::new("cmd");
        c.raw_arg(format!("/S /C \"{cmd}\"")).creation_flags(NO_WINDOW).env("PYTHONIOENCODING", "utf-8").stdin(if input.is_some() { Stdio::piped() } else { Stdio::null() }).stdout(Stdio::piped()).stderr(Stdio::piped());
        if !cwd.is_empty() {
            c.current_dir(cwd);
        }
        let mut child = c.spawn().map_err(|e| say!("Couldn't run it: {e}", "Không chạy được: {e}"))?;
        let job = leash(&mut child)?;
        self.jobs.borrow_mut().insert(id.into(), job);
        if let (Some(mut to), Some(text)) = (child.stdin.take(), input) {
            std::thread::spawn(move || to.write_all(text.as_bytes()));
        }
        let (out, err) = (child.stdout.take().unwrap(), child.stderr.take().unwrap());
        let id = id.to_string();
        std::thread::spawn(move || {
            let e = { let id = id.clone(); std::thread::spawn(move || pump(err, &id)) };
            pump(out, &id);
            let _ = e.join();
            let code = child.wait().ok().and_then(|s| s.code()).unwrap_or(-1);
            on_ui(move |app| {
                if let Some(j) = app.lab.jobs.borrow_mut().remove(&id) {
                    unsafe { let _ = CloseHandle(j); }
                }
                emit(json!({"t": "proc", "id": id, "exit": code}));
            });
        });
        Ok(())
    }

    pub fn stop(&self, id: &str) {
        if let Some(j) = self.jobs.borrow().get(id) {
            unsafe { let _ = TerminateJobObject(*j, 1); }
        }
    }

    pub fn running(&self) -> Vec<String> {
        self.jobs.borrow().keys().cloned().collect()
    }

    /// Streams a chat completion from any OpenAI-compatible server.
    pub fn chat(&self, id: &str, base: &str, key: Option<String>, body: Value) {
        let stop = Arc::new(AtomicBool::new(false));
        self.chats.borrow_mut().insert(id.into(), stop.clone());
        let (id, url) = (id.to_string(), format!("{}/chat/completions", base.trim_end_matches('/')));
        std::thread::spawn(move || {
            let send = |v: Value| { let id = id.clone(); on_ui(move |_| emit(json!({"t": "ai", "id": id, "v": v}))) };
            let mut reply = crate::reply::Reply::default();
            let mut run = || -> Result<(), String> {
                let mut req = agent(None).post(&url).header("content-type", "application/json").header("accept", "text/event-stream");
                if let Some(k) = &key { req = req.header("authorization", format!("Bearer {k}")); }
                let mut res = req.send(body.to_string()).map_err(|e| e.to_string())?;
                let code = res.status().as_u16();
                let whole = res.headers().get("content-type").and_then(|v| v.to_str().ok()).is_some_and(|t| t.contains("application/json"));
                if code >= 400 || whole {
                    let text = res.body_mut().read_to_string().map_err(|e| e.to_string())?;
                    if code >= 400 { return Err(why(code, &text)); }
                    // Servers that ignore "stream" answer in one piece.
                    let v: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
                    if let Some(v) = reply.take(part(&v["choices"][0]["message"]).ok_or(tr("The server did not answer the OpenAI way", "Máy chủ trả lời không đúng kiểu OpenAI"))?) { send(v); }
                    return Ok(());
                }
                for line in BufReader::new(res.into_body().into_reader()).lines() {
                    if stop.load(Ordering::Relaxed) { break; }
                    let line = line.map_err(|e| e.to_string())?;
                    if let Some(v) = delta(&line)?.and_then(|d| reply.take(d)) { send(v); }
                }
                Ok(())
            };
            let bad = run().err();
            let mut end = reply.end();
            if let Some(e) = bad { end["err"] = e.into(); }
            send(end);
            on_ui(move |app| { app.lab.chats.borrow_mut().remove(&id); });
        });
    }

    pub fn stop_chat(&self, id: &str) {
        if let Some(s) = self.chats.borrow().get(id) { s.store(true, Ordering::Relaxed); }
    }

    pub fn stats(&self, pids: &[u32]) -> Value {
        let mut mem = MEMORYSTATUSEX { dwLength: size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
        let (mut idle, mut kernel, mut user) = Default::default();
        unsafe {
            let _ = GlobalMemoryStatusEx(&mut mem);
            let _ = GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user));
        }
        let t = |f: FILETIME| (f.dwHighDateTime as u64) << 32 | f.dwLowDateTime as u64;
        let (i, all) = (t(idle), t(kernel) + t(user)); // kernel time already includes idle
        let (i0, all0) = self.cpu.replace((i, all));
        let cpu = if all > all0 && all0 > 0 { 100.0 * (1.0 - (i - i0) as f64 / (all - all0) as f64) } else { 0.0 };
        let ship: u64 = pids.iter().map(|p| crate::dev::private_bytes(*p)).sum();
        json!({"cpu": cpu, "ram": mem.ullTotalPhys - mem.ullAvailPhys, "ramTotal": mem.ullTotalPhys, "ship": ship, "procs": pids.len()})
    }
}

fn pump(src: impl Read, id: &str) {
    let mut r = BufReader::new(src);
    let mut buf = vec![];
    while r.read_until(b'\n', &mut buf).is_ok_and(|n| n > 0) {
        let line = String::from_utf8_lossy(&buf).trim_end().to_string();
        buf.clear();
        let id = id.to_string();
        on_ui(move |_| emit(json!({"t": "proc", "id": id, "line": line})));
    }
}

/// One line of a stream. A server can still fail after it began to answer.
fn delta(line: &str) -> Result<Option<Value>, String> {
    let Some(v) = line.strip_prefix("data:").and_then(|l| serde_json::from_str::<Value>(l.trim()).ok()) else { return Ok(None) };
    if !v["error"].is_null() { return Err(why(v["error"]["code"].as_u64().unwrap_or(0) as u16, &v.to_string())); }
    Ok(part(&v["choices"][0]["delta"]))
}

/// The text, thinking and tool calls in a message or a piece of one.
fn part(m: &Value) -> Option<Value> {
    let mut o = json!({});
    let text = |k: &str| m[k].as_str().filter(|s| !s.is_empty());
    if let Some(t) = text("content") { o["d"] = t.into(); }
    if let Some(t) = text("reasoning_content") { o["think"] = t.into(); o["back"] = true.into(); } else if let Some(t) = text("reasoning") { o["think"] = t.into(); }
    if m["tool_calls"].as_array().is_some_and(|l| !l.is_empty()) { o["calls"] = m["tool_calls"].clone(); }
    o.as_object().is_some_and(|o| !o.is_empty()).then_some(o)
}

/// The message a server gave with an error, or plain words for the usual codes.
fn why(code: u16, text: &str) -> String {
    let v: Value = serde_json::from_str(text).unwrap_or(Value::Null);
    let said = v["error"]["message"].as_str().or(v["error"].as_str()).or(v["message"].as_str()).unwrap_or("").chars().take(300).collect::<String>();
    let plain = match code { 401 | 403 => tr("The API key is wrong or has no access", "Khoá API sai hoặc không có quyền"), 402 => tr("The AI account is out of credit", "Tài khoản AI hết tiền hoặc hết lượt"), 404 => tr("The address or model does not exist", "Địa chỉ hoặc model không tồn tại"), 413 => tr("The chat is too long for this model", "Cuộc trò chuyện quá dài với model này"), 429 => tr("You reached the server's limit", "Đã chạm giới hạn của máy chủ"), _ => tr("The server reported an error", "Máy chủ báo lỗi") };
    if code == 0 { return if said.is_empty() { plain.into() } else { format!("{plain}: {said}") }; }
    if said.is_empty() { say!("{plain} (code {code})", "{plain} (mã {code})") } else { say!("{plain} (code {code}): {said}", "{plain} (mã {code}): {said}") }
}

type Server = (String, String, Option<String>);
/// Blocking: which models the usual local ports and the user's own servers offer, and why a server failed.
pub fn models(own: Vec<Server>) -> Value {
    let local = [1234, 11434, 8080, 1337].map(|p| (String::new(), format!("http://127.0.0.1:{p}/v1"), None));
    let jobs: Vec<_> = own.into_iter().chain(local).map(|(id, base, key)| std::thread::spawn(move || {
        let run = || -> Result<Vec<Value>, String> {
            let mut req = agent(Some(Duration::from_millis(if id.is_empty() { 1500 } else { 9000 }))).get(format!("{}/models", base.trim_end_matches('/')));
            if let Some(k) = &key { req = req.header("authorization", format!("Bearer {k}")); }
            let mut res = req.call().map_err(|e| e.to_string())?;
            let text = res.body_mut().read_to_string().map_err(|e| e.to_string())?;
            if res.status().as_u16() >= 400 { return Err(why(res.status().as_u16(), &text)); }
            let v: Value = serde_json::from_str(&text).map_err(|_| tr("This address returned no list of models", "Địa chỉ này không trả về danh sách model").to_string())?;
            let list = v["data"].as_array().or(v.as_array()).ok_or(tr("This address returned no list of models", "Địa chỉ này không trả về danh sách model"))?;
            Ok(list.iter().filter_map(|m| m["id"].as_str()).map(|m| json!({"base": base, "id": m, "srv": id})).collect())
        };
        let r = run();
        (id, r)
    })).collect();
    let (mut list, mut bad) = (vec![], json!({}));
    for (id, r) in jobs.into_iter().filter_map(|j| j.join().ok()) {
        match r { Ok(l) => list.extend(l), Err(e) if !id.is_empty() => bad[id] = e.into(), Err(_) => {} }
    }
    json!({"list": list, "bad": bad})
}

/// Seals or opens bytes with the key Windows keeps for this user account.
pub fn seal(data: &[u8], close: bool) -> Option<Vec<u8>> {
    use windows::Win32::Security::Cryptography::*;
    let from = CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as _ };
    let mut to = CRYPT_INTEGER_BLOB::default();
    unsafe {
        if close { CryptProtectData(&from, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut to) } else { CryptUnprotectData(&from, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut to) }.ok()?;
        let out = std::slice::from_raw_parts(to.pbData, to.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(to.pbData as _)));
        Some(out)
    }
}

/// Keeps an API key sealed, tied to the address it was given for. An empty key forgets it.
pub fn set_key(db: &Db, srv: &str, base: &str, key: &str) -> Result<(), String> {
    let v = if key.is_empty() { Value::Null } else { json!({"base": base, "key": seal(key.as_bytes(), true).ok_or(tr("Windows couldn't seal the key", "Windows không niêm phong được khoá"))?}) };
    db.set(&format!("secret:{srv}"), &v).map_err(|e| e.to_string())
}

/// The key of a server, only for the address it was saved with.
pub fn key_for(db: &Db, srv: &str, base: &str) -> Option<String> {
    let v = db.get(&format!("secret:{srv}")).filter(|v| !srv.is_empty() && v["base"] == base)?;
    let sealed: Vec<u8> = serde_json::from_value(v["key"].clone()).ok()?;
    String::from_utf8(seal(&sealed, false)?).ok()
}

/// Blocking: one HTTP request for a workflow step.
pub fn http(m: &Value) -> Result<Value, String> {
    let url = m["url"].as_str().unwrap_or("");
    if !url.starts_with("http://") && !url.starts_with("https://") { return Err(tr("The address must start with http:// or https://", "Địa chỉ cần bắt đầu bằng http:// hoặc https://").into()); }
    let mut req = ureq::http::Request::builder().method(m["method"].as_str().unwrap_or("GET")).uri(url);
    for (k, v) in m["headers"].as_object().into_iter().flatten() { req = req.header(k, v.as_str().unwrap_or("")); }
    let a = agent(Some(Duration::from_secs(60)));
    let body = m["body"].as_str().unwrap_or("").to_string();
    let mut res = if body.is_empty() { a.run(req.body(()).map_err(|e| e.to_string())?) } else { a.run(req.body(body).map_err(|e| e.to_string())?) }.map_err(|e| e.to_string())?;
    // shortcut: 2 MB is plenty for a step that hands text to a model; raise it if a workflow needs whole files.
    let mut raw = vec![];
    res.body_mut().as_reader().take(2 << 20).read_to_end(&mut raw).map_err(|e| e.to_string())?;
    let text = String::from_utf8_lossy(&raw).to_string();
    let code = res.status().as_u16();
    if code >= 400 { return Err(why(code, &text)); }
    Ok(json!({"status": code, "text": text}))
}

pub fn write(path: &str, text: &str, append: bool) -> Result<(), String> {
    let p = std::path::Path::new(path);
    if !p.is_absolute() { return Err(tr("A full path is needed, such as D:\\reports\\today.md", "Cần đường dẫn đầy đủ, ví dụ D:\\bao-cao\\hom-nay.md").into()); }
    if let Some(d) = p.parent() { std::fs::create_dir_all(d).map_err(|e| e.to_string())?; }
    let run = || if append { std::fs::OpenOptions::new().create(true).append(true).open(p)?.write_all(format!("{text}\r\n\r\n").as_bytes()) } else { std::fs::write(p, text) };
    run().map_err(|e| say!("Couldn't write the file: {e}", "Không ghi được file: {e}"))
}

/// Processor threads and bytes of memory in this computer.
pub fn machine() -> (usize, u64) {
    let mut m = MEMORYSTATUSEX { dwLength: size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
    unsafe { let _ = GlobalMemoryStatusEx(&mut m); }
    (std::thread::available_parallelism().map_or(4, |n| n.get()), m.ullTotalPhys)
}

pub fn memory_load() -> u32 {
    let mut m = MEMORYSTATUSEX { dwLength: size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
    unsafe { let _ = GlobalMemoryStatusEx(&mut m); }
    m.dwMemoryLoad
}

/// Blocking: NVIDIA load, video memory and temperature. Null when there is no NVIDIA driver.
/// Asks the driver's own library, because starting `nvidia-smi` for every reading costs more than what it measures.
pub fn gpu() -> Value {
    static CARD: std::sync::OnceLock<Option<Card>> = std::sync::OnceLock::new();
    CARD.get_or_init(|| unsafe { Card::open() }).as_ref().and_then(|c| unsafe { c.read() }).unwrap_or(Value::Null)
}

/// The first NVIDIA card, through nvml.dll. Every call gives 0 when it worked.
struct Card {
    device: usize,
    name: String,
    load: unsafe extern "C" fn(usize, *mut [u32; 2]) -> i32,
    memory: unsafe extern "C" fn(usize, *mut Memory) -> i32,
    heat: unsafe extern "C" fn(usize, i32, *mut u32) -> i32,
}
#[repr(C)]
#[derive(Default)]
struct Memory { version: u32, total: u64, reserved: u64, free: u64, used: u64 }

impl Card {
    unsafe fn open() -> Option<Card> {
        use std::mem::transmute;
        use windows::{core::{s, w, PCSTR}, Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryExW, LOAD_LIBRARY_SEARCH_SYSTEM32}};
        let lib = LoadLibraryExW(w!("nvml.dll"), None, LOAD_LIBRARY_SEARCH_SYSTEM32).ok()?;
        let get = |n: PCSTR| GetProcAddress(lib, n);
        let init: unsafe extern "C" fn() -> i32 = transmute(get(s!("nvmlInit_v2"))?);
        let first: unsafe extern "C" fn(u32, *mut usize) -> i32 = transmute(get(s!("nvmlDeviceGetHandleByIndex_v2"))?);
        let title: unsafe extern "C" fn(usize, *mut u8, u32) -> i32 = transmute(get(s!("nvmlDeviceGetName"))?);
        let (mut device, mut name) = (0, [0u8; 96]);
        if init() != 0 || first(0, &mut device) != 0 { return None; }
        title(device, name.as_mut_ptr(), 96);
        Some(Card {
            device,
            name: String::from_utf8_lossy(name.split(|c| *c == 0).next().unwrap_or(&[])).to_string(),
            load: transmute::<_, _>(get(s!("nvmlDeviceGetUtilizationRates"))?),
            memory: transmute::<_, _>(get(s!("nvmlDeviceGetMemoryInfo_v2"))?),
            heat: transmute::<_, _>(get(s!("nvmlDeviceGetTemperature"))?),
        })
    }
    unsafe fn read(&self) -> Option<Value> {
        let (mut load, mut heat) = ([0; 2], 0);
        let mut m = Memory { version: size_of::<Memory>() as u32 | 2 << 24, ..Default::default() };
        if (self.load)(self.device, &mut load) != 0 || (self.memory)(self.device, &mut m) != 0 || (self.heat)(self.device, 0, &mut heat) != 0 { return None; }
        let mb = |b: u64| (b as f64 / 1048576.0).round();
        Some(json!({"name": self.name, "load": load[0], "used": mb(m.used), "total": mb(m.total), "temp": heat}))
    }
}

#[test]
#[ignore = "needs an NVIDIA card"]
fn reads_the_card() {
    let v = gpu();
    println!("{v}");
    assert!(v["total"].as_f64().unwrap() > 0.0);
}

/// Open-Meteo: the place of a town by its name, or the weather at a place. Two decimals, about a kilometre, are all it is told.
pub fn weather(town: &str, at: Option<(f64, f64)>) -> Result<Value, String> {
    let ask = |r: ureq::RequestBuilder<ureq::typestate::WithoutBody>| -> Option<Value> { serde_json::from_str(&r.call().ok().filter(|r| r.status() == 200)?.body_mut().read_to_string().ok()?).ok() };
    let web = agent(Some(Duration::from_secs(12)));
    let got = match at {
        Some((lat, lon)) => ask(web.get("https://api.open-meteo.com/v1/forecast").query("latitude", format!("{lat:.2}")).query("longitude", format!("{lon:.2}"))
            .query("current", "temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,wind_speed_10m").query("hourly", "temperature_2m,weather_code,is_day").query("daily", "temperature_2m_max,temperature_2m_min").query("timezone", "auto").query("forecast_days", "2"))
            .filter(|v| v["current"]["temperature_2m"].is_number() && v["hourly"]["time"].is_array() && v["daily"]["temperature_2m_min"].is_array()),
        None => ask(web.get("https://geocoding-api.open-meteo.com/v1/search").query("name", town).query("count", "8").query("language", tr("en", "vi")))
            .map(|v| v["results"].as_array().into_iter().flatten().filter(|t| t["name"].is_string()).map(|t| json!({"name": t["name"], "area": ([&t["admin1"], &t["country"]].iter().filter_map(|x| x.as_str()).collect::<Vec<_>>().join(", ")), "lat": t["latitude"], "lon": t["longitude"]})).collect()),
    };
    got.ok_or_else(|| tr("Couldn't get the weather, check your network", "Không lấy được thời tiết, kiểm tra mạng").into())
}
/// Blocking: the town the user is in, only ever asked for by them. Windows says where that is; where it may not, the network address tells roughly.
pub fn here() -> Result<Value, String> {
    use windows::{Devices::Geolocation::*, Foundation::TimeSpan};
    let place = || -> windows::core::Result<(f64, f64)> {
        if Geolocator::RequestAccessAsync()?.join()? != GeolocationAccessStatus::Allowed { return Err(windows::Win32::Foundation::E_ACCESSDENIED.into()); }
        let s = |n: i64| TimeSpan { Duration: n * 10_000_000 };
        let p = Geolocator::new()?.GetGeopositionAsyncWithAgeAndTimeout(s(900), s(8))?.join()?.Coordinate()?.Point()?.Position()?;
        Ok((p.Latitude, p.Longitude))
    };
    let at = place().ok();
    let mut r = agent(Some(Duration::from_secs(12))).get("https://api.bigdatacloud.net/data/reverse-geocode-client").query("localityLanguage", tr("en", "vi"));
    if let Some((lat, lon)) = at { r = r.query("latitude", format!("{lat:.2}")).query("longitude", format!("{lon:.2}")); }
    let v: Option<Value> = r.call().ok().filter(|r| r.status() == 200).and_then(|mut r| r.body_mut().read_to_string().ok()).and_then(|t| serde_json::from_str(&t).ok());
    let v = v.filter(|v| v["latitude"].is_number()).ok_or_else(|| tr("Couldn't find where you are. Search for your town instead.", "Không xác định được bạn đang ở đâu. Hãy tìm tên nơi bạn ở."))?;
    let name = |l: &[&str]| l.iter().find_map(|k| v[*k].as_str().filter(|s| !s.is_empty())).unwrap_or("").to_string();
    // The network address only knows the province or a large city nearby, so no smaller place is claimed.
    let name = if at.is_some() { name(&["locality", "city", "principalSubdivision"]) } else { name(&["city", "principalSubdivision", "locality"]) };
    Ok(json!({"name": name, "area": v["principalSubdivision"], "lat": v["latitude"], "lon": v["longitude"], "rough": at.is_none()}))
}
/// Blocking: search suggestions for the address bar.
pub fn suggest(q: &str) -> Value {
    let run = || -> Option<Value> {
        let text = agent(Some(Duration::from_secs(3)))
            .get("https://suggestqueries.google.com/complete/search")
            .query("client", "firefox").query("oe", "utf8").query("hl", tr("en", "vi")).query("q", q)
            .call().ok()?.body_mut().read_to_string().ok()?;
        serde_json::from_str::<Value>(&text).ok()?.get(1).cloned()
    };
    run().unwrap_or(json!([]))
}

#[test]
fn reads_stream_lines() {
    assert_eq!(delta(r#"data: {"choices":[{"delta":{"content":"chào"}}]}"#), Ok(Some(json!({"d": "chào"}))));
    assert_eq!(delta(r#"data: {"choices":[{"delta":{"reasoning_content":"a","tool_calls":[{"index":0}]}}]}"#), Ok(Some(json!({"think": "a", "back": true, "calls": [{"index": 0}]}))));
    assert_eq!(delta(r#"data: {"error":{"message":"đầy"}}"#), Err("The server reported an error: đầy".into()));
    assert_eq!(delta("data: [DONE]"), Ok(None));
    assert_eq!(delta(""), Ok(None));
}

#[test]
fn keys_stay_sealed_and_tied_to_their_address() {
    let f = std::env::temp_dir().join(format!("ship-key-{}.db", std::process::id()));
    let db = Db::open(&f).unwrap();
    set_key(&db, "a", "https://x/v1", "khoa-thu").unwrap();
    assert_eq!(key_for(&db, "a", "https://x/v1").as_deref(), Some("khoa-thu"));
    assert_eq!(key_for(&db, "a", "https://y/v1"), None);
    assert!(!db.get("secret:a").unwrap().to_string().contains("khoa-thu"));
    set_key(&db, "a", "https://x/v1", "").unwrap();
    assert_eq!(key_for(&db, "a", "https://x/v1"), None);
    drop(db);
    let _ = std::fs::remove_file(f);
}

#[test]
fn explains_server_errors() {
    assert_eq!(why(401, ""), "The API key is wrong or has no access (code 401)");
    assert_eq!(why(400, r#"{"error":{"message":"bad model"}}"#), "The server reported an error (code 400): bad model");
}
