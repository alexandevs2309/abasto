# Bloque 1.5.1 — Seguridad y aislamiento (backend)

Fecha: 2026-12-16  
Alcance: solo seguridad/aislamiento backend. Sin frontend/Tauri/Fase 2/nuevas funcionalidades comerciales.

## Línea base
- 47 passed (PG 16 real, TEST_POSTGRES=1).

## Hallazgos y correcciones
1. **Aislamiento tenant en cierre de caja** (`backend/apps/cash/views.py`)
   - Antes: `close_session` obtenía sesión por `CashSession.objects.get(pk=pk)` sin scope.
   - Ahora: usa `self.get_object()` (queryset scoped por compañía/membresía).
2. **Aislamiento tenant en apertura de caja** (`backend/apps/cash/views.py`)
   - Antes: lookup de `CashRegister` por ID sin scope.
   - Ahora: filtra por empresas permitidas (`_scoped_company_ids`).
3. **Controles de rol faltantes en update/delete** 
   - `TerminalViewSet` / `CashRegisterViewSet`: agregados `perform_update`/`perform_destroy` (requiere `MANAGE_ROLES`).
   - `CategoryViewSet` / `ProductViewSet`: agregado `perform_destroy` (requiere `MANAGE_ROLES`); update ya existía.
4. **Bloqueo de creación genérica de sesiones de caja**
   - `CashSessionViewSet.create` ahora rechaza con 403 (`Use /api/v1/cash-sessions/open/`), evitando bypass de reglas de apertura.

## Pruebas agregadas
- `backend/tests/test_block15_security.py`
  - cross-company: no cerrar sesión de otra empresa (404, sesión sigue OPEN)
  - cross-company: no abrir sesión sobre caja de otra empresa
  - cross-company: no confirmar venta usando terminal/sesión de otra empresa
  - cashier no puede eliminar producto/terminal (403)
  - POST genérico `/api/v1/cash-sessions/` bloqueado (403)

## Evidencia
- `pytest -q` (PG 16, TEST_POSTGRES=1): **49 passed, 0 skipped**.
- Concurrencia PG sigue en PASS (6 pruebas existentes en suite).

## Riesgos residuales (fuera de este microbloque)
- Matriz formal completa rol×endpoint×sucursal no documentada.
- Más pruebas negativas para memberships/users/branches/cross-sucursal.
- OpenAPI warnings (bloque 1.8).

## Estado
- **Bloque 1.5.1: PASS (alcance ejecutado)** / seguridad/aislamiento mejorado con evidencia.
- **Fase 1: NO CERRADA.**
