# Diseño de Base de Datos — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Estrategia

- **Central/servidor:** PostgreSQL (fuente consolidada).
- **Local/offline:** SQLite (operación transaccional local).
- **Modelo lógico canónico:** único; diferencias físicas por adaptador (tipos, índices, partición).
- **Convención:** tablas en `snake_case`, PK UUID/ULID, `company_id` obligatorio en tablas de negocio.

## 2. Reglas de modelado

1. Dinero: `numeric(18,4)` o entero menor (centavos) según moneda/contexto; definir por ADR de implementación. Prohibido float.
2. Timestamps en UTC (`timestamptz` PG / ISO8601 SQLite).
3. Borrado lógico (`deleted_at`) solo para entidades de configuración no transaccionales; documentos/movimientos confirmados no se borran.
4. Versionado optimista (`version` o `updated_at` + check) donde aplique.
5. Llaves únicas compuestas por tenant (`company_id`, `code`/`sku`).
6. Índices por `company_id`, `branch_id`, fechas y claves de búsqueda POS.

## 3. Tablas núcleo (resumen)

### Tenancy/Org
- `companies(id, name, tax_id, country_code, currency_code, timezone, status, created_at)`
- `branches(id, company_id, code, name, address, is_active)`
- `warehouses(id, company_id, branch_id, name, type)`
- `terminals(id, company_id, branch_id, warehouse_id, name, device_key, status)`
- `cash_registers(id, company_id, branch_id, terminal_id, name)`

### Identity
- `users(id, company_id NULL for platform, email, full_name, password_hash, status)`
- `roles(id, company_id, name, scope)`
- `permissions(id, code, description)`
- `role_permissions(role_id, permission_id)`
- `user_roles(user_id, role_id, company_id, branch_id NULL, terminal_id NULL)`
- `sessions(id, user_id, device_id, expires_at, revoked_at)`
- `audit_logs(id, company_id, actor_user_id, action, entity_type, entity_id, before_json, after_json, occurred_at, source, correlation_id)`

### Catalog
- `products(id, company_id, sku, name, product_type, uom_id, tax_profile_id, track_inventory, is_active)`
- `product_variants(id, company_id, product_id, variant_sku, attributes_json)`
- `product_barcodes(id, company_id, variant_id, barcode, is_primary)`
- `price_lists(id, company_id, name, currency_code)`
- `prices(id, company_id, price_list_id, variant_id, amount, valid_from, valid_to)`

### Sales
- `sales(id, company_id, branch_id, terminal_id, cash_session_id, customer_id NULL, sale_number, status, subtotal, discount_total, tax_total, total, currency_code, confirmed_at, origin_device_id, local_seq)`
- `sale_lines(id, company_id, sale_id, variant_id, description, qty, uom_id, unit_price, discount_amount, tax_amount, line_total)`
- `payments(id, company_id, sale_id, method, amount, currency_code, reference, status, received_at, idempotency_key)`
- `sale_returns(id, company_id, sale_id, return_number, status, reason, total, confirmed_at)`
- `sale_return_lines(id, company_id, sale_return_id, sale_line_id, qty, amount)`

### Inventory
- `inventory_movements(id, company_id, branch_id, warehouse_id, variant_id, movement_type, qty, uom_id, unit_cost NULL, source_type, source_id, reason, posted_at, posted_by, idempotency_key)`
- `stock_balances(id, company_id, branch_id, warehouse_id, variant_id, qty_on_hand, qty_reserved, updated_at)` (proyección)
- `inventory_transfers(id, company_id, from_warehouse_id, to_warehouse_id, status, requested_at, shipped_at, received_at)`
- `inventory_transfer_lines(id, transfer_id, variant_id, qty)`
- `stock_counts(id, company_id, warehouse_id, status, counted_at)`
- `stock_count_lines(id, stock_count_id, variant_id, expected_qty, counted_qty)`

### Customers/Finance
- `customers(id, company_id, name, tax_id, phone, credit_limit, balance, status)`
- `receivables(id, company_id, customer_id, sale_id, original_amount, balance, due_date, status)`
- `receivable_payments(id, company_id, receivable_id, amount, paid_at, method)`
- `cash_sessions(id, company_id, branch_id, cash_register_id, opened_by, opened_at, closed_by, closed_at, opening_amount, expected_amount, counted_amount, difference_amount, status)`
- `cash_movements(id, company_id, cash_session_id, type, amount, reason, reference_type, reference_id, occurred_at)`

### Fiscal
- `fiscal_profiles(id, company_id, tax_id, name, e_cf_enabled, dgii_env, certificate_ref)`
- `fiscal_sequences(id, company_id, branch_id NULL, doc_type, series, prefix, range_start, range_end, next_number, expires_at, status)`
- `fiscal_documents(id, company_id, sale_id NULL, return_id NULL, doc_type, ncf_encf, sequence_id, status, xml_hash, track_id, signed_at, submitted_at, accepted_at, rejection_reason, contingency_flag)`
- `fiscal_events(id, company_id, fiscal_document_id, event_type, payload_json, occurred_at, actor)`

### Sync
- `outbox_events(id, company_id, aggregate_type, aggregate_id, event_type, event_version, payload_json, occurred_at, source_device_id, correlation_id, causation_id, idempotency_key, status, published_at)`
- `inbox_events(id, company_id, event_id, source_device_id, received_at, processed_at, status, error)`
- `sync_cursors(id, company_id, device_id, last_acked_event_id, last_acked_at)`
- `sync_conflicts(id, company_id, entity_type, entity_id, conflict_type, local_payload, remote_payload, resolution_status, resolved_at)`

## 4. Integridad y constraints

- FKs dentro del mismo tenant cuando sea viable.
- Checks: montos >= 0 donde aplique; estados válidos; qty != 0 en movimientos.
- Unicidad: `(company_id, sku)`, `(company_id, barcode)`, `(company_id, sale_number)`, `(company_id, ncf_encf)`.
- `idempotency_key` único por origen/operación.

## 5. Índices recomendados (POS/operación)

- `sales(company_id, branch_id, confirmed_at desc)`
- `sale_lines(sale_id)`
- `payments(sale_id)`
- `inventory_movements(company_id, warehouse_id, variant_id, posted_at)`
- `product_barcodes(company_id, barcode)`
- `outbox_events(status, occurred_at)`
- `fiscal_documents(company_id, status, doc_type)`

## 6. Particionamiento/evolución

- PostgreSQL: particionar `audit_logs`, `outbox_events`, `inventory_movements` por tiempo cuando crezca.
- Archivar eventos procesados según política.
- Read models para reportes (materialized views/tablas de proyección).

## 7. Consideraciones SQLite local

- WAL mode, transacciones IMMEDIATE para escrituras críticas.
- Esquema compatible (subset) con central.
- Misma semántica de outbox/inbox e idempotency.
- Cuidar concurrencia de un solo escritor; usar cola interna.
