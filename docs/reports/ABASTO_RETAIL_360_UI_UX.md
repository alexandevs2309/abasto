# ABASTO Retail 360 — Auditoría UI/UX

Fecha: 2026-03-12
HEAD: `bf22b22`

## Método
- Inspección de código de pantallas Angular y estilos (`frontend/src/app/pages/*`, `styles.css`).
- Build Angular PASS.
- **No se ejecutó validación visual en navegador/Tauri en esta sesión** (limitación de entorno). No se declaran capturas nuevas.

## Hallazgos

### Positivos
- Navegación por capacidades/rol (menú filtra por permisos).
- POS con búsqueda, carrito, cobro modal, ticket, validación básica de caja abierta.
- Caja con flujo de apertura/cierre, esperado/contado/diferencia (mejorado), resumen de turno.
- Dashboard con KPIs básicos reales desde API.
- Tema claro/oscuro y diseño visual más coherente que la versión anterior.

### Problemas UX críticos

| # | Hallazgo | Impacto | Estado |
|---|---|---|---|
| UX-01 | Complejidad conceptual: terminal/caja registradora/sesión/setup confunde | Alto | Parcialmente mitigado |
| UX-02 | Demasiados pasos/configuración inicial para primer uso | Alto | Parcial (registro crea empresa) |
| UX-03 | POS imprimía solo manual antes; ahora auto-navega a ticket | Medio | Corregido en código |
| UX-04 | Cierre de caja no mostraba claramente esperado/sobra/falta antes | Alto | Corregido en código |
| UX-05 | Listados largos sin filtros fuertes por contexto/fecha por defecto | Medio | Abierto |
| UX-06 | Mensajes/errores técnicos visibles en algunas pantallas | Medio | Parcial |
| UX-07 | Falta flujo guiado de primera venta (crear producto -> abrir caja -> vender) | Alto | Abierto |
| UX-08 | Sin E2E visual ni pruebas de usabilidad medidas | Alto | Abierto |

## Pantallas revisadas (código)

Dashboard, POS, ticket, caja, ventas, catálogo, inventario, compras, proveedores, CxP, gastos, clientes, usuarios, setup/business-setup, login, audit.

## Recomendaciones prioritarias
1. Modo "primera venta" guiado.
2. Simplificar modelo visible: “Caja” (operación) vs “Configuración de cajas” (admin).
3. POS: mantener cobro rápido (efectivo por defecto) y opciones avanzadas ocultas.
4. Validar visualmente en Tauri con capturas reales.
5. Medir tiempos/clics de tareas críticas.
