# ABASTO — Diseño del núcleo comercial (P0-C diseño)

- Fecha: 2026-03-13
- Estado: **DISEÑADO (no implementado)**
- ADRs: `docs/architecture/ADR_PURCHASING_SUPPLIERS.md`, `ADR_ACCOUNTS_PAYABLE.md`, `ADR_CUSTOMER_CREDIT.md`, `ADR_EXPENSES.md`

## 1. Estado actual comprobado
- Existe: productos/categorías, inventario por movimientos, ventas/pagos/void/returns, caja sesiones/movimientos, clientes + ledger de crédito/abonos.
- No existe: proveedores/compras/recepciones/CxP, gastos operativos, aging CxC/CxP formal, conciliación bancaria.

## 2. Reutilización (no duplicar)
- Reusar `InventoryMovement` para recepciones/devoluciones proveedor.
- Reusar `CashMovement` para pagos/gastos en efectivo (con reference_type/id).
- Reusar patrón ledger append-only (`CustomerLedgerEntry`) para CxP.
- Reusar RBAC/capabilities, AuditLog, outbox, idempotency keys.

## 3. Diseño por módulo

### Compras/Proveedores
- Documentos separados: OC (no stock) -> Recepción (stock IN) -> Factura proveedor (CxP) -> Pago (cash/banco).
- Recepción parcial soportada; no sobre-recepción por defecto.

### CxP
- `SupplierPayable` + entries append-only. Pagos con allocation y una sola salida financiera.

### CxC/Crédito
- Evolución sobre ledger existente. Agregar aging, estado de cuenta, políticas de morosidad/límite.

### Gastos
- Módulo separado de CxP. Gasto cash genera un solo `CashMovement OUT`.

## 4. Integración con perfiles
- Lógica común; diferencias de UI/capacidad:
  - Colmado: compra rápida, fiado visible, gasto simple.
  - Minimarket: proveedores, recepciones, CxP básico.
  - Supermercado: compras por volumen, recepciones múltiples, reportes por sucursal/almacén (futuro).

## 5. Riesgos
- Doble afectación stock/dinero si no se usa idempotencia transaccional.
- Política de costo (promedio/último) debe definirse antes de implementar.
- SaleLine sin costo snapshot limita margen real (ver ADR reporting).

## 6. Pruebas requeridas antes de implementación
- Recepción parcial no duplica stock.
- OC no mueve stock.
- Pago CxP no duplica cash movement.
- Abono CxC no sobrepaga ni duplica.
- Gasto no se confunde con CxP.

## 7. Criterios de aceptación del diseño
- Modelos y flujos cubren compra->stock->deuda->pago y venta->fiado->abono.
- Sin duplicación de entidades existentes.
- Reglas multiempresa/idempotencia/auditoría definidas.
