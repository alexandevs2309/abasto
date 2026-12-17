# Estrategia de API — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Principios

- API como contrato, no como reflejo de la DB.
- REST + JSON para operaciones CRUD/comandos.
- OpenAPI 3 como fuente de contrato.
- Versionado explícito (`/api/v1`).
- Idempotencia en operaciones críticas.

## 2. Estilos

| Caso | Estilo |
|---|---|
| CRUD/configuración | REST resources |
| Operaciones de negocio | Command endpoints (POST) |
| Consultas complejas/reportes | Query endpoints con filtros/paginación |
| Tiempo real (sync status, KDS) | WebSocket/SSE opcional |
| Sync | Endpoints batch push/pull/ack |

## 3. Convenciones

- Recursos plural: `/products`, `/sales`, `/cash-sessions`.
- IDs UUID/ULID.
- Paginación cursor-based para listas grandes.
- Filtros explícitos (`?branch_id=&date_from=`).
- Errores RFC 7807-like (`type`, `title`, `status`, `detail`, `code`, `trace_id`).
- Fechas ISO 8601 UTC.

## 4. Idempotencia

Headers/campos:
- `Idempotency-Key` para POST críticos (`sales`, `payments`, `inventory-movements`, `sync/push`).
- Respuesta consistente ante replay.

## 5. Seguridad API

- Auth: Bearer token/session.
- Scopes/permisos por endpoint.
- Tenant scope derivado de token + validación explícita.
- Rate limiting.
- Auditoría para mutaciones sensibles.

## 6. Versionado y compatibilidad

- Cambios aditivos compatibles en v1.
- Breaking changes -> v2.
- Deprecación con ventana y comunicación.

## 7. Contratos de dominio (ejemplos)

- `POST /api/v1/sales/{id}/confirm`
- `POST /api/v1/sales/{id}/returns`
- `POST /api/v1/inventory/movements`
- `POST /api/v1/cash-sessions/{id}/close`
- `POST /api/v1/sync/push`
- `GET /api/v1/sync/pull`

## 8. OpenAPI

- Generado/mantenido por backend.
- Validado en CI.
- Usado para cliente frontend y pruebas de contrato.

## 9. Anti-patrones prohibidos

- Endpoints que reciben "nuevo stock" sin movimiento.
- Borrado físico de documentos confirmados.
- Exponer IDs internos sin control tenant.
- Lógica fiscal embebida en endpoints genéricos de venta sin capa fiscal.
