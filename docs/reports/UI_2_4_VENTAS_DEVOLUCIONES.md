# UI-2.4 — Ventas, anulaciones y devoluciones

Fecha: 2026-12-16  
Alcance: frontend Angular consumiendo contratos backend existentes. Sin cambios backend/contratos. Sin commits/push.

## 1. Auditoría previa
- Revisados: `AGENTS.md`, reportes UI previos, `backend/apps/sales/views.py` y `serializers.py`.
- Contratos usados (existentes): `GET /api/v1/sales/`, `GET /api/v1/sales/{id}/`, `POST /api/v1/sales/{id}/void/`, `POST /api/v1/sales/{id}/returns/`.

## 2. Funcionalidades implementadas
- **Historial de ventas**: listado real desde `/sales/` (número, fecha, estado, total).
- **Detalle de venta**: carga por id (`/sales/{id}/`) con líneas, pagos, totales, estado y notas.
- **Anulación**: acción `POST /sales/{id}/void/` con `reason` + `idempotency_key` UUID, validación UX de motivo, prevención doble submit, manejo 400/401/403/red, refresco de detalle/listado.
- **Devolución**: formulario por línea (`sale_line + quantity`) con `reason`, `refund_method`, `idempotency_key` UUID; POST `/sales/{id}/returns/`; validación UX (cantidad>0, motivo), manejo errores backend, refresco.
- **Navegación**: ruta `/sales` protegida por `authGuard + operationalGuard`; enlace "Ventas" en shell (reemplaza placeholder deshabilitado).

## 3. Integración/consistencia
- Backend es autoridad (validaciones de límites, permisos, stock/caja, idempotencia).
- No se modifica lógica de POS/caja/inventario en frontend; se refresca estado consultando backend.
- Devolución/anulación no exponen acciones fuera de contrato.

## 4. Archivos modificados/creados
- Modificados: `frontend/src/app/app.routes.ts`, `frontend/src/app/pages/shell.page.ts`.
- Creados: `frontend/src/app/pages/sales.page.ts`, `frontend/e2e/sales.spec.ts`, `docs/reports/UI_2_4_VENTAS_DEVOLUCIONES.md`, `docs/reports/evidence/ui-2-4/*`.

## 5. Pruebas ejecutadas
- Build frontend: **PASS** (`npm run build`).
- E2E ventas: **4 passed** (`npx playwright test e2e/sales.spec.ts --reporter=list`).
- Suite frontend completa: **34 passed** (`npx playwright test --reporter=list`), incluye regresiones login/setup/guard/POS/catálogo/inventario.

## 6. Evidencia
- `docs/reports/evidence/ui-2-4/01-lista-ventas/1366x768.png`
- `docs/reports/evidence/ui-2-4/02-detalle-venta/1366x768.png`
- `docs/reports/evidence/ui-2-4/03-responsive-tablet/768x1024.png`
- `docs/reports/evidence/ui-2-4/04-responsive-mobile/390x844.png`

## 7. Limitaciones
- El listado usa el endpoint actual sin filtros/paginación UI dedicados (depende del contrato/paginación DRF por defecto).
- E2E valida flujos reales de consulta/validación y manejo de error backend (403 mock controlado); no ejecuta anulación/devolución real para evitar mutar datos dev. La creación de ventas de prueba E2E sí se ejecutó vía API (efecto de datos dev).
- Capacidades de anulación/devolución dependen de permisos backend (ej. anulación owner/admin).

## 8. Dictamen
**PASS** para el alcance UI-2.4 (ventas + detalle + anulación + devolución sobre contratos existentes, con regresión).
