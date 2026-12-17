# Mapa operativo — COLMADO OS (visión objetivo vs estado actual)

Fecha: 2026-12-17

## 1. Actores y responsabilidades

| Actor | Responsabilidades en colmado real | Soporte actual |
|---|---|---|
| Propietario/Owner | Configurar negocio, usuarios, precios, compras, revisar caja, deudas, margen | PARCIAL (config básica/reportes básicos) |
| Administrador | Catálogo, usuarios, supervisión operativa | PARCIAL |
| Supervisor/Encargado | Abrir/cerrar caja, controlar inventario, devoluciones, reposición | PARCIAL |
| Cajero | Vender, cobrar, consultar precios, registrar clientes (futuro) | PARCIAL |
| Suplidor | Entrega mercancía/crédito | INEXISTENTE como entidad |

## 2. Navegación objetivo (áreas principales)

1. **Inicio/Resumen diario**: ventas hoy, caja abierta, alertas stock, por cobrar/pagar. (hoy: `/reports` básico)
2. **POS**: venta rápida, cobro, ticket, cliente/fiado. (hoy: `/pos` básico)
3. **Ventas**: historial, detalle, anulaciones, devoluciones, cobros. (hoy: `/sales`)
4. **Caja**: apertura, movimientos, arqueo, cierre. (hoy: `/setup` + `/cash`)
5. **Productos/Inventario**: catálogo, categorías, existencias, ajustes, conteos. (hoy: `/catalog`, `/categories`, `/inventory`)
6. **Compras/Suplidores**: suplidores, compras, recepción, CxP, pagos. (hoy: inexistente)
7. **Clientes/CxC**: clientes, fiado, abonos, saldos. (hoy: inexistente)
8. **Gastos/Finanzas**: gastos, ingresos/egresos, utilidad. (hoy: inexistente)
9. **Reportes**: ventas, inventario, caja, deudas, margen. (hoy: básico)
10. **Administración**: empresa, sucursales, terminales, cajas, usuarios, roles, auditoría. (hoy: parcial)

## 3. Operaciones diarias (flujo esperado)

### Apertura
1. Encargado inicia sesión.
2. Selecciona sucursal/terminal/caja.
3. Cuenta fondo inicial y abre sesión de caja.
4. Verifica productos críticos/agotados.

### Operación
5. Cajero vende (escanea/busca), cobra (efectivo/transferencia/tarjeta/fiado autorizado).
6. Sistema descuenta inventario, registra pago o deuda, imprime ticket.
7. Encargado recibe mercancía de suplidor, actualiza stock/costo/CxP.
8. Se registran gastos menores desde caja (con comprobante/motivo).
9. Se registran abonos de clientes y pagos a suplidores.

### Cierre
10. Cajero/encargado cuenta efectivo, registra retiros/depósitos.
11. Sistema compara esperado vs contado por método.
12. Se genera resumen: ventas, devoluciones, gastos, cobros, pagos, diferencias.
13. Propietario revisa margen y pendientes.

## 4. Flujos de negocio conectados (objetivo)

- **Compra → recepción → inventario → costo → CxP**: inexistente.
- **Venta contado → inventario → pago → caja**: PARCIAL (CASH conectado; card/transfer no a caja/banco).
- **Venta fiado → CxC → abono → caja**: inexistente.
- **Pago suplidor → CxP → caja/banco**: inexistente.
- **Gasto → caja → resultado operativo**: inexistente.
- **Cierre caja → conciliación → resumen diario**: PARCIAL.

## 5. Mapa por área (qué debería poder hacer el usuario)

| Área | Hoy puede | Debe poder (colmado real) |
|---|---|---|
| Setup/Caja | Abrir sesión con monto inicial | Abrir turno, fondo por denominación, asignar cajero, ver estado equipo |
| POS | Buscar producto, carrito, descuento línea, cobrar mixto, confirmar | Escanear barcode, venta rápida teclado, productos pesables/unidades, clientes, fiado, referencias de pago, ticket térmico |
| Ventas | Ver historial, detalle, anular, devolver | Filtros avanzados, reimpresión controlada, notas crédito, motivo/permiso |
| Inventario | Ver stock, mover IN/OUT/AJUSTMENT | Recepción por compra, conteo físico, mínimos, lotes/vencimiento, conversiones |
| Compras | (no existe) | Suplidores, compras, recepción parcial, costo, CxP |
| Clientes | (no existe) | Registro, crédito, abonos, estado cuenta |
| Finanzas | (no existe) | Gastos, CxP/CxC, flujo caja/banco, utilidad |
| Reportes | Resumen básico | Diario por turno, ventas por producto/cajero, margen, por cobrar/pagar, reposición |
| Admin | Sucursales/terminales/cajas/usuarios/membresías/categorías | Empresa completa, permisos finos, configuración fiscal futura separada |
