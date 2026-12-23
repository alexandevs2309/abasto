# ABASTO Retail 360 — Matriz de Cumplimiento

Fecha: 2026-03-12
HEAD: `bf22b22`

Escala: IMPLEMENTADO Y VALIDADO / IMPLEMENTADO PARCIALMENTE / IMPLEMENTADO SIN PRUEBAS SUFICIENTES / NO IMPLEMENTADO / NO VERIFICABLE / BLOQUEADO POR DECISIÓN PENDIENTE.

| Dominio | Estado | Evidencia | Bloqueadores |
|---|---|---|---|
| Identidad, empresas, sucursales | Implementado parcialmente | auth/register/login/me, company/branch/membership, RBAC, pruebas tenant/branch | falta IDOR completo create/update, recuperación acceso |
| Catálogo | Implementado parcialmente | modelos CRUD, búsqueda, UI catálogo | variantes/presentaciones avanzadas, precios por sucursal, pruebas UI |
| POS y ventas | Implementado parcialmente | confirm/void/return/refund, pagos mixtos, crédito, caja requerida, tests sales | concurrencia Postgres no corrida ahora, E2E, periféricos |
| Inventario | Implementado parcialmente | ledger movimientos, stock derivado, tests API/reconcile | lotes/vencimientos/almacenes formales, conteos avanzados |
| Compras y proveedores | Implementado parcialmente | supplier/PO/GRN/CxP, tests purchases/payables | política costo/valuación pendiente, devoluciones proveedor |
| Cuentas por pagar | Implementado parcialmente | payable/entries/payments/allocations, summary | conciliación avanzada, estados contables |
| Clientes y cuentas por cobrar | Implementado parcialmente | customer credit/limit/payments/aging/statement | mora/reglas cobranza avanzadas |
| Caja y gastos | Implementado parcialmente | sessions/movements/arqueo/summary, expenses cash out | UX compleja, más pruebas E2E |
| Reportes y analítica | Implementado parcialmente | dashboard KPIs desde API | métricas limitadas, no contabilidad completa |
| Sincronización/offline | Implementado parcialmente | outbox/inbox/push/pull/ack/device + worker base | no aplica dominio remoto; no certificado offline |
| Fiscalidad dominicana | No implementado | solo referencias documentales | DGII/e-CF completo pendiente |
| UI/UX/productividad | Implementado parcialmente | mejoras visuales y flujo caja/POS | no validación visual real/E2E/usabilidad medida |
| Seguridad y multiempresa | Implementado parcialmente | RBAC, tenant filters, branch scope, tests básicos | IDOR payload completo pendiente |

## Dictámenes por perfil

| Perfil | Dictamen | Justificación |
|---|---|---|
| ABASTO Colmado | **PASS PARCIAL (piloto controlado)** | POS/caja/inventario/clientes/fiado/compras básicas existen; faltan UX guiada, offline robusto, fiscal, E2E |
| ABASTO Minimarket | **FAIL / NO LISTO COMERCIAL** | faltan periféricos, promos, almacenes/transferencias robustas, reportes y pruebas de operación |
| ABASTO Supermercado | **FAIL / NO LISTO COMERCIAL** | faltan multi-caja madura, balanza/lotes/vencimientos, alto volumen, consolidación |
| Seguridad | **PASS PARCIAL** | base RBAC/tenant/branch y pruebas básicas; faltan pruebas IDOR completas |
| Integridad comercial | **PASS PARCIAL** | ledger/invariantes en módulos clave; falta certificación concurrencia/Postgres y E2E |
| UI/UX | **PASS PARCIAL** | mejorado; falta validación real con usuarios/capturas y simplificación onboarding |
| Operación desktop | **NO VERIFICABLE / PARCIAL** | cargo check PASS, Tauri existe; no validación runtime instalada |
| Fiscalidad dominicana | **NO IMPLEMENTADO** | sin e-CF/DGII certificado |
