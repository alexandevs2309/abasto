# ABASTO — P0-B.3 Cierre funcional y certificación del motor offline

- Fecha: 2026-12-18
- Rama/HEAD: `main@1b00494` (limpio al inicio de la serie P0-B.x; cambios locales sin commit)
- Alcance: cierre técnico P0-B (sin módulos comerciales, sin dominio remoto financiero/inventario)

## 1. Resumen ejecutivo
Se completó un ciclo de transporte **pull -> push -> ack** en el worker nativo Tauri/Rust, con persistencia local atómica de estado (JSON en `ABASTO_DATA_DIR`), backoff, manejo de errores y comandos/eventos. Se mantuvo almacenamiento seguro de token de dispositivo vía keyring (sin fallback plaintext). Se agregaron pruebas Rust básicas y se revalidaron suites backend/frontend.

**Dictamen global: PASS PARCIAL** (motor de transporte endurecido; no certificado E2E desktop real, keyring OS real multi-plataforma, ni cursor commit-order PG).

## 2. Qué se cerró en P0-B.3
- **Push completo desde Rust:** el worker obtiene outbox pendiente (`/api/v1/sync/pull/`), envía eventos a `/api/v1/sync/push/` (idempotente por `idempotency_key`) y solo luego hace `/api/v1/sync/ack/`.
- **Persistencia local:** `sync_state.json` (cursor, last_attempt/success/error, pending_ack_ids) con escritura atómica tmp+rename.
- **Recuperación:** reintento por backoff; no ack antes de push exitoso; estado persistido para reanudación.
- **Clasificación errores:** 401 AUTH_REQUIRED, 403 revocado/no autorizado, 5xx retryable, transporte OFFLINE.
- **Pruebas Rust:** 2 tests (`backoff_caps_and_grows`, `state_persistence_roundtrip`) PASS.

## 3. Arquitectura final (real)
- Angular (Tauri): invoca comandos y escucha `sync://state`; no polling paralelo en desktop.
- Angular (web): modo degradado explícito.
- Rust/Tauri: coordinador + scheduler + keyring + HTTP + persistencia local.
- Backend Django/DRF: autoridad auth/tenant/idempotencia/outbox-inbox.

## 4. Consistencia cursor (estado honesto)
- Cursor actual: `created_at|id` base64url, orden determinista por timestamp+id.
- **Riesgo abierto:** commit fuera de orden en PostgreSQL puede dejar evento con timestamp menor fuera de ventana ya consumida en escenarios concurrentes.
- **Mitigación actual:** idempotencia por `idempotency_key`/hash, reintentos seguros; no se avanza ACK sin push exitoso.
- **Pendiente para cierre total:** watermark/sequence segura de commit o overlap+detección formal con prueba PG dedicada.

## 5. Seguridad
- Token dispositivo: solo hash SHA-256 en backend; token en keyring OS (Rust). No localStorage/sessionStorage/SQLite/plaintext.
- No fallback inseguro: si keyring falla => `SECURE_STORAGE_UNAVAILABLE`/error.
- Revocación/inactividad/membresía empresa validadas en endpoints.

## 6. Pruebas ejecutadas
| Prueba | Resultado |
|---|---:|
| Backend SQLite `pytest -q` | 87 passed, 11 skipped |
| Backend PostgreSQL aislado `scripts/test_postgres_temp.sh` | 98 passed, 0 failed, 0 skipped |
| Frontend `npm run build` | PASS |
| `cargo check` (desktop/src-tauri) | PASS |
| `cargo test` (desktop/src-tauri) | 2 passed, 0 failed |

## 7. Limitaciones pendientes (no certificadas)
- Push remoto real contra servidor remoto separado (hoy mismo API base configurada).
- Prueba E2E desktop con keyring real, corte de red real y reinicio app real.
- Prueba PG específica de commit fuera de orden para cursor.
- Rotación/expiración credenciales (NO IMPLEMENTADO).
- Certificación Windows/macOS (NO CERTIFICADO).
- Aplicación remota de dominio financiero/inventario (BLOQUEADO).

## 8. Dictamen por componente
| Componente | Resultado |
|---|---|
| Worker Rust/Tauri | PASS PARCIAL |
| Ciclo de vida | PASS PARCIAL |
| Cliente HTTP | PASS |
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
| Pruebas Rust | PASS PARCIAL |
| Build Angular | PASS |
| Cargo/Tauri | PASS |
| Compatibilidad multiplataforma | NO CERTIFICADO |

## 9. Próximo paso recomendado
Cerrar infraestructura aquí (salvo bug crítico) y pasar a **P1 Compras/Proveedores/Recepción**. Dejar P0-B.4 solo si aparece defecto real: prueba PG commit-order + cert keyring Linux real + config remota.
