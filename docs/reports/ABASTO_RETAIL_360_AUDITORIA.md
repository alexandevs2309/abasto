# ABASTO Retail 360 — Auditoría Integral

Fecha: 2026-03-12  
Repositorio: `alexandevs2309/abasto`  
Rama/HEAD auditado: `main` @ `bf22b22`  
Tipo: auditoría técnica/funcional basada en código y pruebas ejecutables (sin certificación fiscal ni visual GUI real)

## 1. Estado inicial

- Working tree limpio al auditar (`git status` vacío).
- Monorepo con backend Django/DRF, frontend Angular, desktop Tauri, docs y scripts.
- Último commit auditado: `bf22b22 feat: mejoras UX caja/POS, aislamiento tenant y flujo de usuarios`.

## 2. Hallazgos críticos

| ID | Hallazgo | Evidencia | Impacto |
|---|---|---|---|
| C-01 | Offline-first no certificado para dominio comercial | sync solo push/pull/ack/outbox/inbox; sin aplicación remota de ventas/inventario/caja | Alto: riesgo de pérdida/inconsistencia si se promete offline |
| C-02 | Fiscal DGII/e-CF no implementado | no hay módulo e-CF/firmado/envío/recepción | Alto: no vendible como fiscal RD |
| C-03 | Validación cross-company por payload no auditada completa | pruebas de listado ok; faltan pruebas create/update IDOR en todos módulos | Alto seguridad |
| C-04 | UX operativa confusa (caja/registradora/sesión/setup) | evidencia en código/UI y reporte de usuario | Alto operación diaria |

## 3. Hallazgos altos/medios/bajos

### Altos
- A-01: POS no imprimía ticket automáticamente al confirmar (corregido en código: navega a ticket `?print=1`).
- A-02: cierre de caja no mostraba esperado/diferencia/sobra-falta de forma clara (corregido en código).
- A-03: POS redirigía a setup cuando faltaba caja (confuso) (corregido a `/cash?open=1`).
- A-04: listas mezclaban contexto multiempresa sin header; se añadió `X-Company-Id/X-Branch-Id` y soporte backend.
- A-05: registro no existía en login (corregido con `/auth/register/`).
- A-06: membresía permitía sucursal de otra empresa (corregido con validación serializer).

### Medios
- M-01: reportes/KPIs calculados en frontend con paginación limitada.
- M-02: permisos/capacidades dependen de cobertura por endpoint; falta matriz completa automatizada.
- M-03: sync CORS bloqueó headers nuevos (corregido en settings; requiere reinicio backend).
- M-04: usuarios sin membresía/flujo de asignación confuso (corregido a flujo un paso).

### Bajos
- B-01: textos técnicos en UI (parcialmente limpiado).
- B-02: duplicidad de rutas de configuración.
- B-03: falta E2E/visual regression.

## 4. Correcciones aplicadas (en esta sesión, ya commit/push por autorización explícita)

- Login: registro de cuenta+negocio, recordar usuario.
- Usuarios: crear/editar/eliminar-desactivar, teléfono, rol+sucursal en un paso.
- Aislamiento: filtro por `?company=`/`X-Company-Id` en listados clave; frontend envía headers; validación branch-company.
- Caja: muestra esperado/contado/diferencia (sobra/falta/cuadra), evita confusión de apertura, filtra por caja activa.
- POS: redirección a caja, auto-ticket al confirmar.
- CORS: permite `x-company-id`, `x-branch-id`.
- Prueba nueva: `backend/tests/test_tenant_isolation_critical.py`.

## 5. Archivos modificados

Ver commit `bf22b22` (102 archivos, +8169/-944). Incluye backend, frontend, desktop tauri, docs, tests, migraciones.

## 6. Pruebas ejecutadas

- Backend: `99 passed, 11 skipped` (suite completa ejecutada en sesión; skips Postgres).
- Aislamiento: `8 passed`.
- Frontend: `npm run build` PASS.
- Tauri: `cargo check` PASS.

## 7. Evidencia visual

- No se capturaron pantallas reales en esta auditoría (sin ejecución GUI controlada). 
- Carpeta creada: `docs/reports/evidence/retail-360/` (sin capturas nuevas).

## 8. Brechas no resueltas

- Certificación offline real de dominio.
- DGII/e-CF.
- E2E UI y pruebas de usabilidad medidas.
- Concurrencia Postgres en este entorno (script disponible).
- Periféricos retail nativos.
- Auditoría IDOR completa create/update.

## 9. Riesgos

- **Datos/integridad**: bajo-medio en flujos probados; medio-alto en rutas no cubiertas por pruebas de aislamiento payload.
- **Operación**: confusión si se usan múltiples cajas registradoras/sucursales sin guía.
- **Comercial**: vender como “supermercado completo/offline/fiscal” sería engañoso.

## 10. Porcentaje por dominio (justificado, no certificación comercial)

| Dominio | Peso | Puntaje | Justificación |
|---|---:|---:|---|
| POS, ventas, pagos y devoluciones | 20% | 68% | flujo real + tests; faltan E2E/periféricos/concurrencia PG |
| Inventario y almacenes | 15% | 60% | ledger y tests; faltan lotes/almacenes/contaje avanzado |
| Compras y proveedores | 12% | 62% | PO/GRN/CxP funcional; faltan devoluciones proveedor/valuación cerrada |
| Caja y operaciones financieras | 10% | 70% | apertura/cierre/movimientos/arqueo; UX mejorada |
| Clientes y crédito | 8% | 66% | crédito/límite/abonos/aging básico |
| Fiscalidad dominicana | 10% | 5% | no implementado |
| UI/UX y productividad | 15% | 58% | mejorada pero sin validación visual/E2E |
| Seguridad y multiempresa | 5% | 64% | base sólida; faltan pruebas IDOR completas |
| Offline y periféricos | 5% | 35% | base sync/transporte; sin dominio offline certificado |

**Puntaje ponderado global (técnico, no comercial): 56.5%**.

## 11. Dictamen

- **Dictamen global:** **PASS PARCIAL**.
- **ABASTO Colmado:** PASS PARCIAL (apto para piloto controlado, no fiscal/offline total).
- **ABASTO Minimarket:** FAIL (brechas operativas/periféricos/reportes/promos).
- **ABASTO Supermercado:** FAIL (brechas de escala, almacenes, lotes, balanza, multi-caja madura).
- **Seguridad:** PASS PARCIAL.
- **Integridad comercial:** PASS PARCIAL.
- **UI/UX:** PASS PARCIAL.
- **Operación desktop:** NO VERIFICABLE / PARCIAL.
- **Fiscalidad dominicana:** NO IMPLEMENTADO.

## 12. Próxima misión recomendada

1. Ejecutar `scripts/test_postgres_temp.sh` y registrar evidencia.
2. Suite de pruebas IDOR create/update cross-company por módulo.
3. Validación visual guiada en Tauri (capturas reales) del flujo colmado: registro -> abrir caja -> vender -> ticket -> cerrar.
4. Simplificar modelo visible de caja/registradora/terminal.
5. Definir alcance offline real (qué operaciones soporta sin servidor) y etiquetarlo en UI.
