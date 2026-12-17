# ADR-0005 — Fiscalidad desacoplada del núcleo comercial

- **Estado:** Aceptado
- **Fecha:** 2026-12-15

## Contexto
La fiscalidad dominicana (NCF/e-CF/DGII) tiene reglas específicas y cambiantes. Mezclarla con ventas/inventario acopla el core.

## Decisión
Crear módulo/adaptador fiscal con estado independiente, evidencia y colas idempotentes; el core emite eventos comerciales.

## Alternativas
- Lógica fiscal dentro de Sales: rechazada por acoplamiento.
- Servicio externo desde día 1: prematuro.

## Consecuencias
- Positivas: cumplimiento evolutivo, pruebas aisladas, menor riesgo regulatorio.
- Negativas: más modelado inicial.
