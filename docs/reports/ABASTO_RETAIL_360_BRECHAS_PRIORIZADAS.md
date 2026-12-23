# ABASTO Retail 360 — Brechas Priorizadas

Fecha: 2026-03-12
HEAD: `bf22b22`

## P0 (bloquea confianza comercial)
1. **IDOR/cross-company por payload**: pruebas y validación uniforme de FKs por empresa en create/update (todos los módulos).
2. **Cierre/flujo de caja claro y único**: eliminar confusión caja registradora/sesión/setup; evitar sesiones abiertas dispersas.
3. **Flujo “primera venta” guiado**: registro -> negocio -> producto -> abrir caja -> vender -> ticket.
4. **Concurrencia PostgreSQL certificada**: ejecutar suite Postgres y pruebas de concurrencia reales.
5. **Sync: no prometer offline comercial completo**: limitar claims; definir qué funciona offline realmente.

## P1 (piloto colmado)
1. E2E flujo POS completo (venta efectivo/mixta/crédito, devolución, ticket, caja).
2. Validación visual Tauri con capturas reales.
3. Impresión térmica/ESC-POS (o integración desktop confiable).
4. Hardening de permisos en acciones sensibles (void/refund/cancel) + auditoría visible.
5. Reportes con trazabilidad a transacciones (no solo KPIs calculados en frontend).

## P2 (minimarket)
1. Promociones/descuentos controlados.
2. Recepciones/transferencias multi-almacén robustas.
3. Balanza/códigos pesables.
4. Gestión de costos/márgenes confiable.
5. Pruebas de carga y operación multi-caja.

## P3 (supermercado / fiscal)
1. DGII e-CF (arquitectura -> integración -> certificación) — decisión y proyecto aparte.
2. Lotes/vencimientos/mermas avanzadas.
3. Consolidación multi-sucursal/reportes avanzados.
4. Offline dominio completo con resolución de conflictos certificada.
