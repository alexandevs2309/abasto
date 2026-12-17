# FASE 1 — Auditoría integral (UI + Backend)

Fecha: 2026-12-16  
Tipo: auditoría/consolidación documental (sin declarar cierre de fase).  
Alcance: estado real del repo según código, pruebas y reportes existentes.

## 1. Resumen ejecutivo
- Backend Fase 1: **operativo y verificado en SQLite + PostgreSQL** para los flujos cubiertos.
- Frontend: **MVP operativo** (login/setup/POS/catálogo/inventario/ventas/caja/usuarios/ticket/reportes) consumiendo contratos reales.
- Fase 1 **NO se declara cerrada** (faltan pendientes y decisiones humanas).

## 2. Evidencia de verificación (reproducida en esta auditoría)
- Backend (SQLite, `config.settings.test`): `pytest -q` → **57 passed, 11 skipped**.
- Backend (PostgreSQL real, certificado 2026-12-16): **68 passed, 0 skipped** (ver `BACKEND_API_INVENTARIO_INTEGRAL.md`).
- Frontend: build PASS + Playwright **49 passed** (suite completa) en auditoría UI-2.8.
- E2E frontend cubre: login, setup/guard operacional, POS, catálogo, inventario, ventas, caja, ticket, usuarios, reportes.

## 3. Matriz funcional (estado)

| Área | Estado | Evidencia |
|---|---|---|
| Auth (login/me/token) | Implementado | backend tests + E2E login/guards |
| Tenancy/membresías/scope empresa-sucursal | Implementado | tests tenancy/RBAC + UI users |
| RBAC básico | Implementado (parcial por granularidad) | tests RBAC; UI maneja 401/403 |
| Catálogo productos/categorías | Implementado | tests catalog + UI-2.1 |
| Caja (terminal/register/session open/close) | Implementado | tests cash + UI-2.0/2.5 |
| POS venta confirmada (transaccional, idempotente) | Implementado | tests sales/concurrency PG + UI POS |
| Anulación venta | Implementado | tests + UI-2.4 |
| Devoluciones parciales | Implementado | tests returns + UI-2.4 |
| Inventario ledger + reconciliación | Implementado | tests reconcile/inventory |
| API inventario manual (IN/OUT/ADJUSTMENT) | Implementado/certificado PG | tests inventory API + PG concurrency |
| Ticket imprimible | Implementado (frontend) | UI-2.6 |
| Reporte/resumen operativo | Implementado (limitado, sin endpoint agregado) | UI-2.8 |
| Offline-first/sync real | Pendiente | docs/fase posterior |
| Fiscal DGII | Pendiente (diseño) | docs, sin implementación |
| Impresión térmica nativa integrada | Pendiente | solo ticket web/print |

## 4. Controles críticos confirmados
- Dinero/cantidades con `Decimal` (no float).
- IDs UUID.
- Aislamiento por empresa + validación sucursal/empresa.
- Movimientos de inventario inmutables; no borrado físico de operaciones confirmadas.
- Confirmación de venta transaccional con `select_for_update` e idempotencia.
- Stock negativo bloqueado en ventas y movimientos manuales.
- Concurrencia PostgreSQL certificada para casos clave (ventas/oversell/caja/devoluciones/idempotencia/movimientos inventario).

## 5. Gaps / pendientes (no bloqueantes de MVP local, sí de cierre)
- Endpoint read-only de movimientos de caja (modelo existe, API no expuesta).
- Endpoint de creación/gestión de usuarios (solo lectura + membresías).
- Permisos granulares en `/me` (UI no puede ocultar por capacidad fina).
- Filtros/paginación UI completos en ventas/reportes (algunos client-side o página actual).
- Reportes agregados backend (contable/operativo global por rango/sucursal).
- Matriz negativa RBAC completa por endpoint/rol/sucursal.
- Pruebas E2E con mutaciones reales controladas (void/return/cierre caja) en entorno de test aislado.
- Offline local/sync (outbox real funcional, conflictos, dispositivos).
- Impresión térmica/plantillas fiscales (sin NCF/DGII).
- Hardening CI/observabilidad/release.

## 6. Riesgos abiertos
- Reportes de UI-2.8 pueden malinterpretarse si no se lee el etiquetado "página actual/cargados".
- Falta endpoint de movimientos de caja limita auditoría operativa en UI.
- Sin creación de usuarios por API, onboarding administrativo es incompleto.
- No hay git repo en este directorio (no hay historial de commits aquí); riesgo de trazabilidad externa.

## 7. Dictamen
**PASS de auditoría integral (estado verificable actual). NO cierre de Fase 1.**

Siguiente paso recomendado: ejecutar bloque backend pequeño autorizado (movimientos de caja read-only + alta básica de usuarios) y luego pulido QA transversal UI.

## 8. Actualización ejecución 1-2-3 (misma fecha)

### Paso 2 (backend pequeño) — COMPLETADO
- `GET /api/v1/cash-movements/` read-only (scoped, filtros) implementado.
- `POST /api/v1/users/` alta básica implementada (password hash, sin retorno de password, permiso owner/admin).
- Pruebas: 7 nuevas PASS. Suite SQLite **64 passed, 11 skipped**. Suite PostgreSQL real **75 passed, 0 skipped**.
- Reporte: `docs/reports/BACKEND_2_1_CASH_MOVEMENTS_USERS.md`.

### Paso 3 (QA transversal + wiring mínimo) — COMPLETADO
- Caja UI ahora consume movimientos de caja reales (`/cash-movements/?session=`) en detalle de sesión.
- Usuarios UI ahora permite alta básica de usuario (contrato nuevo) además de membresías.
- Build frontend PASS. Suite Playwright completa **50 passed**.
- Sin ampliación funcional fuera de contratos desbloqueados por paso 2.

### Estado gaps actualizados
- Movimientos de caja API: **resuelto**.
- Alta básica de usuarios API: **resuelto (básico)**.
- Pendiente aún: edición avanzada de usuarios, endpoint de auditoría de usuarios, reportes agregados backend, permisos granulares en `/me`, offline/sync real, impresión térmica nativa, CI/release hardening.
