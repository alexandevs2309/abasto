# Matriz RBAC (base)

## Roles
- owner/admin: gestión total de empresa.
- supervisor: operación + inventario/productos + devoluciones; sin administración de usuarios/sucursales/terminales.
- cashier: ventas/caja/inventario lectura/operación básica; sin anulación ni administración.

## Capacidades (base)
- manage_branches, manage_terminals, manage_cash_registers
- manage_users, manage_memberships
- manage_products, manage_categories (vía manage_products)
- view_inventory, manage_inventory
- view_sales, create_sales, void_sales, manage_returns
- view_cash, open_cash, close_cash
- view_reports, view_audit
- manage_settings, manage_profile, change_password

## Estado
- Backend: enforcement parcial por capacidades en catálogo y ventas (void/returns) + checks existentes.
- Frontend: shell/menú y rutas admin por capability.
- Pendiente: aplicar capability checks uniformes en todos los módulos y botones por acción.
