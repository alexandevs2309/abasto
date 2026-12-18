# UI-3 — Especialización comercial multiperfil (Catálogo, Inventario, Ventas, Caja)

Fecha: 2026-12-17  
Bloque: UI-3 (frontend)  
Dictamen: **PASS PARCIAL**

## 1. Auditoría inicial (realizada)
- Leídos: `AGENTS.md`, `docs/reports/REDISENO_VISUAL_MULTIPERFIL_AUDITORIA_FINAL.md`, reportes UI previos, `business-profile.ts`, POS, Dashboard, Shell, rutas, modelos TS.
- Inspeccionados contratos backend reales usados por frontend:
  - Catálogo: `GET/POST/PATCH /api/v1/products/`, `GET /api/v1/categories/` (search/page/ordering soportados por DRF viewsets).
  - Inventario: `GET /api/v1/products/`, `GET/POST /api/v1/inventory-movements/` (manual IN/OUT/ADJUSTMENT; SALE/RETURN por sistema).
  - Ventas: `GET /api/v1/sales/` (filtros `status,date_from,date_to,search,ordering`), `POST /api/v1/sales/{id}/void/`, `POST /api/v1/sales/{id}/returns/`.
  - Caja: `GET/POST /api/v1/cash-sessions/`, `POST /api/v1/cash-sessions/{id}/close/`, `GET/POST /api/v1/cash-movements/`.
- Confirmado: `Company.business_type` y selector `/business-setup` ya implementados; no se modificaron.
- POS y Dashboard no se rehízo; se reutilizó patrón de `getBusinessProfile()`.

## 2. Archivos modificados
- `frontend/src/app/services/business-profile.ts` (extensión central tipada: modos por módulo, copy, flags de densidad/columnas/acciones).
- `frontend/src/app/pages/catalog.page.ts` (especialización por perfil).
- `frontend/src/app/pages/inventory.page.ts` (especialización por perfil).
- `frontend/src/app/pages/sales.page.ts` (especialización por perfil).
- `frontend/src/app/pages/cash.page.ts` (especialización por perfil).
- `frontend/src/styles.css` (micro-fix responsive previo de min-width ya presente; no rediseño adicional en este bloque).

No se modificó backend, migraciones, `business_type`, auth, setup, POS, dashboard, rutas ni contratos.

## 3. Diseño por perfil y módulo

### Catálogo
- **Colmado (simple):** búsqueda directa prominente, menos columnas (sin código de barras/costo/categoría en tabla principal), precio/existencia destacados, formulario avanzado (unidades/pesable/factor/stock mínimo) colapsado por defecto.
- **Minimarket (balanced):** búsqueda + categoría + estado, columna código de barras visible, formulario completo.
- **Supermercado (dense):** vista densa, SKU/código de barras/costo visibles, filtros completos, tabla compacta para catálogo amplio.

### Inventario
- **Colmado:** foco en faltantes (alerta “reponer”, fila resaltada para sin existencias), métricas simplificadas (sin valor costo), acción “Mover” destacada, formulario “Entrada/salida rápida” con copy simple.
- **Minimarket:** balance existencias/movimientos/valor costo.
- **Supermercado:** densidad alta, valor costo visible, filtros y movimientos para operación de volumen.

### Ventas
- **Colmado:** consulta rápida (número/estado), fechas como filtros avanzados ocultables, total destacado, acciones avanzadas (anulación/devolución) ocultas por defecto pero disponibles.
- **Minimarket:** filtros visibles (fechas/estado/búsqueda) y acciones disponibles.
- **Supermercado:** vista densa operativa, filtros visibles, acciones de trazabilidad visibles.

### Caja
- **Colmado:** lenguaje directo, IDs técnicos ocultos, montos esperados/contados/diferencia destacados, tabla simplificada.
- **Minimarket:** equilibrio sesiones/movimientos/diferencias, ID de contexto visible.
- **Supermercado:** información más densa (IDs/contexto), supervisión de sesiones y movimientos.

## 4. Diferencias estructurales implementadas (no solo cosméticas)
- Columnas de tabla condicionales por perfil (barcode/costo/categoría/estado/fechas según módulo).
- Secciones/controles condicionales (filtros avanzados ventas, formulario avanzado catálogo, alerta de faltantes colmado, acciones avanzadas ventas).
- Jerarquía y densidad diferenciadas (tamaños/pesos/tabla compacta, priorización de acciones).
- Copy operativo por perfil orientado al tipo de negocio.
- Configuración centralizada en `business-profile.ts` (evita repetir lógica dispersa).

## 5. Contratos backend reutilizados
- Productos/categorías: CRUD/listado existente (`/products/`, `/categories/`).
- Inventario: `/inventory-movements/` (solo manual IN/OUT/ADJUSTMENT desde UI).
- Ventas: listado/detalle/filtros reales; `/sales/{id}/void/`; `/sales/{id}/returns/`.
- Caja: `/cash-sessions/`, `/cash-sessions/{id}/close/`, `/cash-movements/`.
- No se inventaron endpoints, filtros no soportados, métricas agregadas ni acciones no autorizadas.

## 6. Capacidades bloqueadas / no simuladas
- No hay agregados globales de ventas/caja por periodo en backend para dashboards avanzados; no se simulan.
- No hay exportaciones/reportes avanzados en estos módulos; no se simulan.
- No hay integración hardware (balanza/escáner avanzado/cajón) ni promociones/PLU; no se simulan.
- Búsqueda de ventas usa filtros reales disponibles (`search/status/date_from/date_to`); no se agregaron filtros inexistentes.

## 7. Pruebas ejecutadas (resultados reales)
- Frontend build: **PASS**.
- Playwright E2E completo: **56 passed, 0 failed, 0 skipped**.
- Backend SQLite (validación previa en la misma sesión, sin cambios backend): **77 passed, 11 skipped**.
- PostgreSQL concurrencia: **NO CERTIFICADO** (bloqueo previo documentado: `password authentication failed` con `TEST_POSTGRES=1`; sin credenciales reutilizables).

## 8. Evidencia visual
- Carpeta: `docs/reports/evidence/ui-3-multiprofile/`
- Matriz solicitada: 3 perfiles × 2 temas × 4 módulos × 3 resoluciones = **72 capturas**.
- Capturas PNG: **72**.
- Auditoría DOM automatizada: `audit.json` → `total:72, issues:0` (sin overflow >2px, sin 404/error, sin carga pegada, URL correcta por pantalla).

## 9. Defectos encontrados y corregidos
- Error de compilación TS introducido durante UI-3 (`catalogMode==='supermarket'` en vez de `'dense'`): corregido; build PASS.
- Overflow mobile previo (inventory/sales/cash) ya corregido en bloque anterior; revalidado en DOM.

## 10. Limitaciones pendientes
- **Inspección ocular humana de PNG no realizada** (modelo sin soporte de imagen); evidencia validada por DOM/automatización y conteo de matriz. No se declara inspección visual humana.
- La especialización es real pero **parcial**: hay diferencias de composición/densidad/acciones en los 4 módulos, pero no constituyen experiencias totalmente independientes por módulo.
- No validado en Tauri nativo/hardware táctil real.
- E2E no incluye pruebas específicas nuevas por perfil de estos 4 módulos (se ejecutó suite existente completa).

## 11. Dictamen
**PASS PARCIAL**. Los 4 módulos fueron especializados por perfil con diferencias estructurales y operativas reales, respetando contratos backend y sin regresiones en build/E2E. Evidencia 72/72 completa y auditoría DOM sin issues. Queda pendiente inspección ocular humana y profundización adicional para considerar “tres experiencias auténticas completas” en todos los módulos.
