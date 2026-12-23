# ABASTO P0 Final Gate — Matriz IDOR

Fecha: 2026-03-12
HEAD base: bf22b22 (sin commit). Pruebas nuevas locales agregadas.

## Metodología
- Pruebas API automatizadas (Empresa A ataca Empresa B).
- Se verificó código HTTP (403/404/400/405 según contrato) y ausencia de efectos secundarios.
- Se probó header `X-Company-Id` contradictorio, membresía revocada y usuario sin membresía.

## Cobertura ejecutada (automatizada)

| Recurso/acción | Escenario | Resultado | Evidencia |
|---|---|---|---|
| Companies/Branches GET | A no ve B | PASS | `test_api_tenant_isolation.py` |
| Branch POST cross-company | A crea en B | PASS | `test_api_tenant_isolation.py` |
| Categories GET/POST cross-company | A ve/crea en B | PASS | `test_tenant_isolation_critical.py`, `test_p0_final_idor_matrix.py` |
| Products GET/PATCH/detail cross-company | A ve/modifica/lee B | PASS | `test_tenant_isolation_critical.py`, `test_p0_final_idor_matrix.py`, `test_p0_idor_security.py` |
| Customers GET/PATCH/detail cross-company | A ve/modifica/lee B | PASS | idem |
| Sales GET/confirm mixed/void cross-company | A ve/confirma/anula B | PASS | `test_tenant_isolation_critical.py`, `test_p0_idor_security.py` |
| Cash sessions GET/detail/open cross-company | A ve/abre B | PASS | idem |
| Cash movement create other session | A mueve caja B | PASS | `test_p0_idor_security.py` |
| Inventory GET/create cross-company | A ve/crea mov. en B | PASS | idem |
| Suppliers GET/POST/detail cross-company | A ve/crea/lee B | PASS | critical/matrix/idor |
| Purchase orders GET/POST cross-company | A ve/crea B | PASS | critical/idor |
| Receive PO cross-company | A recibe PO de B | PASS (404/403) | `test_p0_final_idor_matrix.py` |
| Expenses GET/POST/PATCH/DELETE cross-company | A ve/crea/modifica/borra B | PASS (PATCH/DELETE 405 por contrato, sin efecto) | critical/idor/gaps |
| Supplier payment create cross-company | A paga en B | PASS | `test_p0_final_idor_gaps.py` |
| Terminal POST cross-company | A crea terminal B | PASS | `test_p0_final_idor_matrix.py` |
| Cash register POST cross-company | A crea caja B | PASS | `test_p0_final_idor_matrix.py` |
| Membership POST cross-company | A asigna usuario a B | PASS | `test_p0_final_idor_matrix.py` |
| Membership branch cross-company | branch B en company A | PASS | `test_p0_final_idor_matrix.py` |
| Membership PATCH/DELETE cross-company | A modifica/borra membresía B | PASS | `test_p0_final_idor_gaps.py` |
| Revoked membership access | membresía revocada | PASS (sin datos) | `test_p0_final_idor_gaps.py` |
| User without membership access/create | sin membresía | PASS | `test_p0_final_idor_gaps.py` |
| Sync push/pull sin membresía/revocada | acceso sync | PASS bloqueado | `test_p0_final_idor_gaps.py` |
| Sync revoked device/cross-company/token | device | PASS | `test_sync_api.py` |
| Header X-Company-Id mismatch | A envía header B | PASS no expone B | `test_p0_final_idor_matrix.py` |
| Branch scope | fuera de sucursal | PASS | `test_branch_security.py` |

## No evaluado / parcial

| Recurso/acción | Estado | Razón |
|---|---|---|
| User PATCH/DELETE cross-company (admin) | NO EVALUADO | modelo usuario global; requiere regla de negocio explícita |
| Supplier payment void/list detail cross-company | PARCIAL | create bloqueado; void/detail no test dedicado |
| Goods receipt GET detail cross-company | NO EVALUADO | list scoped; detail no test dedicado |
| Purchase order PATCH/cancel cross-company | PARCIAL | create/receive cubierto |
| Expense category PATCH/DELETE cross-company | NO EVALUADO | falta test |
| Terminals/CashRegisters PATCH/DELETE detail | NO EVALUADO | falta test |
| Cash movement detail/list isolation dedicada | PARCIAL | create bloqueado |
| Sync payload con relaciones ajenas (dominio) | NO APLICA/NO EVALUADO | sync actual almacena eventos (no aplica dominio remoto) |
| IDs anidados en devoluciones/pagos venta | PARCIAL | falta test dedicado |
| Acciones masivas/export/report endpoints | NO EVALUADO | no inventariados completamente |

## Resultado
- Nuevas pruebas P0 IDOR/gaps: **16 passed** (`test_p0_idor_security.py` + `test_p0_final_idor_matrix.py` + `test_p0_final_idor_gaps.py`).
- Tenant/branch previas: **8 passed**.
- No se confirmaron IDOR críticos nuevos en los casos ejecutados.

## Dictamen
**PASS PARCIAL** (brechas críticas reportadas cubiertas en su mayoría; no exhaustivo total).
