# Fase 1 — Kickoff técnico (parcial)

- Fecha: 2026-12-15
- Estado: En curso (inicio)

## Completado en esta sesión
- Tauri 2 confirmado por propietario e integrado en AGENTS/ADR-0006/Decision Log.
- Skeleton backend Django creado (config split, apps core/tenancy/identity/audit/sync).
- Modelos iniciales: Company, Branch, User, Membership, AuditLog.
- Migraciones generadas y aplicadas en test settings.
- API health: `GET /api/v1/health/`.
- Docker compose dev (Postgres/Redis).
- Skeleton Tauri 2 (`desktop/src-tauri`).

## Verificaciones reales
- `python3 -m py_compile ...` -> OK (`PY_COMPILE_OK`).
- `python manage.py check` -> OK (0 issues).
- `python manage.py makemigrations ...` -> OK (migraciones creadas).
- `python manage.py migrate --noinput` (test settings) -> OK.
- `pytest -q` -> **2 passed**.

## Pendiente inmediato
- Endpoints DRF para tenancy/identity (mínimos).
- RBAC/tenant scoping middleware/decorators.
- Tests de aislamiento cross-tenant en API.
- PoC sidecar Tauri 2 (A/B).
- Angular workspace.
- CI real con Python tests.
