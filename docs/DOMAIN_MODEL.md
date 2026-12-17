# Modelo de Dominio — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Lenguaje ubicuo (resumen)

| Término | Definición |
|---|---|
| Empresa (Company/Tenant) | Entidad legal/operativa dueña de datos y configuración. |
| Sucursal (Branch) | Unidad operativa de una empresa. |
| Terminal | Dispositivo/punto de operación (POS, backoffice local). |
| Caja (Cash Register) | Punto de cobro lógico asociado a terminal/sucursal. |
| Sesión de caja | Apertura/cierre con responsable y totales. |
| Documento comercial | Venta, devolución, compra, recepción, ajuste; tiene estado. |
| Movimiento de inventario | Registro inmutable de cambio de stock. |
| Evento de dominio | Hecho ocurrido, versionado, auditable. |
| Comprobante fiscal | Representación fiscal (NCF/e-CF) con estado propio. |

## 2. Bounded contexts

```mermaid
flowchart TB
  subgraph Core[Core Comercial]
    ORG[Org/Tenancy]
    CAT[Catalog]
    SALES[Sales/POS]
    INV[Inventory]
    PUR[Purchasing]
    CUS[Customers/Credit]
    CASH[Cash/Finance]
  end
  subgraph Support[Soporte]
    IAM[Identity/Access]
    AUD[Audit]
    REP[Reporting]
    SYNC[Sync]
    HW[Device Bridge]
  end
  subgraph Regulated[Regulado]
    FIS[Fiscal RD]
  end
  IAM --> ORG
  SALES --> CAT
  SALES --> INV
  SALES --> CUS
  SALES --> CASH
  SALES --> FIS
  PUR --> INV
  PUR --> CUS
  CASH --> AUD
  SYNC --> Core
  HW --> SALES
```

## 3. Agregados principales

### Org/Tenancy
- **Company** (root): id, legal_name, trade_name, tax_id(RNC/cedula), country, currency, timezone.
- **Branch**: company_id, code, name, address, fiscal/profile config.
- **Warehouse**: branch_id, type.
- **Terminal/Device**: branch_id, warehouse_id, capabilities, status.
- **CashRegister**: branch_id, terminal_id.

### Catalog
- **Product** (root): company_id, sku, name, type (good/service/composite), tax_profile, uom, track_inventory.
- **ProductVariant**: product_id, attributes, barcode(s).
- **PriceList/Price**: scope (company/branch), effective dates.
- **UnitOfMeasure/Conversion**.

### Sales
- **Sale** (root): company_id, branch_id, terminal_id, sale_number, status (draft/suspended/confirmed/voided/returned_partial/returned_full), totals, currency.
- **SaleLine**: product/variant, qty, uom, unit_price, discount, tax, line_total.
- **Payment**: method, amount, reference, status.
- **Return/Refund** (documento compensatorio): references sale/lines, reason, authorization.

Invariantes:
- Total = suma líneas - descuentos + impuestos (reglas explícitas).
- Pagos confirmados no se editan; se reversan.
- Venta confirmada es inmutable salvo operaciones compensatorias.

### Inventory
- **StockItem** (proyección): company_id, branch_id, warehouse_id, product_variant_id, qty_on_hand, qty_reserved.
- **InventoryMovement** (root inmutable): type, qty, uom, source_document, reason, occurred_at, posted_by.
- **Transfer**, **StockCount**, **Adjustment** (con workflow y aprobación).

Invariantes:
- Stock cambia solo mediante movimientos posteados.
- Movimiento posteado es inmutable.
- No stock negativo salvo política explícita y auditada.

### Customers/Credit
- **Customer**: identity, tax data, credit_limit, status.
- **Receivable**: origin sale, balance.
- **CreditPayment**: amount, method, allocation.

### Cash/Finance
- **CashSession** (root): opened_by, opened_at, closed_at, expected/actual totals.
- **CashMovement**: in/out, reason, amount, reference.
- **Expense**, **Payable**, **BankAccount** (fase posterior).

### Fiscal
- **FiscalProfile**: company tax config.
- **FiscalSequence/Range**: type, prefix, range, remaining, status.
- **FiscalDocument** (root): commercial_ref, eNCF/NCF, type, state, xml/hash, track_id.
- **FiscalEvent**: submission/ack/rejection/contingency.

Invariantes:
- Estado fiscal independiente del estado comercial.
- Asignación de comprobante controlada y auditable.
- Reintentos idempotentes.

## 4. Estados clave

### Venta
`DRAFT -> SUSPENDED -> CONFIRMED -> (RETURNED_PARTIAL|RETURNED_FULL|VOIDED_BY_COMPENSATION)`
- `VOIDED` solo permitido para draft no confirmado; post-confirmación usa nota/devolución/compensación.

### Movimiento inventario
`PENDING -> POSTED` (o `REJECTED`), posted inmutable.

### Sesión de caja
`OPEN -> CLOSING -> CLOSED` (con arqueo).

### Documento fiscal
`NOT_REQUIRED -> PENDING_ASSIGNMENT -> ASSIGNED -> SUBMITTING -> ACCEPTED | REJECTED | CONTINGENCY | VOID_PENDING`

## 5. Eventos de dominio (mínimo)

- `company.created`, `branch.created`, `user.permission.changed`
- `product.created`, `price.updated`
- `sale.confirmed`, `sale.returned`, `payment.received`, `payment.reversed`
- `inventory.movement.posted`, `stock.adjusted`, `transfer.completed`
- `cash.session.opened`, `cash.session.closed`
- `fiscal.document.assigned`, `fiscal.document.submitted`, `fiscal.document.accepted`, `fiscal.document.rejected`
- `sync.event.acknowledged`, `sync.conflict.detected`

## 6. Reglas multiempresa

- Toda entidad de negocio lleva `company_id`.
- Consultas y comandos validan scope tenant.
- Claves únicas se definen dentro de tenant (ej. SKU por company).
- Auditoría registra actor + tenant + sucursal + terminal.

## 7. Mapeo a requisitos

- Trazabilidad: movimientos/eventos inmutables.
- No borrado físico: estados + compensaciones.
- Offline: IDs globales y eventos versionados.
- Fiscal desacoplado: contexto Fiscal separado.
