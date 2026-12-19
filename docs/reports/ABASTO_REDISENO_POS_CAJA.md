# Rediseño POS y Caja (V2)

- Fecha: 2026-12-18
- Alcance: Piloto A (POS) + Piloto B (Caja) sobre frontend existente.

## Piloto B — Caja y sesiones (implementado)
**Archivo:** `frontend/src/app/pages/cash.page.ts`

### Problemas antes
- KPI/tarjetas genéricas y detalle poco orientado a tarea.
- Estado vacío sin guía clara.
- Cierre/movimientos/detalle sin jerarquía de flujo.

### Cambios reales
- KPIs de estado: caja abierta/cerrada, sesión activa (contexto), cerradas, diferencia última cerrada.
- Workspace en 2 zonas: lista de sesiones (izq) + detalle operativo (der).
- Estado vacío explicativo con CTA **"Preparar / abrir caja"**.
- Detalle de sesión estructurado (apertura/cierre/montos/esperado/contado/diferencia).
- Movimientos de caja con badges y montos tabulares.
- Bloques separados: **Movimiento manual** y **Cerrar sesión** (solo OPEN).
- Resultado de cierre para sesiones cerradas.
- Conserva endpoints/acciones existentes: listar sesiones, seleccionar, cargar movimientos, registrar movimiento manual, cerrar sesión.

### Contratos preservados
- No cambios backend.
- No cambios en cálculo de diferencia/esperado (backend).
- No cambios en permisos/rutas.

## Piloto A — POS / Vender (implementado parcial)
**Archivos:** `frontend/src/styles.css` (principal), `frontend/src/app/pages/pos.page.ts` (sin cambio estructural profundo en esta pasada)

### Cambios reales
- Sistema visual del POS reforzado: topbar más clara, total destacado, panel de cobro, búsqueda, tiles/carrito/tabla con mejor jerarquía.
- Mejoras CSS para modos existentes (counter/hybrid/scanner) y responsive.
- Se preservó lógica existente (carrito, pagos, confirmación, contexto de caja, clientes, ventas recientes).

### Pendiente (no hecho)
- Reestructuración profunda del template POS por modo (requiere refactor cuidadoso por tamaño/riesgo).
- Validación E2E de cobro completo en UI automatizada.

## Validación
- `npm run build` PASS.
- Capturas reales: `docs/reports/evidence/design-revolution/` (cash empty light/dark/mobile, pos light/dark, dashboard, audit).
