# Matriz RBAC (base aplicada)

## Roles
- **owner/admin**: gestión total de empresa.
- **supervisor**: operación + inventario/productos + devoluciones/caja; sin administración sensible (usuarios/sucursales/terminales/cajas registradoras/configuración).
- **cashier**: ventas/caja/lectura inventario/operación básica; sin anulación, sin devoluciones, sin administración.

## Capacidades (núcleo)
- `manage_branches`, `manage_terminals`, `manage_cash_registers`
- `manage_users`, `manage_memberships`
- `manage_products` (incluye categorías)
- `view_inventory`, `manage_inventory`
- `view_sales`, `create_sales`, `void_sales`, `manage_returns`
- `view_cash`, `open_cash`, `close_cash`
- `view_reports`, `view_audit`
- `manage_settings`, `manage_profile`, `change_password`

## Enforcement aplicado (real)
- Backend (capability checks): catálogo/productos/categorías, ventas (void/returns), inventario (movimientos manuales), caja (abrir/cerrar/movimientos manuales), terminales/cajas registradoras, clientes/abonos, sucursales, membresías, usuarios (manage_users), empresa (manage_settings).
- Frontend: rutas por capability + shell oculta menú/secciones; botones clave ocultos/deshabilitados (crear/editar producto, anular/devolver venta, abrir/cerrar caja, registrar movimiento inventario).
- Pruebas: `backend/tests/test_rbac_capabilities.py` + suite existente (77 passed, 11 skipped).

## Pendiente (siguiente nivel)
- Cobertura por acción en todos los módulos admin (botones/estados UI en users/branches/terminals/cash-registers/categories).
- Pruebas por rol más amplias (matriz endpoint x rol).
- Permisos por sucursal/caja/turno más finos y aprobación para operaciones sensibles.
