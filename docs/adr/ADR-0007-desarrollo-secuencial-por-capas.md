# ADR-0007 — Desarrollo secuencial por capas

- **Estado:** Aceptado (instrucción del propietario, 2026-12-16)
- **Fecha:** 2026-12-16

## Contexto
Se detectó riesgo de mezclar cambios de backend y frontend antes de estabilizar contratos y reglas de negocio, lo que aumenta regresiones y deuda.

## Decisión
Adoptar metodología oficial secuencial por capas:
1. Backend (modelos, reglas, transacciones, permisos, idempotencia, endpoints, pruebas).
2. Auditoría y estabilización de contratos API (OpenAPI, errores, estados, permisos, compatibilidad).
3. Frontend (solo sobre contratos estables; sin duplicar reglas ni simular).
4. Integración y pruebas de aceptación (E2E, regresión, permisos, consistencia).

No se avanza de capa sin criterios de aceptación y reporte verificable. Si frontend requiere cambio backend: detener, volver a backend, actualizar contrato, reanudar.

## Consecuencias
- Positivas: integridad, trazabilidad, menor retrabajo.
- Negativas: menor velocidad aparente.
- Regla: backend es autoridad; frontend no calcula importes comerciales.
