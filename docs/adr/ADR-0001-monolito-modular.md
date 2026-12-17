# ADR-0001 — Monolito modular como arquitectura base

- **Estado:** Aceptado (Fase 0)
- **Fecha:** 2026-12-15

## Contexto
COLMADO OS requiere integridad transaccional fuerte (ventas, pagos, inventario, caja), operación offline y un equipo/producto en etapa fundacional. Microservicios aumentarían complejidad operativa y de consistencia sin evidencia de necesidad.

## Decisión
Adoptar **monolito modular** con límites de dominio explícitos, contratos internos y posibilidad de extracción futura.

## Alternativas consideradas
1. **Microservicios desde inicio** — rechazado: sobrecosto operativo, transacciones distribuidas complejas, debugging difícil.
2. **Monolito no modular** — rechazado: alto riesgo de acoplamiento.
3. **Modular monolith** — seleccionado.

## Consecuencias
- Positivas: simplicidad de despliegue, transacciones locales, menor latencia, evolución controlada.
- Negativas: requiere disciplina de límites; un despliegue por aplicación.
- Mitigación: ADRs, módulos con interfaces, pruebas de arquitectura.
