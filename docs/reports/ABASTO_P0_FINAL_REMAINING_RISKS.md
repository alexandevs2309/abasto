# ABASTO P0 Final Gate — Riesgos Restantes

Fecha: 2026-03-12

## Abiertos
1. **IDOR no exhaustivo total** (medio): faltan users/membership delete-update casos límite, supplier payment void/detail, receipt detail, expense category, terminal/register patch/delete, nested IDs devoluciones/pagos.
2. **Validación GUI Tauri real** (alto para piloto): no ejecutada por agente; requiere corrida manual con capturas.
3. **Stress/concurrencia alta** (medio): probado con 2 hilos.
4. **Caída de proceso/SIGKILL** (medio): no simulada.
5. **Offline comercial** (alto si se promete): solo transporte.
6. **Fiscal DGII/e-CF** (bloqueante fiscal).
7. **Periféricos reales** (medio).

## Mitigados en esta misión
- Atomicidad recepción de compra y pago proveedor ante fallo intermedio (fix + tests PG).
- Atomicidad venta (ya probado).
- IDOR gaps críticos añadidos: membership update/delete cross-company, expense patch/delete, supplier payment cross-company create, revoked/no-membership access, sync revocado/sin membresía.
- Suite PG completa final: 139 passed.
