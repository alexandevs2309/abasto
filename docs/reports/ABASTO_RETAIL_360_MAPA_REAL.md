# ABASTO Retail 360 — Mapa Real del Sistema

Fecha: 2026-03-12  
Rama/HEAD auditado: `main` @ `bf22b22` (`feat: mejoras UX caja/POS, aislamiento tenant y flujo de usuarios`)  
Autoridad: código + pruebas ejecutadas + inspección de rutas/modelos. No se usa documentación previa como prueba funcional.

## 1. Resumen ejecutivo (estado real)

ABASTO es un monolito modular Django/DRF + Angular + shell Tauri con base funcional real para operación retail pequeña/mediana en modo single-node/local-first parcial. **No está certificado como offline-first comercial completo ni como fiscal DGII productivo**.

### Existe y tiene evidencia técnica
- Backend Django/DRF con apps: `tenancy`, `identity`, `catalog`, `cash`, `sales`, `inventory`, `customers`, `purchases`, `expenses`, `sync`, `audit`, `core`.
- Frontend Angular standalone con rutas/páginas para login/registro, setup, POS, ventas, caja, catálogo, inventario, compras, proveedores, CxP, gastos, clientes, usuarios, auditoría, reportes.
- SQLite/Postgres soportados por settings; pruebas automatizadas backend (99 passed, 11 skipped en esta auditoría) y build Angular PASS.
- Multi-tenant por membresía + `X-Company-Id`/filtro por empresa en la mayoría de endpoints; aislamiento de sucursal en operaciones sensibles.

### Parcial / no certificado
- Offline/sync: existe outbox/inbox/device registry + pull/push/ack y worker frontend/Tauri base; **no hay aplicación remota certificada de eventos de dominio financiero/inventario**.
- Fiscal RD (DGII/e-CF): **no implementado/certificado** (solo arquitectura documental previa).
- Periféricos (impresora térmica, cajón, balanza, escáner dedicado): ticket HTML imprimible vía browser/print; sin integración nativa certificada.
- Reportes: KPIs básicos; no hay contabilidad completa ni márgenes confiables por costo histórico completo.

## 2. Mapa por módulo

| Módulo | Backend | Frontend | Estado real | Evidencia |
|---|---|---|---|---|
| Identidad/Auth | Login, registro (usuario+empresa), logout, me, perfil, cambio contraseña, users CRUD | Login con registro, perfil, usuarios/membresías | **Parcial-alto** | `identity/*`, `pages/login.page.ts`, `users.page.ts`, tests auth/RBAC |
| Tenancy | Company/Branch CRUD, bootstrap owner | Business setup, branches | **Parcial-alto** | `tenancy/*`, pruebas tenant isolation |
| Catálogo | Category/Product CRUD, búsqueda, imagen, unidades básicas, stock_qty lectura | Catálogo/categorías | **Parcial** | `catalog/*`, `catalog.page.ts` |
| POS/Ventas | confirm/void/return/refund, pagos mixtos, crédito, idempotencia, secuencia venta, caja requerida | POS, ticket, historial ventas | **Parcial-alto** | `sales/*`, `pos.page.ts`, tests sales/returns |
| Caja | terminal/register/session/movement, open/close, summary, arqueo ciego/denominaciones | Caja/turno UI, abrir/cerrar/movimiento | **Parcial-alto** | `cash/*`, `cash.page.ts`, tests cash |
| Inventario | movimientos IN/OUT/ADJUST/TRANSFER, ledger, stock derivado, idempotencia | Inventario UI | **Parcial** | `inventory/*`, tests inventory/api/concurrency |
| Clientes/Crédito | Customer CRUD, crédito/límite, pagos, aging/statement, saldo | Clientes/fiado UI | **Parcial-alto** | `customers/*`, tests customers |
| Compras/Proveedores | Supplier/PO/GRN, recepción afecta inventario y costo, CxP/payments | Compras, proveedores, CxP | **Parcial** | `purchases/*`, tests purchases/payables |
| Gastos | Expense categories/expenses, cash out integration, void | Gastos UI | **Parcial** | `expenses/*`, tests expenses |
| Reportes | KPIs agregados en frontend desde endpoints existentes | Dashboard reportes | **Parcial-bajo** | `reports.page.ts` (cálculo cliente) |
| Sync | Device register, push/pull/ack/status, outbox/inbox models | SyncService + worker; Tauri sync commands | **Parcial** | `sync/*`, `sync.service.ts`, `desktop/src-tauri/src/sync.rs` |
| Auditoría | AuditLog + endpoints lectura | Audit UI | **Parcial** | `audit/*`, `audit.page.ts` |
| Desktop | Tauri shell + comandos sync/http | mismo frontend | **Parcial** | `desktop/src-tauri/*`, cargo no validado aquí |

## 3. Rutas frontend (Angular)

Rutas reales (`frontend/src/app/app.routes.ts`): `/login`, `/setup`, `/reports` (Inicio), `/pos`, `/sales`, `/sales/:id/ticket`, `/catalog`, `/inventory`, `/cash`, `/purchases`, `/suppliers`, `/payables`, `/expenses`, `/customers`, `/audit`, `/categories`, `/branches`, `/terminals`, `/cash-registers`, `/settings` (placeholder), `/profile`, `/business-setup`, `/users`.

## 4. Endpoints backend (principales)

- Auth: `/api/v1/auth/login/`, `/register/`, `/logout/`, `/me/`, `/profile/`, `/change-password/`
- Core: `/health/`, `/api/v1/health/`, `/api/v1/schema/`, `/api/v1/docs/`
- Router DRF: `companies`, `branches`, `memberships`, `audit-logs`, `users`, `categories`, `products`, `terminals`, `cash-registers`, `cash-sessions`, `cash-movements`, `sales`, `inventory-movements`, `customers`, `suppliers`, `purchase-orders`, `goods-receipts`, `supplier-payables`, `supplier-payments`, `expense-categories`, `expenses`
- Sync: `/api/v1/sync/devices/`, `/push/`, `/pull/`, `/ack/`, `/status/`

## 5. Modelos y relaciones críticas

- `Company 1-N Branch`, `Company 1-N Membership`, `Membership N-1 User`.
- `Product` pertenece a company/category; stock_qty se mantiene por servicios de inventario/recepción/venta.
- `Sale 1-N SaleLine`, `Sale 1-N SalePayment`, `Sale 1-N SaleReturn`; ligada a company/branch/terminal/cash_session/customer.
- `CashSession` ligada a register/branch/company; `CashMovement` ledger de caja.
- `InventoryMovement` ledger (IN/OUT/ADJUST/TRANSFER/SALE/RETURN); referencia genérica por `reference_type/reference_id`.
- `PurchaseOrder -> GoodsReceipt -> InventoryMovement IN`; `SupplierPayable`/entries/payments/allocations para CxP.
- `Expense` puede generar salida de caja (cash movement) en efectivo.
- `Device`, `OutboxEvent`, `InboxEvent` para sync.

## 6. Pruebas existentes (inventario)

Backend tests detectados: auth/tenant isolation, branch scope/security, RBAC/capabilities, users create, sales idempotency/number/returns, cash integrity, inventory API/concurrency/reconcile, purchases/payables, expenses, customers API, sync API/outbox, settings, etc. (28 archivos de prueba).

## 7. Dependencias entre módulos (flujo real)

- **Venta confirmada**: valida caja/sesión + descuenta inventario (movimiento SALE) + registra pagos/cambio/crédito + audita.
- **Devolución/reembolso**: crea return + movimiento RETURN + ajuste caja/estado.
- **Recepción compra (POSTED)**: crea movimientos IN + actualiza stock/costo/promedio + crea payable/ledger CxP.
- **Pago proveedor**: asigna a payable (FIFO/manual) + salida de caja si efectivo.
- **Gasto efectivo**: registra expense + salida de caja.

## 8. Funcionalidades incompletas / sin evidencia

- Offline-first completo (aplicación de dominio remoto, conflictos reales de negocio, pruebas E2E offline).
- Fiscal DGII/e-CF (emisión, firma, envío, recepción, contingencia).
- Impresión térmica nativa/ESC-POS, cajón, balanza.
- Promociones avanzadas, combos, impuestos complejos, lotes/vencimientos completos, multi-almacén formal.
- Reportería contable/financiera robusta (margen real por costo histórico, conciliaciones completas).
- Tests E2E UI/Playwright y pruebas de carga/concurrencia amplias en Postgres.

## 9. Deuda técnica crítica

1. CORS/headers de contexto: resuelto en código, requiere reinicio backend en entornos ya abiertos.
2. Duplicidad de flujos de configuración (`/setup`, `/cash-registers`, `/terminals`) confunde operación.
3. Listados/queries mezclan alcance por empresa/sucursal de forma inconsistente en algunos endpoints (mitigado parcialmente con header `X-Company-Id`).
4. Modelo de “caja registradora” vs “sesión” vs “terminal” sigue siendo complejo para usuario final.
5. Frontend concentra lógica de KPIs y parte de validación; backend es autoridad pero contratos/UX deben endurecerse.
6. Sync no aplica eventos de negocio remoto (solo transporte base) — riesgo de sobrepromesa.
7. Falta estrategia de migraciones/compatibilidad para despliegues existentes (hay migraciones nuevas).

