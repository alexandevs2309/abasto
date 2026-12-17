# Decision Log — COLMADO OS

| ID | Fecha | Decisión | Estado | Referencia |
|---|---|---|---|---|
| D-001 | 2026-12-15 | Usar monolito modular (no microservicios) | Aceptada | ADR-0001 |
| D-002 | 2026-12-15 | Stack base: Angular, Tauri, Python/Django/DRF, PostgreSQL, SQLite, Redis/Celery condicional | Aceptada (propuesta) | ADR-0002 |
| D-003 | 2026-12-15 | Offline-first con Outbox/Inbox e idempotencia | Aceptada | ADR-0003 |
| D-004 | 2026-12-15 | PostgreSQL central + SQLite local | Aceptada | ADR-0004 |
| D-005 | 2026-12-15 | Fiscalidad RD desacoplada, estado fiscal independiente | Aceptada | ADR-0005 |
| D-006 | 2026-12-15 | Dinero en decimal/entero menor, nunca float | Aceptada | AGENTS.md |
| D-007 | 2026-12-15 | No last-write-wins para ventas/pagos/inventario/caja | Aceptada | AGENTS.md |
| D-008 | 2026-12-15 | Fase 0 solo documentación/fundación, sin código de negocio | Aceptada | Mandato |
| D-009 | 2026-12-15 | Licencia del proyecto | Pendiente | Propietario |
| D-010 | 2026-12-15 | Estrategia exacta de empaquetado Tauri + Python sidecar | Pendiente PoC | Fase 1 |
| D-011 | 2026-12-15 | Proveedor/modelo de firma digital e-CF | Pendiente | Fase 1/Legal |
| D-012 | 2026-12-15 | Modelo de tenancy cloud (schema compartido vs DB por tenant) | Pendiente | Fase 1 |
| D-013 | 2026-12-15 | Política de numeración fiscal/secuencias en contingencia | Pendiente verificación DGII | Fiscal |
| D-014 | 2026-12-15 | Cifrado local de SQLite (SQLCipher/OS) | Pendiente | Fase 1 |
| D-015 | 2026-12-15 | Propietario autoriza inicio de Fase 1 | Aceptada | Instrucción directa usuario |
| D-016 | 2026-12-15 | Tauri 2 confirmado como plataforma desktop principal; Rust capa nativa pequeña; IPC allowlist/capabilities mínimas; sin duplicar reglas de negocio en Rust/frontend | Aceptada | ADR-0006 |
| D-017 | 2026-12-15 | Backend local: evaluar A (Tauri administra backend) vs B (servicio local independiente para LAN); PoC en Fase 1 | Pendiente PoC | ADR-0006 |
| D-018 | 2026-12-15 | PoC backend local: recomendar Opción B (servicio local independiente) como base; A como empaquetado opcional. Pendiente validación build Tauri | Propuesta | docs/TAURI_SIDECAR_POC.md |
| D-019 | 2026-12-16 | Metodología oficial: desarrollo secuencial por capas (Backend -> Contratos API -> Frontend -> Integración/E2E). No mezclar capas. | Aceptada | ADR-0007 |
| D-020 | 2026-12-16 | Reconciliación de inventario: `stock_qty` es proyección; fuente de verdad = suma de `InventoryMovement`. Reconstrucción controlada auditada, sin movimientos artificiales. | Aceptada (parcial) | apps/inventory/services.py |
