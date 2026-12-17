# FASE 1 — Estado Final (técnico, honesto)

Fecha: 2026-12-16  
Estado: **NO CERRADA** (pendiente aprobación humana y varios criterios)

## 1. Línea base verificada
- Pruebas iniciales en esta continuación: `22 passed`.
- Stack verificado: Django/DRF + Angular + Tauri skeleton + SQLite dev.
- Apps existentes: core, tenancy, identity, audit, sync, catalog, cash, inventory, sales.

## 2. Cambios implementados en esta continuación
### Backend
- **Idempotencia reforzada**: `Sale.idempotency_hash` + rechazo si misma key con payload diferente (`400`).
- **Anulación compensatoria**: `POST /api/v1/sales/{id}/void/` (solo owner/admin, venta confirmada, motivo requerido).
  - Marca venta `VOIDED`.
  - Crea movimientos inventario `RETURN` compensatorios.
  - Crea movimiento de caja `REFUND` para pagos cash.
  - Registra auditoría `sale.voided`.
- Migración: `sales/0003_sale_idempotency_hash`.

### Frontend
- POS Angular conectado a API real (reemplazo de demo):
  - login
  - bootstrap/selección de sucursal-terminal-caja
  - apertura de caja
  - búsqueda de productos
  - carrito (cantidad/descuento/quitar)
  - pagos mixtos (cash/card/transfer)
  - confirmación real de venta (`/api/v1/sales/confirm/`)
  - historial de ventas
- Build de frontend: OK.

### Tauri
- PoC B ya validado previamente (login/me 200 desde webview).
- CORS dev ajustado para webview.

## 3. Endpoints principales (estado actual)
- Auth: `/api/v1/auth/login/`, `/api/v1/auth/me/`
- Tenancy: `/api/v1/companies/`, `/api/v1/branches/`, `/api/v1/users/`, `/api/v1/memberships/`
- Catálogo: `/api/v1/categories/`, `/api/v1/products/`
- Caja: `/api/v1/terminals/`, `/api/v1/cash-registers/`, `/api/v1/cash-sessions/`, `/api/v1/cash-sessions/open/`, `/api/v1/cash-sessions/{id}/close/`
- Ventas: `/api/v1/sales/`, `/api/v1/sales/{id}/`, `/api/v1/sales/confirm/`, `/api/v1/sales/{id}/void/`
- Auditoría/OpenAPI: `/api/v1/audit-logs/`, `/api/v1/schema/`, `/api/v1/docs/`

## 4. Pruebas ejecutadas (evidencia)
Comandos:
```bash
cd backend && . .venv/bin/activate && pytest -q
cd frontend && npm run build
```
Resultados:
- Backend: **24 passed**.
- Frontend: **build OK**.

Cobertura nueva relevante:
- flujo venta cash end-to-end
- idempotencia misma key/mismo payload (sin duplicar)
- conflicto idempotencia misma key/payload distinto (rechazado)
- rechazo sin caja abierta
- rechazo pago insuficiente
- aislamiento cross-company
- pago mixto
- stock insuficiente
- anulación compensatoria (restock + movimiento return + estado VOIDED)

## 5. Criterios (PASS/FAIL/BLOCKED)
1. POS Angular opera contra backend real — **PASS (parcial/demo funcional)**.
2. Buscar productos y carrito — **PASS**.
3. Confirmar ventas reales — **PASS**.
4. Métodos de pago implementados — **PASS (cash/card/transfer)**.
5. Pagos mixtos — **PASS**.
6. Caja abrir/cerrar desde UI — **PASS parcial** (abrir sí; cerrar UI pendiente).
7. Historial/detalle ventas — **PASS parcial** (historial lista; detalle UI limitado).
8. Devoluciones/anulaciones compensatorias — **PASS parcial** (anulación total/void compensatorio; devolución parcial pendiente).
9. Concurrencia en PostgreSQL — **BLOCKED** (no ejecutado en PostgreSQL real).
10. Rollback probado — **BLOCKED/PARCIAL** (transacción atómica implementada; prueba de fallo intermedio inyectado no implementada).
11. Idempotencia incl. clave conflictiva — **PASS**.
12. Permisos probados en backend — **PASS parcial** (cobertura básica; falta matriz completa).
13. Aislamiento entre empresas probado — **PASS parcial**.
14. Reconciliación inventario vs movimientos — **BLOCKED** (no implementado comando/prueba).
15. Frontend compila — **PASS**.
16. Backend supera pruebas — **PASS (suite actual)**.
17. Documentación refleja estado real — **PASS parcial** (este informe; faltan ADRs/contratos detallados de caja/ventas).
18. Sin errores críticos conocidos sin documentar — **FAIL** (faltan ítems arriba).

## 6. Riesgos/deuda pendiente
- `stock_qty` sigue como proyección mutable en misma transacción; falta reconciliación formal y auditoría de reparación.
- `sale_number` por conteo no es robusto para alta concurrencia (usar secuencia por empresa/sucursal).
- No hay pruebas PostgreSQL de concurrencia real.
- No hay devolución parcial ni notas/crédito fiscales (fuera de alcance fiscal, pero devolución comercial parcial falta).
- UI POS carece de cierre de caja, detalle venta completo, manejo de vuelto más explícito y UX táctil final.
- CORS dev permisivo; ajustar por entorno.
- Sin autenticación de dispositivo/terminal binding.

## 7. Recomendación
No cerrar Fase 1. Siguiente bloque mínimo para cierre técnico:
1. Pruebas PostgreSQL + concurrencia + rollback inyectado.
2. Cierre de caja y detalle venta en UI.
3. Devolución parcial compensatoria.
4. Reconciliación de inventario (`movements` vs `stock_qty`).
5. ADR + documentación de contratos/seguridad.

No iniciar Fase 2.

## 8. Actualización hardening (continuación)
- Void financiero endurecido: si hubo efectivo y la sesión está cerrada, se bloquea anulación (evita refund cash inconsistente). Pagos originales se marcan `VOIDED`; solo efectivo genera `CashMovement REFUND`; pagos no-cash quedan trazados como voided sin afirmar reembolso externo.
- Pruebas agregadas:
  - anulación mixta (cash+card): solo refund cash, ambos pagos marcados voided.
  - rollback por fallo intermedio (monkeypatch en creación de movimiento inventario): no quedan ventas/pagos/movimientos.
  - reconciliación inventario: detecta drift y reconstruye proyección desde movimientos (auditada, sin movimientos artificiales).
- Frontend POS: agregado cierre de caja (conteo) y detalle de venta (click en historial).
- Backend tests totales: **27 passed**.
- Frontend build: **OK**.

### Bloqueos reales
- Concurrencia PostgreSQL real: **BLOCKED** (no hay PostgreSQL/psql/docker en este entorno). No se presenta SQLite como equivalente.
- Rollback: cubierto por inyección de fallo unit/integration en transacción; faltan más puntos de fallo.
- Devolución parcial: pendiente (solo void total).

## 9. Bloque 1.1 (PostgreSQL/CI)
- Workflow CI preparado con PostgreSQL 16 real (`backend-postgres`) + migraciones + suite + pruebas de concurrencia explícitas.
- Test de concurrencia PostgreSQL implementado (ya no placeholder): numeración concurrente y sobreventa.
- Ejecución local: 29 passed, 2 skipped.
- Ejecución PostgreSQL real: **BLOCKED** en este entorno (sin psql/docker). Requiere correr workflow en GitHub Actions.

## 10. Bloque 1.2
- Hardening: `SaleSequence` get_or_create protegido ante carrera (`IntegrityError` fallback).
- Hardening caja: constraint DB `uniq_open_cash_session_per_register` (solo una sesión OPEN por caja) + manejo IntegrityError.
- Migración: `cash/0002_uniq_open_session`.
- Prueba nueva: `test_cash_integrity.py`.
- Suite local: **30 passed, 2 skipped**.
- Concurrencia PG real: sigue **BLOCKED** por ausencia de PG/docker en entorno; CI/tests preparados.

## 11. Bloque 1.3 (parcial)
- Implementado retorno parcial/total básico: `SaleReturn`/`SaleReturnLine`, endpoint `POST /api/v1/sales/{id}/returns/`, movimientos inventario/caja compensatorios, idempotencia.
- Test parcial de devolución agregado.
- Suite: **31 passed, 2 skipped**.
- Sigue pendiente: matriz permisos completa, historial caja enriquecido, OpenAPI limpio, PG real.

## 12. Consolidación final (Prompt 2 definitivo)
- Baseline real: **31 passed, 2 skipped**.
- Se agregó idempotencia con hash/conflicto para devoluciones (`sales/0006_salereturn_hash`).
- Se consolidaron reportes: `docs/reports/FASE_1_CERTIFICACION_BACKEND.md`.
- Estado: backend **NO certificado para cierre**; concurrencia PG real sigue **BLOCKED**; permisos/OpenAPI/historiales/política reembolso mixto quedan **PARTIAL**.

## 13. Bloque 1.4 (auditoría integridad transaccional)
- Baseline: 31 passed, 2 skipped. Final local: **35 passed, 2 skipped**.
- Correcciones: savepoints/IntegrityError en idempotencia concurrente (venta/devolución/secuencia), lock de sesión en void/return, validación de reembolso máximo (total y cash disponible).
- Pruebas: +4 locales (returns hardening) + PG tests ampliados a 6 casos.
- PG real: **PASS (escenarios preparados)** en PostgreSQL 16 local.
  - `pytest -q` (TEST_POSTGRES=1) → **41 passed, 0 skipped**.
  - `pytest -q tests/test_concurrency_postgres.py` → **6 passed**.
- Reporte: `docs/reports/BLOQUE_1_4_ESTADO.md`.

## 14. Verificación Bloque 1.4.2
- Evidencia confirmada: PostgreSQL 16.16 real (`ENGINE/VENDOR postgresql`, `TEST_POSTGRES=1`), 41 passed (0 skipped), 6 passed concurrencia PG.
- Clasificación: Concurrencia PG escenarios preparados = **PASS**; Suite general = **PASS**; Bloque 1.4 = **COMPLETADO**; Fase 1 = **NO CERRADA**.

## 15. Bloques 1.5–1.8 (consolidación rápida)
- Evidencia PG real: **47 passed, 0 skipped** (suite completa) + **6 passed** (concurrencia).
- 1.5 Seguridad/aislamiento: **PARCIAL**. Fix real en `cash/views.py` (close/open scope tenant) + 3 tests negativos.
- 1.6 Rollback/resiliencia: **PARCIAL**. +2 tests de rollback inyectado (Payment/CashMovement) además del existente (InventoryMovement).
- 1.7 Devoluciones/reembolsos: **PARCIAL**. endurecido previamente; +1 test (refund no-cash no crea cash movement).
- 1.8 OpenAPI/historiales: **PARTIAL**. endpoints existen, OpenAPI genera con warnings.
- Certificación final Fase 1: **NO EMITIDA / NO CERRADA**. Requiere aprobación humana y cierre de parciales.
- Reporte: `docs/reports/BLOQUE_1_5_1_8_ESTADO.md`.

## 16. Bloque 1.5.1 (seguridad/aislamiento)
- Fixes: scope tenant en close/open cash session; role checks update/delete en terminal/caja/categoría/producto; bloqueo POST genérico `/cash-sessions/`.
- Tests: +5 negativos de aislamiento/permisos (`test_block15_security.py`).
- Evidencia PG 16: **49 passed, 0 skipped**.
- Estado: **PASS (alcance 1.5.1)**. Fase 1 sigue NO CERRADA.
