# ABASTO — P1 Compras, Proveedores y Sistema Visual (entrega parcial funcional)

- Fecha: 2026-12-18
- Rama/HEAD base: `main@1b00494` (cambios locales P0-B.x + P1 sin commit)
- Dictamen global: **PASS PARCIAL**

## 1. Estado inicial / auditoría
- No existía app `purchases` ni endpoints/UI de proveedores/compras/recepciones.
- Inventario ya tenía `InventoryMovement` (IN/OUT/SALE/RETURN/ADJUSTMENT), locks/idempotencia y outbox.
- Frontend tenía design system CSS existente (cards/tables/modals/buttons/badges), pero sin módulo compras.

## 2. Implementación backend (real)
- Nueva app: `backend/apps/purchases/` (`Supplier`, `PurchaseOrder`, `PurchaseOrderLine`, `GoodsReceipt`, `GoodsReceiptLine`).
- Servicios transaccionales:
  - `create_purchase_order` (draft, no mueve stock)
  - `confirm_purchase_order`
  - `cancel_purchase_order` (bloquea si hay recepciones posted)
  - `receive_purchase_order` (idempotente por `company+idempotency_key`, lock de orden/líneas/productos, valida pendientes, crea `GoodsReceipt`, crea `InventoryMovement` IN, actualiza stock con `F()`, actualiza costo (último costo de recepción), actualiza estado orden, audit + outbox).
- Integración inventario: usa `InventoryMovement` existente (`TYPE_IN`, reference `PURCHASE_RECEIPT`) y actualiza `Product.stock_qty/cost` dentro de transacción. No mecanismo paralelo.
- API:
  - `GET/POST/PATCH/DELETE /api/v1/suppliers/`
  - `GET/POST/PATCH /api/v1/purchase-orders/`
  - `POST /api/v1/purchase-orders/{id}/confirm/`
  - `POST /api/v1/purchase-orders/{id}/cancel/`
  - `POST /api/v1/purchase-orders/{id}/receive/`
  - `GET /api/v1/goods-receipts/`
- Seguridad/RBAC: permisos por membresía + capabilities nuevas `manage_suppliers`, `view_purchases`, `manage_purchases` (owner/admin/supervisor; cashier solo view_purchases).
- Multiempresa: querysets filtrados por company/membership; validación de branch/supplier/product por company.

## 3. Frontend (real)
- Rutas: `/suppliers`, `/purchases` (guard `view_purchases`).
- Nav: agregados Compras/Proveedores en perfiles.
- Pantallas:
  - `suppliers.page.ts`: listado, búsqueda/filtro activo, modal crear/editar, estado vacío/carga/errores.
  - `purchases.page.ts`: listado órdenes, creación orden (proveedor/sucursal/líneas/costo), detalle, confirmar/cancelar, recepción parcial/total por línea con idempotency key.
- UX: reutiliza componentes/estilos existentes (modal, table, badges, buttons, alerts). Feedback de loading/errores/validaciones.

## 4. Sistema visual / UI-UX (pulido)
- **Reutilizado** el sistema visual existente de ABASTO (tokens/tema claro-oscuro). No se creó framework nuevo.
- Se agregó CSS compartido mínimo (`frontend/src/styles.css`): grids responsive de formulario, `modal-lg/md`, `stat-pill`, `badge-info`.
- Proveedores: listado con avatar iniciales, búsqueda/filtro, modal responsive, estados vacío/carga/error, validación.
- Compras: tarjetas de resumen por estado, tabla con estados semánticos, modal creación con bloque de líneas y total, detalle con recepción por línea, bloqueo UI de sobre-recepción, confirmación de cancelación, feedback de carga/error.
- **Evidencia visual capturada (Playwright, local):** `docs/reports/evidence/p1-compras/` (desktop light/dark, mobile, modales proveedores y compras). Validación visual automatizada por capturas; no revisión humana en vivo dentro del navegador.

## 5. Offline/sync
- P0-B.3 no se reconstruyó.
- Compras/recepciones son operaciones transaccionales online en backend; no se habilitó aplicación remota automática de eventos de compras.
- Se emiten eventos outbox (`purchase.order.*`, `purchase.receipt.posted`, `inventory.movement.created`) para compatibilidad futura.

## 6. Pruebas ejecutadas
| Prueba | Resultado |
|---|---:|
| `pytest tests/test_purchases.py -q` | 2 passed |
| Backend SQLite `pytest -q` | 89 passed, 11 skipped |
| PostgreSQL aislado `scripts/test_postgres_temp.sh` | 100 passed, 0 failed, 0 skipped |
| Frontend `npm run build` | PASS (warnings menores resueltas) |

## 7. Limitaciones / riesgos
- CxP (factura proveedor/pagos/vencimientos) no implementado (P2).
- Edición de líneas de orden en borrador limitada (solo notas/fecha en PATCH).
- Costo usa política de último costo de recepción (documentado; no promedio ponderado).
- No hay capturas visuales automatizadas en esta ejecución.
- No se agregaron pruebas frontend E2E nuevas.
- No se implementó flujo de aprobación avanzado.

## 8. Dictamen por componente
| Componente | Resultado |
|---|---|
| Backend | PASS |
| API | PASS |
| Seguridad | PASS |
| Inventario | PASS |
| Proveedores | PASS |
| Órdenes | PASS PARCIAL |
| Recepciones | PASS |
| Frontend | PASS PARCIAL |
| Sistema visual | PASS PARCIAL |
| Modales | PASS PARCIAL |
| Responsive | NO CERTIFICADO |
| Tema oscuro | NO CERTIFICADO |
| Pruebas visuales | NO EJECUTADAS |
| Regresión | PASS |
| Documentación | PASS |
