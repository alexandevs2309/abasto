# Bloques 1.5–1.8 — Estado consolidado (backend)

Fecha: 2026-12-16  
Alcance: backend únicamente. Sin frontend/Tauri. Sin commits/push.

## Línea base
- Antes de este bloque: **41 passed (PG)**.
- Final verificado: **47 passed, 0 skipped** en PostgreSQL 16 real (`TEST_POSTGRES=1`).
- Concurrencia PG (subconjunto): **6 passed**.

## Bloque 1.5 — Seguridad y aislamiento
### Hallazgos/correcciones
- Corregido aislamiento en `backend/apps/cash/views.py`:
  - `close_session` usaba `CashSession.objects.get(pk=pk)` sin scope tenant → cambiado a `self.get_object()` (queryset scoped).
  - `open_session` buscaba `CashRegister` sin scope → filtrado por empresas permitidas.
### Pruebas
- `backend/tests/test_block15_security.py`:
  - usuario empresa A no puede cerrar sesión empresa B (404, sesión permanece OPEN)
  - usuario empresa A no puede abrir sesión sobre caja empresa B
  - usuario no puede confirmar venta usando sesión/caja de otra empresa (rechazo)
### Estado
- **PASS parcial**. Se cerró hueco real de aislamiento en caja. Queda pendiente matriz formal completa por rol/endpoint/sucursal.

## Bloque 1.6 — Rollback y resiliencia
### Pruebas agregadas
- `backend/tests/test_block16_rollback.py`:
  - fallo al crear `Payment` durante confirmación => rollback total (sin sale/payment/movements, stock intacto)
  - fallo al crear `CashMovement` durante confirmación => rollback total
- Existente: fallo al crear `InventoryMovement` durante confirmación => rollback total.
### Estado
- **PASS parcial**. Cobertura de rollback en 3 puntos críticos de `confirm_sale`. Faltan más puntos (líneas, auditoría, secuencia, anulación/devolución).

## Bloque 1.7 — Devoluciones y reembolsos
### Estado actual (ya endurecido en 1.4)
- Idempotencia por key+hash+savepoint.
- Bloqueo de sobre-devolución por cantidad (lock sale line).
- Tope total reembolsable y tope de reembolso cash por efectivo disponible.
- No se crea movimiento cash para reembolso CARD/TRANSFER/OTHER (no afirma reembolso externo).
- Rechazo devolución sobre venta anulada.
### Prueba agregada
- `backend/tests/test_returns_hardening.py::test_non_cash_refund_does_not_create_cash_movement`
### Estado
- **PASS parcial**. Política mixta básica documentada; falta modelado granular de estado de reembolso externo (solicitado/confirmado) y cap por método no-cash.

## Bloque 1.8 — OpenAPI e historiales
### Estado
- OpenAPI genera (`/api/v1/schema/`), pero con warnings de drf-spectacular (tipos/path params/serializer inference en algunas vistas).
- Historial ventas/caja disponible por endpoints existentes (`/api/v1/sales/`, `/api/v1/cash-sessions/`, `/api/v1/cash-movements/`) con scope tenant; falta enriquecer filtros/paginación/contrato explícito.
- **PARTIAL**.

## Certificación PostgreSQL (escenarios preparados)
- PG 16.16 real, `TEST_POSTGRES=1`.
- Suite completa: **47 passed, 0 skipped**.
- Concurrencia: **6 passed** (secuencia, sobreventa, apertura caja, devolución concurrente, idempotencia venta concurrente, cierre concurrente).

## Riesgos residuales
- Matriz permisos/roles por endpoint incompleta.
- OpenAPI con warnings.
- Reembolso externo no-cash sin estado confirmado/proveedor.
- Más puntos de rollback por inyectar.
- Certificación de carga/producción no realizada (solo escenarios preparados).

## Conclusión
- Bloques 1.5–1.7: **PARCIAL con evidencia**.
- Bloque 1.8: **PARTIAL**.
- Concurrencia PG escenarios preparados: **PASS**.
- **Fase 1: NO CERRADA** (requiere aprobación humana y cierre de parciales).
