# ADR — Reportes y Analítica (diseño)

- Estado: **PROPUESTO (diseño; dashboard básico existe)**
- Fecha: 2026-03-13

## 1. Estado actual comprobado
- `reports.page.ts`: carga sales/products/cash-sessions/inventory-movements y muestra conteos, total cargado, bajo stock, ventas recientes.
- No endpoints agregados de reportes.
- SaleLine no guarda costo snapshot (`unit_cost` ausente en SaleLine; solo existe en InventoryMovement/Product).

## 2. Decisión
Crear capa de reporting por **consultas agregadas/servicios** (no BI externo al inicio), con definiciones métricas explícitas.

## 3. Métricas

| Métrica | Disponible hoy | Fuente actual | Requiere nuevo dato |
|---|---|---|---|
| Ventas brutas | Sí | Sale.total (CONFIRMED) | No |
| Devoluciones/anulaciones | Sí | Sale.status VOIDED, SaleReturn.total_refund | No |
| Ventas netas | Sí | brutas - anuladas/devoluciones (definir regla) | No |
| Margen bruto realizado | Parcial/No confiable | Product.cost actual | **Sí**: snapshot costo en SaleLine |
| Ganancia estimada | Parcial | precio-cost actual | No, pero etiquetar como estimada |
| Productos más vendidos | Sí | SaleLine qty | No |
| Productos más rentables | No confiable | falta costo histórico | **Sí** costo snapshot |
| Rotación inventario | Parcial | movimientos/salidas | definición período/costo |
| Stock crítico | Sí | Product.stock_qty/min_stock | No |
| Productos sin movimiento | Sí | SaleLine/InventoryMovement | No |
| CxC | Parcial | CustomerLedgerEntry | aging/estado cuenta endpoint |
| CxP | No | no existe | módulo compras/CxP |
| Flujo de caja | Parcial | CashMovement/Sale payments | gastos/CxP pagos |
| Diferencias de caja | Sí | CashSession.difference_amount | No |
| Rendimiento sucursal/empleado | Parcial | Sale.branch/created_by | endpoints agregados |

## 4. Reglas clave
- No mostrar ingresos como ganancia.
- Ganancia realizada = suma (línea.neto - costo_historico_unitario*cantidad).
- Requiere agregar `unit_cost` (snapshot) a `SaleLine` en futura migración aditiva.
- Separar “estimado (costo actual)” vs “realizado (costo histórico)”.

## 5. API propuesta
- `/api/v1/reports/sales-summary/`
- `/api/v1/reports/top-products/`
- `/api/v1/reports/cash-differences/`
- `/api/v1/reports/receivables-aging/`
- `/api/v1/reports/payables-aging/` (futuro)

## 6. Criterios de aceptación
- Cada KPI con fórmula documentada.
- Tests de cuadratura contra datos transaccionales.
