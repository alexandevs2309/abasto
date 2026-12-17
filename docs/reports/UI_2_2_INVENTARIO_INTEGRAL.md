# UI-2.2 — Módulo integral de inventario, movimientos y trazabilidad

Fecha: 2026-12-16  
Alcance: frontend únicamente. Sin cambios backend/contratos. Sin UI-2.3.

## 1. Auditoría de backend y contratos
- Leídos: `AGENTS.md`, reportes UI-2.0/2.0.1/2.1.
- Inspeccionado backend: `backend/apps/inventory/models.py`, `services.py`, `management/commands/reconcile_inventory.py`; uso en `backend/apps/sales/services.py`; rutas config.
- Hallazgos reales:
  - Existe modelo `InventoryMovement` (tipos `IN, OUT, SALE, RETURN, ADJUSTMENT`, campos company/branch/product/quantity/unit_cost/reference_type/reference_id/note/created_by/idempotency_key).
  - **No existe API** de inventario: no hay `serializers.py`, no `views.py`, no `urls.py`, no registro en `config/urls.py`.
  - Movimientos se crean internamente desde ventas: confirmación crea `SALE`; anulación/retorno crea `RETURN`. Servicio de reconciliación existe (interno/command), no endpoint.
  - Existencias consultables por API real de productos (`/api/v1/products/`, `stock_qty` read-only, `track_inventory`, `cost/price/category_name`).

## 2. Matriz de capacidades

| Capacidad | Soporte backend | Operación API | Permisos | Implementable |
|---|---|---|---|---|
| Consulta de existencias | Sí (Product.stock_qty) | `GET /api/v1/products/` | Auth + scope empresa | Sí |
| Búsqueda productos | Sí | `GET /api/v1/products/?search=` | Auth | Sí |
| Paginación | Sí | DRF page/next/previous | Auth | Sí |
| Filtros categoría/estado/stock | Parcial (category/status en objeto; no query params) | Sin params dedicados | Auth | Parcial (client-side página actual) |
| Historial de movimientos | Modelo interno sí, API no | No existe | N/A | No (bloqueado) |
| Entrada manual (IN) | Modelo soporta tipo, API no | No existe | N/A | No (bloqueado) |
| Salida manual (OUT) | Modelo soporta tipo, API no | No existe | N/A | No (bloqueado) |
| Ajuste manual (ADJUSTMENT) | Modelo soporta tipo, API no | No existe | N/A | No (bloqueado) |
| Devolución manual (RETURN) | Modelo soporta tipo; negocio ya usa ventas | No existe API manual | N/A | No (bloqueado; además riesgo duplicidad) |
| Trazabilidad venta/devolución | Sí en DB interna | No API de consulta | N/A | No consultable en UI |
| Reconciliación | Sí servicio/command interno | No API | N/A | No |

## 3. Arquitectura implementada
- Nueva página `/inventory` (auth, dentro de shell): `frontend/src/app/pages/inventory.page.ts`.
- Ruta y navegación: `frontend/src/app/app.routes.ts`, `frontend/src/app/pages/shell.page.ts`.
- Fuente de datos: reutiliza endpoint real de productos (`/api/v1/products/`) y categorías (`/api/v1/categories/`).
- Sin llamadas a APIs inexistentes; sin mutación de stock.

## 4. Archivos creados/modificados
- Creados: `frontend/src/app/pages/inventory.page.ts`, `frontend/e2e/inventory.spec.ts`, `docs/reports/UI_2_2_INVENTARIO_INTEGRAL.md`, `docs/reports/evidence/ui-2-2/*`.
- Modificados: `frontend/src/app/app.routes.ts`, `frontend/src/app/pages/shell.page.ts`, `frontend/src/styles.css`.

## 5. Operaciones realmente soportadas
- Consulta de existencias reales (stock_qty backend).
- Resumen: productos que controlan inventario, con/sin existencias, valor estimado por costo (etiquetado como estimado).
- Búsqueda server-side + paginación real.
- Filtros client-side (categoría/estado de stock/seguimiento) sobre página cargada.
- Detalle de producto seleccionado (SKU, categoría, seguimiento, existencia, estado).
- Bloqueo explícito/documentado en UI para historial y operaciones manuales no soportadas por API.

## 6. Integración con catálogo y POS
- Catálogo, POS e Inventario usan la misma fuente `/api/v1/products/` (consistencia de existencias mostradas).
- No se modificó flujo de ventas/caja/pagos.
- Movimientos de venta/devolución/anulación existen en backend interno, pero no son consultables por API; UI lo declara.

## 7. Pruebas ejecutadas y resultados
- Build: **PASS** (`cd frontend && npm run build`).
- Inventario E2E: **6 passed** (`npx playwright test e2e/inventory.spec.ts --reporter=list`).
- Suite completa: **29 passed** (`npx playwright test --reporter=list`) — regresión login, setup, guard contexto, POS, catálogo, inventario.

Cobertura inventario:
- Ruta protegida sin auth: PASS.
- Consulta resumen/lista real: PASS.
- Búsqueda: PASS.
- Detalle y mensaje de historial/operaciones bloqueadas por falta de API: PASS.
- 403/401: PASS.
- Responsive: PASS.

No ejecutado (bloqueado por falta de API/contrato): historial real, filtros de historial, entrada/salida/ajuste manual, doble envío de movimiento, actualización por movimiento manual.

## 8. Evidencias
- `docs/reports/evidence/ui-2-2/01-inventario-resumen/1366x768.png`
- `docs/reports/evidence/ui-2-2/02-detalle-producto/1366x768.png`
- `docs/reports/evidence/ui-2-2/03-busqueda/1366x768.png`
- `docs/reports/evidence/ui-2-2/04-responsive-tablet/768x1024.png`
- `docs/reports/evidence/ui-2-2/05-responsive-mobile/390x844.png`

## 9. Limitaciones del backend
- No hay endpoint API para listar/crear movimientos de inventario.
- No hay endpoint para ajustes/entradas/salidas manuales.
- No hay historial consultable por producto vía API.
- No hay umbral de stock mínimo en modelo.
- Filtros de inventario no dedicados en API (se usa products).

## 10. Riesgos pendientes
- Operación manual de inventario no disponible desde UI (depende de backend futuro).
- Valor estimado por costo es indicador, no contabilidad.
- Filtros client-side limitados a la página cargada.

## 11. Dictamen
**PASS parcial.**

Se entregó el máximo módulo de inventario soportado por contratos reales: consulta de existencias, resumen, búsqueda/paginación, detalle y estados, con integración consistente al catálogo/POS y sin inventar movimientos ni mutar stock. Historial y operaciones manuales quedan **bloqueados por ausencia de API backend** (documentado).
