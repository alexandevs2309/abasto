# Roadmap — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## Fase 0 — Fundación e ingeniería del producto (completada documentalmente)
**Objetivo:** visión, arquitectura, dominio, riesgos, estructura, gobierno.
- Entregables: AGENTS, docs base, ADRs, roadmap, riesgos, expediente.
- Salida: aprobación humana. **Aprobada por propietario el 2026-12-15.**

## Fase 1 — Esqueleto técnico y núcleo confiable (EN CURSO)
**Objetivo:** repo runnable, CI, identidad, tenancy, auditoría, base DB/migraciones.
- Monorepo/backend/frontend/desktop skeleton. **(iniciado)**
- Django + DRF + PostgreSQL + migraciones.
- Auth/RBAC básico + tenant scope.
- Angular shell + módulo login/layout.
- Tauri 2 shell PoC (empaquetado sidecar) — ver ADR-0006.
- CI: lint, tests, build.
- Observabilidad mínima.
**Dependencias:** Fase 0 aprobada. **Autorizada.**

## Fase 2 — Catálogo y POS mínimo vendible local
**Objetivo:** vender localmente con trazabilidad.
- Productos, barcodes, precios, impuestos.
- POS: carrito, cobro, pagos mixtos, tickets.
- Caja: apertura/cierre/arqueo.
- Inventario: movimientos por venta/devolución.
- Impresión térmica básica.
- Offline local (SQLite/outbox) en desktop.

## Fase 3 — Inventario y compras
- Recepciones, ajustes, transferencias, conteos.
- Proveedores, órdenes de compra, CxP básica.
- Kardex y alertas.

## Fase 4 — Clientes, crédito y finanzas
- Clientes, fiado, abonos, límites.
- Gastos, CxC/CxP, flujo caja.
- Reportes financieros.

## Fase 5 — Sincronización multi-sucursal
- Sync agent robusto.
- Server local LAN.
- Conflictos y consola de reconciliación.
- Consolidación central.

## Fase 6 — Fiscalidad RD (e-CF)
- Modelo fiscal completo.
- Secuencias NCF/e-CF.
- Firma, envío, acuse, contingencia.
- Pruebas con ambiente DGII (cuando autorizado).
- **Hito externo:** certificación DGII.

## Fase 7 — Restaurante
- Mesas, comandas, KDS, modificadores.
- Recetas/consumo.

## Fase 8 — SaaS y escalado
- Provisioning, billing/licencias.
- Multi-tenant operativo.
- Hardening, SLOs, DR.

## Fase 9 — IA asistiva
- Recomendaciones, pronósticos, alertas.
- Solo lectura/recomendación.

## Hitos transversales
- Seguridad y backups desde Fase 1.
- Pruebas de caos sync desde Fase 2.
- Matriz hardware incremental.
- Documentación viva y ADRs por decisión estructural.
