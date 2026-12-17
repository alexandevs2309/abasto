# Misión — Implementación comercial completa (ejecución real)

Fecha: 2026-12-17  
Estado: **PASS PARCIAL** (avance real implementado y verificado; brechas P0/P1 mayores siguen pendientes).

## 1. Estado inicial
- Base: MVP POS/inventario/caja/admin con 68 passed/11 skipped (SQLite) y 79 passed PG previo.
- Auditoría comercial previa identificó brechas críticas: unidades, fiado/CxC, compras/suplidores/CxP, gastos/conciliación, costeo.

## 2. Lo implementado en esta ejecución (real)

### Bloque P0.4 (parcial, real) — Movimientos manuales de caja
- **Backend**: `POST /api/v1/cash-movements/` para movimientos manuales `IN/OUT` (monto > 0, motivo obligatorio, idempotency_key, sesión abierta, scoped por empresa/rol). Movimientos inmutables (sin PATCH/DELETE).
- Servicio transaccional: `backend/apps/cash/manual_movement_service.py` (lock sesión, validación, idempotencia, auditoría, actualización `expected_amount`).
- **API/UI**: caja (`/cash`) ahora permite registrar ingreso/egreso manual y ver movimientos.
- **Integridad**: no elimina movimientos; no afecta flujos de venta/anulación/devolución certificados.
- **Pruebas**: `test_cash_movements_api.py` actualizado (3 passed). Suite completa backend SQLite: **68 passed, 11 skipped**. Build frontend PASS.

## 3. Operaciones comerciales conectadas (estado actual)
- Venta contado → inventario → caja (efectivo): **Sí**.
- Anulación/devolución → inventario/caja: **Sí**.
- Cierre caja → conciliación básica sobre movimientos registrados: **Sí (parcial)**.
- Movimiento manual caja (gasto/retiro/ingreso) → ledger caja: **Sí (nuevo, básico)**.
- Compra → recepción → inventario/costo/CxP: **No**.
- Venta fiado → CxC → abono → caja: **No**.
- Pago suplidor → CxP → caja: **No**.
- Gasto clasificado → resultado operativo: **No**.

## 4. Lo que NO se implementó (pendiente)
- Bloque A completo: UoM, conversiones, presentaciones, pesables reales.
- Bloque B: clientes, crédito/fiado, CxC, abonos.
- Bloque C: suplidores, compras, recepción, CxP, pagos a suplidor.
- Bloque D avanzado: conteos físicos, min_stock, lotes/vencimientos.
- Bloque E: costeo promedio/COGS/margen histórico confiable.
- Bloque F completo: gastos categorizados, retiros/depósitos tipados, conciliación por método.
- Bloque G: reportes agregados backend confiables (margen, CxC/CxP, flujo).
- Bloque H completo: POS rápido con unidades/pesables/clientes, pantallas compras/clientes/fiado/gastos.
- Bloque I/J/K completos: permisos finos nuevos dominios, escenarios integrales 1-10, matriz trazabilidad completa.

## 5. Migraciones
- Ninguna nueva en esta ejecución.

## 6. Pruebas
- Backend SQLite (`pytest -q`): **68 passed, 11 skipped**.
- PostgreSQL: no reejecutado en esta ejecución (última evidencia certificada previa: 79 passed). No se agregaron cambios de concurrencia.
- Frontend build: **PASS**.
- Playwright: no reejecutado en esta ejecución (última evidencia: 56 passed). Cambio UI fue pequeño y compiló.
- Escenarios comerciales integrales 1-10 solicitados: **NO ejecutados** (dominios requeridos no implementados).

## 7. Riesgos
- `expected_amount` de sesión se actualiza incrementalmente en movimiento manual y se recalcula en cierre; ventas no incrementan `expected_amount` en confirm (se corrige al cierre). Inconsistencia de proyección temporal.
- Sin entidades CxC/CxP/gastos/unidades, el sistema sigue sin operar colmado real completo.
- No se validó hardware de impresión térmica.

## 8. Archivos principales modificados
- `backend/apps/cash/manual_movement_service.py` (nuevo)
- `backend/apps/cash/movement_serializers.py`
- `backend/apps/cash/views.py`
- `backend/tests/test_cash_movements_api.py`
- `frontend/src/app/pages/cash.page.ts`
- `docs/reports/MISION_IMPLEMENTACION_COMERCIAL_COMPLETA.md` (nuevo)

## 9. Pendientes bloqueantes para PASS real
1. Modelo/flujo de unidades y conversiones (P0.1).
2. Clientes + fiado/CxC + abonos (P0.2).
3. Suplidores + compras + recepción + CxP (P0.3).
4. Gastos categorizados y conciliación por método (P0.4 completo).
5. Costeo/COGS/margen (P1.1/E).
6. Escenarios integrales 1-10 en PostgreSQL real.

## 10. Confirmación
- No se hicieron commits.
- No se hizo push.
- No se hizo deploy.
- No se modificaron datos reales.

## 11. Matriz de trazabilidad (parcial)

| Requisito comercial | Backend | API | Frontend | Pruebas | Evidencia |
|---|---|---|---|---|---|
| Registrar ingreso/egreso manual de caja con motivo | `cash/manual_movement_service.py`, `CashMovement` | `POST /api/v1/cash-movements/` | `/cash` formulario movimiento manual | `test_cash_movements_api.py` (3) | suite 68 passed |
| Movimientos de caja inmutables | `CashMovementViewSet` | PATCH/DELETE bloqueados | n/a | test inmutable | código + test |
| Venta descuenta inventario | `sales/services.confirm_sale` | `POST /sales/confirm/` | `/pos` | tests sales/inventory/PG previos | reportes previos |
| Anulación/devolución revierte | `void_sale/create_sale_return` | `/sales/{id}/void/`,`/returns/` | `/sales` | tests returns | reportes previos |
| Clientes/fiado/CxC | NO | NO | NO | NO | brecha |
| Suplidores/compras/CxP | NO | NO | NO | NO | brecha |
| Unidades/conversiones | NO | NO | NO | NO | brecha |
| Gastos categorizados/resultado | NO | NO | NO | NO | brecha |

## 12. Próximo bloque recomendado
**P0.1 Unidades comerciales** (modelo UoM/conversión + integración catálogo/POS/inventario) antes de compras/fiado para evitar retrabajo de cantidades.

## Actualización (continuación)

### Bloque P0.1 (fundación parcial, real)
- **Product ampliado**: `sale_unit`, `purchase_unit`, `purchase_to_sale_factor`, `is_weighable`, `min_stock` (campos reales con validación/choices/defaults).
- **Migración**: `catalog/0002_product_units.py` aplicada.
- **API**: serializer expone campos.
- **Frontend**: catálogo permite editar unidad venta/compra, factor, stock mínimo, pesable.
- **Pendiente para P0.1 completo**: tabla UoM normalizada, conversiones multiunidad, aplicación de factor en recepción de compras, validaciones de venta pesable por unidad, precios por presentación.

### Pruebas tras continuación
- Backend SQLite: **68 passed, 11 skipped**.
- Frontend build: **PASS**.

## Actualización (continuación 2)

### Bloque P0.2 (parcial, real) — Clientes / fiado / CxC básico
- **Modelos nuevos**: `Customer`, `CustomerLedgerEntry` (DEBIT/CREDIT, idempotency_key unique por company, referencia a operación).
- **Migración**: `customers/0001_initial.py` aplicada.
- **API**: `GET/POST/PATCH /api/v1/customers/`, `GET /api/v1/customers/{id}/ledger/`, `POST /api/v1/customers/payments/` (idempotente, no sobrepago, scoped/roles).
- **Ventas a crédito**: `Sale.customer` FK + `Payment.method=CREDIT`. `confirm_sale` valida cliente, límite de crédito (0=sin límite), crea ledger DEBIT. No crea movimiento de caja para crédito.
- **Reversos**: `void_sale` crea ledger CREDIT compensatorio para pagos CREDIT; devoluciones soportan `refund_method=CREDIT` con validación de crédito disponible.
- **Frontend**: página `/customers` (CRUD básico, saldo, ledger, registro de abono). POS permite seleccionar cliente y cobrar con método Crédito (fiado).
- **Pruebas**: `backend/tests/test_customers_api.py` (2 tests: CRUD+abono+idempotencia+no sobrepago; venta crédito crea débito y descuenta stock).

### Pendiente para P0.2 completo
- Estado de cuenta enriquecido (filtros/antigüedad), límites por autorización granular, recibo imprimible de abono.
- Integración de abono con caja (ingreso de efectivo por abono) — actualmente abono registra ledger CxC pero no movimiento de caja automático.
- UI de ventas muestra cliente/estado crédito.

### Pruebas tras continuación 2
- Backend SQLite: **70 passed, 11 skipped**.
- Frontend build: **PASS**.
