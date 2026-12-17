# Bloque 1.3 — Cierre funcional backend (parcial)

Fecha: 2026-12-16

## Línea base
- `pytest -q`: **30 passed, 2 skipped**.

## Implementado/corregido
- **Devoluciones parciales/totales (nuevo):**
  - Modelos: `SaleReturn`, `SaleReturnLine` (migración `sales/0005_sale_returns`).
  - Servicio `create_sale_return`: valida venta CONFIRMED, cantidad devuelta <= vendida - devuelta previa, motivo, idempotencia, sesión abierta para reembolso cash.
  - Crea movimientos inventario `RETURN` y movimiento caja `REFUND` (cash). No afirma reembolso externo.
  - Endpoint: `POST /api/v1/sales/{id}/returns/`.
- **Seguridad/permisos:** reusa scoping tenant/sucursal + roles; sigue parcial (faltan pruebas negativas completas).
- **Validaciones:** cantidades/precios/stock validados en confirm/return; totales calculados en backend.

## Pruebas nuevas
- `tests/test_returns.py`: devolución parcial, reposición stock, rechazo sobre-devolución.

## Verificación
- `pytest -q` → **31 passed, 2 skipped**.

## Estado criterios (resumen)
- Devoluciones parciales: PASS parcial (básico implementado; faltan más casos mixtos/repetidos).
- Anulación compensatoria: PASS parcial.
- Permisos/aislamiento: PARTIAL.
- Validaciones comerciales: PARTIAL.
- Historial caja: PARTIAL (API existe; faltan campos/consultas enriquecidas).
- Auditoría: PARTIAL.
- Contratos OpenAPI: PARTIAL (genera con warnings).
- Certificación concurrencia PG: BLOCKED (independiente).

## Riesgos/pendientes
- No hay prueba de devolución con pago mixto/no-cash completo.
- No hay matriz formal de permisos por rol/endpoint.
- OpenAPI con warnings.
- Falta historial caja enriquecido y endpoints de consulta de devoluciones.
- PG real sigue bloqueado.
