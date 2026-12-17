# Bloque 1.2 — Consolidación integridad transaccional (backend)

Fecha: 2026-12-16

## Línea base real
- `pytest -q`: **29 passed, 2 skipped** (antes de cambios de este bloque).
- Entorno: sin PostgreSQL/psql/docker local.

## Auditoría (hallazgos)
- `confirm_sale`: usa `transaction.atomic()`, bloquea sesión y productos con `select_for_update()`, valida estado caja antes/después de lock. OK base.
- `SaleSequence`: reemplazado MAX/count (ADR-0008) pero `get_or_create` podía tener carrera en creación inicial.
- `CashSession`: había protección lógica por lock de cash register, pero **faltaba constraint DB** para una sola sesión OPEN por caja.
- `close_session`: bloquea sesión y recalcula; confirma serialización con ventas por lock de sesión (misma fila).
- Idempotencia: constraint unique por empresa + hash payload; falta evidencia concurrente PG.

## Correcciones aplicadas
- `backend/apps/sales/services.py`: `_next_sale_number` endurecido contra carrera de creación inicial (`IntegrityError` -> relectura con lock).
- `backend/apps/cash/models.py`: `UniqueConstraint` condicional `uniq_open_cash_session_per_register` (una sesión OPEN por cash_register).
- `backend/apps/cash/views.py`: maneja `IntegrityError` en apertura de caja como conflicto seguro.
- Migración: `cash/0002_uniq_open_session.py`.
- Test: `backend/tests/test_cash_integrity.py` (constraint DB rechaza segunda sesión OPEN).

## Verificación local
- `pytest -q` → **30 passed, 2 skipped**.
- Skips: 2 tests PostgreSQL (`TEST_POSTGRES!=1`).

## PostgreSQL real
- **BLOCKED** (no hay PG/docker local).
- CI preparado (`.github/workflows/ci.yml`, job `backend-postgres`).
- Pruebas PG preparadas: numeración concurrente, sobreventa concurrente (threads, conexiones independientes, `transaction=True`).

## Matriz requerida (estado)
| Escenario | Estado | Nota |
|---|---|---|
| Primera secuencia creada simultáneamente | BLOCKED | Código endurecido; falta corrida PG real concurrente |
| Dos ventas misma clave | PASS parcial | test idempotencia local; falta concurrencia PG |
| Misma clave payload diferente | PASS | test local |
| Dos ventas compiten por última unidad | BLOCKED | lógica/select_for_update; falta corrida PG real |
| Venta y cierre simultáneos | BLOCKED | ambos bloquean sesión; falta prueba PG real |
| Dos cierres simultáneos | BLOCKED | falta prueba específica |
| Dos aperturas simultáneas | PASS parcial | constraint DB + test local; falta corrida PG concurrente |
| Fallo después de crear venta | PASS parcial | rollback inyectado (punto inventario) |
| Fallo después de pagos | BLOCKED | falta inyección en ese punto |
| Fallo después de inventario | PASS | test existente |
| Fallo después de caja | BLOCKED | falta inyección en ese punto |
| Empresa A intenta usar recursos de B | PASS parcial | tests existentes |
| Reconciliación de stock | PASS | servicio + test |

## Riesgos abiertos
- Sin evidencia PG real no hay certificación de concurrencia.
- Posibles deadlocks multi-producto (orden de lock por lista de IDs no normalizado explícitamente).
- Falta cobertura de rollback en todos los puntos pedidos.
- `sale_number` mantiene unicidad, pero huecos por rollback son posibles (aceptable si se documenta; unicidad sí requerida).
