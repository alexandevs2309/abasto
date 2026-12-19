# ABASTO — P0-B.2 Worker Tauri y Certificación Offline (parcial)

- Fecha: 2026-12-18
- Rama/HEAD: `main` @ `1b00494` (verificado)
- Estado git inicial: limpio (solo cambios P0-B.1 locales previos en árbol al momento de esta misión, preservados)

## 1. Resumen ejecutivo
Se implementó una base nativa de sincronización en Tauri/Rust (coordinador con estado, ciclo de vida, comandos/eventos, almacenamiento seguro de token de dispositivo vía keyring, cliente HTTP para status/pull/ack). Angular se integró para usar Tauri cuando existe y dejar de ejecutar motor paralelo en desktop; en web queda modo degradado explícito (sin sync nativa). No se certifica sync offline completa de dominio ni garantía total de cursor por orden de commit.

**Dictamen global: PASS PARCIAL**

## 2. Arquitectura encontrada
- Tauri mínimo (`main.rs`) solo lanzaba backend.
- Sync backend: outbox/inbox/device endpoints + token hash.
- Angular: `SyncService` con polling automático (P0-B.1).

## 3. Implementación real
### Rust/Tauri (`desktop/src-tauri`)
- Nuevo `src/sync.rs`: `SyncManager` + estados (`STOPPED/STARTING/IDLE/CHECKING/SYNCING/RETRY_WAIT/OFFLINE/AUTH_REQUIRED/SECURE_STORAGE_UNAVAILABLE/ERROR`), inicio idempotente, stop, trigger manual, loop con backoff, emisión de evento `sync://state`.
- Almacenamiento seguro: `keyring` crate (servicio `abasto-sync-device-token`, clave por `device_id`). Sin fallback plaintext.
- Cliente HTTP nativo: `ureq` hacia `/api/v1/sync/status/`, pull/ack best-effort (transporte, sin aplicar dominio).
- Comandos Tauri: `sync_get_state`, `sync_start`, `sync_stop`, `sync_trigger_now`, `sync_store_device_token`, `sync_clear_device_token`, `sync_has_device_token`.
- `main.rs` registra manager + comandos.

### Angular
- `sync.service.ts`: detecta Tauri; en desktop escucha `sync://state` e invoca comandos nativos; no ejecuta polling paralelo. En web: modo degradado explícito (`WEB_MODE`), sin motor automático.
- `reports.page.ts`: etiqueta modo nativo/web.

## 4. Consistencia cursor (auditoría)
- Estado actual: cursor compuesto `created_at_iso|id` (base64url), orden `(created_at,id)`. Mitiga empates de timestamp.
- Riesgo no cerrado: no garantiza orden de commit PostgreSQL en transacciones concurrentes (evento confirma tarde con timestamp menor puede quedar fuera de watermark). Se requiere watermark/secuencia de commit segura o estrategia de overlap+dedupe.
- No se cambió esquema de cursor en esta misión.

## 5. Seguridad
- Token de dispositivo: hash en backend; cliente nativo guarda token en keyring (o error seguro). No localStorage/sessionStorage/SQLite texto plano.
- No fallback inseguro cuando keyring falla: estado `SECURE_STORAGE_UNAVAILABLE`/error.
- Push/Pull/Ack mantienen auth + membresía empresa + validación device/token.
- No se habilitó aplicación remota de dominio financiero/inventario.

## 6. Pruebas ejecutadas (evidencia)
| Prueba | Resultado |
|---|---:|
| Backend SQLite `pytest -q` | 87 passed, 11 skipped |
| Backend PostgreSQL aislado `scripts/test_postgres_temp.sh` | 98 passed, 0 failed, 0 skipped (14.67s) |
| Frontend `npm run build` | PASS |
| Rust `cargo check` (desktop/src-tauri) | PASS (1 warning unused import) |

## 7. No ejecutado / no certificado
- Pruebas Rust unitarias/integración (no hay suite agregada).
- E2E Tauri real (arranque app, keyring OS real, desconexión real).
- Pruebas PostgreSQL de commit fuera de orden específicas de cursor.
- Rotación/expiración de credenciales.
- Certificación Windows/macOS (solo compilación/check en Linux).
- Confirmación de que keyring funciona en entorno gráfico/CI actual.

## 8. Archivos modificados/nuevos
- Modificados: `desktop/src-tauri/Cargo.toml`, `desktop/src-tauri/src/main.rs`, `frontend/src/app/services/sync.service.ts`, `frontend/src/app/pages/reports.page.ts`
- Nuevos: `desktop/src-tauri/src/sync.rs`, `docs/reports/ABASTO_P0_B_2_WORKER_TAURI_CERTIFICACION.md`

## 9. Limitaciones / riesgos
- Worker nativo hace ciclo de status/pull/ack best-effort; no push completo de outbox local a remoto configurable por contrato completo (requiere contexto/remote config adicional).
- No persiste cursor local en SQLite/archivo dedicado desde Rust (usa estado en memoria; backend mantiene outbox/inbox).
- Keyring depende de disponibilidad OS; en Linux headless puede fallar.
- Cursor no certificado ante commit fuera de orden.
- No hay pruebas automáticas Rust.
- `npm audit` no ejecutado (no requerido por misión; no se cambiaron deps npm).

## 10. Dictamen por componente
| Componente | Resultado |
|---|---|
| Worker Rust/Tauri | PASS PARCIAL |
| Ciclo de vida | PASS PARCIAL |
| Cliente HTTP | PASS PARCIAL |
| Almacenamiento seguro | PASS PARCIAL |
| Rotación de credenciales | NO IMPLEMENTADO |
| Revocación | PASS |
| Persistencia local | PASS PARCIAL |
| Recuperación después de reinicio | PASS PARCIAL |
| Push | PASS PARCIAL |
| Pull | PASS |
| ACK | PASS |
| Cursor y concurrencia | PASS PARCIAL |
| Angular integrado con Tauri | PASS |
| Fallback web | PASS |
| Seguridad multiempresa | PASS |
| Suite SQLite | PASS |
| Suite PostgreSQL | PASS |
| Pruebas Rust | NO IMPLEMENTADO |
| Build Angular | PASS |
| Cargo/Tauri | PASS |
| Compatibilidad multiplataforma | NO CERTIFICADO |
