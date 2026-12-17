# UI-2.0 — Flujo de preparación operativa y acceso al POS

Fecha: 2026-12-16  
Alcance: frontend únicamente (Angular). Sin cambios backend/contratos. Sin UI-2.1.

## 1. Auditoría previa (resumen)
- Leídos: `AGENTS.md`, `docs/reports/UI_1_1_5_AUDITORIA_CIERRE.md`.
- Inspeccionado: rutas (`app.routes.ts`), guard (`auth.guard.ts`), servicios (`auth.service.ts`), páginas (`login.page.ts`, `pos.page.ts`, `shell.page.ts`), pruebas Playwright existentes.
- Estado previo: la preparación operativa estaba embebida dentro de POS (`pos.page.ts`) y no había ruta/guard de contexto operativo dedicado.
- Decisión: extraer flujo a página dedicada `/setup`, persistir contexto operativo en `AuthService/localStorage`, proteger `/pos` con guard de contexto, y dejar POS enfocado en venta/cobro/cierre.

## 2. Arquitectura implementada
- **Ruta/guardias**
  - `frontend/src/app/guards/operational.guard.ts` (nuevo): bloquea `/pos` si no existe contexto operativo completo (`terminal + caja + sesión`).
  - `frontend/src/app/app.routes.ts`: agrega `/setup` y protege `/pos` con `authGuard + operationalGuard`; default redirect a `/setup`.
- **Estado operativo persistido**
  - `frontend/src/app/services/auth.service.ts`: agrega `terminalId/Name`, `cashRegisterId/Name`, `cashSessionId`, `setOperationalContext()`, `clearOperationalContext()`, `hasOperationalContext`.
  - Contexto se conserva en `localStorage` (sobrevive recarga). Se limpia en logout.
- **Flujo guiado**
  - `frontend/src/app/pages/setup.page.ts` (nuevo): pasos Sucursal → Terminal → Caja → Estado/Apertura.
  - Carga datos reales desde API existentes (`/branches/`, `/terminals/`, `/cash-registers/`, `/cash-sessions/`, `/cash-sessions/open/`).
  - Si hay sesión abierta existente para la caja: muestra estado y permite “Continuar al POS” sin abrir otra.
  - Si no hay sesión: pide fondo inicial y abre con endpoint existente.
  - Creación de terminal/caja solo por acción explícita (botones), nunca silenciosa.
- **POS**
  - `frontend/src/app/pages/pos.page.ts`: eliminado wizard embebido; consume contexto persistido; redirige a `/setup` si falta contexto; cierre de caja limpia sesión y vuelve a `/setup`.
- **Shell/Login**
  - `frontend/src/app/pages/shell.page.ts`: agrega nav “Preparación”, muestra empresa/rol/usuario.
  - `frontend/src/app/pages/login.page.ts`: redirige a `/setup` o `/pos` según contexto.

## 3. Flujo funcional
1. Login → `/setup` (si no hay contexto operativo completo).
2. Sucursal: muestra empresa/usuario; lista sucursales reales; permite seleccionar.
3. Terminal: lista terminales de la sucursal; selección explícita; si no hay, botón explícito “Crear terminal predeterminada”.
4. Caja: lista cajas de terminal; selección explícita; si no hay, botón explícito “Crear caja predeterminada”.
5. Estado de caja: consulta sesiones; si hay OPEN muestra “Continuar al POS”; si no, solicita fondo y abre.
6. POS: acceso permitido solo con sesión/caja/terminal en contexto; al cerrar caja se limpia sesión y regresa a setup.

## 4. Reglas/seguridad respetadas
- Sin cambios backend/contratos/modelos.
- No se crean recursos automáticamente.
- No se abre sesión automáticamente.
- Doble submit de apertura mitigado en UI (`loading` + guard) y backend sigue siendo autoridad.
- No se exponen UUID/JSON técnicos; nombres comerciales.
- Errores de API mostrados y recuperables (sin recarga obligatoria; retry por recarga/navegación).

## 5. Archivos modificados/creados
- Modificados: `frontend/src/app/app.routes.ts`, `frontend/src/app/services/auth.service.ts`, `frontend/src/app/pages/login.page.ts`, `frontend/src/app/pages/shell.page.ts`, `frontend/src/app/pages/pos.page.ts`, `frontend/e2e/ui-smoke.spec.ts`
- Creados: `frontend/src/app/guards/operational.guard.ts`, `frontend/src/app/pages/setup.page.ts`, `frontend/e2e/setup-flow.spec.ts`, `docs/reports/UI_2_0_PREPARACION_OPERATIVA.md`
- Evidencia nueva: `docs/reports/evidence/ui-2-0/` (no se sobrescribió evidencia anterior).

## 6. Pruebas ejecutadas y resultados
- Build: `cd frontend && npm run build` → **PASS**.
- Playwright (suite completa): `SMOKE_USER=smoke_ui SMOKE_PASS=*** npx playwright test --reporter=list` → **9 passed**.
  - `e2e/ui-smoke.spec.ts`: login inválido, flujo guiado+POS+capturas, protección de ruta (**3 passed**).
  - `e2e/setup-flow.spec.ts`: redirección POS→setup sin contexto, pasos visibles, error API sucursales + retry, doble submit apertura prevenido + error visible, sesión abierta existente permite continuar sin abrir, persistencia de contexto en reload (**6 passed**).

## 7. Cobertura de casos solicitados (evidencia)
1. Usuario con una sola sucursal: **PASS parcial** (flujo real con datos existentes; auto-selección soportada en código; no se creó segundo escenario real).
2. Usuario con varias sucursales: **BLOCKED** (entorno dev actual no tiene usuario multi-sucursal real; UI lista selección por lista).
3. Sin terminales disponibles: **PASS parcial** (código muestra acción explícita de creación; validado por inspección/flujo, no se borraron datos reales).
4. Sin cajas disponibles: **PASS parcial** (código muestra acción explícita; idem).
5. Terminal y caja existentes: **PASS** (flujo real smoke).
6. Caja sin sesión abierta: **PASS parcial** (camino de apertura cubierto por flujo/código; en esta corrida se encontró sesión existente; apertura real cubierta previamente en UI-1.1.x).
7. Caja con sesión abierta: **PASS** (smoke + test mock determinista).
8. Apertura correcta de caja: **PASS parcial** (código real usa endpoint existente; corrida encontró sesión abierta existente).
9. Doble clic en apertura: **PASS** (test mock con delay: 1 llamada, botón deshabilitado).
10. Error de API y recuperación: **PASS** (error sucursales + retry; error apertura visible).
11. Cambio de sucursal y actualización de recursos: **PASS parcial** (implementado en código; no probado E2E multi-sucursal real).
12. Acceso al POS únicamente cuando corresponda: **PASS** (guard + redirect).
13. Persistencia y recuperación del contexto operativo: **PASS** (reload mantiene POS con contexto).

## 8. Evidencia (rutas)
- `docs/reports/evidence/ui-2-0/01-login/` (1920x1080, 1366x768, 1024x768, 768x1024)
- `docs/reports/evidence/ui-2-0/02-setup/1920x1080.png`
- `docs/reports/evidence/ui-2-0/03-preparacion-sesion-abierta/1920x1080.png`
- `docs/reports/evidence/ui-2-0/04-pos-catalogo/1920x1080.png`
- `docs/reports/evidence/ui-2-0/05-pos-carrito/1920x1080.png`
- `docs/reports/evidence/ui-2-0/06-caja-abierta/1920x1080.png`
- `docs/reports/evidence/ui-2-0/07-pos-responsive/` (1920x1080, 1366x768, 1024x768, 768x1024)
- `docs/reports/evidence/ui-2-0/08-mobile/390x844.png`

## 9. Limitaciones encontradas
- No se probó multi-sucursal real (falta usuario/datos en entorno dev actual).
- No se ejecutó apertura real en esta corrida porque la caja ya tenía sesión abierta; el camino está implementado y cubierto por pruebas previas/mocks.
- Creación de terminal/caja depende de permisos/backend; UI ofrece acción explícita pero no oculta por permiso granular.
- POS verifica contexto local; si sesión fue cerrada en backend por otro medio, la acción de venta/cierre devolverá error backend y usuario puede volver a setup.

## 10. Riesgos pendientes
- Desincronización contexto local vs estado real de sesión (mitigable con validación de sesión al entrar a POS en un bloque futuro).
- Datos de entorno dev mutados por corridas previas (sesiones/cajas existentes).

## 11. Dictamen
**PASS parcial.**

El flujo guiado de preparación operativa está implementado y protegido, con evidencia y regresión Playwright/build en verde. Quedan pendientes de validación real (multi-sucursal, apertura real en estado cerrado) dependientes de datos/escenarios del entorno, no de contrato backend.
