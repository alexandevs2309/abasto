#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command};
use std::time::{Duration, Instant};
use std::{env, fs, thread};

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
    // Skip if already running (dev/manual)
    if TcpStream::connect(("127.0.0.1", 8000)).is_ok() {
        return None;
    }

    let data_dir = app_data_dir();
    let _ = fs::create_dir_all(data_dir.join("media"));
    let db_path = data_dir.join("abasto.sqlite3");

    // Configurable command for packaged/dev runtime.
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

    // Run migrations (best effort)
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
        .arg("manage.py")
        .arg("runserver")
        .arg("127.0.0.1:8000")
        .env("DJANGO_SETTINGS_MODULE", &settings)
        .env("DB_ENGINE", "django.db.backends.sqlite3")
        .env("DB_NAME", &db_name)
        .env("MEDIA_ROOT", &media_root)
        .env("ABASTO_DATA_DIR", data_dir.to_string_lossy().to_string());

    match cmd.spawn() {
        Ok(child) => Some(BackendProcess(Some(child))),
        Err(e) => {
            eprintln!("[abasto] No se pudo iniciar backend: {e}");
            None
        }
    }
}

fn main() {
    let _backend = spawn_backend();
    // Wait briefly for backend health (port open). Non-fatal if not up.
    let _ = wait_for_port("127.0.0.1", 8000, 20);

    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running ABASTO desktop");
}
