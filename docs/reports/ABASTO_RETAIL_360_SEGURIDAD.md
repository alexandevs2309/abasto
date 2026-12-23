# ABASTO Retail 360 — Seguridad y Aislamiento

Fecha: 2026-03-12
HEAD: `bf22b22`

## Hallazgos y estado

| Control | Estado | Evidencia | Riesgo |
|---|---|---|---|
| Autenticación por token DRF | Implementado | `auth/login`, `register`, `logout`, `me` | Medio: revisar expiración/rotación tokens |
| RBAC por capacidades | Implementado | `core/permissions.py`, `identity` capabilities | Medio: cobertura depende de cada endpoint |
| Aislamiento por empresa (listados) | Implementado parcial-alto | filtros por membership + `X-Company-Id` | Medio: multi-empresa mezcla si falta contexto (mitigado) |
| Aislamiento por sucursal | Implementado parcial | `scoped_branch_ids/enforce_branch_scope` en operaciones sensibles | Alto: no uniforme en todos los módulos |
| IDOR cross-company por payload | Parcial/no probado completo | validaciones en algunos serializers/servicios | Alto |
| Validación branch pertenece a company | Mejorado | `MembershipSerializer.validate`, cash terminal/register validan | Medio |
| CORS | Corregido | `CORS_ALLOW_HEADERS` incluye `x-company-id/x-branch-id` | Bajo tras reinicio backend |
| Secretos en repo | No observado en cambios auditados | git status limpio, no .env commiteado | Medio |
| Auditoría de acciones | Parcial | `AuditLog`/servicio en varias operaciones | Medio |
| CSRF/XSS/SQLi | Parcial | Django/DRF/ORM mitigan base; no pentest | Medio |
| Rate limit login | Existe (throttle) | `auth_views.py` | Bajo |

## Pruebas de seguridad ejecutadas
- `test_api_tenant_isolation.py` PASS.
- `test_tenant_isolation_critical.py` PASS (nuevo).
- `test_branch_security.py` PASS.

## Brechas prioritarias
1. Pruebas IDOR create/update cross-company para ventas, caja, inventario, compras, gastos, clientes.
2. Validar en todos los serializers que FKs (branch/terminal/register/customer/product/supplier) pertenezcan a la misma company.
3. Revisar endpoints de detalle/retrieve por objeto para 404/403 consistente sin fuga.
4. Política de tokens/sesiones (expiración, revocación, rotación).
5. Endurecer permisos de acciones sensibles (void/refund/cancel) y auditoría obligatoria.
