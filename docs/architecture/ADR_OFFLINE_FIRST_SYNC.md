# ADR — Offline-First Sync (ABASTO)

- Estado: **PROPUESTO (diseño, no implementado)**
- Fecha: 2026-03-13
- Bloque: P0-B
- Relacionados: `docs/SYNC_PROTOCOL.md`, `docs/OFFLINE_FIRST_ARCHITECTURE.md`, `apps/sync/models.py`, `apps/sync/services.py`

## 1. Contexto y estado actual comprobado

### Implementado (evidencia)
- Modelos: `SyncOutbox` y `SyncInbox` (`backend/apps/sync/models.py`).
  - Outbox: `company, branch, entity_type, entity_id, event_type, payload(JSON), idempotency_key, status(PENDING/SENT/FAILED), attempts, last_error, available_at, created_at, sent_at`. Unique `(company,idempotency_key)`.
  - Inbox: `company, source_node, event_type, entity_type, entity_id, payload, idempotency_key, status(PROCESSED/DUPLICATE/FAILED), error, processed_at`. Unique `(company,idempotency_key)`.
- Servicio: `enqueue_outbox()` idempotente (`backend/apps/sync/services.py`).
- Emisión outbox en transacciones: ventas (`sale.confirmed/voided/returned`), inventario (`inventory.movement.created`), caja (`cash.session.opened/closed`, `cash.movement.created`).
- Test: `backend/tests/test_sync_outbox.py` confirma outbox en venta.
- Desktop: Tauri inicia backend local con SQLite (`desktop/src-tauri/src/main.rs`).

### No implementado (brecha real)
- Sin endpoints API de sync (export/push/pull/ack).
- Sin `device_id`/`node_id` persistente, sin secuencia monotónica por nodo.
- Sin worker/transporte/reintento/backoff.
- Sin aplicación transaccional de inbox ni resolución de conflictos.
- Sin cursor de pull, sin lotes paginados.
- Sin firma/autenticación de dispositivo más allá de token usuario.
- Sin UI de estado sync.
- Sin pruebas de desconexión/duplicados/conflictos.

## 2. Decisión (objetivo)

Adoptar sync **log-based, idempotente, por dominio**:
- Local (desktop/tienda) registra operaciones de negocio en DB local y encola outbox en la misma transacción.
- Transporte push/pull por lotes HTTP autenticados.
- Servidor aplica inbox idempotentemente y devuelve ACK por evento.
- Conflictos resueltos por reglas de dominio; **nunca last-write-wins para dinero/inventario confirmados**.

## 3. Arquitectura propuesta

```mermaid
flowchart LR
  UI[POS/Angular] --> API[Backend local Django]
  API --> DB[(SQLite local)]
  API --> OB[(sync_outbox)]
  OB --> PUSH[Push worker]
  PUSH --> SRV[API sync servidor]
  SRV --> INB[(sync_inbox + dominio)]
  SRV --> ACK[ACK por evento]
  ACK --> OB
  SRV --> PULL[Pull cursor]
  PULL --> INB2[(aplicación local)]
```

## 4. Modelo de evento (contrato propuesto)

Campos requeridos por evento:
- `event_id` UUID (global único, inmutable)
- `company_id` UUID
- `branch_id` UUID nullable
- `device_id` UUID (instalación/nodo local persistente)
- `entity_type` string
- `entity_id` UUID/string
- `event_type` string versionado (`sale.confirmed.v1`)
- `schema_version` int
- `sequence` bigint monotónico por `device_id` (orden local)
- `occurred_at` ISO8601 UTC
- `idempotency_key` string (negocio, estable)
- `payload` JSON validado por schema
- `payload_hash` SHA256 (opcional, integridad)

Extensión sugerida a `SyncOutbox` (migración aditiva, no destructiva): `device_id`, `schema_version`, `sequence`, `occurred_at`, `payload_hash`, `acked_at`.

## 5. Contratos API propuestos (NO implementados)

### Push local -> servidor
`POST /api/v1/sync/push/` (auth usuario + permiso empresa)
```json
{"device_id":"uuid","company_id":"uuid","events":[{"event_id":"...","sequence":101,"event_type":"sale.confirmed.v1","entity_type":"Sale","entity_id":"...","idempotency_key":"...","schema_version":1,"occurred_at":"...","payload":{}}]}
```
Respuesta por evento:
```json
{"results":[{"event_id":"...","status":"ACK|DUPLICATE|REJECTED","code":"...","message":"..."}],"server_cursor":"..."}
```

### Pull servidor -> local
`GET /api/v1/sync/pull/?company_id=&device_id=&cursor=&limit=100`
- Devuelve eventos confirmados para la empresa no originados por el mismo device (o no aplicados localmente), ordenados por cursor servidor.

### ACK/estado (opcional)
- ACK implícito por respuesta push; endpoint de estado para diagnóstico.

## 6. Máquina de estados

Outbox: `PENDING -> SENDING -> SENT(ACKED)` o `PENDING/SENDING -> FAILED_RETRYABLE` -> backoff -> `SENDING`; `REJECTED_PERMANENT` (no reintentar payload inválido; requiere intervención).
Inbox: `RECEIVED -> APPLIED | DUPLICATE | REJECTED | CONFLICT`.

Reglas:
- ACK solo tras commit transaccional del inbox+efecto de dominio.
- Duplicado = mismo `(company_id,idempotency_key)` o `event_id` ya aplicado => responder ACK/DUPLICATE.
- Fallo antes de commit => no ACK.

## 7. Idempotencia y orden
- Clave primaria de dedupe: `(company_id, event_id)` y/o `(company_id, idempotency_key)`.
- Orden parcial por `device_id + sequence` para eventos del mismo nodo.
- No asumir orden global entre dispositivos.
- Aplicación en transacción por evento; lote detiene en error retryable configurable o marca por evento.

## 8. Política de conflictos por dominio

| Dominio | Estrategia | Regla |
|---|---|---|
| Ventas confirmadas/anuladas/devoluciones | **Append-only + idempotencia** | Nunca perder/duplicar. Si ya existe por idempotency_key hash igual => DUPLICATE; hash distinto => CONFLICT manual. |
| Pagos/caja movimientos | Append-only idempotente | No duplicar dinero. Rechazar conflicto de payload. |
| Inventario movimientos | Append-only idempotente | No recalcular por last-write-wins; aplicar movimiento una vez. |
| Clientes/abonos | Append-only para ledger; merge controlado para datos maestros | Ledger no se sobrescribe; datos de contacto: last-write-wins por `updated_at` + audit. |
| Productos/precios/categorías | LWW por campo con versión/updated_at + audit | Permitido solo fuera de documentos confirmados; precio histórico de venta no cambia. |
| Configuración/dispositivos | Server-wins / admin-wins | Requiere conectividad para cambios sensibles. |

## 9. Seguridad multiempresa
- Todo request scopeado por `company_id` de membresía/permiso.
- `device_id` registrado y asociado a company/branch; dispositivo revocado no puede push/pull.
- Token expirado => 401; no aplicar lote parcial sin registro.
- Validar que `entity.company_id == payload.company_id == token company scope`.
- Logs sin payload sensible innecesario.

## 10. Recuperación
- Desconexión: outbox permanece PENDING; reintento con backoff exponencial + jitter.
- Cierre inesperado: estado en DB local; worker reanuda.
- Evento repetido: DUPLICATE idempotente.
- Fuera de orden: buffer por device sequence o rechazar gap retryable.
- Fallo en lote: commit por evento; registrar resultado.
- DB local dañada: restaurar backup + re-sync por cursor.

## 11. Operaciones offline permitidas (propuesta)
- **Permitidas offline**: venta POS, cobro, apertura/cierre caja (según política local), movimientos inventario manuales, alta cliente local, abono.
- **Requieren conexión o validación previa**: cambios de usuarios/permisos, configuración fiscal, revocación dispositivos, operaciones administrativas globales.

## 12. Observabilidad y límites
- Métricas: outbox pending/failed/oldest age, ack rate, retry count, duplicate count, conflict count.
- Lote recomendado: 100 eventos o 1MB payload.
- Retención outbox sent: configurable (ej. 30 días) tras confirmación.
- Paginación pull por cursor.

## 13. Riesgos y decisiones pendientes
- Definir autoridad de secuencia (server cursor vs device sequence).
- Definir conflicto de catálogo/precios multi-sucursal.
- Definir estrategia para ventas creadas offline con numeración local (reservation/rango por device).
- Definir compresión/cifrado de backup local.

## 14. Pruebas necesarias (futura implementación)
- Duplicado mismo event_id/idempotency_key.
- Reintento tras timeout después de commit servidor.
- Desconexión/intermitencia.
- Aplicación parcial de lote.
- Conflicto payload distinto misma key.
- Aislamiento multiempresa (device A no empuja a company B).
- Replay de ventas/void/returns/cash movements.

## 16. Estado de implementación (2026-03-13)
- **Implementado:** Device registry con token hash (una vez), outbox/inbox extendidos, push/pull/ack/status API, idempotencia por (company,idempotency_key), validación revocación device, cursor pull compuesto `created_at|id` base64url, UI Angular con polling automático/backoff.
- **Parcial:** autenticación dispositivo (hash token, sin secure storage cliente/rotación), recuperación (reintento idempotente, sin worker Rust), cursor (determinista por timestamp+id, no secuencia commit global).
- **Pendiente:** worker Tauri/Rust, transporte remoto real, inbox apply de dominio, conflictos de negocio, rate limiting, rotación/expiración credencial dispositivo.

## 15. Criterios de aceptación (futura implementación)
- Cero duplicados de venta/pago/movimiento en pruebas de reintento.
- Push idempotente con ACK por evento.
- Pull incremental por cursor.
- Recuperación tras cierre forzado sin pérdida de outbox.
- Pruebas de aislamiento multiempresa pasan.
