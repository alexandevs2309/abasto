# ABASTO — P0-B.1 Hardening, Recuperación y Sincronización Automática (base)

- Fecha: 2026-03-13
- Rama base: `main` (commits presentes: `5c5c75a`, `1b00494`)
- Estado git al iniciar: limpio. No se hicieron commits/push.

## 1. Estado inicial real (verificado)
- Commits P0-B presentes.
- Baseline SQLite (antes de cambios): 84 passed, 11 skipped (histórico P0-B) / revalidado en esta misión antes de cambios.
- Implementación previa: Device registry, outbox/inbox extendidos, push/pull/ack/status, UI básica, script PG temporal.

## 2. Auditoría cursor anterior
- **Problema:** pull usaba `order_by(created_at)` + filtro `created_at__gt=cursor` y cursor ISO solo.
- **Riesgos:** eventos con mismo `created_at` podían omitirse entre páginas; orden no determinista ante timestamps iguales; cursor con `+` podía romperse en URL.
- **No observado en código:** cursor monotónico por secuencia de commit; snapshot/watermark transaccional.

## 3. Solución de cursor implementada
- Orden determinista: `order_by('created_at','id')`.
- Cursor compuesto opaco base64url de `created_at_iso|id`.
- Filtro: `(created_at > ts) OR (created_at == ts AND id > id)`.
- Compatibilidad: acepta cursor legacy ISO y cursor compuesto raw.
- `next_cursor` incluye último `(created_at,id)`.

### Garantías
- No omite eventos con mismo timestamp dentro del conjunto PENDING.
- Paginación determinista.
- Reintento desde cursor anterior seguro (idempotente por ACK/outbox).
- No pérdida entre páginas por empate de timestamp.
- Límite: usa `created_at` (no commit-sequence global); para alta concurrencia multi-proceso se recomienda secuencia monotónica persistente en futura fase.

## 4. Identidad/autenticación de dispositivos
- **Antes:** registro autenticado por usuario+empresa; sync validaba device UUID activo perteneciente a empresa. No había secreto por dispositivo.
- **Implementado:** `Device.token_hash` + `token_hint` + `revoked_at` (migración aditiva `sync/0003`). Registro genera token aleatorio (`secrets.token_urlsafe`), almacena solo hash SHA-256 y devuelve token una sola vez.
- **Enforcement:** si el device tiene `token_hash`, push/pull/ack/status requieren `X-Device-Token` válido; si falta/incorrecto => 403.
- **Compatibilidad:** dispositivos legacy sin `token_hash` siguen funcionando (documentado como límite).
- **Revocación:** `is_active=False` bloquea en todos los endpoints sync que resuelven device.
- **No implementado:** almacenamiento seguro Tauri Keychain/Stronghold, rotación automática, expiración de credencial, binding hardware.

## 5. Worker automático / Angular
- **Implementado (Angular):** `SyncService` con polling automático, estados (`STOPPED/IDLE/CHECKING/RETRY_WAIT/ERROR/AUTH_REQUIRED`), backoff exponencial con jitter, prevención de ejecución concurrente (`running`), listeners `online/offline`, reintento manual, último intento/error, auto-start en dashboard.
- **No implementado (Tauri/Rust worker dedicado):** no hay scheduler Rust en `src-tauri` ni comando Tauri para ciclo sync de fondo. La “automatización” certificada es del servicio Angular en frontend.

## 6. Protocolo Push/Pull/ACK
- Push: idempotente por `(company,idempotency_key)`, ACK/DUPLICATE/REJECTED, conflicto payload hash detectado.
- Pull: outbox PENDING por empresa, cursor compuesto determinista.
- Ack: marca PENDING como SENT.
- Status: contadores outbox/inbox + last_sent_at + last_error.

## 7. Recuperación
- Reintento seguro: idem keys + DUPLICATE.
- Timeout/red: Angular reintenta con backoff (estado visible).
- ACK perdido/duplicado: cubierto por idempotencia (pruebas existentes + lógica).
- Cierre cliente: eventos quedan en outbox DB; no se borran antes de ACK. Recuperación completa de worker Tauri no certificada.

## 8. Aplicación remota de dominio
- **Bloqueada (sin cambios):** no se aplican ventas/pagos/caja/inventario/crédito remotos desde inbox. Push registra inbox idempotente solamente.

## 9. Seguridad
- Auth DRF requerida.
- Scope empresa por membresía.
- Device debe pertenecer a empresa.
- Device revocado/inactivo bloqueado.
- Token por dispositivo (hash en DB) cuando registrado.
- No secretos en logs ni en respuestas excepto token inicial de registro (una vez).
- Límite: no hay rate limiting específico de sync ni credencial de dispositivo almacenada en secure storage cliente.

## 10. Pruebas ejecutadas (esta misión)

| Prueba | Entorno | Resultado |
|---|---|---:|
| `pytest tests/test_sync_api.py tests/test_sync_outbox.py -q` | SQLite | 6 passed |
| `pytest -q` (suite completa) | SQLite | 87 passed, 11 skipped |
| `scripts/test_postgres_temp.sh` (suite completa) | PostgreSQL 16.16 temporal aislado | 98 passed, 0 failed, 0 skipped (35.08s) |
| `npm run build` | Angular/Node | PASS |

## 11. Pruebas no ejecutadas / limitaciones
- No se ejecutó Playwright E2E.
- No se ejecutó `cargo tauri` build/dev; tampoco se implementó worker Rust.
- No pruebas de concurrencia de push simultáneo nuevas específicas (idempotencia ya cubierta parcialmente por constraints/flujo).
- No prueba real de desconexión de red del OS/Tauri.
- No validación de almacenamiento seguro de token en desktop.

## 12. Archivos modificados / migraciones
- `backend/apps/sync/models.py` (Device token/revoked_at)
- `backend/apps/sync/views.py` (cursor compuesto, token enforcement, status extendido)
- `backend/apps/sync/serializers.py` (sin cambio estructural mayor)
- `backend/apps/sync/services.py` (sin cambio en esta fase)
- `backend/tests/test_sync_api.py` (token + cursor determinista)
- `backend/apps/sync/migrations/0003_device_revoked_at_device_token_hash_and_more.py` (aditiva)
- `scripts/test_postgres_temp.sh` (muestra resumen, evita doble -q)
- `frontend/src/app/services/sync.service.ts` (polling automático/backoff/estados)
- `frontend/src/app/pages/reports.page.ts` (UI estado sync real)
- Docs actualizados.

## 13. Riesgos pendientes
- Cursor sigue basado en timestamp+id (suficiente para outbox PENDING por company; no watermark de commit global).
- Dispositivos legacy sin token.
- No worker Rust/Tauri.
- No aplicación de dominio inbox.
- No rate limiting específico sync.
- Token de dispositivo no rotado/expirable.

## 14. Dictamen por componente

| Componente | Estado |
|---|---|
| Cursor pull determinista | PASS PARCIAL |
| Identidad device (registro/empresa/revocación) | PASS |
| Autenticación device por token hash | PASS PARCIAL |
| Outbox/Inbox idempotencia | PASS |
| Push/Pull/Ack API | PASS |
| Recuperación por reintento idempotente | PASS PARCIAL |
| Worker automático Angular | PASS PARCIAL |
| Worker automático Tauri/Rust | NO IMPLEMENTADO |
| Aplicación remota dominio financiero/inventario | NO IMPLEMENTADO (bloqueado intencionalmente) |
| UI estado sync | PASS PARCIAL |
| Regresión backend SQLite | PASS |
| Regresión backend PostgreSQL | PASS |
| Build frontend | PASS |
| Cargo/Tauri | NO VALIDADO EN ESTA MISIÓN |

**Dictamen general: PASS PARCIAL**
