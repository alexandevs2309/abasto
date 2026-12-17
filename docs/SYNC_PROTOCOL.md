# Protocolo de Sincronización — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Objetivo

Definir cómo los nodos (terminal desktop, servidor local, central cloud) intercambian eventos de forma segura, idempotente y reanudable.

## 2. Modelo

- **Patrón:** Outbox/Inbox + pull/push por lotes.
- **Dirección:** bidireccional según dominio.
- **Granularidad:** eventos de dominio versionados.
- **Transporte:** HTTPS (REST) para sync; WebSocket opcional para notificaciones (no como única fuente de verdad).

## 3. Entidades de protocolo

### Evento (envoltura)
```json
{
  "event_id": "ulid/uuid",
  "event_type": "sale.confirmed",
  "event_version": 1,
  "occurred_at": "2026-12-15T12:00:00Z",
  "company_id": "uuid",
  "branch_id": "uuid",
  "source_device_id": "uuid",
  "aggregate_type": "sale",
  "aggregate_id": "uuid",
  "aggregate_version": 1,
  "correlation_id": "uuid",
  "causation_id": "uuid",
  "idempotency_key": "string",
  "payload": {}
}
```

## 4. API de sync (conceptual)

- `POST /api/v1/sync/push` — recibe lote de eventos.
- `GET /api/v1/sync/pull?cursor=...&limit=...` — entrega eventos pendientes.
- `POST /api/v1/sync/ack` — confirma procesamiento.
- `GET /api/v1/sync/status` — salud/lag.

### Push request
```json
{ "device_id": "uuid", "batch_id": "uuid", "events": [/*...*/] }
```

### Push response
```json
{
  "batch_id": "uuid",
  "results": [
    {"event_id": "...", "status": "accepted"},
    {"event_id": "...", "status": "duplicate"},
    {"event_id": "...", "status": "rejected", "code": "VALIDATION_ERROR", "message": "..."}
  ],
  "server_cursor": "..."
}
```

## 5. Reglas de procesamiento

1. Autenticar dispositivo/tenant.
2. Validar esquema y versión.
3. Verificar `company_id` scope.
4. Insertar en inbox con unique `(company_id, event_id)`.
5. Si duplicado: responder `duplicate` (idempotente).
6. Aplicar handler por `event_type`.
7. Registrar resultado y ack.

## 6. Idempotencia

- Clave primaria de dedupe: `event_id`.
- Clave secundaria de negocio: `idempotency_key`.
- Handlers deben ser idempotentes (upsert/estado condicional).
- Nunca aplicar dos veces un movimiento inventario o pago.

## 7. Orden y concurrencia

- Procesar por agregado en orden de `aggregate_version` cuando aplique.
- Eventos fuera de orden: estacionar en `pending_reorder` con límite y alerta.
- Conflictos de versión: estrategia por agregado (ver Offline-First).

## 8. Reintentos y backoff

- Backoff exponencial con jitter.
- Lotes pequeños (ej. 100 eventos) configurable.
- Errores transitorios (`5xx`, timeout): reintentar.
- Errores permanentes (`4xx` validación): no reintentar automáticamente; marcar `rejected` y alertar.

## 9. Seguridad

- TLS obligatorio fuera de localhost.
- Autenticación por device credentials rotables + token corto.
- Firma opcional de lotes para alta seguridad (fase futura).
- Rate limiting y tamaño máximo de lote.
- Auditoría de sync.

## 10. Compatibilidad de versiones

- `event_version` obligatorio.
- Consumidores tolerantes a campos nuevos (forward compatible).
- Cambios incompatibles: nuevo `event_type` o versión mayor + migrador.
- Mantener contrato OpenAPI/JSON Schema por versión.

## 11. Conflictos y cuarentena

- `duplicate`: ignorar seguro.
- `business_conflict`: registrar en `sync_conflicts`, no borrar datos.
- Resolución: automática solo reglas deterministas; manual para casos sensibles.
- UI/admin debe mostrar conflictos pendientes.

## 12. Observabilidad

Campos mínimos de log: `batch_id`, `device_id`, `company_id`, `event_id`, `event_type`, `result`, `latency_ms`.
Métricas: pending_outbox, ack_rate, duplicate_rate, reject_rate, conflict_rate, sync_lag_seconds.

## 13. Pruebas requeridas

- Duplicado exacto.
- Reordenamiento.
- Lote parcialmente fallido.
- Reanudación tras corte.
- Replay completo de outbox.
- Conflicto inventario/venta.
- Dispositivo revocado.
