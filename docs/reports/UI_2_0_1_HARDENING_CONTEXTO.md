# UI-2.0.1 — Hardening del contexto operativo y sesiones de caja

Fecha: 2026-12-16  
Alcance: frontend únicamente. Sin cambios backend/contratos. Sin UI-2.1.

## 1. Auditoría inicial
- Leídos: `AGENTS.md`, `docs/reports/UI_2_0_PREPARACION_OPERATIVA.md`.
- Inspeccionados: `frontend/src/app/services/auth.service.ts`, `frontend/src/app/guards/operational.guard.ts`, `frontend/src/app/pages/setup.page.ts`, `frontend/src/app/pages/pos.page.ts`, `frontend/src/app/app.routes.ts`, `frontend/src/app/pages/login.page.ts`.
- Endpoints reales confirmados (código backend): 
  - `GET /api/v1/cash-sessions/` y `GET /api/v1/cash-sessions/{id}/` (ModelViewSet, lectura). `CashSessionSerializer` expone `id, company, branch, cash_register, status, ...`.
  - `POST /api/v1/cash-sessions/open/`, `POST /api/v1/cash-sessions/{id}/close/`.
  - `GET /api/v1/auth/me/` devuelve `user` y `memberships[]` con `company_id, branch_id, role` (sin matriz de permisos granular).
- Hallazgo: el guard previo solo comprobaba localStorage (`hasOperationalContext`); no validaba estado real de sesión en backend.

## 2. Archivos modificados
- `frontend/src/app/services/operational-context.service.ts` (nuevo): validación centralizada de contexto/sesión.
- `frontend/src/app/guards/operational.guard.ts`: guard async que valida con backend antes de activar `/pos`.
- `frontend/src/app/pages/setup.page.ts`: muestra mensaje de validación, retry ante error de red, no destruye contexto válido en error de red, "Continuar al POS" navega y deja validación al guard.
- `frontend/src/app/pages/pos.page.ts`: sin validación duplicada (guard es autoridad de entrada); conserva manejo 401 en llamadas propias.
- `frontend/src/app/services/auth.service.ts`: sin cambio de contrato (ya tenía contexto persistido).
- `frontend/e2e/setup-flow.spec.ts`: actualizado y ampliado con casos de hardening.

## 3. Validaciones implementadas
- **Acceso a /pos**: `operationalGuard` llama `OperationalContextService.validate()`.
- **Validación backend**: `GET /api/v1/cash-sessions/{id}/` (ID de sesión almacenado).
- **Coherencia comprobada**: sesión `OPEN` y `cash_register/company/branch` coinciden con contexto local.
- **Contexto inválido/incompleto**: se limpia solo contexto operativo (`clearOperationalContext()`), se conserva autenticación, se redirige a `/setup` con mensaje.
- **Sesión cerrada/no existe/mismatch/403**: contexto operativo limpiado, redirección a `/setup`, mensaje comprensible.
- **401**: se limpia auth (`logout()`) y redirección a `/login`.
- **Error de red/5xx/timeout (status 0/unknown)**: **no** se limpia contexto ni auth; se muestra mensaje y se ofrece reintento.
- **Anti-bucle**: guard solo en `/pos`; en rechazo devuelve `UrlTree` a `/setup` o `/login` (no navega imperativamente en bucle).
- **Anti-duplicación**: `validate()` deduplica llamadas en vuelo (`inflight$` + `shareReplay(1)`); `setup` no pre-valida por separado, delega al guard; prueba automatizada verifica 1 llamada.

## 4. Permisos de creación (limitación)
- `/api/v1/auth/me/` expone solo `user` y `memberships[]` (`company_id`, `branch_id`, `role`), sin capacidades/permisos granulares.
- No se ocultaron acciones de crear terminal/caja por rol para no inventar mapeo frontend de autorización.
- La autorización real sigue siendo backend (403 si no permitido). **Limitación documentada**: si se requiere UX por permisos, backend debe exponer capacidades explícitas.

## 5. Pruebas y resultados reales
- Build Angular: **PASS** (`cd frontend && npm run build`).
- Playwright completo: **16 passed** (`SMOKE_USER=smoke_ui SMOKE_PASS=*** npx playwright test --reporter=list`).

Casos cubiertos:
1. Acceso POS con contexto válido persistido: **PASS**.
2. Acceso sin contexto: **PASS**.
3. Sesión cerrada externamente: **PASS**.
4. Sesión inexistente: **PASS**.
5. Contexto de caja incoherente (cash_register mismatch): **PASS**.
6. Error de red durante validación (mantiene contexto + retry): **PASS**.
7. 401: **PASS**.
8. 403: **PASS**.
9. Recuperación mediante `/setup`: **PASS**.
10. Usuario sin permisos de creación: **BLOCKED/PARCIAL** (contrato no expone permisos; backend aplica 403).
11. Evitar llamadas duplicadas: **PASS** (1 llamada).
12. Evitar bucles de redirección: **PASS** (redirecciones deterministas por UrlTree).
13. Regresión smoke UI-2.0 (login/setup/POS/capturas/ruta protegida): **PASS**.

## 6. Evidencias
- No se eliminaron evidencias anteriores (`ui-1-1-*`, `ui-2-0`).
- Evidencia de regresión UI-2.0 existente: `docs/reports/evidence/ui-2-0/`.
- No se generaron capturas nuevas adicionales; la validación hardening se evidenció con pruebas Playwright deterministas (mocks de red/estado) y build en verde.

## 7. Riesgos pendientes
- La validación ocurre al entrar a `/pos` (guard). Si la sesión se cierra mientras el usuario ya está dentro de POS, el rechazo real lo dará la próxima llamada API (ej. confirmar venta/cerrar caja) con manejo de error; no hay polling en tiempo real.
- Sin permisos granulares en `/auth/me/`, la UI no puede ocultar creación de recursos por capacidad.
- Si backend cambia contrato de `cash-sessions/{id}`, la validación debe ajustarse.

## 8. Dictamen
**PASS parcial.**

Se endureció el acceso al POS contra contexto local obsoleto/inválido y se toleran errores de red sin destruir auth/contexto válido. Queda pendiente solo la mejora opcional de validación periódica dentro de POS y la exposición de capacidades por backend para UX de permisos.
