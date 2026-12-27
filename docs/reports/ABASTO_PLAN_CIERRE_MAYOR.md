# ABASTO — Plan ejecutable (pendientes mayores)

**Fecha:** 2026-12-27  
**Estado:** Plan (no implementado)

## A. Restauración real controlada (cerrar operativo)
1. **SQLite (ya smoke OK):** repetir sobre copia de DB real de prueba (no productiva).
2. **PostgreSQL (pendiente):**
   - crear DB temporal de prueba
   - aplicar migraciones + seed mínimo
   - ejecutar backup (`scripts/backup_db.sh postgres ...`)
   - restaurar en DB temporal destino (`CONFIRM_RESTORE=YES scripts/restore_db.sh postgres ...`)
   - validar login, abrir caja, venta, fiado, abono, cierre
3. Registrar evidencia en `docs/reports/evidence/` (comando, timestamp, resultado).
4. Definir rutina operativa (frecuencia backup, ubicación, responsable, prueba mensual de restore).

## B. Sync offline de dominio real (bloque mayor)
**No iniciar codificación sin diseño aprobado.**
### Fase B1 - Diseño
- Definir entidades sincronizables (productos, clientes, ventas, pagos, caja, inventario, gastos, compras).
- Definir fuente de verdad y reglas de conflicto por entidad (sin last-write-wins en dinero/inventario).
- Definir idempotencia y orden (eventos versionados).
### Fase B2 - Contratos
- Esquemas de eventos por entidad + versionado.
- Reglas de dedupe/replay.
### Fase B3 - Implementación incremental
- Empezar por catálogo/clientes (bajo riesgo).
- Luego ventas/pagos/caja/inventario con reconciliación.
### Fase B4 - Pruebas
- Offline real, reconexión, duplicados, reintentos, reloj desfasado, conflictos.

## C. Fiscal e-CF/DGII (bloque mayor, regulado)
**No declarar cumplimiento sin validación DGII.**
1. Levantar requerimientos e-CF vigentes (tipos comprobantes, XML, firma, secuencias, contingencia, estados).
2. Diseñar módulo fiscal desacoplado (adapter) del núcleo comercial.
3. Implementar sandbox/pruebas DGII.
4. Manejar contingencia y reenvíos idempotentes.
5. Auditoría y reportes fiscales.
6. Validación formal/certificación según aplique.

## Orden recomendado
1. Cerrar restauración PG controlada (operación).
2. Cerrar matriz IDOR 100% con evidencia.
3. Diseñar sync dominio (ADR + pruebas).
4. Fiscal DGII en módulo separado.
