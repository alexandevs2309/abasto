use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const KEYRING_SERVICE: &str = "abasto-sync-device-token";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum SyncWorkerState {
    Stopped,
    Starting,
    Idle,
    Checking,
    Syncing,
    RetryWait,
    Offline,
    AuthRequired,
    SecureStorageUnavailable,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PersistedState {
    pub last_cursor: Option<String>,
    pub last_success_at: Option<String>,
    pub last_attempt_at: Option<String>,
    pub last_error: String,
    pub pending_ack_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncSnapshot {
    pub state: SyncWorkerState,
    pub last_attempt_at: Option<String>,
    pub last_success_at: Option<String>,
    pub last_error: String,
    pub pending_count: Option<i64>,
    pub next_retry_in_ms: Option<u64>,
    pub device_id: Option<String>,
    pub has_device_token: bool,
}

impl Default for SyncSnapshot {
    fn default() -> Self {
        Self {
            state: SyncWorkerState::Stopped,
            last_attempt_at: None,
            last_success_at: None,
            last_error: String::new(),
            pending_count: None,
            next_retry_in_ms: None,
            device_id: None,
            has_device_token: false,
        }
    }
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct SyncConfig {
    pub api_base: String,
    pub company_id: String,
    pub auth_token: String,
    pub device_id: Option<String>,
    pub interval_ms: Option<u64>,
}

struct Inner {
    snapshot: SyncSnapshot,
    stop: bool,
    running: bool,
    config: Option<SyncConfig>,
    persisted: PersistedState,
    state_path: PathBuf,
}

#[derive(Clone)]
pub struct SyncManager {
    inner: Arc<Mutex<Inner>>,
}

impl SyncManager {
    pub fn new(state_path: PathBuf) -> Self {
        let persisted = load_state(&state_path).unwrap_or_default();
        let mut snapshot = SyncSnapshot::default();
        snapshot.last_success_at = persisted.last_success_at.clone();
        snapshot.last_attempt_at = persisted.last_attempt_at.clone();
        snapshot.last_error = persisted.last_error.clone();
        Self {
            inner: Arc::new(Mutex::new(Inner {
                snapshot,
                stop: true,
                running: false,
                config: None,
                persisted,
                state_path,
            })),
        }
    }

    pub fn snapshot(&self) -> SyncSnapshot {
        self.inner.lock().unwrap().snapshot.clone()
    }

    fn set_state(&self, app: &AppHandle, mut f: impl FnMut(&mut SyncSnapshot)) {
        let snap = {
            let mut g = self.inner.lock().unwrap();
            f(&mut g.snapshot);
            g.snapshot.clone()
        };
        let _ = app.emit("sync://state", snap);
    }

    fn persist<F: FnOnce(&mut PersistedState)>(&self, f: F) {
        let (path, st) = {
            let mut g = self.inner.lock().unwrap();
            f(&mut g.persisted);
            // keep snapshot mirrors
            g.snapshot.last_success_at = g.persisted.last_success_at.clone();
            g.snapshot.last_attempt_at = g.persisted.last_attempt_at.clone();
            (g.state_path.clone(), g.persisted.clone())
        };
        let _ = save_state(&path, &st);
    }

    pub fn store_device_token(&self, device_id: &str, token: &str) -> Result<(), String> {
        let entry = keyring::Entry::new(KEYRING_SERVICE, device_id).map_err(|e| map_keyring_err(e))?;
        entry.set_password(token).map_err(|e| map_keyring_err(e))?;
        let mut g = self.inner.lock().unwrap();
        g.snapshot.device_id = Some(device_id.to_string());
        g.snapshot.has_device_token = true;
        Ok(())
    }

    pub fn clear_device_token(&self, device_id: &str) -> Result<(), String> {
        let entry = keyring::Entry::new(KEYRING_SERVICE, device_id).map_err(|e| map_keyring_err(e))?;
        match entry.delete_credential() {
            Ok(_) => {}
            Err(keyring::Error::NoEntry) => {}
            Err(e) => return Err(map_keyring_err(e)),
        }
        let mut g = self.inner.lock().unwrap();
        if g.snapshot.device_id.as_deref() == Some(device_id) {
            g.snapshot.has_device_token = false;
        }
        Ok(())
    }

    pub fn has_device_token(&self, device_id: &str) -> Result<bool, String> {
        let entry = keyring::Entry::new(KEYRING_SERVICE, device_id).map_err(|e| map_keyring_err(e))?;
        match entry.get_password() {
            Ok(_) => Ok(true),
            Err(keyring::Error::NoEntry) => Ok(false),
            Err(e) => Err(map_keyring_err(e)),
        }
    }

    fn get_device_token(&self, device_id: &str) -> Result<String, String> {
        let entry = keyring::Entry::new(KEYRING_SERVICE, device_id).map_err(|e| map_keyring_err(e))?;
        entry.get_password().map_err(|e| map_keyring_err(e))
    }

    pub fn start(&self, app: AppHandle, config: SyncConfig) -> Result<SyncSnapshot, String> {
        {
            let mut g = self.inner.lock().unwrap();
            if g.running {
                g.config = Some(config);
                return Ok(g.snapshot.clone());
            }
            g.stop = false;
            g.running = true;
            g.config = Some(config.clone());
            g.snapshot.state = SyncWorkerState::Starting;
            g.snapshot.last_error.clear();
            g.snapshot.device_id = config.device_id.clone();
        }
        self.emit_snapshot(&app);
        let mgr = self.clone();
        thread::spawn(move || mgr.run_loop(app));
        Ok(self.snapshot())
    }

    pub fn stop(&self, app: &AppHandle) -> SyncSnapshot {
        {
            let mut g = self.inner.lock().unwrap();
            g.stop = true;
            g.running = false;
            g.snapshot.state = SyncWorkerState::Stopped;
            g.snapshot.next_retry_in_ms = None;
        }
        let snap = self.snapshot();
        let _ = app.emit("sync://state", snap.clone());
        snap
    }

    pub fn trigger_now(&self, app: &AppHandle) {
        let cfg = { self.inner.lock().unwrap().config.clone() };
        if let Some(cfg) = cfg {
            let mgr = self.clone();
            let app = app.clone();
            thread::spawn(move || { let _ = mgr.sync_once(&app, &cfg); });
        }
    }

    fn emit_snapshot(&self, app: &AppHandle) {
        let snap = self.snapshot();
        let _ = app.emit("sync://state", snap);
    }

    fn run_loop(&self, app: AppHandle) {
        let mut failures: u32 = 0;
        loop {
            let (stop, cfg) = { let g = self.inner.lock().unwrap(); (g.stop, g.config.clone()) };
            if stop { break; }
            let Some(cfg) = cfg else { break; };
            let ok = self.sync_once(&app, &cfg);
            if ok { failures = 0; } else { failures = failures.saturating_add(1); }
            let (stop2, interval) = { let g = self.inner.lock().unwrap(); (g.stop, g.config.as_ref().and_then(|c| c.interval_ms).unwrap_or(15000)) };
            if stop2 { break; }
            let wait = if ok { interval } else { backoff_ms(failures, interval) };
            self.set_state(&app, |s| { s.state = SyncWorkerState::RetryWait; s.next_retry_in_ms = Some(wait); });
            let start = Instant::now();
            while start.elapsed() < Duration::from_millis(wait) {
                let stop3 = { self.inner.lock().unwrap().stop };
                if stop3 { break; }
                thread::sleep(Duration::from_millis(250));
            }
        }
        let mut g = self.inner.lock().unwrap();
        g.running = false;
        if g.snapshot.state != SyncWorkerState::Stopped { g.snapshot.state = SyncWorkerState::Stopped; }
    }

    fn sync_once(&self, app: &AppHandle, cfg: &SyncConfig) -> bool {
        let now = now_iso();
        self.set_state(app, |s| { s.state = SyncWorkerState::Checking; s.last_attempt_at = Some(now.clone()); s.last_error.clear(); s.next_retry_in_ms=None; });
        self.persist(|p| { p.last_attempt_at = Some(now.clone()); });

        if cfg.auth_token.trim().is_empty() {
            self.set_state(app, |s| { s.state = SyncWorkerState::AuthRequired; s.last_error = "Sesión no autenticada.".into(); });
            self.persist(|p| p.last_error = "Sesión no autenticada.".into());
            return false;
        }

        let device_token = if let Some(device_id) = cfg.device_id.as_ref().filter(|s| !s.is_empty()) {
            match self.get_device_token(device_id) {
                Ok(t) => Some(t),
                Err(e) => {
                    let is_unavailable = e.contains("Almacén seguro no disponible");
                    self.set_state(app, |s| {
                        s.state = if is_unavailable { SyncWorkerState::SecureStorageUnavailable } else { SyncWorkerState::Error };
                        s.last_error = e.clone();
                        s.has_device_token = false;
                    });
                    self.persist(|p| p.last_error = e);
                    return false;
                }
            }
        } else { None };

        self.set_state(app, |s| { s.state = SyncWorkerState::Syncing; });
        let base = cfg.api_base.trim_end_matches('/').to_string();
        let auth = format!("Token {}", cfg.auth_token);

        // 1) Pull pending outbox
        let mut pull_url = format!("{}/sync/pull/?company={}&limit=100", base, cfg.company_id);
        if let Some(dev) = cfg.device_id.as_ref().filter(|s| !s.is_empty()) { pull_url.push_str(&format!("&device_id={}", dev)); }
        let mut pull_req = ureq::get(&pull_url).set("Authorization", &auth);
        if let Some(tok) = device_token.as_ref() { pull_req = pull_req.set("X-Device-Token", tok); }
        let pull_body: serde_json::Value = match pull_req.timeout(Duration::from_secs(15)).call() {
            Ok(resp) => resp.into_json().unwrap_or(serde_json::json!({})),
            Err(e) => return self.handle_http_error(app, e),
        };

        let events = pull_body.get("events").and_then(|e| e.as_array()).cloned().unwrap_or_default();
        let event_ids: Vec<String> = events.iter().filter_map(|ev| ev.get("id").and_then(|v| v.as_str()).map(|s| s.to_string())).collect();
        let next_cursor = pull_body.get("next_cursor").and_then(|v| v.as_str()).map(|s| s.to_string());

        // 2) Push to inbox (idempotent). We send only events; server dedupes.
        if !events.is_empty() {
            let push_url = format!("{}/sync/push/", base);
            let push_events: Vec<serde_json::Value> = events.iter().map(|ev| serde_json::json!({
                "event_type": ev.get("event_type"),
                "entity_type": ev.get("entity_type"),
                "entity_id": ev.get("entity_id"),
                "idempotency_key": ev.get("idempotency_key"),
                "schema_version": ev.get("schema_version"),
                "payload": ev.get("payload").cloned().unwrap_or(serde_json::json!({})),
            })).collect();
            let mut payload = serde_json::json!({"company": cfg.company_id, "events": push_events});
            if let Some(dev) = cfg.device_id.as_ref().filter(|s| !s.is_empty()) { payload["device_id"] = serde_json::json!(dev); }
            let mut push_req = ureq::post(&push_url).set("Authorization", &auth);
            if let Some(tok) = device_token.as_ref() { push_req = push_req.set("X-Device-Token", tok); }
            match push_req.timeout(Duration::from_secs(20)).send_json(payload) {
                Ok(resp) => {
                    let body: serde_json::Value = resp.into_json().unwrap_or(serde_json::json!({}));
                    // if any REJECTED with conflict, stop and report
                    if let Some(results) = body.get("results").and_then(|r| r.as_array()) {
                        let has_reject = results.iter().any(|r| r.get("status").and_then(|s| s.as_str()) == Some("REJECTED"));
                        if has_reject {
                            self.set_state(app, |s| { s.state = SyncWorkerState::Error; s.last_error = "Push rechazado por conflicto/validación.".into(); });
                            self.persist(|p| p.last_error = "Push rechazado por conflicto/validación.".into());
                            return false;
                        }
                    }
                }
                Err(e) => return self.handle_http_error(app, e),
            }

            // 3) Ack outbox only after successful push
            let ack_url = format!("{}/sync/ack/", base);
            let mut ack_payload = serde_json::json!({"company": cfg.company_id, "ids": event_ids});
            if let Some(dev) = cfg.device_id.as_ref().filter(|s| !s.is_empty()) { ack_payload["device_id"] = serde_json::json!(dev); }
            let mut ack_req = ureq::post(&ack_url).set("Authorization", &auth);
            if let Some(tok) = device_token.as_ref() { ack_req = ack_req.set("X-Device-Token", tok); }
            match ack_req.timeout(Duration::from_secs(15)).send_json(ack_payload) {
                Ok(_) => {
                    self.persist(|p| { p.last_cursor = next_cursor.clone(); p.pending_ack_ids.clear(); p.last_error.clear(); });
                }
                Err(e) => return self.handle_http_error(app, e),
            }
        } else {
            self.persist(|p| { if next_cursor.is_some() { p.last_cursor = next_cursor.clone(); } p.last_error.clear(); });
        }

        // 4) Refresh status
        let status_url = format!("{}/sync/status/?company={}", base, cfg.company_id);
        let mut status_req = ureq::get(&status_url).set("Authorization", &auth);
        if let Some(tok) = device_token.as_ref() { status_req = status_req.set("X-Device-Token", tok); }
        let pending = match status_req.timeout(Duration::from_secs(15)).call() {
            Ok(resp) => {
                let body: serde_json::Value = resp.into_json().unwrap_or(serde_json::json!({}));
                body.get("outbox").and_then(|o| o.get("pending")).and_then(|v| v.as_i64())
            }
            Err(_) => None,
        };

        let has_token = cfg.device_id.as_ref().map(|id| self.has_device_token(id).unwrap_or(false)).unwrap_or(false);
        let ok_time = now_iso();
        self.set_state(app, |s| {
            s.state = SyncWorkerState::Idle;
            s.last_success_at = Some(ok_time.clone());
            s.last_error.clear();
            s.pending_count = pending;
            s.has_device_token = has_token;
            s.device_id = cfg.device_id.clone();
        });
        self.persist(|p| { p.last_success_at = Some(ok_time); p.last_error.clear(); });
        true
    }

    fn handle_http_error(&self, app: &AppHandle, e: ureq::Error) -> bool {
        match e {
            ureq::Error::Status(code, resp) => {
                let _ = resp.into_string();
                let (state, err) = match code {
                    401 => (SyncWorkerState::AuthRequired, "Sesión expirada o no autorizada.".to_string()),
                    403 => (SyncWorkerState::Error, "Dispositivo no autorizado o revocado.".to_string()),
                    408 | 429 | 500 | 502 | 503 | 504 => (SyncWorkerState::Error, format!("Error servidor/reintento ({}).", code)),
                    _ => (SyncWorkerState::Error, format!("Error servidor ({}).", code)),
                };
                self.set_state(app, |s| { s.state = state.clone(); s.last_error = err.clone(); });
                self.persist(|p| p.last_error = err);
                false
            }
            ureq::Error::Transport(_) => {
                let err = "Sin conexión con el servidor.".to_string();
                self.set_state(app, |s| { s.state = SyncWorkerState::Offline; s.last_error = err.clone(); });
                self.persist(|p| p.last_error = err);
                false
            }
        }
    }
}

fn backoff_ms(failures: u32, base: u64) -> u64 {
    let exp = failures.min(6);
    let factor = 2u64.pow(exp);
    (base * factor).min(120000).max(base)
}

fn now_iso() -> String {
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
    format!("{}", secs)
}

fn map_keyring_err(e: keyring::Error) -> String {
    match e {
        keyring::Error::NoEntry => "No hay credencial de dispositivo en almacén seguro.".to_string(),
        keyring::Error::Ambiguous(_) => "Credencial ambigua en almacén seguro.".to_string(),
        keyring::Error::TooLong(_, _) => "Credencial demasiado larga.".to_string(),
        keyring::Error::Invalid(_, _) => "Credencial inválida.".to_string(),
        _ => format!("Almacén seguro no disponible: {}", e),
    }
}

fn load_state(path: &PathBuf) -> Option<PersistedState> {
    let data = fs::read_to_string(path).ok()?;
    serde_json::from_str(&data).ok()
}

fn save_state(path: &PathBuf, state: &PersistedState) -> Result<(), String> {
    if let Some(parent) = path.parent() { let _ = fs::create_dir_all(parent); }
    let tmp = path.with_extension("json.tmp");
    let data = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    fs::write(&tmp, data).map_err(|e| e.to_string())?;
    fs::rename(tmp, path).map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn backoff_caps_and_grows() {
        assert_eq!(backoff_ms(0, 1000), 1000);
        assert_eq!(backoff_ms(1, 1000), 2000);
        assert_eq!(backoff_ms(2, 1000), 4000);
        assert!(backoff_ms(10, 1000) <= 120000);
    }

    #[test]
    fn state_persistence_roundtrip() {
        let dir = std::env::temp_dir().join(format!("abasto-sync-test-{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("sync_state.json");
        let st = PersistedState { last_cursor: Some("abc".into()), last_success_at: Some("1".into()), last_attempt_at: Some("2".into()), last_error: "".into(), pending_ack_ids: vec!["x".into()] };
        save_state(&path, &st).unwrap();
        let loaded = load_state(&path).unwrap();
        assert_eq!(loaded.last_cursor.as_deref(), Some("abc"));
        assert_eq!(loaded.pending_ack_ids, vec!["x".to_string()]);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
