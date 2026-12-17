# BLOQUE 1.4 — Estado (Auditoría integridad transaccional backend)

Fecha: 2026-12-16  
Alcance: backend únicamente (sin frontend/Tauri). Sin commits/push.

## 1. Línea base (real)
- Comando: `cd backend && . .venv/bin/activate && pytest -q`
- Resultado baseline: **31 passed, 2 skipped**.

## 2. Auditoría realizada (código real)
Revisado:
- `backend/apps/sales/services.py` (`confirm_sale`, `void_sale`, `create_sale_return`, `_next_sale_number`)
- `backend/apps/sales/models.py`, `views.py`, `serializers.py`
- `backend/apps/cash/models.py`, `views.py`
- `backend/apps/inventory/models.py`, `services.py`
- migraciones Fase 1: `cash/0002_uniq_open_session.py`, `sales/0003_sale_idempotency_hash.py`, `sales/0004_sale_sequence.py`, `sales/0005_sale_returns.py`, `sales/0006_salereturn_hash.py`
- tests existentes + `tests/test_concurrency_postgres.py`
- CI `.github/workflows/ci.yml` (job PostgreSQL 16 presente)

## 3. Defectos encontrados y correcciones
1. **Carrera de idempotencia en `confirm_sale` (creación concurrente)**  
   - Riesgo: dos requests simultáneas con misma key nueva podían pasar el check previo y chocar en constraint unique, provocando `IntegrityError` no controlado (500) en vez de respuesta idempotente/conflicto controlado.  
   - Corrección: creación de `Sale` envuelta en `transaction.atomic()` (savepoint) + captura `IntegrityError` para recuperar venta existente y validar hash payload.
2. **`_next_sale_number` podía romper transacción en carrera de inicialización**  
   - Riesgo: `get_or_create()` con `IntegrityError` dentro de atomic deja transacción rota si no hay savepoint.  
   - Corrección: `get_or_create()` dentro de savepoint; en `IntegrityError` relee secuencia con lock.
3. **`void_sale` no bloqueaba sesión de caja**  
   - Riesgo: carrera cierre vs anulación podía registrar refund cash sobre sesión cerrada (estado inconsistente).  
   - Corrección: lock `select_for_update()` de `CashSession` antes de validar/reembolsar efectivo.
4. **`create_sale_return` no bloqueaba sesión de caja**  
   - Riesgo: carrera cierre vs devolución cash.  
   - Corrección: lock de `CashSession` y validación de estado OPEN.
5. **Devolución: falta de tope por efectivo disponible / tope total reembolsable**  
   - Riesgo: devolución en cash podía exceder efectivo cobrado en venta mixta; o exceder total reembolsable por redondeos/acumulados.  
   - Corrección: validación de `total_refund <= remaining_refundable` y `cash refund <= cash_paid - cash_refunded_previo` (por returns de la misma venta).
6. **Idempotencia devolución en carrera de creación**  
   - Riesgo: create concurrente podía chocar por unique y romper tx.  
   - Corrección: create en savepoint + recuperación por idempotency_key/hash.
7. **Idempotencia devolución (payload distinto)**  
   - Ya existía hash; se añadió prueba explícita.

## 4. Integridad de devoluciones (política documentada)
- Solo ventas `CONFIRMED` pueden devolverse.
- No se devuelve más cantidad que la vendida menos lo ya devuelto (lock de `SaleLine` + agregado).
- No se devuelve más dinero que el total vendible restante.
- Reembolso cash: solo si sesión OPEN (bloqueada) y solo hasta efectivo disponible de la venta.
- Reembolsos no-cash (CARD/TRANSFER/OTHER): **no se crea movimiento de caja ni se afirma reembolso externo confirmado**; queda trazado el `SaleReturn`/auditoría como operación interna. Limitación: no hay ledger por método no-cash para capar por método en pagos mixtos (queda como riesgo documentado).
- Idempotencia: misma key + mismo payload => devuelve retorno existente; payload distinto => 400.

## 5. Pruebas agregadas/modificadas
- `backend/tests/test_returns_hardening.py` (nuevo, 4 tests):
  - idempotencia devolución mismo payload
  - conflicto idempotencia devolución payload distinto
  - cash refund no puede exceder cash pagado en venta mixta
  - no se permite devolución sobre venta anulada
- `backend/tests/test_concurrency_postgres.py` (ampliado; ahora 6 tests, PG-only por `TEST_POSTGRES=1`):
  - numeración concurrente misma empresa
  - sobreventa concurrente (última unidad)
  - apertura concurrente misma caja (solo 1 OPEN)
  - devolución concurrente misma cantidad no sobre-devuelve
  - confirmación concurrente misma idempotency key/payload (1 sola venta)
  - cierre concurrente de sesión (solo 1 gana)

## 6. Validación ejecutada
- Baseline: `pytest -q` → **31 passed, 2 skipped**.
- Tras correcciones: `pytest -q` → **35 passed, 2 skipped**.
- Colección PG tests: `pytest --collect-only tests/test_concurrency_postgres.py` → **6 tests collected**.
- Pruebas PG reales: **NO EJECUTADAS** localmente (no hay PostgreSQL/psql/docker en entorno).

## 7. CI / PostgreSQL
- Workflow CI contiene job `backend-postgres` con servicio Postgres 16, migraciones, suite completa y ejecución explícita de `tests/test_concurrency_postgres.py` (configurado en bloques previos).
- Ejecución real en GitHub Actions: **BLOCKED** (no hay remoto/ejecución en este entorno).

## 8. Estado por requisito (Bloque 1.4)
| Requisito | Estado | Evidencia / nota |
|---|---|---|
| Auditoría transaccional crítica | PASS | revisión de services/models/views/migrations/tests |
| `atomic`/`select_for_update`/savepoints revisados | PASS | fixes en sale/sequence/return/void |
| Idempotencia ventas (misma key/payload) | PASS | tests existentes + hardening IntegrityError |
| Idempotencia ventas conflicto payload | PASS | test existente |
| Idempotencia ventas concurrente PG | BLOCKED | test preparado, no ejecutado en PG |
| Idempotencia devoluciones mismo payload | PASS | test nuevo |
| Idempotencia devoluciones payload distinto | PASS | test nuevo |
| Devoluciones no sobrepasan vendido | PASS | lógica lock sale line + tests local |
| Devoluciones concurrentes PG (misma cantidad) | BLOCKED | test preparado, no ejecutado en PG |
| Devolución sobre venta anulada bloqueada | PASS | test nuevo |
| Reembolso cash limitado a cash disponible | PASS | guard + test mixto |
| Reembolso externo no-cash no afirmado | PASS | no crea cash movement; trazabilidad por SaleReturn |
| Política pagos mixtos documentada | PARTIAL | cap cash implementado; falta cap por método no-cash |
| Caja: apertura única por caja | PASS | constraint DB + test + PG test preparado |
| Caja: cierre único/concurrente | PARTIAL/BLOCKED | lock en código; PG test preparado no ejecutado |
| Venta vs cierre caja | PASS parcial | ambos bloquean sesión; falta PG test específico |
| Inventario: ledger fuente de verdad + reconciliación | PASS | servicio reconcile + test |
| Sobreventa concurrente PG | BLOCKED | test preparado, no ejecutado en PG |
| Migraciones Fase 1 revisadas | PASS | presentes y aplicables en SQLite; compat PG esperada por modelos estándar |
| Suite local sin regresión | PASS | 35 passed, 2 skipped |
| Certificación PostgreSQL real | BLOCKED | sin PG local/CI ejecutado |

## 9. Riesgos abiertos
- Certificación PG real pendiente (concurrencia/idempotencia/race conditions).
- Pagos mixtos no-cash: falta cap granular por método y modelo de estado "reembolso externo solicitado/confirmado".
- Faltan más pruebas de rollback inyectado en puntos (pagos/caja/auditoría/secuencia).
- OpenAPI mantiene warnings (no bloqueante funcional, sí de contrato).
- `sale_number` puede tener huecos tras rollback (unicidad sí; no-gap no garantizado).

## 10. Conclusión del bloque
**Bloque 1.4: PARCIAL / BLOCKED para certificación de concurrencia PG.**  
Integridad local mejorada y sin regresión (35 passed, 2 skipped). No se certifica PostgreSQL real por falta de infraestructura/ejecución CI. No se cierra Fase 1.

## 11. Actualización ejecución PostgreSQL real (2026-12-16)
- PostgreSQL 16 local instalado y en ejecución (`16/main`, puerto 5432).
- Ejecución real (confirmada):
  - `pytest -q` con `TEST_POSTGRES=1` + DB PG → **41 passed in 7.87s** (0 skipped)
  - `pytest -q tests/test_concurrency_postgres.py` → **6 passed in 5.61s**
- Escenarios PG ejecutados (PASS):
  1. numeración concurrente misma empresa (sin duplicados)
  2. sobreventa concurrente (última unidad)
  3. apertura concurrente misma caja (solo 1 OPEN)
  4. devolución concurrente misma cantidad no sobre-devuelve
  5. confirmación concurrente misma idempotency key/payload (1 sola venta)
  6. cierre concurrente de sesión (solo 1 gana)
- Nota: esto resuelve el bloqueo de "ejecución PG real" para los escenarios preparados. No equivale a certificación total de Fase 1 (siguen PARTIAL permisos/contratos/historiales/reembolso mixto granular).

## 12. Verificación técnica de evidencia (Bloque 1.4.2)
- Configuración efectiva confirmada (sin exponer credenciales):
  - `DJANGO_SETTINGS_MODULE=config.settings.test`
  - `ENGINE=django.db.backends.postgresql`
  - `VENDOR=postgresql`
  - `NAME=colmadoos_test_db` (HOST 127.0.0.1, PORT 5432)
  - `TEST_POSTGRES_ENV=1`
  - `PG_VERSION=PostgreSQL 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1) on x86_64-pc-linux-gnu`
- Ejecuciones:
  - `pytest -q` → **41 passed in 7.86s** (0 skipped)
  - `pytest -q tests/test_concurrency_postgres.py -vv` → **6 passed in 5.64s**
- Confirmación de pruebas PG:
  - módulo marcado con `skipif(TEST_POSTGRES != '1')` (activo en esta ejecución)
  - 6/6 tests con `@pytest.mark.django_db(transaction=True)`
  - usan hilos + `Barrier` + `close_old_connections()` para conexiones/transacciones independientes por worker.
- No se observaron skips ni sustitución por SQLite en la evidencia.
- Conteo: la suite general (41) incluye los 6 tests PG; la corrida separada (6) es ejecución explícita del mismo subconjunto, no suma independiente.

## 13. Clasificación final
- **Concurrencia PostgreSQL (escenarios preparados): PASS** (evidencia real PG 16).
- **Suite general backend (entorno PG): PASS** (41 passed).
- **Bloque 1.4: COMPLETADO** (objetivo de auditoría/corrección/concurrencia PG preparada y ejecutada cumplido).
- **Fase 1: NO CERRADA** (riesgos residuales fuera del bloque: permisos/matriz exhaustiva, OpenAPI warnings, historial enriquecido, política reembolso mixto granular, más rollback inyectado).
