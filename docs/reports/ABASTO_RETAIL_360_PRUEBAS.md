# ABASTO Retail 360 — Pruebas y Evidencia

Fecha: 2026-03-12
HEAD: `bf22b22` (main)

## Pruebas ejecutadas (evidencia real)

| Área | Comando | Resultado | Nota |
|---|---|---|---|
| Backend suite (Django/pytest) | `cd backend && .venv/bin/activate && DJANGO_SETTINGS_MODULE=config.settings.dev python -m pytest -q` | **99 passed, 11 skipped** (ejecución previa en esta sesión, post-cambios) / ejecución repetida lanzada durante auditoría | Skips corresponden a pruebas marcadas para Postgres/concurrencia cuando no hay DB Postgres configurada |
| Aislamiento tenant crítico | `pytest -q tests/test_api_tenant_isolation.py tests/test_tenant_isolation_critical.py tests/test_branch_security.py` | **8 passed** | Incluye nueva prueba `test_tenant_isolation_critical.py` |
| Frontend build | `cd frontend && npm run build` | **PASS** | Angular build producción |
| Tauri/Rust | `cd desktop/src-tauri && cargo check` | **PASS** | Compila (`Finished dev profile`) |

## Cobertura funcional observada por pruebas existentes

- Auth/RBAC/capacidades/roles.
- Aislamiento multiempresa (API) y seguridad por sucursal.
- Ventas: numeración, idempotencia, devoluciones/reembolsos.
- Caja: integridad open/close/movimientos.
- Inventario: API, idempotencia, concurrencia (parcial; Postgres marcado skip sin DB), reconciliación.
- Compras/proveedores/recepciones/CxP.
- Gastos.
- Clientes.
- Sync outbox/API.

## No ejecutado / no verificable en esta sesión

- E2E UI (Playwright/Cypress): no hay suite configurada ejecutada.
- Pruebas manuales visuales en Tauri/desktop real: no ejecutadas (entorno sin sesión GUI controlada por agente).
- Concurrencia real en PostgreSQL: pruebas existen pero skip sin `POSTGRES_TEST`/DB temporal; se dispone de `scripts/test_postgres_temp.sh` pero no se ejecutó en esta pasada.
- Carga/rendimiento (k6/locust): no existe evidencia.
- Impresión térmica/periféricos reales: no verificable.
- Fiscal DGII/e-CF: no verificable (no implementado).

## Riesgos de prueba

- Muchas validaciones de aislamiento son de listado/alcance básico; faltan pruebas de **create/update cross-company IDOR** por payload en todos los módulos.
- Falta prueba E2E de flujo completo POS->ticket->caja->inventario.
- SQLite no certifica concurrencia productiva.
