# Inventario de pantallas y UX (frontend real)

- Fecha: 2026-12-18
- Fuente: `frontend/src/app/app.routes.ts` + componentes en `frontend/src/app/pages/`

## Rutas/pantallas (reales)

| Ruta | Componente | Estado | Datos/servicios | Observaciones UX | Prioridad |
|---|---|---|---|---|---|
| `/login` | `LoginPage` | Funcional | `AuthService.login` | Login claro; se pulió jerarquía visual/branding. | Media |
| `/setup` | `SetupPage` | Funcional (operativa) | Contexto operativo | Flujo de preparación; no rediseñado en profundidad. | Media |
| `/profile` | `ProfilePage` | Funcional | Auth/me | Básica; consistente con sistema. | Baja |
| `/reports` | `ReportsPage` | Funcional | ventas/productos/caja/movimientos/sync | Rediseñada: KPIs reales, paneles, sync compacto, acciones rápidas. | Alta |
| `/pos` | `PosPage` | Funcional | productos/ventas/caja/clientes | 3 layouts por perfil (counter/hybrid/scanner); se mejoró sistema visual/CSS; lógica preservada. | Alta |
| `/sales` | `SalesPage` | Funcional | ventas | Tabla/acciones; usa estilos globales mejorados. | Media |
| `/sales/:id/ticket` | `SalesTicketPage` | Funcional | venta detalle | Ticket imprimible; preservar. | Media |
| `/cash` | `CashPage` | Funcional | sesiones/movimientos caja | Tablas/flujo; estilos globales. | Alta |
| `/catalog` | `CatalogPage` | Funcional | productos/categorías | Filtros+tabla/cards por perfil; estilos globales. | Alta |
| `/categories` | `CategoriesPage` | Funcional | categorías | CRUD admin; consistente. | Media |
| `/inventory` | `InventoryPage` | Funcional | inventario/movimientos | Denso; usa patrones globales. | Alta |
| `/customers` | `CustomersPage` | Funcional | clientes/fiado | Tablas/acciones; estilos globales. | Media |
| `/purchases` | `PurchasesPage` | Funcional | compras/proveedores/recepciones | UI P1 existente; integrada en nav Abastecimiento. | Alta |
| `/suppliers` | `SuppliersPage` | Funcional | proveedores | UI P1 existente; integrada en nav Abastecimiento. | Alta |
| `/branches` | `BranchesPage` | Funcional admin | sucursales | Sin rediseño profundo. | Baja |
| `/terminals` | `TerminalsPage` | Funcional admin | terminales | Sin rediseño profundo. | Baja |
| `/cash-registers` | `CashRegistersPage` | Funcional admin | cajas registradoras | Sin rediseño profundo. | Baja |
| `/users` | `UsersPage` | Funcional admin | usuarios/membresías | Sin rediseño profundo. | Baja |
| `/business-setup` | `BusinessSetupPage` | Funcional admin | perfil negocio | Sin rediseño profundo. | Baja |
| `/audit` | `AuditPage` | Funcional (según permisos) | auditoría | Visible en Análisis; estilos globales. | Media |

## Hallazgos UX principales (reales)
- **Positivo existente:** sistema de tokens CSS, tema claro/oscuro, POS por perfiles, P1 compras/proveedores ya funcional.
- **Problemas detectados:** navegación plana/mejorable, dashboard con duplicación por modo y ruido visual, jerarquía de topbar/shell mejorable, consistencia visual entre pantallas dependía de estilos inline en algunas.
- **Intervenido en esta misión:** shell/navegación, design system CSS, dashboard, login (pulido), consistencia base de tablas/cards/formularios por clases globales.
- **Pendiente:** rediseño profundo pantalla por pantalla de admin (branches/terminals/users/setup), POS simplificación estructural interna (sin romper 3 modos), pruebas visuales automatizadas más amplias.
