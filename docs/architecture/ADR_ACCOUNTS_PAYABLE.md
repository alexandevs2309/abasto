# ADR — Cuentas por Pagar (diseño)

- Estado: **PROPUESTO (diseño, no implementado)**
- Fecha: 2026-03-13

## 1. Estado actual comprobado
- No existe CxP. Solo `CashMovement` manual y pagos de venta.
- Fiado de clientes existe como ledger (`CustomerLedgerEntry`) — patrón reutilizable.

## 2. Decisión
Usar **ledger de cuentas por pagar** (append-only) + documentos fuente (factura proveedor, nota crédito, pago). No saldo editable manualmente.

## 3. Modelo propuesto
- `SupplierPayable` (company, supplier, source_type/source_id, invoice_number, issue_date, due_date, total_amount, status=OPEN/PARTIAL/PAID/VOIDED, currency)
- `SupplierPayableEntry` (payable, entry_type=DEBIT/CREDIT, amount, reference_type/reference_id, note, created_by, idempotency_key, created_at)
- `SupplierPayment` (company, branch, supplier, amount, method, cash_session nullable, reference, status, idempotency_key, created_by)
- `SupplierPaymentAllocation` (payment, payable, amount)

Saldo = DEBIT - CREDIT por payable/proveedor.

## 4. Flujos
- Factura proveedor POSTED => crea payable + DEBIT.
- Pago parcial/total => crea payment + CREDIT entries + allocation + movimiento financiero de salida (una sola vez).
- Nota crédito/devolución => CREDIT.
- Void => entrada reversa trazable.

## 5. Integración
- Compras: origen principal.
- Caja: pago en efectivo crea `CashMovement` OUT (idempotente, ligado a payment).
- Banco: método transfer crea registro financiero (futuro bank module) sin duplicar cash movement.

## 6. Reglas
- No sobrepago.
- No doble salida de dinero (idempotency key + unique constraint).
- Atomicidad pago+ledger+cash movement.
- Multiempresa por company FK.

## 7. Reportes
- Aging CxP (0-30/31-60/61-90/90+), vencidas, pagos por período.

## 8. Criterios de aceptación
- Factura crea obligación trazable.
- Pago parcial reduce saldo correctamente.
- No duplicación por reintento.
