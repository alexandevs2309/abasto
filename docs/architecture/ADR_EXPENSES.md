# ADR — Gastos y Movimientos Financieros (diseño)

- Estado: **PROPUESTO (diseño, no implementado)**
- Fecha: 2026-03-13

## 1. Estado actual comprobado
- No existe módulo de gastos.
- Existe `CashMovement` IN/OUT manual con reason/reference/idempotency y sesión de caja.
- No hay cuentas bancarias ni conciliación.

## 2. Decisión
Crear módulo `expenses` para gastos operativos, separado de CxP. Un gasto puede pagarse desde caja o (futuro) banco y generar exactamente un movimiento financiero asociado.

## 3. Modelo propuesto
- `ExpenseCategory` (company, name, is_active)
- `Expense` (company, branch, category, supplier nullable, description, amount, expense_date, status=DRAFT/POSTED/VOIDED, payment_method, cash_session nullable, reference, created_by, idempotency_key)
- `ExpenseAttachment` (futuro)

## 4. Flujo
- Registrar gasto POSTED => crea `CashMovement` OUT (si cash) con reference_type=`EXPENSE`, reference_id=expense.id.
- Void => reverso trazable (entrada compensatoria o estado + movimiento reverso), no borrar.

## 5. Reglas
- No duplicar salida: idempotency + unique.
- Distinguir gasto operativo vs pago a proveedor (CxP usa SupplierPayment).
- Caja cerrada no acepta movimiento cash.
- Auditoría obligatoria.

## 6. Permisos
- `view_expenses`, `manage_expenses`.

## 7. Reportes
- Gastos por categoría/período/sucursal, impacto en flujo de caja.

## 8. Criterios de aceptación
- Gasto cash crea un solo CashMovement OUT.
- Reporte de caja/cuadre refleja gasto.
- No se mezcla con CxP.
