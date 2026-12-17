# UI-2.3 — Inventario operativo (movimientos y trazabilidad)

Fecha: 2026-12-16  
Alcance: frontend Angular consumiendo API backend de inventario ya certificada. Sin cambios backend/contratos. Sin commits/push.

## 1. Auditoría previa
- Revisados: `AGENTS.md`, reportes UI-2.0/2.0.1/2.1/2.2 y `BACKEND_API_INVENTARIO_INTEGRAL.md`.
- Contrato backend confirmado (ya implementado/certificado): `/api/v1/inventory-movements/` (GET lista paginada/filtros, POST manual IN/OUT/ADJUSTMENT, GET detalle; SALE/RETURN rechazados manualmente).

## 2. Funcionalidades implementadas
- **Existencias reales**: listado desde `/api/v1/products/` (paginación/search server-side), filtros client-side (categoría/stock/seguimiento), resumen (controlan inventario, con/sin existencias, valor estimado costo).
- **Historial real de movimientos**: `/api/v1/inventory-movements/` con paginación y filtros (`product`, `movement_type`, `date_from`, `date_to`).
- **Detalle por producto**: selección de producto y consulta de movimientos asociados.
- **Registro manual real**: formulario `IN/OUT/ADJUSTMENT` vía POST a `/inventory-movements/` con `idempotency_key` UUID, validaciones UX (producto/tipo/cantidad/motivo ajuste), prevención doble submit (`savingMove`), manejo de errores 400/401/403/red.
- **Refresco**: recarga existencias y movimientos tras operación exitosa.
- **Consistencia**: no se modifica stock localmente; se refresca desde backend.

## 3. Integración
- Misma fuente de productos que catálogo/POS.
- No se modificó lógica de ventas/caja/pagos.
- Backend sigue siendo autoridad.

## 4. Archivos modificados/creados
- Modificados: `frontend/src/app/pages/inventory.page.ts`, `frontend/src/styles.css`, `frontend/e2e/inventory.spec.ts`.
- Creados: `docs/reports/UI_2_3_INVENTARIO_OPERATIVO.md`, `docs/reports/evidence/ui-2-3/*`.

## 5. Pruebas ejecutadas
- Build frontend: **PASS** (`npm run build`).
- E2E inventario: **7 passed** (`npx playwright test e2e/inventory.spec.ts --reporter=list`).
- Suite frontend completa: **30 passed** (`npx playwright test --reporter=list`), incluye regresiones login/setup/guard/POS/catálogo.

## 6. Evidencia
- `docs/reports/evidence/ui-2-3/01-inventario-resumen/1366x768.png`
- `docs/reports/evidence/ui-2-3/02-detalle-producto/1366x768.png`
- `docs/reports/evidence/ui-2-3/03-movimientos-filtrados/1366x768.png`
- `docs/reports/evidence/ui-2-3/04-responsive-tablet/768x1024.png`
- `docs/reports/evidence/ui-2-3/05-responsive-mobile/390x844.png`

## 7. Limitaciones
- Filtros de categoría/estado de stock en existencias son client-side sobre página cargada (contrato productos no expone esos filtros).
- Creación manual depende de permisos backend (cashier recibe 403).
- No se ejecutó mutación real en E2E para evitar alterar datos dev; se validó manejo UI/errores con backend real en lectura y mock controlado de POST.

## 8. Dictamen
**PASS** para el alcance UI-2.3 definido (historial real + registro manual + trazabilidad + integración + regresión).
