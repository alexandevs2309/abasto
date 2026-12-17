# ADR-0003 — Offline-first con Outbox/Inbox

- **Estado:** Aceptado
- **Fecha:** 2026-12-15

## Contexto
Se requiere operar sin Internet y sincronizar sin perder ni duplicar operaciones.

## Decisión
Usar base local transaccional + patrón Outbox/Inbox + IDs globales + idempotencia + reconciliación.

## Alternativas consideradas
- **LWW global**: rechazado para ventas/pagos/inventario.
- **Replicación DB ciega**: riesgosa con lógica de negocio y conflictos.
- **Sync por timestamps solamente**: insuficiente.

## Consecuencias
- Positivas: robustez, trazabilidad, replay.
- Negativas: complejidad de diseño y pruebas.
- Mitigación: matriz de conflictos, simuladores, observabilidad.
