# ABASTO — Matriz IDOR/Permisos (pendiente para 100% absoluto)

**Estado:** Parcial endurecido / No 100% certificado  
**Fecha:** 2026-12-27

## Evidencia actual
- Suite seguridad/roles/IDOR: **53 passed** (`tests/test_p0_*` relevantes).
- Fixes recientes: scope por sucursal en `sales.void/returns`, `cash.close/summary`, `customers.payments` (cash_session), `purchases.payment.void`.

## Cubierto (muestra)
- Membership/user/branch/supplier/product/category cash-register/terminal cross-company (batches existentes).
- Escalación de rol en membresías.
- Auditoría `view_audit`.
- Branch scope en cierre/summary de caja y acciones sensibles de ventas/pagos.

## Pendiente para 100% absoluto (verificar y agregar tests)
### Sales
- `POST /sales/confirm/` (combinaciones cross-branch/cross-company: terminal, cash_session, customer, product IDs mixtos).
- `GET/POST /sales/{id}/returns/` con IDs de línea ajenos (profundizar).
- `POST /sales/{id}/void/` idempotency/replay cross-company.

### Cash
- `POST /cash-sessions/open/` con cash_register de otra sucursal/empresa (casos borde).
- `POST /cash-movements/` y listados con filtros cruzados.
- Endpoints de terminal/cash-register (update/delete/detail) por rol no admin.

### Purchases
- `receive/confirm/cancel/void` con objetos de otra sucursal (más casos).
- `supplier payments` create/void con `cash_session`/supplier cross-branch.
- `summary` y reportes de compras: validar company scope en todos los parámetros.

### Customers
- `payments` con `customer`/`cash_session` cruzados (más combinaciones).
- ledger/detail/update/delete cross-tenant/branch.

### Inventory/Expenses/Catalog
- `inventory movements` filtros `company/branch/product` cruzados.
- `expenses` create/void con `cash_session`/supplier/category cross-branch.
- `catalog` CRUD y `top_sold` con contexto empresa incorrecto.

### Sync/Auth/Reports
- `sync push/pull/ack/devices`: acceso solo empresa propia + device token + branch scope donde aplique.
- endpoints auth/profile (`me`, company memberships): sin fuga cross-tenant.
- reportes/exports (si existen): filtros company/branch forzados por membresía.

## Criterio de cierre (100%)
- Matriz completa con caso por endpoint/acción.
- Cada caso con test automatizado (403/404/400 según contrato) y evidencia de ejecución.
- Revisión final “permiso antes de validar/ejecutar” en overrides `create()`/acciones custom.
