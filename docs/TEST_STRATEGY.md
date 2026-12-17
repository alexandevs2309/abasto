# Estrategia de Pruebas — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Principios

- La calidad se diseña desde Fase 0.
- Ninguna funcionalidad crítica se considera terminada sin pruebas y evidencia.
- Pruebas reproducibles, automatizadas en CI cuando exista código.

## 2. Pirámide

| Nivel | Objetivo | Herramienta propuesta |
|---|---|---|
| Unit | reglas de dominio puras | pytest / pytest-django |
| Integración | DB, repos, transacciones | pytest + PostgreSQL/SQLite |
| Contrato API | OpenAPI/requests/responses | schemathesis / tests de contrato |
| E2E | flujos POS/backoffice | Playwright |
| Manual guiado | hardware, UX física, contingencia DGII | checklists |

## 3. Cobertura por dominio

Cada dominio debe tener:
- pruebas unitarias;
- pruebas de integración;
- pruebas de permisos;
- pruebas de persistencia/migración;
- pruebas de concurrencia/conflicto cuando aplique;
- criterios de aceptación.

## 4. Escenarios críticos obligatorios

1. **Dos terminales vendiendo simultáneamente**: sin colisión de secuencias, sin pérdida.
2. **Desconexión durante venta**: venta local confirmada, outbox pendiente.
3. **Apagado durante cobro**: transacción atómica; no doble cobro.
4. **Reenvío duplicado**: idempotencia, una sola operación efectiva.
5. **Devolución parcial**: stock/pagos/saldos correctos.
6. **Inventario insuficiente**: política explícita (bloquear o permitir con permiso).
7. **Dos sucursales datos relacionados**: conflictos manejados por regla.
8. **Recuperación de backup**: restauración verificable.
9. **Acceso cruzado entre empresas**: denegado.
10. **Error transmisión fiscal**: estado fiscal rechazado/contingencia, venta comercial según política.
11. **Impresora desconectada**: trabajo en cola/error visible, no rompe venta.
12. **Sync interrumpida**: reanuda desde cursor.

## 5. Pruebas de offline/sync

- commit local + outbox en misma transacción.
- replay de outbox.
- dedupe inbox.
- reordenamiento de eventos.
- clock skew.
- partición de red.
- reconciliación.

## 6. Pruebas de seguridad

- RBAC por rol/contexto.
- tenant isolation.
- sesiones revocadas.
- rate limit auth.
- validación input.
- secretos no expuestos en logs.

## 7. Pruebas fiscales (cuando se implemente)

- asignación secuencia.
- idempotencia envío.
- rechazo DGII manejado.
- contingencia.
- nota crédito referencia válida.
- evidencia almacenada.
- **No certificar cumplimiento sin pruebas oficiales**.

## 8. Pruebas de rendimiento (base)

- venta simple en hardware modesto.
- búsqueda de producto por barcode.
- cierre de caja con volumen.
- sync batch 1000 eventos.
- reporte mensual por sucursal.

## 9. Datos de prueba

- Fixtures sintéticos etiquetados como demo/test.
- Sin datos reales de clientes.
- Generadores deterministas para reproducibilidad.

## 10. Criterios de salida de fase (futuros)

- Unit/integration/contract passing en CI.
- Escenarios críticos P0 cubiertos.
- Sin defectos abiertos de pérdida de datos.
- Evidencia de backup/restore.
- Revisión de seguridad básica.
