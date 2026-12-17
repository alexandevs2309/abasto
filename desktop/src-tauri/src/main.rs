#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Skeleton Fase 1: sin comandos IPC de negocio.
    // El backend local y Device Bridge se integrarán como sidecars/servicios supervisados.
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running COLMADO OS desktop");
}
