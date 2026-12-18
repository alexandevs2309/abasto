# ABASTO — Misión P0: Certificación y Diseño

- Fecha: 2026-03-13
- Rama/commit base: `main@67aaee4`
- Tipo: certificación técnica + auditoría/diseño (sin implementación de módulos comerciales ni transporte sync completo)

## 1. Resumen ejecutivo
- Se certificó P0-A: suite backend y pruebas de concurrencia ejecutadas contra **PostgreSQL real aislado** (93 passed, 0 failed, 0 skipped; incluye 11 concurrencia).
- Se confirmó que CI ya tenía job `backend-postgres` con service PostgreSQL, migraciones y ejecución de tests (incluye concurrencia explícita).
- Se diseñó P0-B (offline-first sync) sobre el outbox existente sin duplicarlo.
- Se diseñó P0-C (compras/proveedores, CxP, CxC evolución, gastos) y reportes/analítica con ADRs.
- No se implementó transporte sync, ni módulos comerciales, ni fiscal DGII, ni rediseño visual masivo.

## 2. Estado inicial
- Git: limpio (solo 6 reportes de auditoría previa sin rastrear, preservados).
- Auditoría previa: PASS PARCIAL. PG concurrencia bloqueada por auth runner local.
- Baseline ejecutado en esta misión (SQLite): 82 passed, 11 skipped.

## 3. Archivos inspeccionados (muestra)
- `AGENTS.md`, 6 reportes `docs/reports/ABASTO_AUDITORIA_*`.
- `backend/config/settings/{base,dev,test,prod}.py`, `.env.example`, `pytest.ini`, `manage.py`.
- `backend/apps/sync/{models.py,services.py}`, `backend/apps/sales/services.py`, `inventory/services.py`, `cash/*`, `customers/*`.
- `backend/tests/test_concurrency_postgres.py`, `test_inventory_concurrency_postgres.py`.
- `.github/workflows/ci.yml`, `desktop/src-tauri/src/main.rs`.

## 4. Cambios realizados (mínimos)
- **Nuevo:** `scripts/test_postgres_temp.sh` (reproduce PG tests en cluster temporal aislado; no toca credenciales/config del sistema).
- **Docs nuevos:** ADRs y reportes de misión (listados al final).
- **Docs actualizados (solicitado):** `ABASTO_ROADMAP_ESTRATEGICO.md`, `ABASTO_MATRIZ_BRECHAS.md`, `ABASTO_EVIDENCIA_AUDITORIA.md`.
- **Sin cambios** en lógica de negocio, modelos, migraciones, endpoints, frontend, dependencias, credenciales.

## 5. PostgreSQL y configuración

### Hallazgos
- `backend/.env.example` define `DB_USER/DB_PASSWORD/DB_NAME=colmadoos` (placeholders).
- `config/settings/test.py`: usa PostgreSQL cuando `TEST_POSTGRES=1` o `DB_ENGINE` es PostgreSQL; toma DB_* de entorno; DB de prueba separada `TEST.NAME=test_<DB_NAME>`.
- `pytest.ini`: `DJANGO_SETTINGS_MODULE=config.settings.test`.
- CI (`.github/workflows/ci.yml`): job `backend-postgres` ya existe con `postgres:16` service, `TEST_POSTGRES=1`, migraciones, `pytest -q` completo y `pytest -q tests/test_concurrency_postgres.py`.
- Bloqueo local previo: sistema PG (cluster 16 main online) requiere auth que no coincide con credenciales disponibles; no se modificó auth/usuarios/config del sistema.

### Reproducción segura usada
- Cluster temporal aislado en `/tmp/opencode/pgtest` (initdb, auth trust local, socket/port 55432, DB `abasto_test`).
- Sin modificar `/var/lib/postgresql`, sin cambiar usuarios/contraseñas.
- Script: `scripts/test_postgres_temp.sh`.

## 6. Pruebas ejecutadas (esta misión)

| Prueba | Entorno | Resultado |
|---|---|---:|
| `pytest -q` | SQLite (`config.settings.test`) | 82 passed, 11 skipped |
| `pytest -q tests/test_concurrency_postgres.py tests/test_inventory_concurrency_postgres.py` | PostgreSQL 16 real aislado (`TEST_POSTGRES=1`) | 11 passed |
| `pytest -q` (suite completa) | PostgreSQL 16 real aislado (`TEST_POSTGRES=1`) | 93 passed, 0 failed, 0 skipped |
| Verificación conexión | mismo entorno PG | `vendor=postgresql`, DB `abasto_test`, host `127.0.0.1`, port `55432` |

## 7. Resultados P0-A
- Concurrencia certificada: numeración de ventas, prevención sobreventa, sesión caja única concurrente, no sobre-devolución, idempotencia venta misma key, cierre caja race, inventario outs/ins/ajustes/idempotencia/manual-vs-sale.
- No se usó SQLite para certificar concurrencia.
- Base de pruebas separada (test DB creada por Django sobre DB aislada temporal).
- No se alteraron tests.

## 8. Diseño offline-first (P0-B)
- ADR: `docs/architecture/ADR_OFFLINE_FIRST_SYNC.md`.
- Conclusión: existe base outbox/inbox + enqueue idempotente + eventos en ventas/inventario/caja; falta transporte, device_id/sequence/cursor, ACK, reintentos, inbox apply, conflictos y pruebas de red.
- No se implementó transporte completo.

## 9. Diseño núcleo comercial (P0-C)
- ADRs: `ADR_PURCHASING_SUPPLIERS.md`, `ADR_ACCOUNTS_PAYABLE.md`, `ADR_CUSTOMER_CREDIT.md`, `ADR_EXPENSES.md`.
- Resumen: `docs/reports/ABASTO_DISENO_NUCLEO_COMERCIAL.md`.
- No se implementaron módulos.

## 10. Diseño de reportes
- ADR: `docs/architecture/ADR_REPORTING_ANALYTICS.md`.
- Hallazgo clave: `SaleLine` no guarda costo snapshot; margen realizado requiere migración aditiva.

## 11. Riesgos
- PG local del sistema sigue sin runner local por credenciales/config (mitigado con script temp y CI job).
- Sync incompleta: riesgo de pérdida/conflicto si se asume offline completo.
- Implementar compras/CxP sin idempotencia transaccional puede duplicar stock/dinero.
- Margen real no confiable sin costo histórico en línea de venta.

## 12. Limitaciones
- No se ejecutó Playwright en esta misión (evidencia previa existe).
- No se ejecutó `tauri build/dev` empaquetado.
- No se probó CI remoto (solo se inspeccionó configuración).
- No se hizo inspección visual humana en vivo.

## 13. Próximas dependencias
1. Merge/uso de script PG temporal o CI PG para certificación continua.
2. P0-B implementación mínima: device_id/sequence + push/pull/ack idempotente.
3. Migración aditiva `SaleLine.unit_cost` para reporting real.
4. P0-C implementación por orden: proveedores/recepciones -> CxP -> gastos -> CxC evolución.

## 14. Dictamen por bloque
- **P0-A PostgreSQL:** **PASS** (ejecución real PostgreSQL aislada, 93/93 pass, 11/11 concurrencia pass, reproducible).
- **P0-B arquitectura offline-first:** **PASS** (diseño completo y anclado a código existente; implementación pendiente por alcance).
- **P0-C diseño comercial:** **PASS** (ADRs + flujos + reglas + integración; implementación pendiente por alcance).
- **Reportes y analítica:** **PASS** (ADR con métricas/fuentes/gaps definido).
- **Roadmap:** **PASS** (actualizado con estado real P0-A y diseños).
- **Validación visual:** **PASS PARCIAL** (se mantuvo alcance no-masivo; no hubo inspección visual humana nueva, solo revisión de auditoría/prioridades).

**Dictamen general:** **PASS PARCIAL** (P0-A certificado; B/C/Diseño/roadmap listos; implementación sync/comercial/fiscal/desktop sigue pendiente por diseño/alcance).

## Entregables
- `scripts/test_postgres_temp.sh`
- `docs/architecture/ADR_OFFLINE_FIRST_SYNC.md`
- `docs/architecture/ADR_PURCHASING_SUPPLIERS.md`
- `docs/architecture/ADR_ACCOUNTS_PAYABLE.md`
- `docs/architecture/ADR_CUSTOMER_CREDIT.md`
- `docs/architecture/ADR_EXPENSES.md`
- `docs/architecture/ADR_REPORTING_ANALYTICS.md`
- `docs/reports/ABASTO_DISENO_NUCLEO_COMERCIAL.md`
- `docs/reports/ABASTO_MISION_P0_CERTIFICACION_Y_DISENO.md`
- Actualizados: `docs/reports/ABASTO_ROADMAP_ESTRATEGICO.md`, `docs/reports/ABASTO_MATRIZ_BRECHAS.md`, `docs/reports/ABASTO_EVIDENCIA_AUDITORIA.md`
