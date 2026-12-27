#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod sync;

use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command};
use std::time::{Duration, Instant};
use std::{env, fs, thread};

use sync::{SyncConfig, SyncManager, SyncSnapshot};

struct BackendProcess(Option<Child>);

impl Drop for BackendProcess {
    fn drop(&mut self) {
        if let Some(child) = self.0.as_mut() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

fn app_data_dir() -> PathBuf {
    if let Ok(dir) = env::var("ABASTO_DATA_DIR") {
        return PathBuf::from(dir);
    }
    let home = env::var("HOME").unwrap_or_else(|_| ".".into());
    PathBuf::from(home).join(".abasto")
}

fn wait_for_port(host: &str, port: u16, timeout_secs: u64) -> bool {
    let start = Instant::now();
    while start.elapsed() < Duration::from_secs(timeout_secs) {
        if TcpStream::connect((host, port)).is_ok() {
            return true;
        }
        thread::sleep(Duration::from_millis(500));
    }
    false
}

fn spawn_backend() -> Option<BackendProcess> {
    if TcpStream::connect(("127.0.0.1", 8000)).is_ok() {
        return None;
    }
    let data_dir = app_data_dir();
    let _ = fs::create_dir_all(data_dir.join("media"));
    let db_path = data_dir.join("abasto.sqlite3");
    let backend_dir = env::var("ABASTO_BACKEND_DIR").unwrap_or_else(|_| "../backend".into());
    let python = env::var("ABASTO_PYTHON").unwrap_or_else(|_| "python3".into());
    let manage = PathBuf::from(&backend_dir).join("manage.py");
    if !manage.exists() {
        eprintln!("[abasto] manage.py no encontrado en {:?}. Inicia backend manualmente.", manage);
        return None;
    }
    let settings = env::var("DJANGO_SETTINGS_MODULE").unwrap_or_else(|_| "config.settings.dev".into());
    let db_name = db_path.to_string_lossy().to_string();
    let media_root = data_dir.join("media").to_string_lossy().to_string();
    let _ = Command::new(&python)
        .current_dir(&backend_dir)
        .arg("manage.py").arg("migrate").arg("--noinput")
        .env("DJANGO_SETTINGS_MODULE", &settings)
        .env("DB_ENGINE", "django.db.backends.sqlite3")
        .env("DB_NAME", &db_name)
        .env("MEDIA_ROOT", &media_root)
        .status();
    let mut cmd = Command::new(&python);
    cmd.current_dir(&backend_dir)
        .arg("manage.py").arg("runserver").arg("127.0.0.1:8000")
        .env("DJANGO_SETTINGS_MODULE", &settings)
        .env("DB_ENGINE", "django.db.backends.sqlite3")
        .env("DB_NAME", &db_name)
        .env("MEDIA_ROOT", &media_root)
        .env("ABASTO_DATA_DIR", data_dir.to_string_lossy().to_string());
    match cmd.spawn() {
        Ok(child) => Some(BackendProcess(Some(child))),
        Err(e) => { eprintln!("[abasto] No se pudo iniciar backend: {e}"); None }
    }
}

#[tauri::command]
fn sync_get_state(manager: tauri::State<'_, SyncManager>) -> SyncSnapshot {
    manager.snapshot()
}

#[tauri::command]
fn sync_start(app: tauri::AppHandle, manager: tauri::State<'_, SyncManager>, config: SyncConfig) -> Result<SyncSnapshot, String> {
    manager.start(app, config)
}

#[tauri::command]
fn sync_stop(app: tauri::AppHandle, manager: tauri::State<'_, SyncManager>) -> SyncSnapshot {
    manager.stop(&app)
}

#[tauri::command]
fn sync_trigger_now(app: tauri::AppHandle, manager: tauri::State<'_, SyncManager>) -> bool {
    manager.trigger_now(&app);
    true
}

#[tauri::command]
fn sync_store_device_token(manager: tauri::State<'_, SyncManager>, device_id: String, token: String) -> Result<bool, String> {
    manager.store_device_token(&device_id, &token)?;
    Ok(true)
}

#[tauri::command]
fn sync_clear_device_token(manager: tauri::State<'_, SyncManager>, device_id: String) -> Result<bool, String> {
    manager.clear_device_token(&device_id)?;
    Ok(true)
}

#[tauri::command]
fn sync_has_device_token(manager: tauri::State<'_, SyncManager>, device_id: String) -> Result<bool, String> {
    manager.has_device_token(&device_id)
}

#[tauri::command]
fn list_printers() -> Result<Vec<String>, String> {
    let output = Command::new("lpstat")
        .arg("-a")
        .output()
        .map_err(|e| format!("No se pudo listar impresoras: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    let printers = stdout
        .lines()
        .filter_map(|l| l.split_whitespace().next().map(|s| s.to_string()))
        .collect::<Vec<_>>();
    Ok(printers)
}

#[tauri::command]
fn print_raw(printer_name: String, text: String) -> Result<bool, String> {
    let mut cmd = Command::new("lp");
    cmd.arg("-d").arg(&printer_name).arg("-o").arg("raw");
    let mut child = cmd
        .stdin(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("No se pudo ejecutar lp: {e}"))?;
    if let Some(stdin) = child.stdin.as_mut() {
        use std::io::Write;
        stdin.write_all(text.as_bytes()).map_err(|e| format!("No se pudo enviar a impresora: {e}"))?;
    }
    let status = child.wait().map_err(|e| format!("Error imprimiendo: {e}"))?;
    if !status.success() {
        return Err("La impresora devolvió error".into());
    }
    Ok(true)
}

fn main() {
    let _backend = spawn_backend();
    let _ = wait_for_port("127.0.0.1", 8000, 20);

    let sync_state_path = app_data_dir().join("sync_state.json");
    tauri::Builder::default()
        .manage(SyncManager::new(sync_state_path))
        .invoke_handler(tauri::generate_handler![
            sync_get_state,
            sync_start,
            sync_stop,
            sync_trigger_now,
            sync_store_device_token,
            sync_clear_device_token,
            sync_has_device_token,
            list_printers,
            print_raw
        ])
        .run(tauri::generate_context!())
        .expect("error while running ABASTO desktop");
}
