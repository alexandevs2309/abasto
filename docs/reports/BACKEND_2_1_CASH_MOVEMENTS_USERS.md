# BACKEND 2.1 — Movimientos de caja (read-only) + alta básica de usuarios

Fecha: 2026-12-16  
Alcance: backend pequeño autorizado. Sin cambios de lógica de ventas/inventario/caja existente. Sin commits/push.

## 1. Cambios

### A) Movimientos de caja read-only
- Nuevo endpoint: `GET /api/v1/cash-movements/` (list) y `GET /api/v1/cash-movements/{id}/`.
- Solo lectura (`ReadOnlyModelViewSet`).
- Scope por membresía activa de empresa (superuser ve todo).
- Filtros: `company`, `branch`, `session`, `movement_type`, `reference_type`, `reference_id`.
- Campos: incluye `session_status`, `created_by_username`.
- Archivos: `backend/apps/cash/movement_serializers.py`, `backend/apps/cash/views.py`, `backend/config/urls.py`.

### B) Alta básica de usuarios
- `POST /api/v1/users/` habilitado (antes list/retrieve only).
- Campos: `username`, `password` (write-only, min 8), `email`, `first_name`, `last_name`, `is_active`.
- Password se guarda con `set_password` (hash). No se devuelve password.
- Permiso: superuser o miembro activo con rol owner/admin.
- Archivos: `backend/apps/identity/serializers.py`, `backend/apps/identity/user_views.py`.

## 2. Pruebas
- Nuevas: `tests/test_cash_movements_api.py` (3), `tests/test_users_create_api.py` (4) → **7 passed**.
- Suite SQLite completa: **64 passed, 11 skipped**.
- Suite PostgreSQL completa (`TEST_POSTGRES=1`, PG real): **75 passed, 0 skipped**.

## 3. Riesgos / notas
- Creación de usuario es global (modelo User no es tenant-scoped); se restringe por rol owner/admin. La asignación a empresa se hace por membresía.
- No se agregó auditoría específica de creación de usuario (modelo sin company). Evaluar en hardening.
- No se agregó update/delete de usuarios.

## 4. Dictamen
**PASS** (bloque pequeño backend).
