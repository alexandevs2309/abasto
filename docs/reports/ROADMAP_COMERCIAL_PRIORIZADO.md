# Roadmap comercial priorizado — COLMADO OS

Fecha: 2026-12-17  
Base: auditoría de realidad comercial (código real, no supuestos).

## Principio de priorización
Priorizar flujos que conectan dinero, inventario y deuda. No crear módulos aislados.

## P0 — Impide operar o compromete integridad

### Bloque P0.1 — Unidades comerciales y catálogo vendible para colmado
- **Resultado:** vender por unidad/paquete/libra/kg/litro sin errores.
- **Incluye:** unidad de medida, producto con unidad base/venta, precio por unidad, cantidad fraccionada controlada, barcode único por empresa.
- **Backend:** modelos UoM/ProductUnit/Conversion, validaciones en sales/inventory, migraciones.
- **Frontend:** campos en catálogo/POS, selector unidad, UX peso/cantidad.
- **Datos:** migración de productos existentes a unidad por defecto.
- **Dependencias:** ninguna.
- **Pruebas:** venta fraccionada, conversión, stock correcto, PG concurrencia.
- **Riesgo:** migración de stock/precios.
- **Terminado cuando:** una venta por libra y por unidad descuenta stock correcto y total correcto.

### Bloque P0.2 — Clientes y fiado/CxC básico
- **Resultado:** vender a crédito y cobrar después con trazabilidad.
- **Incluye:** Customer, cuenta por cobrar, venta a crédito, saldo, abonos, estado cuenta.
- **Backend:** modelos Customer/AccountReceivable/ARPayment, método de pago/estado crédito, transacciones.
- **Frontend:** CRUD cliente, POS seleccionar cliente/fiado, pantalla abonos.
- **Datos:** nuevas tablas; ventas existentes no crédito.
- **Dependencias:** P0.1 recomendable.
- **Pruebas:** crédito crea deuda, abono reduce saldo, no doble abono, aislamiento tenant.
- **Riesgo:** confundir pago con abono.
- **Terminado cuando:** escenarios 5 y cobro quedan completos.

### Bloque P0.3 — Compras, suplidores y CxP básico
- **Resultado:** reponer mercancía con costo real y deuda a suplidor.
- **Incluye:** Supplier, Purchase, PurchaseLine, recepción total/parcial, entrada inventario ligada a compra, CxP, pagos a suplidor.
- **Backend:** servicios transaccionales, actualización stock/costo, documentos suplidor.
- **Frontend:** suplidores, compras, recepción, cuentas por pagar.
- **Datos:** nuevas tablas.
- **Dependencias:** P0.1.
- **Pruebas:** recepción parcial, no duplicar stock, costo actualizado, pago reduce saldo.
- **Riesgo:** lógica de costo (último/promedio) mal definida.
- **Terminado cuando:** escenarios 2 y 6 completos.

### Bloque P0.4 — Caja operativa real (movimientos manuales y conciliación)
- **Resultado:** explicar cada peso en caja.
- **Incluye:** endpoint/UI para IN/OUT manual (gasto/retiro/depósito), categorías de motivo, referencias, arqueo por método, diferencia justificada.
- **Backend:** permisos, validaciones, ledger cash inmutable.
- **Frontend:** registrar movimiento, resumen por método, cierre detallado.
- **Datos:** puede usar CashMovement existente.
- **Dependencias:** ninguna.
- **Pruebas:** no cerrar sesión cerrada, no saldo negativo si se define, trazabilidad.
- **Riesgo:** permitir ajustes sin control.
- **Terminado cuando:** escenario 7 y 8 completos.

## P1 — Necesario para operación normal

### Bloque P1.1 — Gastos y resultado operativo básico
- **Resultado:** saber si el colmado gana o pierde.
- **Incluye:** Expense, categorías gasto, pagos de gastos, reporte ingresos/egresos/resultado simple.
- **Backend:** modelos/servicios, integración caja.
- **Frontend:** gastos, listado, resumen.
- **Dependencias:** P0.4.
- **Pruebas:** gasto afecta caja y reportes.
- **Terminado cuando:** propietario ve gastos del día/mes y resultado básico.

### Bloque P1.2 — Inventario operativo avanzado
- **Resultado:** controlar merma, reposición y conteos.
- **Incluye:** min_stock, alertas, conteo físico (sesión), diferencias, motivo obligatorio.
- **Backend:** stock mínimo, documento conteo.
- **Frontend:** alertas, pantalla conteo.
- **Dependencias:** P0.1.
- **Terminado cuando:** se detectan agotados y se registra conteo con diferencias.

### Bloque P1.3 — POS rápido para colmado
- **Resultado:** cobrar rápido en hora pico.
- **Incluye:** flujo escáner, atajos teclado, búsqueda rápida, tickets/reimpresión controlada, clientes frecuentes.
- **Backend:** endpoints búsqueda optimizada.
- **Frontend:** UX POS.
- **Dependencias:** P0.1/P0.2.
- **Terminado cuando:** venta normal < pocos pasos, barcode funcional.

### Bloque P1.4 — Reportes operativos confiables
- **Resultado:** decisiones diarias.
- **Incluye:** ventas por día/cajero/método, productos más vendidos, por cobrar/pagar, caja por turno, stock bajo.
- **Backend:** endpoints agregación.
- **Frontend:** filtros reales.
- **Dependencias:** P0.2-P0.4.
- **Terminado cuando:** métricas cuadran con datos transaccionales.

## P2 — Importante para administración y control

### Bloque P2.1 — Costeo e historial
- Costo promedio/último, historial precios/costos, margen por producto/venta.
- Dependencias: P0.3.

### Bloque P2.2 — Seguridad operativa y auditoría UX
- Matriz fina de permisos, aprobación descuentos/anulaciones, auditoría consultable por operación/empleado.
- Dependencias: RBAC base existente.

### Bloque P2.3 — Impresión térmica nativa y hardware
- Integración Tauri/Rust, cola impresión, plantilla configurable.
- Dependencias: ticket web actual.

## P3 — Evolución

### Bloque P3.1 — Lotes y vencimientos
- Para perecederos/medicinas.

### Bloque P3.2 — Cotizaciones/promociones/fidelización
- Solo tras P0/P1.

### Bloque P3.3 — Multisucursal avanzado
- Transferencias entre sucursales, consolidación.

## Orden recomendado (ejecución)
1. P0.1 Unidades comerciales.
2. P0.4 Caja operativa real.
3. P0.2 Clientes/fiado/CxC.
4. P0.3 Compras/suplidores/CxP.
5. P1.1 Gastos y resultado.
6. P1.2 Inventario operativo avanzado.
7. P1.3 POS rápido.
8. P1.4 Reportes confiables.
9. P2.1 Costeo/historial.
10. P2.2/P2.3 endurecimiento.

## Fuera de alcance (mantener excluido)
- DGII/NCF/e-CF.
- Sync offline multi-dispositivo.

## Actualización de estado (2026-12-17)
- **P0.4 Caja operativa real**: PARCIAL. Implementado movimiento manual IN/OUT en caja (API+UI+tests). Pendiente: gastos categorizados, retiros/depósitos tipados, conciliación por método de pago, reportes de caja.
- **P0.1 Unidades comerciales**: PENDIENTE.
- **P0.2 Clientes/fiado/CxC**: PENDIENTE.
- **P0.3 Compras/suplidores/CxP**: PENDIENTE.
- **P1.1+**: PENDIENTE.
