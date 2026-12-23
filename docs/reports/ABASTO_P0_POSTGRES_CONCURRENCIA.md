# ABASTO P0 — PostgreSQL / Concurrencia

Fecha: 2026-03-12
HEAD: bf22b22

## Ejecución
- Script inspeccionado: `scripts/test_postgres_temp.sh` (usa initdb temporal, puerto 55432, cleanup trap, sin tocar config sistema).
- Comando: `bash scripts/test_postgres_temp.sh`
- Resultado: **110 passed in 19.72s**

## Escenarios cubiertos (evidencia por pruebas existentes)

| Escenario | Prueba | Resultado |
|---|---|---|
| Concurrencia número de venta misma empresa | `test_concurrency_postgres.py::test_sale_number_sequence_concurrent_same_company` | PASS |
| Oversell prevenido (stock limitado) | `test_concurrency_postgres.py::test_inventory_oversell_prevented_concurrent` | PASS |
| Solo una sesión de caja abierta concurrente | `test_concurrency_postgres.py::test_cash_open_concurrent_only_one_open_session` | PASS |
| Devolución concurrente no sobre-devuelve | `test_concurrency_postgres.py::test_return_concurrent_same_qty_does_not_over_return` | PASS |
| Idempotencia venta mismo key/payload concurrente | `test_concurrency_postgres.py::test_idempotent_sale_confirm_concurrent_same_key_same_payload` | PASS |
| Cierre de caja concurrente solo uno gana | `test_concurrency_postgres.py::test_cash_close_concurrent_only_one_wins` | PASS |
| Concurrencia inventario (PG) | `test_inventory_concurrency_postgres.py` | PASS |
| Atomicidad/rollback bloque 16 | `test_block16_rollback.py` | PASS |
| Integridad caja | `test_cash_integrity.py` | PASS |
| Idempotencia ventas/returns/sync | `test_sales_*`, `test_returns*`, `test_sync_api.py` | PASS |

## Hallazgos
- No se observaron fallos en PostgreSQL temporal.
- Las pruebas cubren los escenarios críticos solicitados.
- Limitación: no se ejecutó carga alta (solo concurrencia de 2 hilos por caso) ni pruebas de red/caída real de proceso.

## Dictamen
**PASS PARCIAL** (escenarios críticos cubiertos en PG temporal; falta carga/stress y fallo de proceso real).
