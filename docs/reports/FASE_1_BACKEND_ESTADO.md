# Fase 1 — Capa Backend (estado actual)

Fecha: 2026-12-16  
Capa: **Backend + estabilización parcial de contratos** (sin avance a frontend nuevo)

## Línea base
- Tests: 24 passed antes de esta ronda.
- Se revisó AGENTS, Fase 1 estado final, modelos/servicios/endpoints.

## Cambios backend realizados
- Fix permiso/scope en ventas: lookup de membresía por sucursal usa `Q(branch__isnull=True | branch_id=...)` (evita falso 403 por NULL en `__in`).
- Void sale endurecido: bloquea devolución cash si sesión cerrada; marca pagos como VOIDED con trazabilidad; no afirma reembolso externo no-cash.
- Reconciliación inventario: `apps/inventory/services.py` + comando `reconcile_inventory` (reconstrucción controlada auditada, sin movimientos artificiales).
- Pruebas nuevas: permisos void, void mixto, rollback por fallo inyectado, reconciliación.

## Verificación
- `pytest -q` → **28 passed**.
- OpenAPI genera (`manage.py spectacular --file /tmp/schema.yml`) con warnings/errores menores de documentación (views función/me/health e inferencia de tipo id UUID). Requiere limpieza de esquema.

## Contratos API (núcleo backend)
- `POST /api/v1/auth/login/` → token + user + memberships.
- `POST /api/v1/sales/confirm/` → confirma venta transaccional (idempotency_key requerida). Conflicto misma key/payload distinto => 400.
- `POST /api/v1/sales/{id}/void/` => anulación compensatoria (owner/admin, reason requerido). 400 si sesión cerrada y hubo cash.
- `POST /api/v1/cash-sessions/open/` / `POST /api/v1/cash-sessions/{id}/close/`.
- `GET /api/v1/sales/` / `GET /api/v1/sales/{id}/` (scoped por tenant).

## Criterios backend (PASS/FAIL/BLOCKED)
- Reglas de negocio transaccionales base: PASS.
- Idempotencia + conflicto de payload: PASS.
- Permisos/aislamiento básicos: PASS parcial.
- Rollback ante fallo intermedio: PASS parcial (1 punto inyectado).
- Concurrencia PostgreSQL real: BLOCKED (sin PG/docker en entorno).
- Reconciliación inventario: PASS.
- Devolución parcial: FAIL/PENDIENTE.
- Contrato OpenAPI limpio: FAIL parcial (genera pero con warnings/errores de doc).
- Cierre de caja/venta UI: fuera de capa backend (ya existe API).

## Riesgos
- sale_number no secuencial robusto en concurrencia alta.
- CORS dev permisivo.
- Falta suite PG real.
- Falta matriz completa de permisos.

## Preparación para capa frontend
**NO LISTO** para iniciar nueva capa frontend funcional amplia.  
Listo solo para ajustes frontend mínimos ya existentes contra contratos actuales, pero se recomienda cerrar primero: limpieza OpenAPI, pruebas PG cuando haya entorno, y definición de devolución parcial/reembolsos.
