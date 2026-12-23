# ABASTO P0 — Brechas Restantes

Fecha: 2026-03-12
HEAD: bf22b22

## Abiertas
1. **IDOR exhaustivo por endpoint/acción** (create/update/delete + header mismatch + nested IDs) — P0.
2. **Validación GUI Tauri real** con capturas — P0.
3. **Pruebas IDOR para supplier payments/receipts/terminals/cash-registers/memberships/users** — P0.
4. **Simplificación UX final de caja/terminal** (onboarding automático) — P1.
5. **Offline dominio real** (no solo transporte) — P1/P2.
6. **Fiscal DGII/e-CF** — fuera de alcance.
7. **Periféricos (impresora térmica, cajón, balanza)** — P1.
8. **E2E automatizado UI** — P1.

## No bloqueantes para piloto colmado controlado (conocidos)
- Reportes KPI limitados.
- Multi-sucursal avanzada.
- Promociones/impuestos complejos.

## Requiere autorización
- Cualquier migración/eliminación de entidades de caja/terminal.
- Cambios de contrato API.
- Commit/push.
