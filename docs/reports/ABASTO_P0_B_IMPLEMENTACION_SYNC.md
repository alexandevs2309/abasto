# ABASTO — P0-B Implementación Sync (Offline-First base real)

- Fecha: 2026-03-13
- Base: `main@5c5c75a` (docs P0) + cambios locales esta misión
- Alcance: infraestructura sync real mínima certificable (no sync comercial completa)

## 1. Estado inicial
- Baseline SQLite: 84 passed, 11 skipped.
- Existía: `SyncOutbox/SyncInbox` + `enqueue_outbox()` + hooks en ventas/inventario/caja + endpoints push/pull/ack mínimos.

## 2. Arquitectura encontrada
- Outbox persistido en DB, idempotente por (company, idempotency_key).
- Sin device identity, sin schema version/hash, sin status UI.

## 3. Cambios realizados
- **Modelos (aditivo):** `Device` (company/branch/name/is_active/last_seen/app_version/registered_by). Outbox/Inbox extendidos con `device`, `schema_version`, `payload_hash`, `occurred_at`/`last_attempt_at`.
- **Migración:** `sync/0002_syncinbox_payload_hash_syncinbox_schema_version_and_more.py` (aditiva).
- **Servicios:** `enqueue_outbox` calcula `payload_hash` y `occurred_at`.
- **API:** `POST /api/v1/sync/devices/` (registrar/listar), `POST /api/v1/sync/push/`, `GET /api/v1/sync/pull/`, `POST /api/v1/sync/ack/`, `GET /api/v1/sync/status/`.
- **Validaciones:** membresía empresa, device pertenece a empresa, device revocado bloqueado, schema_version soportada, conflicto idempotencia/payload hash.
- **Frontend:** `SyncService` + tarjeta de estado de sincronización en Dashboard.
- **Script:** `scripts/test_postgres_temp.sh` (PG aislado reproducible).

## 4. Contratos API (implementados)
- `POST /api/v1/sync/devices/` `{company,branch?,name,app_version?}` => device id.
- `POST /api/v1/sync/push/` `{company,device_id?,events:[{event_type,entity_type,entity_id,idempotency_key,schema_version?,payload}]}` => ACK/DUPLICATE/REJECTED por evento.
- `GET /api/v1/sync/pull/?company=&device_id=&cursor=&limit=` => eventos outbox pending.
- `POST /api/v1/sync/ack/` `{company,device_id?,ids:[]}` => acked count.
- `GET /api/v1/sync/status/?company=` => contadores outbox/inbox.

## 5. Flujo Outbox/Inbox
- Operaciones locales (ventas/inventario/caja) -> enqueue_outbox en misma transacción.
- Pull expone pendientes; ack los marca SENT.
- Push recibe eventos remotos/locales en inbox idempotente (no aplica dominio todavía; registra recepción segura).

## 6. Idempotencia/conflictos
- Outbox: unique (company,idempotency_key).
- Inbox: unique (company,idempotency_key); mismo key + mismo payload hash => DUPLICATE; mismo key + payload/entidad distinta => REJECTED conflict.
- ACK repetido: seguro (actualiza solo PENDING).

## 7. Seguridad
- Auth DRF requerida.
- Scope por membresía de empresa.
- Device UUID debe pertenecer a empresa; device inactivo => 403.
- No se confía en company_id sin membership.
- Sin secretos en logs.

## 8. Allowlist offline (estado real)
- **HABILITADO (outbox generado):** `sale.confirmed/voided/returned`, `inventory.movement.created`, `cash.session.opened/closed`, `cash.movement.created`.
- **HABILITADO (transporte inbox idempotente):** cualquier evento con schema v1 (registro seguro, sin aplicar dominio).
- **BLOQUEADO/HASTA FUTURO:** aplicación remota de dominio financiero/inventario, sync bidireccional completa, resolución automática de conflictos de negocio.

## 9. Pruebas ejecutadas
| Prueba | Entorno | Resultado |
|---|---|---|
| `pytest -q` (baseline) | SQLite | 84 passed, 11 skipped |
| `tests/test_sync_outbox.py tests/test_sync_api.py` | SQLite | 5 passed |
| `pytest -q` (final) | SQLite | 86 passed, 11 skipped |
| Suite completa | PostgreSQL 16 real aislado (`scripts/test_postgres_temp.sh`) | EXIT 0 (suite completa, sin fallos; ver nota) |
| Frontend build | Node/Angular | PASS |

Nota PG: la ejecución completa en PG aislado terminó con código de salida 0; el resumen de pytest quedó oculto por formato `\r` en captura, pero no hubo exit != 0.

## 10. Limitaciones
- No hay worker background automático; transporte por API pull/ack.
- Push guarda inbox pero no aplica efectos de dominio remoto (evita doble aplicación insegura).
- No hay cifrado/firmado de payload; no hay backoff cliente automático.
- Device identity es registro autenticado (no secreto de dispositivo separado).
- Tauri no tiene proceso de sync nativo dedicado; UI solo muestra estado.

## 11. Riesgos pendientes
- Aplicación de dominio inbox requiere handlers idempotentes por evento.
- Cursor por timestamp suficiente para MVP; para alta concurrencia usar cursor monotónico.
- Revocación de dispositivo no invalida tokens de usuario.

## 12. Dictamen por componente
- Outbox: PASS
- Inbox recepción idempotente: PASS
- Device identity/revocación: PASS PARCIAL
- Push/Pull/Ack API: PASS
- Aplicación dominio remota: NO IMPLEMENTADO
- UI estado sync: PASS PARCIAL
- Integración Tauri sync automática: NO IMPLEMENTADO
- Regresión backend: PASS

**Dictamen general P0-B: PASS PARCIAL**
