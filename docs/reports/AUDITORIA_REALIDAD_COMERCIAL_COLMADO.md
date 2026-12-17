# Auditoría de realidad comercial — COLMADO OS

Fecha: 2026-12-17  
Tipo: auditoría documental/técnica de solo lectura (sin modificaciones).  
Perfil objetivo: **colmado completo en República Dominicana, preparado para crecer a minimarket**.

## 1. Alcance y método

### Inspección realizada (evidencia)
- Gobierno/docs: `AGENTS.md`, `README.md`, docs de arquitectura/DB/offline/sync/fiscal, roadmap, reportes UI/backend previos.
- Backend real: modelos, servicios, views, serializers, URLs, permisos, tests.
  - Apps/modelos: `tenancy` (Company, Branch), `identity` (User, Membership), `catalog` (Category, Product), `inventory` (InventoryMovement), `cash` (Terminal, CashRegister, CashSession, CashMovement), `sales` (SaleSequence, Sale, SaleLine, Payment, SaleReturn, SaleReturnLine), `audit` (AuditLog), `core`, `sync` (sin modelos de negocio evidentes).
- Frontend real: rutas y páginas Angular (`login`, `setup`, `pos`, `catalog`, `categories`, `inventory`, `sales`, `sales/:id/ticket`, `cash`, `branches`, `terminals`, `cash-registers`, `users`, `reports`, `audit`, `profile`).
- Pruebas: inventario de tests backend (`backend/tests/`, 28 archivos) y E2E frontend (`frontend/e2e/`, specs para login/setup/pos/catalog/inventory/sales/cash/users/reports/admin-pages/ticket).
- Ejecución segura (solo lectura) en esta auditoría: `pytest -q` (backend, SQLite) → **68 passed, 11 skipped**. No se ejecutó PostgreSQL en esta auditoría (ya certificado previamente en reportes: 79 passed, 0 skipped). No se ejecutó Playwright ahora; última evidencia registrada: **56 passed**.

### Límites
- No se modificó código/configuración. No commits/push/deploy.
- Prueba unitaria/concurrencia no equivale a operación comercial integral en negocio real.
- No se validó hardware de impresión térmica ni operación con usuarios reales.

## 2. Dictamen rápido

**COLMADO OS hoy es un núcleo POS + inventario básico + caja + administración mínima multiempresa.**  
Puede demostrar una venta simple controlada en entorno de prueba, pero **no puede operar un colmado real completo** sin procesos externos para compras/suplidores, fiado/cuentas por cobrar, cuentas por pagar, gastos, unidades comerciales, costos reales y conciliación financiera completa.

## 3. Inventario de capacidades reales

| Área | Funcionalidad | Estado | Backend | Frontend | Integración | Evidencia | Problema | Impacto |
|---|---|---|---|---|---|---|---|---|
| Apertura/admin | Configurar empresa | PARCIAL | `Company` model + API company | Sin UI CRUD empresa | Tenancy base | `tenancy/models.py`, router `companies` | No hay flujo UI de alta/configuración de empresa | Propietario no puede autoconfigurar negocio |
| Apertura/admin | Sucursales | PARCIAL | `Branch` + CRUD API | `/branches` CRUD básico | Company→Branch | UI + tests tenancy/branch | Falta validaciones operativas más ricas (horarios, responsables) | Base usable, incompleta |
| Apertura/admin | Empleados/usuarios | PARCIAL | `User`, `Membership`, create/patch/list | `/users` alta usuario + membresías | User↔Company/Branch/Role | auth/users tests | No perfiles de empleado completos (cédula, teléfono, horario, PIN), no flujo “empleado de colmado” | Gestión laboral limitada |
| Apertura/admin | Terminales y cajas | PARCIAL | `Terminal`, `CashRegister` + API | `/terminals`, `/cash-registers` | Branch→Terminal→CashRegister | cash/setup tests | Sin asignación por empleado/turno, sin configuración impresora | Preparación operativa mínima |
| Apertura/admin | Abrir jornada/caja con fondo inicial | PARCIAL | `CashSession.open` + `opening_amount` | `/setup` abre sesión | CashRegister→CashSession→Sales | cash tests, UI setup/cash | “Jornada” no existe como entidad; solo sesión de caja | Control de turno incompleto |
| Apertura/admin | Quién abrió/opera | PARCIAL | `opened_by/closed_by/created_by` | visible parcial en caja/ventas | Audit/cash/sales | modelos | No hay “cajero en turno” obligatorio por operación más allá de usuario autenticado | Trazabilidad básica, no completa |
| Apertura/admin | Permisos por responsabilidades | PARCIAL | RBAC por rol (owner/admin/supervisor/cashier) + capabilities en `/me` | `AuthService.hasCapability()` (básico) | Backend auth/permissions | auth/RBAC tests | Capacidades gruesas; no matriz fina por acción en toda UI | Riesgo de UX inconsistente; backend sí controla |
| Apertura/admin | Consultar operaciones por empleado | BÁSICA | filtros `created_by` en ventas/sesiones/audit | parcial (audit y filtros limitados) | audit/sales/cash | audit API | No hay reporte por empleado/turno consolidado | Control gerencial débil |
| Catálogo | Crear/editar productos | COMPLETA (básica comercial) | `Product` CRUD API | `/catalog` | Company/Catalog | catalog tests, UI | Faltan unidades, presentaciones, impuestos avanzados, proveedores | Sirve para catálogo simple |
| Catálogo | Categorías | PARCIAL | `Category` CRUD | `/categories` | Product.category | UI/API | Sin jerarquía, sin reglas de negocio | Suficiente básico |
| Catálogo | Códigos de barras | BÁSICA | `Product.barcode` (index, no unique) | campo en producto; POS busca productos por API | catalog/POS | models/UI | No unicidad por empresa; no flujo de escaneo dedicado | Riesgo de duplicados/errores en caja |
| Catálogo | Precios de venta | PARCIAL | `Product.price` + snapshot en SaleLine | POS usa precio backend | Sale usa precio actual producto | sales service | Sin historial de precios, sin listas/precios por unidad | No auditable ante cambios |
| Catálogo | Costos de adquisición | BÁSICA | `Product.cost` decimal | campo en catálogo | inventory movement usa `product.cost` | models | Costo no viene de compras; no costo promedio/último; no historial | Margen/utilidad no confiables |
| Catálogo | Unidades (unidad/paquete/caja/libra/kg/litro) | INEXISTENTE | no hay modelo UoM/conversiones | no UI | — | búsqueda código: no UoM | Solo cantidad decimal genérica | No apto para colmado real |
| Catálogo | Equivalencias compra/venta | INEXISTENTE | — | — | — | — | — | Bloquea abarrotes/bebidas por caja |
| Catálogo | Fraccionados/pesables | BÁSICA | `quantity` decimal (0.001) en líneas/movimientos | POS permite cantidad numérica | sales/inventory | models/services | Sin unidad, sin tara, sin precio por peso, sin balanza | Riesgo operativo alto |
| Catálogo | Activos/inactivos | COMPLETA | `is_active` | UI catálogo | ventas filtra inactivos | sales service | — | OK |
| Catálogo | Existencias bajas | BÁSICA | `stock_qty` existe | reportes muestra sin stock (página cargada) | products | report UI | Sin umbral mínimo por producto, sin alerta real | Reposición manual |
| Catálogo | Historial precios/costos | INEXISTENTE | no tablas historial | no UI | — | modelos | — | Sin trazabilidad comercial |
| Compras/suplidores | Suplidores | INEXISTENTE | no modelo/API | no UI | — | búsqueda repo | — | No se puede gestionar abastecimiento |
| Compras/suplidores | Órdenes/compras | INEXISTENTE | — | — | — | — | — | Bloque crítico |
| Compras/suplidores | Recepción mercancía | INEXISTENTE | solo IN manual inventario | `/inventory` movimiento IN | inventory movement | inventory API | No vínculo suplidor/factura/costo/lote | Entrada no comercial |
| Compras/suplidores | Actualizar existencias por recepción | BÁSICA (manual) | `InventoryMovement IN` ajusta stock | UI inventario | Product.stock_qty | inventory tests | Manual, no compra | Fácil error |
| Compras/suplidores | Actualizar costo por compra | INEXISTENTE | costo no recalculado por recepción | — | — | — | — | Costos ficticios |
| Compras/suplidores | Compras a crédito / CxP | INEXISTENTE | — | — | — | — | — | No control de deudas |
| Compras/suplidores | Pagos a suplidores / balance | INEXISTENTE | — | — | — | — | — | No pasivo gestionable |
| Inventario | Existencias actuales | PARCIAL | `Product.stock_qty` + movimientos | `/inventory` | sales/inventory | tests reconcile | Stock es proyección; depende de disciplina de movimientos | Usable con cautela |
| Inventario | Entradas/salidas/ajustes | PARCIAL | tipos IN/OUT/ADJUSTMENT/SALE/RETURN | `/inventory` manual IN/OUT/ADJUSTMENT | stock atomic | inventory tests PG | No entradas por compra; ajuste manual libre | Control parcial |
| Inventario | Trazabilidad movimientos | PARCIAL | `InventoryMovement` ledger inmutable | historial UI | sale/return/void refs | tests | Falta lote/documento/proveedor/usuario en todos los flujos UI | Buena base |
| Inventario | Devoluciones | PARCIAL | RETURN desde venta/anulación | UI ventas devuelve | sales↔inventory | return tests | Solo devolución ligada a venta, no devolución a suplidor | Incompleto |
| Inventario | Inventario negativo | COMPLETA (bloqueo) | valida stock insuficiente | error UI | sales/inventory | PG concurrency tests | — | OK |
| Inventario | Conversión unidades | INEXISTENTE | — | — | — | — | — | Bloque crítico |
| Inventario | Costos inventario / historial | BÁSICA | `unit_cost` en movimiento usa costo actual producto | no UI costo | inventory | models | Sin costo promedio/valuación | Sin finanzas confiables |
| Inventario | Alertas reposición | BÁSICA | no umbral; solo stock<=0 visible | reportes/catálogo | — | UI | No `min_stock` | Reposición tardía |
| Inventario | Inventario físico / diferencias | BÁSICA | ajuste manual ADJUSTMENT | UI inventario | movement | inventory API | No sesión de conteo, no conciliación por documento | Alto riesgo de fraude/error |
| Inventario | Lotes/vencimientos | INEXISTENTE | — | — | — | — | — | Importante para perecederos |
| POS/Ventas | Flujo venta base | PARCIAL | `confirm_sale` atómico, idempotente | `/pos` | catalog+cash+inventory+sales | sales tests PG/UI | Funciona para caso simple; faltan cliente, crédito, scanner robusto | MVP limitado |
| POS/Ventas | Buscar/escanear producto | BÁSICA | búsqueda por API productos (`search`) | input búsqueda en POS | catalog | UI | No modo escáner dedicado, no lectura cámara/hardware | Lento en colmado real |
| POS/Ventas | Carrito/cantidades | PARCIAL | líneas venta | POS | — | UI | Cantidad numérica sí; no unidades/peso | Parcial |
| POS/Ventas | Fraccionados/pesables | BÁSICA | decimal qty | input cantidad | — | — | Sin UX de peso/precio por libra | Insuficiente |
| POS/Ventas | Descuentos autorizados | BÁSICA | `discount_amount` por línea | POS permite descuento | sale line | service valida | Sin permiso específico por descuento, sin límite/regla | Riesgo de pérdida |
| POS/Ventas | Totales/subtotales | COMPLETA (básica) | calcula backend | UI muestra total/cambio | — | tests | Sin impuestos complejos RD/ITBIS real configurado | OK básico |
| POS/Ventas | Pagos combinados | PARCIAL | múltiples pagos CASH/CARD/TRANSFER/OTHER | POS captura cash/card/transfer | payments | sales tests | Falta “fiado/crédito”, falta referencia obligatoria por transferencia | Casi útil |
| POS/Ventas | Cambio | COMPLETA (básica) | backend calcula change | UI muestra | cash | tests/UI | Solo cuando aplica efectivo | OK |
| POS/Ventas | Confirmar venta | COMPLETA (básica) | transacción + idempotencia + secuencia | botón confirmar | sales/cash/inventory | PG tests | — | OK núcleo |
| POS/Ventas | Descontar inventario | COMPLETA | SALE movement + stock update en tx | indirecto | inventory | tests | Solo productos track_inventory | OK |
| POS/Ventas | Registrar movimiento financiero | PARCIAL | CashMovement solo para CASH | no para tarjeta/transferencia como ingreso caja | cash | service code | Tarjeta/transferencia quedan en pago, no en movimiento de caja/banco | Conciliación incompleta |
| POS/Ventas | Comprobante/imprimir | BÁSICA | ticket desde venta | `/sales/:id/ticket` + print | sales | UI | No impresión térmica nativa validada; no plantilla fiscal | Insuficiente operación real |
| POS/Ventas | Consultar venta posterior | PARCIAL | `GET /sales/` detalle | `/sales` | sales | UI | filtros/paginación básicos; no cliente | OK básico |
| POS/Ventas | Anulaciones/devoluciones | PARCIAL | `void_sale`, `create_sale_return` | `/sales` acciones | cash/inventory/sales | tests | Reglas de efectivo cerrada complejas; no devolución parcial por método mixto configurable | Útil pero limitado |
| Clientes/fiado/CxC | Clientes | INEXISTENTE | no modelo/API | no UI | — | búsqueda repo | — | Bloque crítico colmado |
| Clientes/fiado/CxC | Fiado/crédito | INEXISTENTE | no método/payment terms | no UI | — | — | — | Bloque crítico RD |
| Clientes/fiado/CxC | Límites/abonos/balance | INEXISTENTE | — | — | — | — | — | — |
| Caja/dinero | Apertura caja/fondo | PARCIAL | `CashSession` opening_amount | setup/caja | cash | tests | Sin denominaciones, sin aprobación | Básico |
| Caja/dinero | Ingresos/egresos | BÁSICA | `CashMovement IN/OUT` | no UI manual para crear; solo listado | cash | API read-only | No endpoints/UI para registrar gasto/retiro/depósito manual | Bloque operativo |
| Caja/dinero | Gastos operativos | INEXISTENTE | no tipo gasto/entidad expense | no UI | — | — | — | No control de salida real |
| Caja/dinero | Retiros/depósitos | BÁSICA técnica | IN/OUT existen en modelo | no UI | — | modelo | Sin flujo de negocio | Incompleto |
| Caja/dinero | Pagos por método | BÁSICA | pagos en Sale; cash movements solo cash | reportes/pagos venta | sales/cash | code | No arqueo por método de pago completo | Conciliación parcial |
| Caja/dinero | Cierre/esperado/contado/diferencia | PARCIAL | close calcula expected de movimientos | `/cash` cierre | cash movements | tests | Esperado solo refleja movimientos de caja registrados; no ventas tarjeta/transferencia en caja | Riesgo de confusión |
| Caja/dinero | Historial sesiones/movimientos | PARCIAL | list/detail + cash-movements | `/cash` | cash | UI | falta filtros avanzados/turno/responsable completo | Básico |
| Finanzas | Gastos negocio | INEXISTENTE | — | — | — | — | — | — |
| Finanzas | CxP/CxC | INEXISTENTE | — | — | — | — | — | — |
| Finanzas | Margen/COGS/utilidad | INEXISTENTE | no COGS, costo no confiable | reportes no lo calcula | — | evidencia negativa | faltan compras/costos/gastos | No decisión financiera |
| Reportes/decisiones | Ventas recientes/contadores | BÁSICA | endpoints list + count DRF | `/reports` | sales/products/cash/inventory | UI | “Resumen”, no BI; totales cargados/página | Visibilidad limitada |
| Reportes/decisiones | Ventas por empleado/margen/agotados/deudas | BÁSICA/PARCIAL/INEXISTENTE | datos parciales | no vistas dedicadas | — | — | faltan dimensiones/entidades | Propietario ciego en áreas clave |

## 4. Prueba de realidad — escenarios comerciales completos

### Escenario 1 — Preparar el negocio
- **¿Puede ejecutarse?** PARCIAL.
- **Pantallas:** `/login`, `/branches`, `/terminals`, `/cash-registers`, `/users`, `/categories`, `/catalog`, `/setup`.
- **Endpoints/servicios:** auth login/me, companies/branches/terminals/cash-registers/users/memberships/categories/products, cash-sessions open.
- **Modelos:** Company, Branch, User, Membership, Terminal, CashRegister, Category, Product, CashSession.
- **Reglas implementadas:** scope empresa, roles básicos, apertura de sesión con caja abierta única por registradora.
- **Pasos que no se completan:** alta guiada de empresa inicial; empleados con perfil laboral; asignación de turno; configuración impresora; unidades/costos reales por compra.
- **Riesgos:** negocio “preparado” pero con datos comerciales incompletos.
- **Evidencia:** rutas frontend, modelos tenancy/identity/cash/catalog, tests auth/tenancy/cash.

### Escenario 2 — Reponer mercancía
- **¿Puede ejecutarse?** NO (flujo real de compra). BÁSICA solo entrada manual.
- **Pantallas:** `/inventory` (movimiento IN manual).
- **Endpoints:** `POST /api/v1/inventory-movements/`.
- **Modelos:** Product, InventoryMovement.
- **Reglas:** IN/OUT/ADJUSTMENT manual con validaciones y stock no negativo.
- **No se puede completar:** suplidor, orden compra, factura suplidor, recepción parcial, CxP, actualización costo por compra, vínculo documento-compra.
- **Riesgos:** inventario y costos quedan desconectados de la realidad de compra.
- **Evidencia:** ausencia de modelos Supplier/Purchase/CxP; inventory service solo movimientos manuales.

### Escenario 3 — Venta normal
- **¿Puede ejecutarse?** PARCIAL.
- **Pantallas:** `/setup` (contexto/caja), `/pos`, `/sales/:id/ticket`.
- **Endpoints:** products list/search, sales/confirm, sales list/detail.
- **Modelos:** Product, Sale, SaleLine, Payment, InventoryMovement, CashMovement, CashSession.
- **Reglas:** precio autoritativo backend, idempotencia, tx atómica, descuento stock, movimiento cash para efectivo.
- **No se completa bien:** escaneo rápido dedicado, cliente, productos pesables/unidades, impresión térmica nativa validada.
- **Riesgos:** operable en demo; fricción en colmado real.
- **Evidencia:** `confirm_sale()`, tests `test_sales_flow.py`, `test_concurrency_postgres.py`, UI POS.

### Escenario 4 — Venta con varios métodos de pago
- **¿Puede ejecutarse?** PARCIAL.
- **Pantallas:** `/pos`.
- **Endpoints:** `POST /sales/confirm/`.
- **Modelos:** Payment (CASH/CARD/TRANSFER/OTHER), Sale.
- **Reglas:** suma de pagos cubre total; cambio calculado.
- **No se completa:** referencia obligatoria según método, conciliación por método en caja/banco, comprobantes de transferencia.
- **Riesgos:** caja esperada solo considera CASH movements; tarjeta/transferencia no entra a caja pero tampoco a cuenta bancaria.
- **Evidencia:** `confirm_sale()` crea CashMovement solo para CASH.

### Escenario 5 — Venta fiada
- **¿Puede ejecutarse?** NO.
- **Pantallas/endpoints/modelos:** inexistentes para cliente/CxC/fiado.
- **No se completa todo:** cliente, límite crédito, saldo, vencimiento, abono.
- **Riesgos:** imposibilidad de práctica común en colmados dominicanos.
- **Evidencia:** no hay modelos Customer/AR; Payment.method no incluye crédito/fiado.

### Escenario 6 — Pago a suplidor
- **¿Puede ejecutarse?** NO.
- **Evidencia:** no existen suplidores, CxP ni pagos a suplidor.

### Escenario 7 — Gastos del día
- **¿Puede ejecutarse?** NO (flujo de negocio). BÁSICA técnica no expuesta.
- **Modelos:** CashMovement soporta IN/OUT genérico.
- **Falta:** endpoint/UI para registrar gasto/retiro con categoría/motivo/documento; entidad Expense.
- **Riesgos:** dinero sale sin clasificación contable.

### Escenario 8 — Cierre de jornada
- **¿Puede ejecutarse?** PARCIAL.
- **Pantallas:** `/cash`, `/reports`.
- **Endpoints:** cash-sessions close/list/detail, cash-movements.
- **Modelos:** CashSession, CashMovement.
- **Reglas:** cierre calcula expected = opening + IN/SALE - OUT/REFUND; diferencia contado-esperado.
- **No se completa:** arqueo por denominaciones, desglose por método, gastos clasificados, depósitos, conciliación tarjeta/transferencia, resumen diario formal.
- **Riesgos:** “cierre” parcial puede malinterpretarse como cierre contable total.
- **Evidencia:** `close_session()` en cash views.

### Escenario 9 — Devolución
- **¿Puede ejecutarse?** PARCIAL.
- **Pantallas:** `/sales` (devolución/anulación).
- **Endpoints:** `POST /sales/{id}/returns/`, `POST /sales/{id}/void/`.
- **Modelos:** SaleReturn, SaleReturnLine, InventoryMovement RETURN, CashMovement REFUND.
- **Reglas:** solo venta confirmada, motivo, cantidad disponible, idempotencia, bloqueo de stock/caja.
- **No se completa:** devolución sin venta original; políticas por método no efectivo; nota crédito; auditoría de autorización más granular.
- **Riesgos:** casos mixtos de reembolso pueden requerir proceso manual.
- **Evidencia:** `void_sale()` / `create_sale_return()` y tests returns.

## 5. Auditoría de integridad comercial

| Control | Estado | Evidencia / hallazgo |
|---|---|---|
| Venta confirmada no descuenta inventario dos veces | PARCIAL/CONTROLADO | Idempotency key + hash + lock + unique constraint. Riesgo residual si flujo alterno fuera del servicio. |
| Compra recibida no duplica existencias | NO APLICA / RIESGO MANUAL | No hay compras; entrada manual depende de operador. |
| Devolución no genera dinero/mercancía inexistente | CONTROLADO (dentro de alcance) | Valida cantidades devueltas vs vendidas y reembolso disponible. |
| Abono no puede aplicarse dos veces | NO APLICA | No existe módulo de abonos/CxC. |
| Deuda no desaparece por movimiento de caja | NO APLICA | No existe CxC/CxP. |
| Pago a suplidor reduce obligación correcta | NO APLICA | No existe CxP. |
| Movimientos financieros con trazabilidad | PARCIAL | CashMovement tiene reference_type/id; pero no cubre todos los eventos (tarjeta/transferencia no caja, gastos no modelados). |
| Costos no se confunden con precios | PARCIAL | Campos separados (`cost`, `price`), pero costo no se alimenta de compras. |
| Ventas a crédito no se contabilizan como efectivo recibido | NO APLICA / RIESGO FUTURO | No hay crédito; método OTHER podría usarse mal. |
| Totales de caja conciliables con movimientos | PARCIAL | Cierre calcula sobre movimientos de caja registrados; no incluye ingresos no-cash externos ni gastos no registrados. |
| Empresa/sucursal/permisos/aislamiento | PARCIAL | Hay tenant scope y RBAC básico; faltan pruebas matriz exhaustiva por rol×endpoint×sucursal en todo el sistema. |

## 6. Conclusión de auditoría

### Lo que COLMADO OS puede hacer hoy (real)
- Configurar estructura básica (sucursales/terminales/cajas/usuarios/membresías).
- Mantener catálogo simple de productos y categorías.
- Abrir/cerrar sesión de caja con fondo y arqueo básico.
- Vender productos existentes con cobro simple/mixto (cash/card/transfer/other) y descuento por línea.
- Descontar inventario y registrar movimientos de venta/devolución.
- Anular/devolver ventas confirmadas con reglas básicas.
- Consultar historial básico de ventas, caja, inventario, auditoría.

### Lo que no puede hacer todavía (colmado real)
- Comprar a suplidores y gestionar CxP.
- Vender fiado y gestionar CxC/abonos.
- Manejar unidades comerciales/conversiones/pesables reales.
- Registrar gastos operativos clasificados y conciliación completa.
- Calcular utilidad/COGS/margen confiable.
- Operar con impresión térmica nativa validada.

### Calificación global de realidad comercial
**PARCIAL / BÁSICA.** Núcleo POS-inventario-caja útil para MVP controlado; insuficiente para operación diaria completa de colmado dominicano sin sistemas externos.
