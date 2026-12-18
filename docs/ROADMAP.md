# Roadmap — ABASTO (COLMADO OS)

- **Estado:** Activo (Fase 1 en consolidación)
- **Actualizado:** 2026-12-18

## Identidad
- Nombre comercial: **ABASTO**.
- Nombre técnico/codename: **COLMADO OS**.

## Fase 0 — Fundación e ingeniería del producto
**Estado: Completada (documental).**
- Visión, arquitectura, dominio, riesgos, ADRs, expediente.

## Fase 1 — Esqueleto técnico y núcleo confiable
**Estado: En consolidación (avance real significativo).**
Completado:
- Monorepo backend/frontend/desktop.
- Django+DRF+modelado base+migraciones.
- Auth/RBAC básico + tenant scope + auditoría.
- Catálogo, inventario (movimientos), caja (sesiones/movimientos), ventas/pagos/devoluciones/void, clientes/fiado.
- `business_type` por empresa y diferenciación UI por perfil (colmado/minimarket/supermercado).
- POS con 3 layouts estructurales; imagen de producto; top-sold.
- CI/evidencias reportadas en docs.

Pendiente para cerrar Fase 1:
- Certificación PG concurrencia (11 tests) con config de entorno válida.
- Tauri empaquetado funcional (sidecar/backend strategy, media/rutas, smoke nativo).
- Consolidación UX restante en módulos no-POS al mismo nivel.
- Hardening seguridad/operación (CORS/prod, storage media, backups).

## Fase 2 — POS mínimo vendible local
**Estado: Parcialmente adelantada.**
- Productos/barcodes/precios/impuestos básicos: parcial.
- POS carrito/cobro/pagos mixtos: implementado (validar en Tauri/hardware).
- Tickets/impresión térmica: pendiente.
- Offline local robusto (outbox/sync): pendiente.

## Fase 3 — Inventario y compras
Pendiente (recepciones OC, transferencias, conteos, CxP, kardex avanzado).

## Fase 4 — Clientes, crédito y finanzas
Parcial (clientes/fiado/abonos básicos). Pendiente reportes financieros/gastos.

## Fase 5 — Sincronización multi-sucursal
Pendiente.

## Fase 6 — Fiscalidad RD (e-CF)
Pendiente (requiere validación legal/técnica DGII).

## Fase 7 — Restaurante
Pendiente.

## Fase 8 — SaaS y escalado
Pendiente.
