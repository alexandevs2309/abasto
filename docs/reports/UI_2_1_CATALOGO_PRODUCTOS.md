# UI-2.1 — Catálogo de productos y consulta de existencias

Fecha: 2026-12-16  
Alcance: frontend únicamente (Angular). Sin cambios backend/contratos. Sin UI-2.2.

## 1. Auditoría previa
- Leídos: `AGENTS.md`, `docs/reports/UI_2_0_PREPARACION_OPERATIVA.md`, `docs/reports/UI_2_0_1_HARDENING_CONTEXTO.md`.
- Inspeccionados: rutas/shell/servicios frontend (`app.routes.ts`, `shell.page.ts`, `auth.service.ts`, `pos.page.ts`) y backend real de catálogo (`backend/apps/catalog/models.py`, `serializers.py`, `views.py`, `config/urls.py`, settings DRF).
- POS confirmado: consulta `GET /api/v1/products/?search=...` y consume `results` paginados.

## 2. Contratos API confirmados
- **Productos** (`/api/v1/products/` DRF ModelViewSet):
  - Campos: `id, company, category, category_name(readonly), sku, barcode, name, description, cost, price, tax_rate, stock_qty(readonly), track_inventory, is_active, created_at`.
  - `stock_qty` es **read-only** (no editable por create/update).
  - Filtros soportados por backend: `?company=`, `?search=` (name/sku/barcode). Paginación DRF PageNumber (`?page=`, `count/next/previous/results`, `PAGE_SIZE=50`).
  - Permisos backend: create/update requieren rol de escritura; delete requiere rol manage/admin.
- **Categorías** (`/api/v1/categories/`): `id, company, name, is_active, created_at`. Sin filtro por query params especiales.
- **Auth**: `/api/v1/auth/me/` expone memberships con rol, sin capacidades granulares.

## 3. Arquitectura implementada
- Nueva página standalone `CatalogPage` (`frontend/src/app/pages/catalog.page.ts`) con HttpClient + AuthService existente.
- Ruta `/catalog` agregada dentro del shell autenticado (`app.routes.ts`); no requiere contexto de caja (operación administrativa).
- Navegación shell: “Productos” activo (`shell.page.ts`).
- Sin servicios nuevos innecesarios; se reutilizó patrón existente del proyecto.
- Sin cambios backend.

## 4. Archivos creados/modificados
- Creados: `frontend/src/app/pages/catalog.page.ts`, `frontend/e2e/catalog.spec.ts`, `docs/reports/UI_2_1_CATALOGO_PRODUCTOS.md`, `docs/reports/evidence/ui-2-1/*`.
- Modificados: `frontend/src/app/app.routes.ts`, `frontend/src/app/pages/shell.page.ts`, `frontend/src/styles.css`.

## 5. Funcionalidades implementadas
- **Listado**: tabla con nombre, SKU, código de barras (si existe), categoría, precio, existencia, estado y acción editar.
- **Búsqueda**: server-side por `search` (nombre/SKU/código) usando contrato real.
- **Filtros**: categoría y estado (cliente, sobre página cargada) — limitación documentada.
- **Paginación**: anterior/siguiente usando `next/previous` reales de DRF.
- **Estados**: carga, vacío, error, éxito.
- **Crear producto**: formulario con campos reales (`name, sku, barcode, category, description, cost, price, tax_rate, track_inventory, is_active`, `company` implícito por contexto). Validación básica + errores backend.
- **Editar producto**: PATCH de campos editables; `stock_qty` no editable (solo lectura).
- **Existencias**: muestra `stock_qty` de backend; indicador “Sin existencias” cuando `track_inventory=true` y `stock_qty<=0`. Sin umbral mínimo inventado.
- **Duplicados**: botón guardar deshabilitado mientras guarda (`saving`).
- **Responsive**: grid/form adaptativo (desktop/tablet/móvil).

## 6. Integración con POS
- POS y catálogo usan el mismo endpoint real `/api/v1/products/` (misma fuente de verdad).
- Producto creado/actualizado por API aparece en consulta de productos (validado por prueba de creación/edición real y por uso compartido de endpoint).
- No se modificó lógica de confirmación de ventas/caja.
- No se implementó ajuste de inventario manual (stock read-only por contrato).

## 7. Pruebas ejecutadas y resultados reales
- Build: **PASS** (`cd frontend && npm run build`).
- Playwright catálogo: **7 passed** (`npx playwright test e2e/catalog.spec.ts --reporter=list`).
- Suite completa Playwright: **23 passed** (`npx playwright test --reporter=list`).

Casos cubiertos (catálogo):
1. Ruta protegida sin auth: **PASS**.
2. Listado real de productos: **PASS**.
3. Búsqueda/filtros disponibles (búsqueda server-side, filtros UI): **PASS**.
4. Categorías cargadas para selección: **PASS** (carga real en formulario/lista).
5. Creación válida: **PASS** (real, con cleanup por API).
6. Validación obligatoria: **PASS**.
7. Prevención doble envío: **PASS**.
8. Edición: **PASS** (real, con cleanup).
9. Error API mostrado: **PASS**.
10. 403: **PASS**.
11. 401: **PASS**.
12. Responsive: **PASS**.
13. Paginación backend: **PASS parcial** (UI implementada con next/previous; no se forzó dataset >50 en prueba).
14. Integración con POS (misma consulta/endpoint): **PASS parcial** (misma fuente/contrato; no se ejecutó venta real).

Regresiones: login, setup, guard de contexto, POS smoke siguen en verde (suite completa 23/23).

## 8. Evidencias
- `docs/reports/evidence/ui-2-1/01-catalogo-lista/1366x768.png`
- `docs/reports/evidence/ui-2-1/02-busqueda/1366x768.png`
- `docs/reports/evidence/ui-2-1/03-formulario-crear/1366x768.png`
- `docs/reports/evidence/ui-2-1/04-formulario-lleno/1366x768.png`
- `docs/reports/evidence/ui-2-1/05-formulario-editar/1366x768.png`
- `docs/reports/evidence/ui-2-1/06-responsive-tablet/768x1024.png`
- `docs/reports/evidence/ui-2-1/07-responsive-mobile/390x844.png`

## 9. Limitaciones y bloqueos
- `stock_qty` no editable por contrato (correcto: inventario por movimientos).
- No existe umbral de stock mínimo en modelo; no se simuló.
- Filtros categoría/estado son client-side sobre página actual (backend no expone esos filtros).
- No hay campo unidad de medida en modelo.
- No hay capacidades granulares en `/auth/me/`; UI no oculta por permiso fino.
- No se agregó eliminación de producto en UI (operación sensible, no requerida).

## 10. Riesgos pendientes
- Filtro client-side puede confundir en catálogos grandes (requiere soporte backend si se desea).
- Sin permisos granulares, usuario puede ver acción y recibir 403.
- Pruebas de creación/edición dependen de backend dev disponible.

## 11. Dictamen
**PASS parcial.**

Catálogo funcional con datos reales y contratos existentes, integrado con la misma fuente de productos del POS, sin romper flujos previos. Quedan limitaciones no bloqueantes por contrato (stock mínimo, filtros server-side, permisos granulares, unidad de medida).
