# ABASTO P0 — Seguridad Multiempresa / IDOR

Fecha: 2026-03-12
HEAD: bf22b22

## Alcance probado
Módulos: ventas, caja/sesiones/movimientos, inventario, compras, proveedores, gastos, clientes/crédito, productos, categorías, sucursales.

## Pruebas ejecutadas

| Prueba | Resultado |
|---|---|
| `tests/test_api_tenant_isolation.py` | PASS (3) |
| `tests/test_tenant_isolation_critical.py` | PASS (4) |
| `tests/test_branch_security.py` | PASS (2) |
| `tests/test_p0_idor_security.py` | PASS (9) |

Total dirigido: **18 passed**.

## Casos cubiertos

- Listado no expone empresa B a usuario de empresa A (branches/products/categories/customers/sales/cash/inventory/suppliers/POs/expenses).
- Detalle por ID de otra empresa bloqueado/no encontrado (customer/product/supplier/cash-session).
- Crear venta con recursos de otra empresa bloqueado (sin efectos secundarios en stock/ventas).
- Crear venta mezclando company A con branch/terminal/session/product de B bloqueado.
- Abrir sesión de caja en register de otra empresa bloqueado.
- Movimiento de caja en sesión de otra empresa bloqueado.
- Movimiento inventario para producto/empresa ajena bloqueado.
- Gasto para empresa/categoría/sesión ajena bloqueado.
- Purchase order para proveedor/empresa ajena bloqueado.
- Void/return de venta de otra empresa bloqueado.
- Branch scope/cross-branch (existente).

## Correcciones aplicadas (sesión previa, ya en HEAD)
- Frontend envía `X-Company-Id`/`X-Branch-Id`.
- Backend acepta header/filtro por company en listados clave.
- `MembershipSerializer` valida que branch pertenezca a company.
- Usuarios/membresías/sucursales listados scoped por empresa activa.

## Brechas restantes
- Falta matriz automatizada de IDOR **create/update/delete** para TODOS los endpoints (incluye terminals/cash-registers/cash-movements detail, purchase receipts, supplier payments, categories, branches update/delete, memberships).
- Falta prueba explícita manipulando `X-Company-Id` header contradictorio + payload IDs.
- Falta prueba de usuario sin membresía activa (no solo otra empresa).
- Falta revisión uniforme de `retrieve` para evitar 200/403 inconsistente (se observó 404 en varios casos, aceptable; falta policy).
- No se ejecutó pentest manual completo.

## Dictamen
**PASS PARCIAL** (casos críticos probados y pasando; falta cobertura exhaustiva por endpoint/acción).
