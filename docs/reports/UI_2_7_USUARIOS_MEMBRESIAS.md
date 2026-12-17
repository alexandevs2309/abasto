# UI-2.7 — Usuarios y membresías

Fecha: 2026-12-16  
Alcance: frontend Angular. Sin cambios backend/contratos. Sin commits/push.

## 1. Auditoría previa
- Contratos existentes usados: `GET /api/v1/users/` (solo lectura), `GET/POST/PATCH /api/v1/memberships/`, `GET /api/v1/branches/`.
- Backend aplica permisos (owner/admin para crear/editar membresías).

## 2. Funcionalidades implementadas
- **Listado de usuarios** (solo lectura): username, nombre, email, estado.
- **Listado de membresías**: usuario, rol, sucursal, estado; acción editar.
- **Crear membresía**: usuario existente, rol, sucursal opcional, estado activo.
- **Editar membresía**: rol/sucursal/estado (PATCH). Usuario/empresa bloqueados en edición.
- Validación UX (usuario/rol), manejo 400/401/403/red, refresco tras guardar.
- Nota explícita: creación de usuarios no expuesta por API en esta fase.

## 3. Integración/consistencia
- Empresa tomada del contexto autenticado (`companyId()`), no editable por cliente.
- Backend mantiene autoridad de permisos y validaciones.

## 4. Archivos modificados/creados
- Modificados: `frontend/src/app/app.routes.ts`, `frontend/src/app/pages/shell.page.ts`.
- Creados: `frontend/src/app/pages/users.page.ts`, `frontend/e2e/users.spec.ts`, `docs/reports/UI_2_7_USUARIOS_MEMBRESIAS.md`, `docs/reports/evidence/ui-2-7/*`.

## 5. Pruebas ejecutadas
- Build frontend: **PASS**.
- E2E usuarios: **4 passed**.
- Suite frontend completa: **46 passed**.

## 6. Evidencia
- `docs/reports/evidence/ui-2-7/01-usuarios-membresias/1366x768.png`
- `docs/reports/evidence/ui-2-7/02-editar-membresia/1366x768.png`
- `docs/reports/evidence/ui-2-7/03-responsive-mobile/390x844.png`

## 7. Limitaciones
- No hay endpoint para crear/editar usuarios (solo membresías). Alta de usuarios queda fuera de contrato actual.
- No se implementó borrado de membresías (se usa desactivación).
- E2E no crea membresías reales; valida listado, validación y manejo de error/mutación mock controlada.

## 8. Dictamen
**PASS** para el alcance UI-2.7 sobre contratos existentes.
