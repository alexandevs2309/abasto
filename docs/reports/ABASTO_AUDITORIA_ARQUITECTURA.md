# ABASTO — Auditoría de arquitectura

- Fecha: 2026-03-13
- Base: código y configuración en `main@67aaee4`

## 1. Resumen

Arquitectura actual: **monolito modular Django/DRF + SPA Angular + shell Tauri**. Es una base adecuada para MVP en evolución, con buenas decisiones de dominio (ledger de caja, movimientos de inventario, ventas transaccionales, idempotencia en operaciones críticas). Las principales limitaciones son: sync offline incompleta, fiscalidad RD ausente, ausencia de módulos de compras/gastos, y desktop no empaquetado productivamente.

## 2. Evaluación por área

| Área | Estado | Evidencia | Riesgo | Recomendación |
|---|---|---|---|---|
| Modularidad | Bueno | Apps separadas por dominio (`tenancy/identity/catalog/inventory/cash/sales/customers/audit/sync`) | Medio | Mantener; evitar lógica en views |
| Separación responsabilidades | Medio-Bueno | Servicios en sales/inventory/cash/customers; algunas reglas en views cash | Medio | Extraer servicios de cash/sync |
| Modelo multiempresa | Bueno (base) | `company` FK en entidades; scoping en querysets | Alto si se omite en nuevo código | Reforzar tests por endpoint nuevo |
| Sucursales | Parcial | Branch existe; operaciones usan branch; no transferencias intersucursal | Medio | Modelo de almacén/sucursal formal |
| Seguridad | Medio | Token+TTL, RBAC capabilities, throttling, CORS env, prod settings | Alto | Expirar/rotar sesiones robusto, lockout, MFA opcional admin |
| Permisos | Medio-Bueno | `ROLE_CAPABILITIES` + checks backend + guards UI | Medio | Matriz completa endpoint×rol y pruebas |
| Transacciones | Bueno | `transaction.atomic()` en ventas/inventario/caja/abonos | Medio | Mantener patrón en compras/gastos |
| Ledger inventario | Bueno | `InventoryMovement` inmutable + stock derivado | Medio | Conteos/ajustes con documento formal |
| Ledger caja | Bueno | `CashMovement`/sesiones con difference | Medio | Arqueo por método/denominaciones |
| Idempotencia | Bueno en críticos | `idempotency_key`/hash en venta, inventario, cash movement, abono, return | Alto en sync futura | Estandarizar contrato idempotency |
| Auditoría | Medio | AuditLog + mixin | Medio | Cobertura total acciones sensibles y before/after |
| Concurrencia | Parcial validado | tests PG existen; no ejecutados por auth local | Alto | Certificar en PG real CI |
| Integridad datos | Bueno | FKs PROTECT, constraints unique, Decimal | Medio | Agregar constraints de estado/negocio |
| Versionado API | Parcial | `/api/v1/` | Bajo | Política de versionado/deprecación |
| Escalabilidad | Media | Monolito modular apto | Medio | Extraer solo si carga real lo exige |
| Sync/offline | Inicial | Outbox/Inbox modelos + enqueue; sin worker/transporte | Crítico | Diseñar sync log con conflicto por dominio |
| Estrategia offline desktop | Parcial | Tauri arranca backend local SQLite | Alto | Definir modo local-first completo |
| Recuperación/backups | Bajo | Runbook básico | Alto | Backups automáticos + restore probado |
| Desktop packaging | Bajo | Tauri shell, python3 del sistema | Crítico para distribución | Sidecar empaquetado + updater |

## 3. Decisiones a conservar
- Monolito modular (no microservicios).
- PostgreSQL central + SQLite local.
- Ledger para stock/caja; no editar stock directo.
- Idempotencia por operación crítica.
- RBAC por capacidades.
- Perfil comercial como configuración (no apps separadas).

## 4. Decisiones que limitan crecimiento
- Lógica de caja en views (debería ir a servicios).
- `runserver` en runtime Tauri.
- Ausencia de event transport para outbox.
- Modelo de producto simple para variantes/lotes/empacados.
- Reportes calculados ad hoc (sin capa de reporting/BI).
- Sin contratos de dominio para fiscal DGII.

## 5. Riesgos arquitectónicos priorizados
1. **Sync incompleta**: promesa offline-first sin mecanismo robusto (P0).
2. **Fiscal DGII ausente**: bloqueador comercial RD para negocios formales (P1/P3 según segmento).
3. **Concurrencia PG no certificada en este entorno**: riesgo de regresión en producción (P0).
4. **Desktop no distribuible**: dependencia python local (P1 antes de release desktop).
5. **Falta compras/CxP/gastos**: rompe ciclo operativo real (P0 funcional).
