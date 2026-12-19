# ABASTO — Auditoría General (Vida real vs Sistema actual) + Visual (Nexo/Garvix)

- Fecha: 2026-03-12
- Tipo: auditoría funcional/operativa + auditoría visual UX/UI
- Estado: **Borrador de trabajo (evidencia por código/UI local)**
- Alcance: sistema actual en workspace (backend Django/DRF + frontend Angular + desktop Tauri shell)
- Fuera de alcance: certificación fiscal DGII, e2e navegador automatizado completo, pruebas en hardware POS real

## 1. Método (evidencia)

- Revisión de módulos/rutas reales (`frontend/src/app/app.routes.ts`, páginas de POS/Caja/Compras/CxP/Gastos/Inventario/Usuarios).
- Revisión de reglas backend (permisos/roles, ventas, caja, inventario, compras, CxP, gastos, sync, scope por sucursal).
- Revisión de reportes previos: `ABASTO_INGENIERIA_INVERSA_NEXO_GARVIX_V2.md`, `ABASTO_VALIDACION_VISUAL_V2.md`.
- Referencia visual Nexo/Garvix: **solo pública** (sin acceso autenticado), ya documentada en evidencia previa.

## 2. Auditoría operativa (vida real vs sistema)

Leyenda: **OK** = cubierto de forma usable / **Parcial** = existe pero falta flujo o control / **Falta** = no existe / **Confuso** = existe pero UX/flujo poco claro.

| Proceso real (colmado/minimarket) | Estado | Evidencia actual | Brecha principal |
|---|---:|---|---|
| Inicio de sesión y entrada por rol | Parcial | Login + landing por capacidad (admin→Inicio, cajero→POS); menú por capacidades | Falta onboarding guiado por rol/estado (mensaje global “qué falta”) |
| Configurar negocio (sucursal/terminal/caja) | Parcial | `Contexto operativo` con auto-resolve de 1 opción y creación inline | Sigue técnico; falta wizard inicial solo para admin y bloqueo claro para cajero sin config |
| Abrir turno de caja (fondo) | OK | Caja tiene panel “Abrir turno de caja”; POS redirige a caja si falta sesión | Falta impresión/comprobante de apertura y responsable/turno más visible |
| Vender rápido en mostrador (POS) | OK/Parcial | POS funcional (carrito, búsqueda, cobro modal, cash/card/transfer/credit, ticket) | 3 layouts por perfil aumentan complejidad; falta flujo táctil/escáner más pulido y validaciones UX finas |
| Cobro mixto / cálculo de cambio | OK | Modal de cobro con total/pagado/cambio y validación | Falta pagos rápidos (monto exacto, denominaciones rápidas) más visibles |
| Fiado/crédito a cliente | Parcial | Cliente en POS y módulo Clientes; ventas soportan crédito | Falta flujo completo de cobro de deuda/saldos, límites y estado de cuenta claro |
| Devoluciones / anulaciones venta | Parcial (backend) | Backend de ventas contempla void/returns (según módulos existentes) | UI de devolución/anulación no auditada como flujo completo de mostrador |
| Consulta historial de ventas / ticket | OK | Ventas + ticket/print | Falta filtros avanzados (cajero, método, rango) y resumen de turno |
| Arqueo ciego y cierre de caja | OK | Arqueo por monto/denominaciones, confirmación modal, diferencia calculada por backend | Falta comprobante de cierre y vista de “resumen de turno” (ventas/gastos/retiros) |
| Movimientos manuales de caja (entrada/salida) | OK | Movimiento manual IN/OUT en sesión abierta | Falta motivos estandarizados y reporte por motivo |
| Control de inventario (existencias/movimientos) | OK | Inventario con movimientos y trazabilidad; no edición directa de stock | Falta vista rápida de reposición mínima y alertas operativas más accionables |
| Catálogo/productos/categorías | OK | CRUD catálogo/categorías; imagen; stock visible | Falta importación masiva, códigos de barra/variantes avanzadas |
| Compras a proveedores (OC) | OK/Parcial | OC + confirmar + recepción parcial + impacto inventario/costo | Falta edición de líneas más rica, impuestos/descuentos/flete y estados logísticos |
| Cuentas por pagar (CxP) | Parcial | CxP automática por recepción, pagos parciales FIFO/asignación, anulación pago, resumen deuda proveedor | Falta abonos con comprobante, aging (vencidas), límite/crédito proveedor, historial imprimible |
| Gastos operativos | OK/Parcial | Gastos POSTED/VOID con efecto caja (cash) e idempotencia | Falta categorías predefinidas por negocio, adjuntos/comprobante, reportes por período |
| Usuarios, roles y permisos | Parcial fuerte | Roles owner/admin/supervisor/cashier/warehouse/auditor + overrides allow/deny + UI checkboxes | Falta UI avanzada (plantillas, agrupación, “ver efectivo”), auditoría de cambios de permisos |
| Seguridad por sucursal (multi-sucursal) | Parcial | `enforce_branch_scope` en operaciones sensibles clave | Falta cobertura total en lecturas no críticas y tests dedicados por módulo |
| Reportes / decisiones del negocio | Parcial | Inicio con KPIs y paneles (ventas, caja, inventario, sync) | Falta reportes reales de margen, rotación, ventas por hora/cajero, cuentas por cobrar/pagar, exportación |
| Sync/offline (confianza operativa) | Parcial | Base sync P0-B (outbox/inbox/device token/cursor/UI/worker Tauri) con límites documentados | No listo para afirmar sync financiero/inventario remoto completo; faltan certificaciones E2E y reglas de dominio |
| Auditoría/trazabilidad | Parcial | Audit log y eventos en operaciones clave | Falta vista más útil (filtros UX, diff legible, exportar) |

## 3. Lo que ya funciona bien (valor real)

- **Núcleo transaccional visible**: ventas, caja, inventario, compras, CxP y gastos están conectados a backend real.
- **Trazabilidad mejorada**: movimientos de inventario/caja y anulaciones con reverso (patrón correcto).
- **Permisos y roles**: base sólida y mejor que un CRUD simple (RBAC + overrides).
- **UX base**: modales/toasts y separación operación vs configuración reducen errores.
- **POS**: ya se siente más “producto” que “pantalla CRUD”.

## 4. Brechas críticas (prioridad negocio)

### P1 (cerrar pronto)
1. **Flujo de turno/caja más guiado**: abrir caja al entrar cajero y resumen de turno al cerrar.
2. **Cuentas por cobrar (fiado) completo**: estado de cuenta, abonos, saldo visible, historial.
3. **CxP cierre operativo**: aging/vencimientos, comprobante de pago/anulación, mejor resumen.
4. **Reportes útiles de dueño**: ventas netas, gastos, utilidad bruta estimada (con permisos de costo), caja.

### P2
5. **Devoluciones/anulaciones UI** de venta (flujo mostrador claro, no solo backend).
6. **Compras más realistas**: impuestos/descuento/flete, proveedor/factura, mejor recepción.
7. **Hardening multi-sucursal** total + tests por módulo.

### P3
8. **Sync dominio** (cuando aplique) con reglas explícitas por agregado; no antes de cerrar P1/P2.
9. **E2E navegador por rol** + smoke desktop Tauri.

## 5. Auditoría visual (ABASTO vs Nexo/Garvix)

## 5.1 Objetivo visual (recordatorio)
- Parecido en **calidad y claridad** a Nexo/Garvix.
- No copia literal: identidad propia ABASTO.
- Prioridad: POS/caja/inventario legibles, rápidos y confiables.

## 5.2 Estado actual (honesto)

| Área | Estado | Comentario |
|---|---:|---|
| Sistema visual (tokens, componentes base) | Parcial alto | Hay base consistente (botones, cards, tablas, modales, toasts, light/dark) |
| Shell / navegación | Parcial | Mejor agrupación por dominios; aún densa para admin pequeño |
| POS | Parcial | Mucho mejor (modal de cobro); aún falta nivel “mostrador premium” (jerarquía y velocidad visual) |
| Caja | Parcial | Mejoró con modal de cierre; falta resumen de turno más visual |
| Módulos CRUD (compras/gastos/cxp) | Parcial | Funcionales y consistentes, pero todavía “admin tables” en varios lugares |
| Reportes/dashboard | Parcial | Útil, pero le falta narrativa visual de negocio (insights/alertas accionables) |
| Consistencia mobile/responsive | Parcial | Hay responsive, falta pulido fino en POS/caja |

## 5.3 Qué falta para acercarse más a Nexo/Garvix (sin copiar)

1. **POS “one-screen focus”**: carrito + cobro más protagonista, menos bloques secundarios visibles por defecto.
2. **Jerarquía visual más fuerte**: total, estado de caja, acciones primarias y alertas con más contraste/espacio.
3. **Tarjetas KPI más accionables**: no solo número; incluir CTA (“ver faltantes”, “abrir caja”, “cobrar deuda”).
4. **Estados vacíos y onboarding** con diseño más guiado (pasos y próximos pasos).
5. **Flujos de cierre/arqueo/pago** con resumen tipo “recibo” antes/después de confirmar.
6. **Microconsistencia**: iconografía, espaciados, densidad de tablas y títulos en todas las páginas.

## 6. Confusiones UX detectadas (a corregir)

- **Configuración técnica vs operación diaria**: mejoró, pero aún aparece en mentalidad de “setup” para usuarios no admin.
- **Caja (turno) vs Cajas (configuración)**: ya se renombró; falta reforzar en onboarding.
- **POS con múltiples modos**: útil, pero puede percibirse complejo; definir modo por defecto por perfil y ocultar opciones avanzadas.
- **Módulos administrativos**: demasiadas entradas para negocio pequeño (necesita “modo simple”).

## 7. Recomendación de ejecución (siguiente bloque)

### Bloque A (UX real + operación) — primero
- Flujo cajero: login → POS / Abrir caja (sin setup técnico).
- Cierre de caja con resumen de turno (ventas, efectivo esperado, gastos, diferencia).
- Fiado: estado de cuenta + abono.

### Bloque B (negocio)
- CxP: vencimientos/aging + comprobante.
- Reportes dueño: neto, gastos, caja, deuda.

### Bloque C (calidad visual)
- Refinar POS/caja al estilo “premium operativo” (inspiración Nexo/Garvix).
- Unificar tablas/formularios y empty states.

## 8. Criterio de “listo para uso real en colmado”

ABASTO puede considerarse “listo para piloto controlado” cuando:
- Cajero abre turno, vende, cobra mixto, imprime ticket y cierra caja sin confusión.
- Dueño ve ventas/gastos/deuda y faltantes del día.
- Compras/recepciones actualizan inventario y CxP correctamente.
- Permisos por rol impiden acciones indebidas.
- No hay pérdidas silenciosas de datos (sync/errores visibles).

**Estado actual:** cercano a piloto técnico interno; **aún no** piloto comercial amplio.
