# REDISEÑO VISUAL MULTIPERFIL — ABASTO (COLMADO OS)

Fecha: 2026-12-17  
Dictamen: **PASS PARCIAL** (base multiperfil implementada y validada; experiencias diferenciadas reales pero aún no “tres productos completos” por módulo).

## 1. Auditoría inicial (resumen)
- Ya existía base visual ABASTO (tema claro/oscuro, shell, dashboard, POS rediseñado parcial) y backend funcional.
- Faltaba perfil comercial formal (`business_type`), selección al crear negocio, y adaptación por perfil en frontend.
- Se conservaron tema claro/oscuro y contratos existentes (sin reconstrucción de temas).

## 2. Identidad visual
- Retail profesional ABASTO (navy + verde comercial + superficies neutras + semántica).
- Tema claro/oscuro existente conservado (toggle + localStorage + preferencia sistema).

## 3. Sistema de diseño
- Reuso del design system existente en `frontend/src/styles.css` (tokens, componentes, tablas, badges, responsive).
- Se añadieron estilos para selector de tipo de negocio y pulido POS.

## 4. Arquitectura de perfiles
- Config central: `frontend/src/app/services/business-profile.ts` (`getBusinessProfile`).
- Perfiles: `colmado`, `minimarket`, `supermarket` (+ estado vacío legado).
- Diferencias por configuración (no duplicación de reglas): `posMode`, `dashboardMode`, placeholders, quick actions.

## 5. Modelo y contrato de `business_type`
- Backend: `Company.business_type` (`colmado|minimarket|supermarket`, blank permitido solo legado) + migración `tenancy/0002_company_business_type.py`.
- API `CompanySerializer`: exige `business_type` al crear empresa; valida valores; no permite vaciar una vez seleccionado.
- `auth/me` y login incluyen `company_business_type` en memberships.
- Frontend: `BusinessType` en `AuthService`, helpers `businessType()/businessTypeLabel()`.

## 6. Flujo de creación/selección de negocio
- Nueva página `/business-setup` (ruta autenticada, shell): selector visual de 3 perfiles + creación de negocio.
- Muestra empresa actual y permite cambiar perfil (PATCH autorizado por backend existente).
- Setup muestra alerta de “perfil pendiente” con link a selección.

## 7. Compatibilidad empresas existentes
- Empresas legacy quedan con `business_type=''` (sin clasificación automática).
- Se muestran como “Sin clasificar”.
- Pueden clasificarse luego desde `/business-setup`.

## 8. Experiencia por perfil (implementada)
### Colmado
- POS: mensaje de mostrador rápido, placeholder simple, enfoque en cobro rápido.
- Dashboard: copy/énfasis de operación simple.

### Minimarket
- POS: mensaje híbrido (mostrador+escaneo), acceso rápido clientes.
- Dashboard: vista equilibrada.

### Supermercado
- POS: mensaje de caja alto volumen/escaneo continuo.
- Dashboard: vista de control/densa (copy y quick actions).

## 9. Cambios por módulo
- **Backend:** modelo/serializer/views auth payload + migración + tests.
- **Frontend:** auth service, config perfiles, shell (badge perfil + nav “Tipo de negocio”), setup banner, página business-setup, POS adaptativo, dashboard adaptativo.
- **POS caja rápida (previo en sesión):** autofoco, Enter SKU/barcode agrega, +/-, exacto, post-venta ticket/nueva venta, corrección payload terminal/customer.

## 10. Responsive
- Selector de perfiles responsive (3 columnas → 1 en móvil).
- POS/dashboard conservan responsive existente.

## 11. Pruebas
- Backend (SQLite, `config.settings.test`): **77 passed, 11 skipped**.
- Frontend build: **PASS**.
- Playwright E2E: **56 passed, 0 failed**.

## 12. Auditoría de tests PostgreSQL omitidos
Los 11 skipped son **exclusivamente pruebas de concurrencia PostgreSQL** (marcadas con `skipif TEST_POSTGRES!=1`):
- `tests/test_concurrency_postgres.py` (6): secuencia venta concurrente, oversell inventario, apertura caja concurrente, cierre caja concurrente, retorno concurrente, idempotencia venta concurrente.
- `tests/test_inventory_concurrency_postgres.py` (5): dos OUT concurrentes, dos IN concurrentes, ajustes concurrentes, idempotencia movimiento manual concurrente, OUT manual vs venta concurrente.
Se intentó ejecutar con `TEST_POSTGRES=1`; falló por **bloqueo de entorno**: autenticación PostgreSQL local fallida para el usuario DB por defecto (`password authentication failed`). No se modificaron pruebas. No se declara certificación PostgreSQL en esta ejecución.

## 13. Limitaciones
- No se crearon 3 dashboards/POS completamente distintos por componente; se implementó adaptación por configuración (diferencia real pero parcial).
- No hay onboarding público separado fuera del flujo autenticado; selección se hizo en `/business-setup` + alerta en setup.
- Cambio de perfil: permitido por endpoint de empresa (owner/admin según permiso existente), sin UI de auditoría dedicada.
- No validado en Tauri nativo/hardware táctil real.
- Matriz de capturas multiperfil generada por script (3 perfiles x 2 temas x 6 pantallas x 3 viewports = 108 capturas) en `docs/reports/evidence/ui-visual-multiprofile/` (verificar inspección visual).

## 14. Evidencias
- Código/migración en repo.
- Capturas previas: `docs/reports/evidence/ui-visual-redesign/`.
- Capturas multiperfil: `docs/reports/evidence/ui-visual-multiprofile/`.

## 15. Riesgos
- Tests antiguos que crean empresas por API requerirán `business_type` (ya actualizado el detectado).
- Adaptación por perfil es base sólida pero requiere iteración UX adicional para alcanzar nivel “producto comercial maduro”.

## 16. Dictamen
**PASS PARCIAL.** Perfil comercial implementado end-to-end y validado (77 passed, 11 skipped PG por bloqueo de credenciales; 56 E2E passed; build PASS). Experiencias diferenciadas por configuración (POS/dashboard/shell/setup) y matriz de capturas multiperfil generada. Falta profundizar diferencias visuales/operativas por módulo hasta nivel “tres experiencias auténticas” completas y validar PG con credenciales válidas.
