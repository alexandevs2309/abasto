# Fase 1 — Certificación Backend (consolidación)

Fecha: 2026-12-16  
Estado: **NO CERTIFICADA PARA CIERRE** (parcial/bloqueado)

## 1. Línea base real
- Comando: `cd backend && .venv/bin/activate && pytest -q`
- Resultado baseline (SQLite/local): **31 passed, 2 skipped**.
- Resultado final (SQLite/local, Bloque 1.4): **35 passed, 2 skipped**.
- Resultado certificación PostgreSQL real (2026-12-16, PG 16 local, TEST_POSTGRES=1): **41 passed, 0 skipped**.
- Concurrencia PG explícita: `pytest -q tests/test_concurrency_postgres.py` → **6 passed**.

## 2. Capacidades (estado)
| Capacidad | Estado | Evidencia |
|---|---|---|
| Tenancy/usuarios/membresías/roles base | PASS parcial | tests RBAC/aislamiento existentes |
| Catálogo productos/categorías | PASS parcial | CRUD + tests scope |
| Caja (terminal, caja, sesión open/close) | PASS parcial | API + constraint OPEN única + tests |
| Venta confirmada transaccional | PASS parcial | `confirm_sale` atomic + tests |
| Idempotencia ventas (misma key/payload) | PASS | tests |
| Conflicto idempotencia ventas (payload distinto) | PASS | test |
| Secuencia venta por empresa | PASS parcial | `SaleSequence` + lock + migración + test; PG real bloqueado |
| Anulación compensatoria | PASS parcial | void + movimientos refund/return + tests |
| Devolución parcial/total | PASS parcial | `SaleReturn` + endpoint + test básico |
| Idempotencia devolución/conflicto payload | PASS parcial | hash+lock implementado; falta prueba dedicada |
| Inventario ledger + reconciliación | PASS | servicio reconcile + test |
| Auditoría operaciones críticas | PASS parcial | logs en confirm/void/return/cash |
| OpenAPI/contratos | PARTIAL | genera con warnings |
| Concurrencia PostgreSQL real (escenarios preparados) | PASS (evidencia local PG 16) | `41 passed, 0 skipped`; `6 passed` en `tests/test_concurrency_postgres.py` con `TEST_POSTGRES=1` |
| Aislamiento empresarial/sucursal completo | PARTIAL | hay tests; falta matriz exhaustiva |
| Historial caja/ventas enriquecido | PARTIAL | endpoints básicos existen |

## 3. Auditoría/correcciones clave
- Secuencia ventas: reemplazo MAX/count por `SaleSequence` con lock (ADR-0008); hardening carrera inicial.
- Caja: constraint DB para una sola sesión OPEN por caja.
- Void: coherencia cash refund / sesión cerrada; pagos marcados VOIDED; no afirma reembolso externo.
- Returns: modelo+servicio+endpoint; validación sobre-devolución; idempotencia por hash.
- Reconciliación: proyección vs movimientos, reconstrucción auditada sin movimientos artificiales.

## 4. Migraciones (Fase 1 recientes)
- `cash/0002_uniq_open_session.py`
- `sales/0003_sale_idempotency_hash.py`
- `sales/0004_sale_sequence.py`
- `sales/0005_sale_returns.py`
- `sales/0006_salereturn_hash.py`

## 5. Contratos/endpoints relevantes
- Auth: `/api/v1/auth/login/`, `/api/v1/auth/me/`
- Caja: `/api/v1/cash-registers/`, `/api/v1/cash-sessions/`, `open/`, `{id}/close/`
- Ventas: `/api/v1/sales/confirm/`, `/api/v1/sales/{id}/void/`, `/api/v1/sales/{id}/returns/`, `/api/v1/sales/`
- Inventario/catálogo: `/api/v1/products/`, `/api/v1/categories/`
- Docs: `/api/v1/schema/`, `/api/v1/docs/`

## 6. Pruebas/validación
- Ejecutado: `pytest -q` → 31 passed, 2 skipped.
- No ejecutado: concurrencia PG real (skipped por `TEST_POSTGRES!=1`).
- OpenAPI: `manage.py spectacular --file /tmp/schema.yml` genera con warnings.

## 7. Riesgos/limitaciones
- Concurrencia PG real: **evidencia PASS en 6 escenarios preparados** (no cubre todos los escenarios posibles de carga/producción).
- Falta política completa de reembolso mixto y representación de reembolso externo pendiente/confirmado.
- Falta matriz formal de permisos y pruebas negativas exhaustivas.
- Historiales y OpenAPI requieren limpieza/ampliación.
- `sale_number` unicidad protegida; huecos posibles tras rollback (aceptable si no se exige secuencia sin huecos).
- Faltan más pruebas de rollback inyectado en puntos (pagos/caja/auditoría/secuencia).

## 8. Recomendación
**No cerrar Fase 1 automáticamente.** Backend con integridad transaccional base y certificación PG de escenarios preparados en PASS, pero quedan ítems PARTIAL (permisos/contratos/historiales/reembolso mixto granular) antes de cierre formal.

## 9. Actualización Bloque 1.4 (2026-12-16)
- Baseline verificada: **31 passed, 2 skipped**.
- Resultado final local: **35 passed, 2 skipped**.
- Fixes: savepoint/IntegrityError para idempotencia concurrente en venta y devolución; lock de sesión de caja en void/return; caps de reembolso (total/cash disponible).
- Pruebas nuevas: 4 locales (`test_returns_hardening.py`) + 4 PG adicionales (total 6 en `test_concurrency_postgres.py`, recolectadas).
- PG real: **BLOCKED** inicialmente (sin PG local). Luego ejecutado tras instalación PG 16 local.

## 10. Actualización certificación PostgreSQL real (2026-12-16)
- Entorno: PostgreSQL 16 local (`16/main`, puerto 5432), driver `psycopg/psycopg-binary 3.3.10`.
- Comandos:
  - `export DJANGO_SETTINGS_MODULE=config.settings.test TEST_POSTGRES=1 DB_ENGINE=django.db.backends.postgresql DB_NAME=colmadoos_test_db DB_USER=colmadoos_test DB_HOST=127.0.0.1 DB_PORT=5432 DB_PASSWORD=...`
  - `python manage.py migrate --noinput` (OK)
  - `pytest -q` → **41 passed in 7.87s**
  - `pytest -q tests/test_concurrency_postgres.py` → **6 passed in 5.61s**
- Resultado: escenarios PG preparados **PASS**.
- Estado global: **NO CERTIFICADA PARA CIERRE DE FASE 1** (quedan PARTIAL no-concurrencia), pero el bloqueo de concurrencia PG de escenarios preparados queda **resuelto con evidencia**.

## 11. Verificación Bloque 1.4.2 (evidencia técnica)
- Confirmado motor real: PostgreSQL 16.16 (`django.db.backends.postgresql`, vendor postgresql), `TEST_POSTGRES=1`.
- Suite general (PG): **41 passed, 0 skipped**.
- Suite concurrencia PG explícita: **6 passed** (mismo subconjunto incluido en los 41).
- Tests PG usan `transaction=True` + hilos/Barrier/`close_old_connections`.
- Clasificación: **Concurrencia PostgreSQL = PASS (escenarios preparados)**. **Suite general = PASS**. **Bloque 1.4 = COMPLETADO**. **Fase 1 = NO CERRADA**.

## 12. Consolidación Bloques 1.5–1.8 (2026-12-16)
- Suite PG real final: **47 passed, 0 skipped**.
- Concurrencia PG: **6 passed**.
- 1.5 Seguridad/aislamiento: PARCIAL (fix scope tenant en cash close/open + tests negativos).
- 1.6 Rollback/resiliencia: PARCIAL (3 puntos inyectados en confirm_sale).
- 1.7 Devoluciones/reembolsos: PARCIAL (guards + no cash movement en refund no-cash; falta estado reembolso externo).
- 1.8 OpenAPI/historiales: PARTIAL (genera con warnings; historiales básicos existen).
- **Certificación final Fase 1: NO CERRADA.** Requiere decisión humana y remediación de parciales.
