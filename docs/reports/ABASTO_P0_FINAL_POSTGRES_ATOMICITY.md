# ABASTO P0 Final Gate — PostgreSQL Atomicidad/Concurrencia

Fecha: 2026-03-12
HEAD: bf22b22 (código modificado localmente sin commit: fix atomicidad en purchases)

## Comandos
```bash
bash scripts/test_postgres_temp.sh
bash scripts/test_postgres_temp.sh tests/test_p0_atomicity_purchases.py tests/test_purchases.py tests/test_payables.py
bash scripts/test_postgres_temp.sh  # suite completa final
```

## Resultados
- Suite completa PG (final): **139 passed in 23.05s**
- Focal compras/payables atomicidad: **6 passed in 7.87s**

## Fix aplicado (integridad)
- `backend/apps/purchases/services.py`: se envolvió `receive_purchase_order` y `create_supplier_payment` en `transaction.atomic()` para evitar persistencia parcial ante fallo intermedio.

## Evidencia de atomicidad

| Escenario | Prueba | Resultado |
|---|---|---|
| Falla intermedia en confirmación de venta (boom movimiento caja) => rollback completo | `tests/test_p0_atomicity.py::test_sale_confirm_is_atomic_on_mid_failure` | PASS |
| Falla intermedia en recepción de compra (boom después de movimiento inventario, antes de payable) => rollback completo | `tests/test_p0_atomicity_purchases.py::test_goods_receipt_is_atomic_on_mid_failure` | PASS |
| Falla intermedia en pago a proveedor (boom movimiento caja) => rollback completo | `tests/test_p0_atomicity_purchases.py::test_supplier_payment_is_atomic_on_mid_failure` | PASS |
| Rollback bloque 16 | `test_block16_rollback.py` | PASS |

## Concurrencia (PG real)

| Escenario | Prueba | Resultado |
|---|---|---|
| Oversell prevenido (stock limitado) | `test_concurrency_postgres.py::test_inventory_oversell_prevented_concurrent` | PASS |
| Numeración venta concurrente | `test_sale_number_sequence_concurrent_same_company` | PASS |
| Idempotencia venta mismo key/payload concurrente | `test_idempotent_sale_confirm_concurrent_same_key_same_payload` | PASS |
| Una sola sesión caja abierta concurrente | `test_cash_open_concurrent_only_one_open_session` | PASS |
| Cierre caja concurrente | `test_cash_close_concurrent_only_one_wins` | PASS |
| Devolución concurrente no sobre-devuelve | `test_return_concurrent_same_qty_does_not_over_return` | PASS |
| Concurrencia inventario PG | `test_inventory_concurrency_postgres.py` (5 tests) | PASS |

## Invariantes verificados
- No oversell / no stock negativo.
- No venta/pago/movimiento parcial en falla de venta.
- No recepción parcial (receipt/lines/movimientos/stock/payable) en falla de recepción.
- No pago parcial (pago/allocación/entry/caja) en falla de pago proveedor.
- Idempotencia por key.
- Cierre/apertura caja consistente bajo concurrencia.

## Limitaciones
- Stress limitado (2 hilos).
- No se simuló caída de proceso/SIGKILL.
- Falta prueba de concurrencia específica de doble pago/recepción simultánea sobre misma entidad (idempotencia existe en diseño; no stress dedicado).

## Dictamen
**PASS PARCIAL** (atomicidad crítica demostrada en venta/recepción/pago proveedor + concurrencia clave en PG; falta stress alto y caída de proceso real).
