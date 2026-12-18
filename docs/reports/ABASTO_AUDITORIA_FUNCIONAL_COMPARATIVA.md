# ABASTO — Auditoría funcional comparativa

- Fecha: 2026-03-13
- Tipo: auditoría documental/técnica (solo lectura)
- Base de código auditada: `main` @ `67aaee4` (working tree limpio al inicio; sin cambios de código durante auditoría)
- Referencias públicas comparadas: Garvix (`garvix.do`, `garvix.do/colmados`) y Nexo (`nexo.com.do`)

## 1. Alcance y método

### Inspeccionado (evidencia directa)
- Gobierno/docs: `AGENTS.md`, `README.md`, `docs/ROADMAP.md`, `docs/ROADMAP_COMERCIAL_PRIORIZADO.md`, reportes UI-1..UI-4, Fase 1, mapa operativo, dictámenes.
- Backend: modelos/serializers/views/services/urls de `tenancy, identity, audit, catalog, inventory, cash, sales, customers, sync, core`; settings `base/dev/test/prod`.
- Frontend: rutas/guards (`app.routes.ts`), `business-profile.ts`, POS/shell/reports/cash/sales/inventory/catalog pages, estilos, services.
- Desktop: `desktop/src-tauri/src/main.rs`, `tauri.conf.json`, `capabilities/default.json`.
- Pruebas ejecutadas (seguras): `pytest -q` (backend, SQLite) => **82 passed, 11 skipped**; `cargo check` (Tauri) => **PASS**; `npx playwright test --list` => **56 tests**.
- Pruebas no re-ejecutadas en esta auditoría pero con evidencia reciente en repo/sesión previa: Playwright 56 passed (última ejecución registrada en sesión de trabajo actual).

### No inspeccionado / limitaciones
- No se accedió a demos privadas ni paneles internos de Garvix/Nexo (solo páginas públicas).
- No se ejecutó Playwright E2E en esta pasada (sí listado y evidencia previa reciente).
- No se ejecutó suite PG de concurrencia (bloqueo de auth local; ver evidencia).
- No se validó empaquetado Tauri nativo (`tauri dev/build`).

## 2. Resumen ejecutivo

| Dominio | ABASTO (real) | Garvix (afirmación pública) | Nexo (afirmación pública) | Brecha |
|---|---|---|---|---|
| POS venta/cobro | Parcial-operativo (carrito, pagos mixtos, crédito, ticket web, 3 layouts) | Fuerte (POS, barcode/balanza, sin internet, cotizaciones->venta, devoluciones) | Fuerte (POS web, escáner, pagos mixtos, turno/cajero, cocina/KDS en planes) | Alta |
| Catálogo | Básico (producto, categoría, SKU/barcode, imagen, precio/costo/impuesto, unidades) | Fuerte (Excel import, recetas/insumos, etiquetas/barcode/balanza) | Medio/Fuerte (variantes, stock mínimo, categorías) | Alta |
| Inventario | Medio (movimientos IN/OUT/ADJUST, kardex, stock por producto) | Medio (inventario, alertas, compras suben existencia) | Medio (stock real-time, mínimos, variantes) | Media-Alta |
| Compras/proveedores/CxP | No implementado | Parcial público (órdenes de compra, proveedores) | No claro públicamente | Crítica (vs operación real) |
| Caja/finanzas | Medio (apertura/cierre sesión, movimientos manuales, diferencia) | Medio (caja/cuadre/gastos) | Medio/Fuerte (cuadre por turno sellado/acta) | Media |
| Fiado/crédito cliente | Básico (cliente, venta crédito, abono, ledger) | Fuerte en marketing colmado (fiado, recordatorio WhatsApp, vencido) | No destacado público | Media |
| Clientes/CRM/fidelización | Básico (cliente/ledger) | Medio (puntos, metas, recordatorios WhatsApp) | Básico/medio (clientes) | Alta |
| Usuarios/roles | Medio (RBAC por capabilities, usuarios/membresías) | Medio (hasta N usuarios por plan) | Medio (usuarios/roles, multiusuario) | Media |
| Fiscal DGII e-CF | No implementado | Fuerte afirmación (e-CF E31/E32/E33/E34/E41/E43/E44/E45/E46/E47, portal, certificación) | Fuerte afirmación (e-CF, firma/envío DGII, contingencia, API Aura) | Crítica (mercado RD) |
| Reportes/BI | Básico (dashboard conteos, ventas recientes, bajo stock) | Medio (reportes, 606/607/608/IT-1 en planes) | Medio (reportes/export Excel, dashboard, ventas) | Alta |
| Integraciones/hardware | No implementado (solo web input) | Parcial (WhatsApp, barcode/balanza, catálogo online) | Parcial (WhatsApp, app móvil, KDS, API Aura) | Alta |
| Offline/sync | Base parcial (outbox/inbox modelos + eventos ventas/inv/caja; sin transporte) | Afirmado ("vende sin internet, se sincroniza") | Nube/web (no offline-first público) | Crítica (promesa ABASTO) |
| Desktop/Tauri | Esqueleto (shell + arranque backend local) | No aplica (web/app) | No aplica (web) | Media (estrategia producto) |

## 3. Inventario funcional ABASTO (evidencia)

### 3.1 Implementado y usable (con validación parcial)
- **Auth/sesión**: login token, `/auth/me`, logout invalida token, token con TTL configurable (`apps/identity/auth_views.py`, `apps/core/authentication.py`).
- **RBAC**: capacidades por rol + checks backend + guards/rutas UI (`apps/core/permissions.py`, `capability.py`, `frontend/src/app/guards/capability.guard.ts`, `services/auth.service.ts`).
- **Multiempresa/sucursales**: Company/Branch/Membership, aislamiento por queryset en apps; pruebas de aislamiento.
- **Catálogo**: categorías, productos (SKU/barcode, precio/costo/tax, unidad, stock_qty, imagen, min_stock/is_weighable) (`catalog/models.py`).
- **Inventario**: movimientos manuales IN/OUT/ADJUST con idempotencia/hash y actualización de stock en servicio (`inventory/services.py`).
- **Caja**: terminal/caja registradora/sesión apertura-cierre/movimientos manuales (`cash/*`).
- **Ventas**: confirmación transaccional con líneas/pagos mixtos (CASH/CARD/TRANSFER/CREDIT), idempotencia, secuencia, void, devoluciones (`sales/services.py`, `views.py`).
- **Clientes/fiado**: customer + ledger (DEBIT/CREDIT), abonos idempotentes, balance (`customers/*`).
- **Auditoría**: AuditLog + mixin en viewsets (`audit/*`, `core/audit.py`).
- **Sync base**: SyncOutbox/Inbox + enqueue en ventas/inventario/caja (`sync/*`).
- **Frontend**: login, setup, business-setup, POS, catálogo, inventario, ventas, ticket, caja, clientes, reportes, usuarios, sucursales, terminales, cajas registradoras, categorías, auditoría, perfil.
- **POS 3 layouts** por perfil comercial (counter/hybrid/scanner) con lógica compartida (`pages/pos.page.ts`, `business-profile.ts`).
- **Tauri shell**: abre ventana, intenta arrancar backend local y migrar; data dir local (`desktop/src-tauri/src/main.rs`).

### 3.2 Parcial / incompleto
- **Dashboard/reportes**: conteos y listas recientes; no KPIs financieros/BI avanzados.
- **Offline-first real**: solo outbox local de eventos; no cola offline de operaciones, no sync bidireccional, no conflictos.
- **Desktop runtime**: usa `python3` del sistema y `runserver`; no sidecar empaquetado, no update, no hardening.
- **Permisos UI**: cobertura parcial por acción/botón.
- **Tickets/impresión**: ticket web imprimible; sin impresión térmica nativa/ESC-POS.
- **Fiscalidad**: campos/estructura no orientada a e-CF DGII.

### 3.3 No implementado (evidencia por ausencia)
- Compras/proveedores/recepciones/CxP.
- Gastos/egresos contables completos y cuentas por pagar/cobrar formales (solo fiado básico).
- Cotizaciones, pedidos, preventas, ventas suspendidas.
- Promociones, combos/kits, listas de precio, variantes.
- Lotes, vencimientos, seriales, multi-almacén real, transferencias.
- Nómina, asistencia, comisiones.
- e-CF DGII, 606/607/608/IT-1, firma/envío/contingencia.
- Integraciones WhatsApp/correo/pagos/impresora/cajón/balanza/etiquetadora.
- API pública versionada para integradores (solo API interna DRF).

## 4. Comparación por dominio (detalle)

### A. Ventas y POS
- **ABASTO**: Implementado parcial. Evidencia: `pos.page.ts` (cart, pagos CASH/CARD/TRANSFER/CREDIT, cliente/crédito, cálculo cambio, descuento línea, scanner input, atajos F2/F4/F8/F10 en layout scanner, ticket link, confirmación API). Falta: suspender/recuperar venta, cotización, combos, cola clientes, cajón/impresora, modo offline transaccional.
- **Garvix (público, 2026-03-13)**: afirma POS rápido, efectivo/tarjeta/transferencia/mixto, sin internet con sync, código de barras y balanza, cotizaciones->venta, devoluciones/notas de crédito, catálogo online/pedidos.
- **Nexo (público, 2026-03-13)**: afirma POS web, escáner/búsqueda, pagos mixto, turnos por cajero y cuadre/acta sellada, KDS en Premium; e-CF al cobrar.
- **Diferencia**: ABASTO cubre el flujo núcleo de cobro; le faltan capacidades de operación real de mostrador/contingencia y cierre de caja con control de turno más robusto.

### B. Catálogo
- **ABASTO**: Básico. Evidencia: `Product` (sku/barcode único por empresa, categoría, image, unidad, cost/price/tax_rate, min_stock, is_weighable, stock_qty). UI catálogo con crear/editar/imagen/quitar.
- **Garvix**: afirma importar Excel, etiquetas con barcode, recetas/insumos. 
- **Nexo**: afirma variantes talla/color, barcodes, stock mínimo/alertas.
- **Diferencia**: faltan variantes, importación masiva, etiquetas, recetas/combos, listas de precio.

### C. Inventario
- **ABASTO**: Medio. Movimientos IN/OUT/ADJUST, idempotencia, stock resultante, filtros; no transferencias entre almacenes/sucursales, no lotes/vencimientos, no conteo físico estructurado.
- **Garvix**: existencias + alertas + compras actualizan inventario.
- **Nexo**: stock en tiempo real, mínimos, variantes.
- **Diferencia**: falta profundidad operativa (conteos, transferencias, lotes, costos avanzados).

### D. Compras y proveedores
- **ABASTO**: No implementado.
- **Garvix**: menciona órdenes de compra a proveedores.
- **Nexo**: no visible en home como módulo fuerte.
- **Diferencia**: brecha crítica para colmado/minimarket real.

### E. Caja y finanzas
- **ABASTO**: Medio. Sesiones open/close, expected/counted/difference, movimientos manuales idempotentes.
- **Garvix**: caja/cuadre/gastos.
- **Nexo**: turno por cajero, conteo ciego, acta de cuadre no editable.
- **Diferencia**: falta arqueo por método/denominación, gastos formalizados, conciliación, controles de turno ciego.

### F. Fiado/crédito
- **ABASTO**: Básico. Crédito en venta + ledger + abonos + balance.
- **Garvix**: fiado destacado, recordatorio WhatsApp, cuentas por cobrar.
- **Nexo**: no destacado.
- **Diferencia**: falta límite de crédito, envejecimiento, alertas/cobro, bloqueo por morosidad.

### G. Clientes/fidelización
- **ABASTO**: Básico.
- **Garvix**: puntos y clientes.
- **Nexo**: clientes básicos.
- **Diferencia**: CRM/fidelización ausente.

### H. Personal/admin
- **ABASTO**: usuarios/membresías/roles/capacidades; sin turnos/nomina/comisiones.
- **Garvix/Nexo**: multiusuario por plan; Garvix ofrece nómina en plan premium.
- **Diferencia**: falta gestión operativa de personal.

### I. Fiscalidad RD
- **ABASTO**: No implementado. No hay e-CF, firma, envío DGII, secuencias NCF e-CF, contingencia.
- **Garvix**: afirma e-CF E31/E32/E33/E34/E41/E43/E44/E45/E46/E47, QR/código seguridad, certificación.
- **Nexo**: afirma e-CF en misma venta, firma/envío DGII, cola/contingencia, guía certificación; API Aura.
- **Diferencia**: brecha crítica para mercado RD formal.

### J. Reportes/BI
- **ABASTO**: Básico (dashboard). 
- **Garvix/Nexo**: reportes operativos/fiscales/export.
- **Diferencia**: grande.

### K/L. Integraciones e infraestructura
- **ABASTO**: sin integraciones externas/hardware; sync base incompleta; Tauri esqueleto.
- **Garvix**: WhatsApp, catálogo online, app-like móvil, offline sync afirmado.
- **Nexo**: WhatsApp, app móvil (plan), KDS, API e-CF, nube.
- **Diferencia**: grande en ecosistema y go-to-market.
