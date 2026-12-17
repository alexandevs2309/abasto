# UI-2.8 — Reportes / resumen operativo

Fecha: 2026-12-16  
Alcance: frontend Angular. Sin cambios backend/contratos. Sin commits/push.

## 1. Auditoría previa
- Contratos existentes usados (solo lectura): `/api/v1/sales/`, `/api/v1/products/`, `/api/v1/cash-sessions/`, `/api/v1/inventory-movements/`.
- No existe endpoint agregado de reportes; el resumen se construye con datos reales disponibles.

## 2. Funcionalidades implementadas
- Página `/reports` (protegida) con resumen operativo.
- Métricas basadas en API: conteo total de ventas (`count`), conteo total de productos (`count`), sesiones abiertas, movimientos recientes cargados.
- Métricas basadas en registros cargados (página actual): monto de ventas cargadas, productos sin existencias cargados, productos con seguimiento cargados. Etiquetado explícito en UI.
- Tablas: ventas recientes, movimientos de inventario recientes, productos sin existencias, sesiones de caja.
- Manejo de errores/401.

## 3. Integración/consistencia
- Solo lectura; no muta datos.
- No inventa cierres contables globales; distingue total API vs registros cargados.

## 4. Archivos modificados/creados
- Modificados: `frontend/src/app/app.routes.ts`, `frontend/src/app/pages/shell.page.ts`.
- Creados: `frontend/src/app/pages/reports.page.ts`, `frontend/e2e/reports.spec.ts`, `docs/reports/UI_2_8_REPORTES_RESUMEN.md`, `docs/reports/evidence/ui-2-8/*`.

## 5. Pruebas ejecutadas
- Build frontend: **PASS**.
- E2E reportes: **3 passed**.
- Suite frontend completa: **49 passed**.

## 6. Evidencia
- `docs/reports/evidence/ui-2-8/01-reportes-desktop/1366x768.png`
- `docs/reports/evidence/ui-2-8/02-reportes-mobile/390x844.png`

## 7. Limitaciones
- Sin endpoint de agregación/reportes: algunos indicadores usan página actual cargada (se etiqueta).
- No hay filtros por rango/fecha/branch en esta vista (dependería de ampliar contratos o consultas específicas).
- No se considera cierre contable/fiscal.

## 8. Dictamen
**PASS** para el alcance UI-2.8 (resumen operativo real, sin inventar métricas).
