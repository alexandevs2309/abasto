# ADR — Crédito de Clientes / CxC (evolución)

- Estado: **PROPUESTO (diseño; base ya implementada parcialmente)**
- Fecha: 2026-03-13

## 1. Estado actual comprobado
- `Customer` con `credit_limit`, `is_active`.
- `CustomerLedgerEntry` (DEBIT/CREDIT, unique company+idempotency_key, reference_type/id).
- Venta a crédito: valida límite cuando >0, crea DEBIT ledger (`sales/services.py`).
- Abonos: endpoint `/api/v1/customers/payments/` crea CREDIT, bloquea sobrepago, idempotente, opcional `CashMovement` IN (`customers/views.py`).
- UI: clientes + ledger + abono básico.
- Falta: aging, estado de cuenta formal, recibos, bloqueo por morosidad configurable, políticas de crédito por perfil, recordatorios.

## 2. Decisión
Evolucionar el **ledger existente** (no reemplazar) agregando políticas y vistas de cobranza. El saldo siempre se deriva de entradas; no se agrega campo saldo mutable.

## 3. Reutilizar existente
- Mantener `CustomerLedgerEntry` y `CustomerPayment` flow.
- Mantener integración venta crédito existente.
- Agregar campos/config aditivos: `credit_days`, `allow_over_limit` (opcional), `collection_blocked`, `last_payment_at` (derivado/cache opcional).

## 4. Capacidades faltantes (diseño)
- **Límite de crédito**: ya existe base; reforzar UI y mensaje.
- **Aging**: buckets por fecha de deuda abierta.
- **Estado de cuenta**: endpoint/report de movimientos + saldo.
- **Recibo de abono**: documento imprimible (reusar patrón ticket).
- **Bloqueo por morosidad**: regla configurable en confirm sale (si deuda vencida > X días).
- **Recordatorios**: integración futura (WhatsApp/email), no en este bloque.

## 5. Contratos API propuestos
- `GET /api/v1/customers/{id}/statement/?from=&to=`
- `GET /api/v1/customers/{id}/aging/`
- `GET /api/v1/ar/summary/` (cuentas por cobrar)

## 6. Reglas
- DEBIT por venta crédito / ajuste autorizado.
- CREDIT por abono / devolución / nota crédito.
- No sobrepago (ya aplicado).
- Reintento idempotente (ya aplicado).
- Devolución de venta crédito genera CREDIT ligada a SALE_RETURN (ya aplicado).

## 7. Integración
- Ventas: crea DEBIT.
- Devoluciones: crea CREDIT.
- Caja: abono puede crear CashMovement IN.
- Reportes: CxC, aging, morosidad.

## 8. Riesgos
- Mezclar “pago de venta” con “abono a deuda” (mantener separado).
- Límite 0 significa sin límite hoy; documentar semántica.

## 9. Criterios de aceptación
- Saldo coincide con suma ledger.
- Bloqueo por límite/morosidad configurable.
- Estado de cuenta reproducible.
