# ABASTO — Auditoría visual

- Fecha: 2026-03-13
- Tipo: auditoría basada en código + evidencia de capturas existentes + referencias públicas
- Limitación clave: **no se realizó inspección ocular humana directa de la UI en vivo en esta pasada**. Se usó: inspección de plantillas/estilos/rutas, resultados Playwright (56 pass), y capturas existentes en `docs/reports/evidence/*`.

## 1. Fuentes visuales usadas

### ABASTO (evidencia local)
- Código UI: `frontend/src/app/pages/*.ts`, `frontend/src/styles.css`, `frontend/src/app/services/business-profile.ts`.
- Capturas existentes (revisadas como artefactos; no regeneradas):
  - `docs/reports/evidence/ui-visual-redesign/` (POS/login/dashboard/cash/sales desktop/mobile, tema oscuro)
  - `docs/reports/evidence/ui-visual-multiprofile/` (colmado/minimarket/supermarket, dashboard/pos)
  - `docs/reports/evidence/ui-visual-multiprofile-final/` (matriz dark/light por perfil)
  - `docs/reports/evidence/ui-3-multiprofile/` (catalog/inventory/sales/cash por perfil)

### Referencias externas (públicas)
- Garvix: `https://garvix.do/`, `https://garvix.do/colmados` (consultado 2026-03-13). Material observado: landing comercial, capturas/hero de producto, mensajes por vertical colmado, pricing.
- Nexo: `https://nexo.com.do/` (consultado 2026-03-13). Material observado: landing, captura dashboard/turno, flujos por industria, pricing, soporte.

> Certeza referencias externas: **media** (marketing público, no demo privada). No se afirma paridad funcional por screenshot.

## 2. Matriz de cobertura visual

| Pantalla | ABASTO código | ABASTO captura existente | Estado |
|---|---:|---:|---|
| Login | Sí (`login.page.ts`) | Sí | Implementado |
| Setup/Contexto | Sí | Sí (UI-2.0) | Implementado |
| Business setup/perfil | Sí | Parcial | Implementado |
| Dashboard/Reportes | Sí (`reports.page.ts`) | Sí | Implementado |
| POS | Sí (`pos.page.ts`, 3 layouts) | Sí | Implementado (diferenciado) |
| Catálogo | Sí | Sí (UI-3) | Implementado |
| Inventario | Sí | Sí (UI-3) | Implementado |
| Ventas | Sí | Sí | Implementado |
| Ticket | Sí | No captura dedicada nueva | Implementado parcial |
| Caja | Sí | Sí | Implementado |
| Clientes | Sí | No captura matriz reciente | Implementado |
| Compras/Proveedores | No | No | No implementado |
| Config/Admin | Sí (users/branches/terminals/cash-registers/categories/profile/audit) | Parcial | Implementado parcial |

### Perfiles/temas/viewports (cobertura de evidencia existente)
- Perfiles: colmado/minimarket/supermarket — **cubiertos** en capturas multiperfil.
- Temas: dark/light — **cubiertos** en `ui-visual-multiprofile-final`.
- Viewports: desktop (1920x1080) cubierto; responsive menor cubierto parcialmente en rediseño anterior (390x844, 768/1024/1366). No se regeneró matriz completa en esta auditoría.

## 3. Hallazgos ABASTO (por evidencia de código/capturas)

### Fortalezas
- **Diferenciación real por perfil comercial** en POS (counter/hybrid/scanner) y navegación/prioridades (`business-profile.ts`).
- **Sistema de tokens/temas** dark/light y componentes base (`styles.css`, `ThemeService`).
- **Jerarquía operativa clara** en shell (contexto, modo negocio, secciones).
- **POS apto para evolución**: layout separado por modo, lógica compartida.
- **Ticket web imprimible** y flujo post-venta.

### Debilidades (visuales/UX)
- **Consistencia desigual entre módulos**: POS y dashboard más trabajados; admin (users/branches/terminals/registers/audit) más genérico.
- **Densidad/escala inconsistente**: algunos módulos usan patrones distintos de cards/tablas/filtros.
- **Estados de diseño incompletos**: empty/loading/error existen pero no estandarizados en toda la app.
- **Accesibilidad no auditada formalmente** (contraste/teclado/foco/ARIA).
- **Mobile real de operación** no certificado (solo capturas/responsive CSS).
- **Branding mixto** en código histórico (COLMADO OS/ABASTO en algunos textos/ticket antiguo ya ajustado; desktop title ya ABASTO).
- **No hay diseño de flujos faltantes** (compras, proveedores, gastos, reportes avanzados, fiscal).

## 4. Comparación visual (Garvix / Nexo)

### Garvix (observado en web pública)
- Mensaje simple orientado a colmado RD (“vende, factura y controla…”), enfoque en fiado, internet caído, caja/cuadre.
- Presentación por vertical (colmado/restaurante/farmacia etc.) con propuesta clara.
- Visual comercial limpio y confiable; muestra confianza DGII.

### Nexo (observado en web pública)
- Estética SaaS moderna (dashboard/caja, métricas, precios claros, CTA fuerte).
- Storytelling por industria y por operación (caja, turnos, e-CF).
- Señales de producto maduro: soporte, planes, app móvil, API Aura.

### Posición ABASTO
- **Mejor que un MVP genérico** en POS multiperfil; aún por debajo de Garvix/Nexo en acabado comercial completo, consistencia de módulos admin/reportes, y confianza “producto listo para vender”.
- Brecha principal: no solo estética, sino **cobertura visual de flujos críticos faltantes** (compras, CxP/CxC completas, fiscal, reportes).

## 5. Puntuación visual (0-5, evidencia limitada)

| Pantalla | Puntuación | Justificación | Evidencia |
|---|---:|---|---|
| Login | 3.5 | Claro/funcional, no premium | `login.page.ts`, capturas ui-visual-redesign |
| Setup/Contexto | 3.0 | Operativo, mejorable jerarquía | UI-2.0 report/captures |
| Dashboard | 3.8 | Diferenciado por perfil, útil | `reports.page.ts`, capturas multiperfil |
| POS | 4.0 | Mejor pantalla; 3 layouts reales | `pos.page.ts`, capturas |
| Catálogo | 3.4 | Funcional con imagen/modo; falta pulido | `catalog.page.ts`, UI-3 |
| Inventario | 3.2 | Funcional; denso/técnico | `inventory.page.ts` |
| Ventas | 3.2 | Claro básico; falta analítica | `sales.page.ts` |
| Ticket | 3.0 | Imprimible básico | `sales-ticket.page.ts` |
| Caja | 3.2 | Operativa; falta guía arqueo | `cash.page.ts` |
| Clientes | 2.8 | Básico | `customers.page.ts` |
| Admin (users/branches/terminals/registers) | 2.6 | Genérico | páginas admin |
| Reportes avanzados | 1.5 | No existe | ausencia |

**Promedio (pantallas existentes): 3.1/5**. **Promedio ponderado producto completo (incluye faltantes): 2.4/5**.

## 6. Recomendaciones visuales de mayor impacto
1. Unificar sistema de diseño (tablas, filtros, headers, empty/error states, badges, spacing).
2. Rediseñar Caja/CxC/CxP para colmado real (fiado visible, arqueo guiado).
3. Crear flujos visuales de Compras/Proveedores y Gastos.
4. Mejorar POS móvil/tablet táctil (botones/teclado numérico/confirmaciones).
5. Añadir centro de reportes con gráficas simples y filtros por fecha/sucursal/cajero.
6. Auditoría de accesibilidad (contraste/foco/teclado) y pruebas visuales automatizadas.
