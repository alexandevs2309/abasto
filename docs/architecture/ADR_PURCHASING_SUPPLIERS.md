# ADR — Compras y Proveedores (diseño)

- Estado: **PROPUESTO (diseño, no implementado)**
- Fecha: 2026-03-13

## 1. Estado actual comprobado
- No existe app `purchases/suppliers` ni endpoints.
- Existen piezas reutilizables: `Product` (cost/stock_qty/units), `InventoryMovement` (IN/OUT/ADJUSTMENT, idempotency), `CashMovement`/`CashSession`, `AuditLog`, RBAC capabilities, patrón idempotencia/transacción.
- No hay recepción de mercancía ni cuentas por pagar.

## 2. Decisión
Implementar ciclo de compras como **documentos transaccionales** separados: Orden de Compra (plan), Recepción (movimiento inventario real), Factura proveedor (obligación), Pago (salida financiera). Ninguna orden de compra incrementa stock.

## 3. Modelo propuesto (aditivo)

- `Supplier` (company, name, tax_id, phone, email, address, is_active, payment_terms_days)
- `SupplierProduct` (supplier, product, supplier_sku, last_cost, preferred) unique (supplier,product)
- `PurchaseOrder` (company, branch, supplier, status=DRAFT/SENT/PARTIAL_RECEIVED/RECEIVED/CANCELLED, order_number, expected_date, notes, created_by, idempotency_key)
- `PurchaseOrderLine` (order, product, qty_ordered, qty_received, unit_cost, discount, tax_rate, line_total)
- `GoodsReceipt` (company, branch, supplier, purchase_order nullable, receipt_number, status=POSTED/VOIDED, received_at, received_by, notes, idempotency_key)
- `GoodsReceiptLine` (receipt, purchase_order_line nullable, product, qty_received, unit_cost, lot nullable)
- `SupplierInvoice` (company, branch, supplier, receipt/order refs, invoice_number, status=PENDING/PARTIAL/PAID/VOIDED, subtotal/tax/total, due_date, idempotency_key)
- `SupplierReturn` (company, supplier, receipt/invoice ref, status, total, reason, idempotency_key)

Constraints: unique por company en números/idempotency; FKs PROTECT; Decimal monetario 12,2; qty 12,3.

## 4. Flujos
1. Crear OC (DRAFT) -> enviar (SENT). Sin stock.
2. Recepción parcial/total (POSTED): crea `InventoryMovement` IN por línea recibida (idempotente), actualiza `qty_received`, recalcula costo (política configurable: último costo o promedio ponderado; definir en implementación).
3. Factura proveedor: crea CxP (obligación) ligada a recepción/OC.
4. Pago proveedor: crea `SupplierPayment` + `CashMovement`/bank movement OUT (una sola salida financiera).
5. Devolución a proveedor: documento aparte, genera OUT inventario y nota crédito CxP.

## 5. Contratos API propuestos (no implementados)
- CRUD `/api/v1/suppliers/`
- CRUD `/api/v1/purchase-orders/` + action `/receive/`
- `/api/v1/goods-receipts/` (POST/list/detail)
- `/api/v1/supplier-invoices/` (POST/list/detail)
- `/api/v1/supplier-returns/`

## 6. Reglas transaccionales
- Recepción: transacción atómica (receipt + lines + inventory movements + stock update + audit + outbox).
- Idempotency key obligatoria en POST de recepción/factura/pago.
- No recibir más de lo pendiente sin política explícita.
- Cost update solo en recepción POSTED.

## 7. Permisos / aislamiento
- Capabilities nuevas: `view_purchases`, `manage_purchases`, `manage_suppliers`, `view_payables`, `manage_payables`.
- Todos los querysets filtrados por company/membership.

## 8. Integración
- Inventario: reutiliza `InventoryMovement` tipo IN/RETURN y servicio de stock.
- Caja: pagos contado generan `CashMovement` OUT (nueva convención) o módulo financiero.
- Reportes: base para CxP, costo, margen.

## 9. Riesgos
- Definir política de costo (promedio vs último) antes de codificar.
- Recepciones parciales con múltiples facturas.
- Evitar doble afectación stock/caja.

## 10. Criterios de aceptación (futuro)
- OC no mueve stock.
- Recepción parcial mueve stock exacto una vez.
- Pago reduce CxP una vez.
- No se duplica salida de caja.
