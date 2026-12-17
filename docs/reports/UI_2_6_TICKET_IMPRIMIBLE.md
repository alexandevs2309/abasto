# UI-2.6 — Ticket / recibo imprimible

Fecha: 2026-12-16  
Alcance: frontend Angular. Sin cambios backend/contratos. Sin commits/push.

## 1. Auditoría previa
- Contrato existente usado: `GET /api/v1/sales/{id}/` (ya usado en ventas/POS).
- Se reutiliza detalle real de venta (líneas, pagos, totales, estado, número, fecha).

## 2. Funcionalidades implementadas
- **Ruta `/sales/:id/ticket`** (protegida por `authGuard + operationalGuard`) con vista de ticket/recibo imprimible.
- **Ticket** muestra: marca, número, fecha, estado, líneas (cantidad x precio, descuento), subtotal/descuento/impuesto/total, pagos, pagado/cambio, nota, ID.
- **Botón Imprimir** (`window.print()`).
- **Enlace a ticket** desde detalle de venta (`/sales`) y desde POS tras confirmación de venta.
- **Estilos de impresión** globales (`@media print`) ocultan sidebar/topbar para impresión limpia.

## 3. Integración/consistencia
- No se inventan totales; todos los datos vienen del backend (`/sales/{id}/`).
- No se modifica lógica de confirmación/anulación/devolución/caja.

## 4. Archivos modificados/creados
- Modificados: `frontend/src/app/app.routes.ts`, `frontend/src/app/pages/sales.page.ts`, `frontend/src/app/pages/pos.page.ts`, `frontend/src/styles.css`.
- Creados: `frontend/src/app/pages/sales-ticket.page.ts`, `frontend/e2e/ticket.spec.ts`, `docs/reports/UI_2_6_TICKET_IMPRIMIBLE.md`, `docs/reports/evidence/ui-2-6/*`.

## 5. Pruebas ejecutadas
- Build frontend: **PASS** (`npm run build`).
- E2E ticket: **3 passed** (`npx playwright test e2e/ticket.spec.ts --reporter=list`).
- Suite frontend completa: **42 passed** (`npx playwright test --reporter=list`).

## 6. Evidencia
- `docs/reports/evidence/ui-2-6/01-ticket-desktop/1366x768.png`
- `docs/reports/evidence/ui-2-6/02-ticket-mobile/390x844.png`
- `docs/reports/evidence/ui-2-6/03-detalle-con-link-ticket/1366x768.png`

## 7. Limitaciones
- Formato térmico (80mm) es básico por CSS; la impresión real depende del navegador/driver de impresora.
- No hay plantilla configurable por empresa/sucursal (logo, RNC, NCF, pie legal) — NCF/fiscal fuera de alcance y no implementado.
- `@media print` global oculta chrome del shell en cualquier impresión (aceptable para fase actual).

## 8. Dictamen
**PASS** para el alcance UI-2.6 (ticket imprimible basado en datos reales de venta).
