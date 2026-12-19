# ABASTO — Roadmap estratégico

- Fecha: 2026-03-13
- Base: auditoría funcional/visual/arquitectura + matriz de brechas
- Regla: orden por dependencias y valor comercial real (no microfases artificiales).

## Actualización 2026-12-18 (Misión P1)
- **P1 Compras/Proveedores (base):** PASS PARCIAL implementado. Proveedores, órdenes de compra (draft/confirm/cancel), recepciones parciales/totales con integración a `InventoryMovement` + actualización stock/costo (último costo), RBAC, auditoría/outbox.
- **Frontend:** `/suppliers` y `/purchases` operativos (build PASS). Sin certificación visual automatizada.
- **Pendiente P1/P2:** CxP completa, edición líneas OC, costo promedio/valoración formal, capturas E2E visuales, responsive/dark audit formal.

## Actualización 2026-12-18 (Misión P0-B.3)
- **P0-B cierre técnico:** PASS PARCIAL. Worker Rust hace ciclo `pull->push->ack` con backoff, persistencia local atómica de estado/cursor, keyring sin fallback plaintext, Angular integrado a Tauri.
- **Evidencia:** SQLite 87 passed/11 skipped; PostgreSQL aislado 98 passed/0 failed/0 skipped; frontend build PASS; `cargo check` PASS; `cargo test` 2 passed.
- **Pendiente antes de declarar sync certificada total:** prueba PG commit-order cursor, cert keyring/E2E desktop real, rotación credenciales, config remota multi-entorno.
- **Decisión:** detener inversión en infraestructura salvo bug crítico; siguiente bloque funcional: **P1 Compras/Proveedores/Recepción**.

## Actualización 2026-03-13 (Misión P0-B.1)
- **Hardening sync base:** PASS PARCIAL. Cursor pull compuesto (created_at|id, base64url) para determinismo ante timestamps iguales; device token hash (entregado una vez) + enforcement en push/pull/ack/status; status con blocked/last_error; Angular polling automático con backoff/online-offline/reintento manual.
- **Evidencia:** SQLite 87 passed, 11 skipped. PostgreSQL 16 temporal aislado 98 passed, 0 failed, 0 skipped. Frontend build PASS.
- **Pendiente:** worker Tauri/Rust dedicado, secure storage token dispositivo, cursor monotónico por secuencia de commit, aplicación dominio inbox, rate limiting sync.

## Actualización 2026-03-13 (Misión P0-B)
- **P0-B implementación base:** PASS PARCIAL. Device registry, outbox/inbox extendidos (device/schema/hash), push/pull/ack/status API, validación de revocación y conflicto payload, UI estado sync en dashboard. Falta: worker automático, aplicación dominio remota, cursor monotónico.

## Actualización 2026-03-13 (Misión P0)
- **P0-A PostgreSQL/Concurrencia:** CERTIFICADO en PostgreSQL real (cluster temporal aislado PG16, trust local, DB de prueba separada). Resultado: **93 passed, 0 failed, 0 skipped** (`pytest -q` completo con `TEST_POSTGRES=1`), incluyendo 11 tests de concurrencia PG.
- **P0-B Sync offline-first:** DISEÑADO (ADR). No implementado transporte/inbox.
- **P0-C Núcleo comercial:** DISEÑADO (ADRs compras/CxP/CxC/gastos). No implementado.
- **Bloqueo local reproducible documentado:** auth del runner contra PG del sistema depende de credenciales/config no disponibles; solución reproducible sin tocar credenciales: `scripts/test_postgres_temp.sh`.

## Norte estratégico
Convertir ABASTO de **POS/MVP técnico sólido** a **producto comercial operable en RD** para colmado/minimarket, con confiabilidad transaccional, operación diaria completa y camino fiscal.

## Fase P0 — Integridad, confiabilidad y operación mínima real (primero)

### P0-A. Certificación técnica y guardrails
- **Objetivo:** eliminar incertidumbre de producción.
- **Problema:** PG concurrencia no certificada en entorno actual; backups/restore no probados.
- **Incluye:** CI con PostgreSQL, ejecución 11 tests PG, runbook backup/restore probado, smoke de migraciones.
- **Estado actual:** SQLite tests 82 pass, 11 PG skip por auth local.
- **Módulos:** `backend/tests/*concurrency*`, CI, docs runbook.
- **Dependencias:** credenciales/runner CI (sin tocar secretos locales).
- **Riesgos:** race conditions ocultas.
- **Pruebas:** `TEST_POSTGRES=1 pytest -q tests/test_concurrency_postgres.py tests/test_inventory_concurrency_postgres.py`.
- **Criterios aceptación:** 11/11 pasan en CI PostgreSQL; backup/restore documentado y probado.
- **Prioridad:** P0. **Esfuerzo:** medio.

### P0-B. Sync offline base usable (no promesa vacía)
- **Objetivo:** que operaciones clave generen eventos sincronizables de forma confiable.
- **Problema:** outbox existe pero no hay transporte/inbox aplicado/conflictos.
- **Incluye:** outbox para todos los movimientos críticos (clientes/abonos/catálogo/config), endpoint export/import idempotente, worker de reintento, estados y observabilidad.
- **Estado actual:** outbox/inbox modelos + eventos ventas/inventario/caja.
- **Módulos:** `apps/sync`, sales/inventory/cash/customers services.
- **Dependencias:** P0-A.
- **Riesgos:** duplicados/conflictos de negocio.
- **Pruebas:** reintento, duplicado, corte de red, idempotencia.
- **Criterios aceptación:** evento generado y aplicado una sola vez; reintento seguro.
- **Prioridad:** P0. **Esfuerzo:** muy alto.

### P0-C. Ciclo comercial mínimo de colmado (compras + fiado completo)
- **Objetivo:** operar compra->stock->venta->cobro/deuda.
- **Problema:** no hay proveedores/compras/CxP; fiado básico sin límites/estado cuenta fuerte.
- **Incluye:** Supplier, Purchase/Reception (afecta stock/costo), CxP pagos; límite crédito cliente, estado de cuenta, bloqueo por saldo opcional.
- **Estado actual:** inventario manual y fiado básico existen.
- **Módulos:** nuevo `purchases/suppliers` + `customers/sales/cash`.
- **Dependencias:** modelo de unidades/pesables claro.
- **Riesgos:** inconsistencia costo/stock.
- **Pruebas:** recepción parcial, costo, deuda proveedor, crédito límite.
- **Criterios aceptación:** escenarios colmado (compra, venta fiado, abono, reposición) completos.
- **Prioridad:** P0. **Esfuerzo:** muy alto.

## Fase P1 — Operación diaria vendible

### P1-A. POS operación real
- **Objetivo:** cobrar rápido y sin fricción.
- **Incluye:** ventas en espera, flujo pesable, scanner/balanza, tickets/reimpresión, permisos de descuento/anulación, UX táctil.
- **Dependencias:** P0-C parcial.
- **Criterios aceptación:** cajero completa venta común < 10s; fiado y mixto sin errores.
- **Prioridad:** P1. **Esfuerzo:** alto.

### P1-B. Caja robusta
- **Objetivo:** cuadre defendible.
- **Incluye:** arqueo por método/denominación, cierre ciego opcional, gastos categorizados, diferencias justificadas.
- **Dependencias:** caja actual.
- **Criterios aceptación:** cierre diario con desglose y auditoría.
- **Prioridad:** P1. **Esfuerzo:** medio.

### P1-C. Reportes operativos esenciales
- **Objetivo:** decisiones diarias.
- **Incluye:** ventas por período/sucursal/cajero, margen básico, productos top/bajo stock, cuentas por cobrar/pagar, caja.
- **Dependencias:** P0-C, P1-B.
- **Criterios aceptación:** KPIs cuadran con transacciones.
- **Prioridad:** P1. **Esfuerzo:** medio.

### P1-D. UX/UI consistente (sistema de diseño)
- **Objetivo:** percepción de producto profesional.
- **Incluye:** design system unificado, estados vacíos/error/carga, accesibilidad, admin pages al nivel POS.
- **Dependencias:** ninguna (paralelo controlado).
- **Criterios aceptación:** checklist visual por pantalla; responsive validado.
- **Prioridad:** P1. **Esfuerzo:** medio.

## Fase P2 — Administración y control

### P2-A. Compras avanzadas e inventario profundo
- Conteos físicos, transferencias, ajustes auditados, multi-almacén.
- **Esfuerzo:** alto.

### P2-B. Clientes/CRM básico y cobranza
- Historial compras, límites, aging, recordatorios (WhatsApp integración futura).
- **Esfuerzo:** medio.

### P2-C. Desktop distribuible (Tauri)
- Sidecar backend empaquetado, data dir OS, updater, firma, smoke nativo, impresora/cajón.
- **Dependencias:** P1 estable.
- **Esfuerzo:** muy alto.

## Fase P3 — Finanzas y fiscalidad RD

### P3-A. Módulo fiscal e-CF (diseño y base)
- Modelo comprobante fiscal, secuencias e-CF, estados DGII, contingencia, reintentos, auditoría.
- **Dependencias:** ventas/compras/clientes estables.
- **Esfuerzo:** muy alto.

### P3-B. Cumplimiento y reportes fiscales
- 606/607/608/IT-1, notas crédito/débito fiscales, trazabilidad.
- **Dependencias:** P3-A.
- **Esfuerzo:** alto.

## Fase P4 — Inteligencia e integraciones
- Integraciones WhatsApp, pagos, import/export, API pública, alertas.
- **Esfuerzo:** alto.

## Fase P5/P6 — Escala y excelencia
- Multi-sucursal avanzada, contabilidad completa, nómina, fidelización avanzada, ecosistema.
- **Esfuerzo:** muy alto.

## Secuencia recomendada (30/60/90+)
- **30 días:** P0-A + diseño técnico P0-B/P0-C + UX system base.
- **60 días:** P0-B mínimo + P0-C (proveedores/compras/fiado fuerte) + P1-B.
- **90+ días:** P1-A/P1-C + P2-C (desktop) + P3-A diseño fiscal.
