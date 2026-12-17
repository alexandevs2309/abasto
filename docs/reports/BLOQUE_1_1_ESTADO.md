# Bloque 1.1 — PostgreSQL real / concurrencia / rollback

Fecha: 2026-12-16

## Línea base
- `pytest -q` local (SQLite): **29 passed, 1 skipped**.

## Auditoría
- `SaleSequence` agregado (ADR-0008) para reemplazar `MAX/count`.
- `confirm_sale` usa `transaction.atomic()` + `select_for_update()` sobre sesión y productos.
- Idempotencia por `(company, idempotency_key)` con hash de payload.

## Cambios realizados
- CI actualizado (`.github/workflows/ci.yml`): job `backend-postgres` con servicio PostgreSQL 16, migraciones, suite completa y ejecución explícita de `tests/test_concurrency_postgres.py`.
- `config/settings/test.py`: soporta PostgreSQL por env (`TEST_POSTGRES=1` / `DB_ENGINE`).
- `tests/test_concurrency_postgres.py`: reemplazado placeholder por pruebas reales de concurrencia (threads + conexiones independientes, `transaction=True`):
  - numeración concurrente misma empresa (sin duplicados)
  - prevención de sobreventa concurrente (1 éxito, stock final 0)

## Ejecución
- Local SQLite: **29 passed, 2 skipped**.
- PostgreSQL real en este entorno: **BLOCKED** (no hay psql/docker/servicio PG instalado).
- Workflow CI preparado para evidencia real en GitHub Actions; **no ejecutado** aquí (sin push/acceso a ejecución remota).

## Criterios
- PostgreSQL CI: BLOCKED (workflow preparado, ejecución real pendiente).
- Secuencia concurrente: BLOCKED en ejecución real; código/prueba preparados.
- Inicialización simultánea: BLOCKED en ejecución real.
- Unicidad: PASS parcial (constraint unique company+sale_number y OneToOne sequence; falta evidencia PG concurrente).
- Inventario concurrente: BLOCKED en ejecución real.
- Caja concurrente: BLOCKED (no implementada prueba específica PG).
- Idempotencia concurrente: BLOCKED en ejecución real.
- Rollback: PASS parcial (inyección en punto de inventario).
- Regresión: PASS (suite local).
- Documentación: PASS parcial.

## Riesgos
- Sin evidencia PG real no se puede declarar cierre de concurrencia.
- Posibles deadlocks en ventas multi-producto no probados.
- Faltan pruebas de rollback en más puntos (pago/caja/auditoría/secuencia).
