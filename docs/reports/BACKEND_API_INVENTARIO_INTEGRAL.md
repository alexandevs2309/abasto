# BACKEND — API de inventario y movimientos (integral)

Fecha: 2026-12-16  
Alcance: backend Django/DRF (modelos/servicios/endpoints/tests/docs). **Sin cambios frontend. Sin commits/push.**

## 1. Auditoría inicial
- Leídos: `AGENTS.md`, docs de arquitectura/DB/offline/sync/fiscal, reportes UI-2.0/2.0.1/2.1/2.2.
- Inspeccionado: `backend/apps/inventory/*`, `sales/services.py` y modelos/serializers/views, `cash`, `catalog`, `tenancy`, `identity`, `audit`, `core/permissions.py`, `config/urls.py`, settings, tests existentes.
- Hallazgos:
  - `InventoryMovement` ya existía con tipos `IN/OUT/SALE/RETURN/ADJUSTMENT`, quantity decimal(12,3) signed, `idempotency_key` unique por company (condicional), `created_by`, `reference_type/reference_id`, `note`, índices.
  - Ventas ya creaban movimientos `SALE` (negativos) y anulaciones/devoluciones `RETURN` (positivos) con actualización atómica de `Product.stock_qty` (`F()`), `select_for_update` y reconciliación interna.
  - No existía API REST de inventario (sin serializers/views/urls).
  - Reconciliación existía como servicio + command (`reconcile_inventory`).

## 2. Diseño de arquitectura
- Se mantuvo el diseño existente: **ledger de movimientos inmutable + proyección `Product.stock_qty`**.
- Servicio transaccional `create_manual_movement()` en `apps.inventory.services` (autoridad de reglas).
- Endpoint DRF para lectura/creación manual; update/delete bloqueados.
- Sin cambios de modelo/migración (campos requeridos ya presentes).

## 3. Decisiones de negocio
- **Semántica quantity** (consistente con sistema actual): delta firmado almacenado.
  - `IN`: request quantity > 0, se almacena +qty.
  - `OUT`: request quantity > 0, se almacena -qty.
  - `ADJUSTMENT`: request quantity != 0 (firmado). Positivo incrementa, negativo decrementa. **Motivo (`note`) obligatorio**.
- `SALE` y `RETURN` **rechazados** en API manual (solo flujos de ventas/devoluciones/anulación).
- Productos inactivos o con `track_inventory=False`: rechazados para movimiento manual.
- Stock negativo prohibido (validación dentro de transacción con fila de producto bloqueada).
- Idempotencia por `(company, idempotency_key)`: misma clave + mismo payload => devuelve movimiento original; misma clave + payload distinto => 400.

## 4. Modelos y migraciones
- **Sin migraciones nuevas**. Se reutilizó `InventoryMovement` existente.
- Restricción existente aprovechada: `uniq_inventory_movement_idempo_company`.

## 5. Endpoints implementados
Base: `/api/v1/inventory-movements/`

### GET `/api/v1/inventory-movements/`
- Lista paginada (DRF PageNumberPagination), orden `-created_at`.
- Filtros: `company`, `branch`, `product`, `sku`, `movement_type`, `created_by`, `reference_type`, `reference_id`, `date_from`, `date_to`.
- Scope: solo empresas del usuario (superuser ve todo).
- Expone: ids, company/branch/product, sku/nombre, tipo, cantidad, unit_cost, referencia, note, created_by/username, idempotency_key, created_at.

### POST `/api/v1/inventory-movements/`
- Crea movimiento manual (`IN|OUT|ADJUSTMENT`).
- Body: `{company, branch, product, movement_type, quantity, note?, reference_type?, reference_id?, idempotency_key}`.
- Respuesta 201 con movimiento + `resulting_stock`.
- Rechaza `SALE`/`RETURN`.

### GET `/api/v1/inventory-movements/{id}/`
- Detalle (scoped).

### PUT/PATCH/DELETE
- Bloqueados (movimientos inmutables).

## 6. Matriz de permisos

| Acción | Owner | Admin | Supervisor | Cashier | No miembro / anónimo |
|---|---:|---:|---:|---:|---:|
| Listar/consultar movimientos (empresa propia) | Sí | Sí | Sí | Sí (lectura scoped) | No (401/404/403) |
| Crear IN/OUT/ADJUSTMENT | Sí | Sí | Sí | No (403) | No |
| SALE/RETURN manual | No | No | No | No | No |
| Editar/eliminar movimiento | No | No | No | No | No |

Notas: validación de membresía activa en empresa/sucursal + `user_has_company_role` para escritura. Superuser permitido por patrón existente.

## 7. Idempotencia
- Clave requerida (`idempotency_key`).
- Hash de payload canónico para detectar reuso con payload distinto.
- Lookup con `select_for_update` + savepoint/`IntegrityError` para carrera concurrente.
- Misma clave/payload: retorna movimiento existente (sin duplicar ni alterar stock).
- Distinta payload: 400.

## 8. Concurrencia
- `@transaction.atomic` + `select_for_update()` sobre `Product` al mutar stock.
- Validación de stock negativo dentro de la misma transacción.
- Actualización de proyección con `F('stock_qty') + delta` tras crear movimiento.
- Pruebas PG escritas para: OUT vs OUT (sin oversell), IN concurrentes, ajustes concurrentes, misma idempotencia concurrente, OUT manual vs venta concurrente.
- **Ejecución real PG en este entorno: BLOQUEADA** (ver sección 12).

## 9. Auditoría
- `log_action` en creación manual: `inventory.movement.manual` con tipo, cantidad delta, producto, sucursal, stock resultante, idempotency_key, referencia.
- Reconciliación mantiene auditoría existente (`inventory.reconciled`).
- Movimientos no editables/no eliminables por API.

## 10. Reconciliación
- Reutilizado `reconcile_product_stock/company_inventory` existente.
- Existencia esperada = `SUM(InventoryMovement.quantity)` por producto/empresa.
- `--fix` reconstruye proyección (`Product.stock_qty`) de forma explícita y auditada; no crea movimientos ficticios ni altera historial.

## 11. Pruebas ejecutadas y resultados
### SQLite (ejecutadas)
- `pytest -q tests/test_inventory_api.py tests/test_inventory_api_more.py` → **14 passed**.
- `pytest -q` (suite completa) → **57 passed, 11 skipped** (los 11 skipped son PG-marked por diseño).

Cobertura nueva (SQLite):
- IN/OUT/ADJUSTMENT correcto, ajuste requiere motivo, ajuste negativo.
- Rechazo stock insuficiente, producto inactivo/no track, cantidades inválidas.
- Rechazo SALE/RETURN manual.
- No autenticado, cashier sin permiso de escritura, lectura permitida.
- Aislamiento cross-company, sucursal ajena.
- Idempotencia misma clave/mismo payload y conflicto payload distinto.
- Listado/filtros/orden.

### PostgreSQL (intento real)
- Comando intentado (sin exponer secretos): `DJANGO_SETTINGS_MODULE=config.settings.test TEST_POSTGRES=1 DB_ENGINE=django.db.backends.postgresql DB_NAME=colmadoos_test DB_USER=colmadoos DB_HOST=127.0.0.1 DB_PORT=5432 pytest -q tests/test_inventory_concurrency_postgres.py`
- Resultado: **ERROR de conexión/autenticación** (`password authentication failed` para credenciales por defecto). No se disponía de credenciales PG reales en entorno/archivos del repo (solo `.env.example`).

## 12. Evidencia PostgreSQL
- **No completada en esta ejecución** por bloqueo de credenciales/entorno PG.
- Evidencia disponible: pruebas de concurrencia PG escritas y listas:
  - `backend/tests/test_inventory_concurrency_postgres.py` (5 tests).
  - existente `backend/tests/test_concurrency_postgres.py` (6 tests) sigue presente.
- Para certificación: ejecutar con credenciales PG válidas:
  - `DJANGO_SETTINGS_MODULE=config.settings.test TEST_POSTGRES=1 DB_ENGINE=django.db.backends.postgresql DB_NAME=<db> DB_USER=<user> DB_HOST=127.0.0.1 DB_PORT=5432 DB_PASSWORD=<secret> pytest -q tests/test_inventory_concurrency_postgres.py tests/test_concurrency_postgres.py`

## 13. Compatibilidad con ventas y devoluciones
- No se modificó lógica de ventas/devoluciones/anulación/caja.
- Suite completa existente pasó en SQLite (incluye sales flow, returns, void, idempotency, reconcile, RBAC, tenancy).
- La API manual rechaza `SALE/RETURN` para evitar bypass.

## 14. Documentación actualizada
- Schema DRF Spectacular generado (`manage.py spectacular --file /tmp/opencode/schema.yml`) con advertencias/errores preexistentes del proyecto; la nueva vista solo generó warning de tipo ya común (`id` untyped).
- Este reporte documenta contrato, semántica y limitaciones.

## 15. Limitaciones y riesgos
- PG concurrency real no ejecutada por falta de credenciales (bloqueante para PASS completo).
- No hay campo `resulting_stock` persistido en movimiento; se calcula/devuelve al crear y se puede derivar por consulta de producto.
- Filtros de fecha aceptan ISO/date; parsing tolerante.
- `unit_cost` en movimiento manual usa costo actual del producto (snapshot simple).
- No se agregó endpoint de reconciliación por API (existe command/servicio); operación sensible queda fuera de API pública.

## 16. Certificación PostgreSQL (actualización)
- Concurrencia PG (nuevas + existentes): `tests/test_inventory_concurrency_postgres.py tests/test_concurrency_postgres.py` → **11 passed**.
- Suite completa en PostgreSQL real (`TEST_POSTGRES=1`, DB PostgreSQL): `pytest -q` → **68 passed, 0 skipped**.
- Verificaciones solicitadas:
  - 5 pruebas PG nuevas: PASS.
  - Concurrencia movimiento manual vs venta: PASS (`test_manual_out_concurrent_with_sale_prevents_negative_stock`).
  - Idempotencia bajo concurrencia: PASS (`test_concurrent_same_idempotency_key_same_payload_single_movement`, y pruebas de idempotencia existentes).
  - Sin stock negativo por carrera: PASS (invariantes verificadas en tests PG de oversell/OUT concurrente).
  - Sin inconsistencias InventoryMovement vs Product.stock_qty: PASS por invariantes transaccionales + reconciliación existente + suite PG verde.
  - Suite completa en PostgreSQL: PASS (68 passed).
- Credenciales PG usadas localmente para ejecución; no registradas en este reporte.

## 17. Dictamen
**PASS (certificación PostgreSQL completada para este bloque).**

No se ampliaron funcionalidades. Bloque limitado a certificación/ auditoría final de inventario.
