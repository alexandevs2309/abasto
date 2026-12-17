# ADR-0008 — Secuencia transaccional para numeración de ventas

- **Estado:** Aceptado (Fase 1)
- **Fecha:** 2026-12-16

## Contexto
`_next_sale_number` usaba `MAX/count` (no seguro ante concurrencia). Puede colisionar bajo solicitudes simultáneas.

## Decisión
Usar tabla `SaleSequence` (OneToOne por Company) con `last_value` incrementado dentro de `transaction.atomic()` y fila bloqueada con `select_for_update()`.

## Consecuencias
- Unicidad por empresa protegida por secuencia + constraint unique `(company, sale_number)`.
- Si la secuencia no existe, se inicializa desde último `S-########` existente.
- En PostgreSQL con concurrencia real, `select_for_update` serializa incrementos por empresa.
- **Pendiente validar en PG real** (bloqueado en este entorno).
