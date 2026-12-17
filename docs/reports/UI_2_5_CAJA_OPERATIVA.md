# UI-2.5 — Caja operativa

Fecha: 2026-12-16  
Alcance: frontend Angular consumiendo contratos backend existentes de caja. Sin cambios backend/contratos. Sin commits/push.

## 1. Auditoría previa
- Revisados: `AGENTS.md`, reportes UI previos, `backend/apps/cash/models.py`, `serializers.py`, `views.py`.
- Contratos usados: `GET /api/v1/cash-sessions/`, `GET /api/v1/cash-sessions/{id}/`, `POST /api/v1/cash-sessions/{id}/close/`, `POST /api/v1/cash-sessions/open/` (apertura ya cubierta por Setup UI-2.0).

## 2. Funcionalidades implementadas
- **Listado de sesiones**: estado, apertura/cierre, esperado, diferencia (filtro cliente por estado).
- **Resumen**: sesiones abiertas/cerradas, diferencia última cerrada, sesión activa de contexto.
- **Detalle de sesión**: montos (apertura/esperado/contado/diferencia), estado, caja, notas, fechas.
- **Cierre de sesión** (sesión OPEN): formulario `counted_amount` + nota, validación UX, `POST /cash-sessions/{id}/close/`, idempotencia natural del backend (rechaza si no está abierta), manejo 400/401/403/red, refresco.
- **Coherencia de contexto**: si se cierra la sesión activa del contexto local, se limpia `colmado_cash_session` de localStorage.
- **Navegación**: ruta `/cash` protegida por `authGuard + operationalGuard`; enlace "Caja" activo en shell.

## 3. Integración/consistencia
- Backend calcula esperado/diferencia; frontend no calcula reglas comerciales.
- Apertura de caja permanece en `/setup` (flujo operativo existente).
- No se modificó lógica POS/ventas/inventario.

## 4. Archivos modificados/creados
- Modificados: `frontend/src/app/app.routes.ts`, `frontend/src/app/pages/shell.page.ts`.
- Creados: `frontend/src/app/pages/cash.page.ts`, `frontend/e2e/cash.spec.ts`, `docs/reports/UI_2_5_CAJA_OPERATIVA.md`, `docs/reports/evidence/ui-2-5/*`.

## 5. Pruebas ejecutadas
- Build frontend: **PASS** (`npm run build`).
- E2E caja: **5 passed** (`npx playwright test e2e/cash.spec.ts --reporter=list`).
- Suite frontend completa: **39 passed** (`npx playwright test --reporter=list`), incluye regresiones previas.

## 6. Evidencia
- `docs/reports/evidence/ui-2-5/01-lista-sesiones/1366x768.png`
- `docs/reports/evidence/ui-2-5/02-detalle-sesion/1366x768.png`
- `docs/reports/evidence/ui-2-5/03-responsive-tablet/768x1024.png`
- `docs/reports/evidence/ui-2-5/04-responsive-mobile/390x844.png`

## 7. Limitaciones (contrato/backend)
- **No existe endpoint de movimientos de caja** (`CashMovement` existe en modelo pero no hay API list/detail expuesta). La UI muestra resumen real de sesión y declara esta limitación explícitamente.
- Filtro por estado es client-side (endpoint no expone filtro por query param).
- Cierre real no se ejecutó en E2E para no romper sesión abierta compartida del entorno dev; E2E valida detalle/validación y cierre con respuesta backend mock controlada.

## 8. Dictamen
**PASS** para el alcance UI-2.5 sobre contratos existentes (sesiones, detalle, arqueo/cierre, coherencia de contexto, regresión).
