# Auditoría visual final multiperfil + recertificación PostgreSQL

Fecha: 2026-12-17  
Alcance: auditoría de evidencia multiperfil existente + corrección de defecto demostrable + recertificación PG.  
Dictamen: **PASS PARCIAL**.

## 1. Inventario de capturas
- Ruta auditada/regenerada: `docs/reports/evidence/ui-visual-multiprofile/` (108 PNG).
- Copia de evidencia final: `docs/reports/evidence/ui-visual-multiprofile-final/` (108 PNG).
- Total PNG: **108/108** (esperado 108). Faltantes: 0. Extras: 0. Archivos vacíos (0 bytes): 0.
- Matriz cubierta: 3 perfiles (`colmado|minimarket|supermarket`) × 2 temas (`light|dark`) × 6 pantallas (`dashboard,pos,catalog,inventory,sales,cash`) × 3 viewports (`desktop 1366x768, tablet 768x1024, mobile 390x844`).

## 2. Inspección visual / defecto encontrado
### Defecto demostrable (corregido)
- **POS capturado sin contexto operativo**: el script original de captura no seteaba `branch/terminal/cash_register/cash_session`; el guard de POS redirigía a setup, por lo que las capturas POS no representaban la experiencia POS real.
- **Corrección**: se regeneró la matriz completa con contexto operativo válido (`docs/reports/evidence/ui-visual-multiprofile/`).
- **Evidencia técnica**: con contexto válido, la ruta `/pos` renderiza `Punto de venta`; sin contexto redirige a setup (comportamiento esperado del guard).

### Inspección DOM (matriz completa 108/108)
- Verificación automatizada Playwright sobre las 108 combinaciones: ruta correcta, título presente, sin error/404, sin carga pegada, `data-theme` correcto, overflow horizontal, modo POS por perfil.
- Resultado: **POS correcto** en las 108 combinaciones POS (`/pos`, modo `colmado=counter`, `minimarket=hybrid`, `supermarket=supermarket`). **Tema dashboard correcto** en todas las combinaciones.
- **Defecto encontrado (demostrable):** overflow horizontal en mobile (390px) para `inventory` (+108px), `cash` (+98px), `sales` (+15px) en los 3 perfiles × 2 temas = **18 casos**. Causa: grid hijos/cards sin `min-width:0` y tabla empujando ancho.
- **Corrección aplicada (mínima, CSS):** `frontend/src/styles.css` — `.card{min-width:0;max-width:100%}`, `.table-wrap{overflow-x:auto;overflow-y:hidden;max-width:100%}`, `.grid > *{min-width:0}`, `.inventory-grid > *{min-width:0}`.
- **Post-fix:** re-verificación DOM mobile inventory/sales/cash = overflow 0. Se regeneraron las 18 capturas afectadas (mobile inventory/sales/cash × 3 perfiles × 2 temas) en ambas carpetas de evidencia.
- **Limitación crítica:** este modelo no soporta entrada de imagen (no puede ver PNG). No se realizó inspección ocular humana pixel-a-pixel. Por política de la misión no se declara PASS visual.

## 3. Diferencias reales por perfil (código + DOM)
### Colmado (counter/simple)
- POS: modo `pos-mode-counter` (controles/total más grandes, búsqueda simple, flujo mostrador rápido).
- Dashboard: `dash-simple`, copy “Vista rápida para operar tu colmado…”.

### Minimarket (hybrid/balanced)
- POS: modo `pos-mode-hybrid` (equilibrio búsqueda/carrito/cobro).
- Dashboard: modo balanced, copy “Vista equilibrada…”.

### Supermercado (supermarket/dense)
- POS: modo `pos-mode-supermarket` (layout más denso, menor padding, énfasis escaneo/caja).
- Dashboard: `dash-dense`, copy “Vista de control para operación de alto volumen…”.

### Cosmético/parcial (honesto)
- Las diferencias son reales en layout/densidad/copy/modo, pero no constituyen 3 aplicaciones o 3 POS completamente distintos por componente. Catálogo/Inventario/Ventas/Caja comparten estructura base y heredan sistema visual.

## 4. Correcciones aplicadas
- Regeneración completa de evidencia multiperfil con contexto operativo válido (fix de captura POS).
- Fix responsive mobile overflow (inventory/sales/cash) en `frontend/src/styles.css` (mínimo, sin rediseño, sin lógica comercial).
- Regeneración de 18 capturas afectadas post-fix.
- No se agregaron funcionalidades comerciales ni se modificó backend.

## 5. Validación final (post-corrección)
- Frontend build (post-fix): **PASS**.
- Playwright E2E completo (post-fix CSS): **56 passed, 0 failed, 0 skipped**.
- Backend SQLite: **77 passed, 11 skipped**.
- Auditoría DOM matriz 108/108: POS modo correcto por perfil, temas correctos, sin overflow en casos afectados tras fix.
- Smoke DOM post-fix (24 checks: 6 pantallas × 2 temas × 2 viewports desktop/mobile): **0 issues**, overflow 0, POS OK, tablas/formularios/navegación presentes, tema aplicado.

## 6. Recertificación PostgreSQL
- 11 skipped = pruebas de concurrencia PG (`test_concurrency_postgres.py`, `test_inventory_concurrency_postgres.py`), condicionadas a `TEST_POSTGRES=1`.
- Ejecución con `TEST_POSTGRES=1`: **ERROR de conexión** por `password authentication failed` para usuario PG por defecto (127.0.0.1:5432).
- Investigación (sin exponer secretos): no existe `backend/.env` ni `.pgpass`; no hay variables DB_* reutilizables en entorno de proceso; no hay compose con credenciales DB reutilizables; sin acceso sudo/socket. No se modificaron credenciales ni configuración del sistema.
- **Estado PG:** NO CERTIFICADO (bloqueo de credenciales/config local). No se afirma certificación.

## 7. Limitaciones pendientes
- Inspección ocular humana de PNG no realizada (modelo sin soporte de imagen); solo auditoría estructural/DOM automatizada.
- Diferencias multiperfil reales pero parciales: POS/dashboard diferenciados por modo/densidad/copy; Catálogo/Inventario/Ventas/Caja comparten estructura base (coherentes, no experiencias independientes completas).
- Certificación PostgreSQL pendiente de credenciales válidas (bloqueo de autenticación local).
- No validado en Tauri nativo/hardware táctil real.

## 8. Dictamen final
**PASS PARCIAL**. Evidencia 108/108 íntegra y regenerada (contexto operativo corregido + 18 capturas mobile post-fix). Defecto responsive mobile real encontrado y corregido (overflow inventory/cash/sales) y revalidado: build PASS, Playwright post-fix **56 passed/0 failed/0 skipped**, SQLite 77 passed/11 skipped, smoke DOM 24/24 sin overflow. Diferencias de perfil reales en POS/dashboard pero aún no “tres experiencias auténticas completas” en todos los módulos. PostgreSQL NO certificado por bloqueo de autenticación local (sin credenciales reutilizables; sin cambios de config).
