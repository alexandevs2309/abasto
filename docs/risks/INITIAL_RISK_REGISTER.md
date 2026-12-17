# Registro Inicial de Riesgos — COLMADO OS

- **Fecha:** 2026-12-15
- **Estado:** Activo (Fase 0)

| ID | Riesgo | Tipo | Prob. | Impacto | Mitigación | Dueño | Estado |
|---|---|---|---:|---:|---|---|---|
| R-001 | Pérdida/duplicación de ventas por sync defectuosa | Técnico | Media | Crítico | Outbox/inbox, idempotencia, pruebas de caos, auditoría | Arquitectura | Abierto |
| R-002 | Conflictos de inventario entre sucursales | Técnico/Negocio | Alta | Alto | Ledger de movimientos, reglas por agregado, reconciliación | Dominio | Abierto |
| R-003 | Incumplimiento fiscal por interpretación incorrecta DGII | Legal/Fiscal | Media | Crítico | Módulo fiscal desacoplado, verificación oficial, experto fiscal, no afirmar cumplimiento | Fiscal | Abierto |
| R-004 | Complejidad Tauri + Python sidecar en 3 OS | Técnico | Media | Alto | PoC Fase 1, empaquetado temprano, CI multi-OS | Plataforma | Abierto |
| R-005 | Hardware heterogéneo (impresoras/básculas) falla en campo | Operativo | Alta | Alto | Device Bridge, adaptadores, matriz de compatibilidad, pilotos | Hardware | Abierto |
| R-006 | Aislamiento multiempresa defectuoso | Seguridad | Baja/Media | Crítico | company_id obligatorio, tests de acceso cruzado, revisión | Seguridad | Abierto |
| R-007 | Uso de float en dinero causa inconsistencias | Técnico | Baja | Alto | Decimal/enteros, lint/reglas, tests | Backend | Abierto |
| R-008 | UI POS lenta en equipos modestos | UX/Performance | Media | Alto | presupuesto rendimiento, pruebas en hardware bajo, diseño simple | Frontend | Abierto |
| R-009 | Pérdida de datos por falta de backups probados | Operativo | Media | Crítico | backups automáticos + pruebas de restauración | Ops | Abierto |
| R-010 | Cambios normativos DGII/e-CF | Fiscal | Media | Alto | monitoreo normativo, capa desacoplada, configuración | Fiscal | Abierto |
| R-011 | Dependencia de conectividad para funciones críticas | Producto | Media | Alto | diseño offline-first, modo LAN/local | Arquitectura | Abierto |
| R-012 | Scope creep (intentar construir todo) | Gestión | Alta | Alto | roadmap por fases, MVP, aprobación humana | Producto | Abierto |
| R-013 | Datos sensibles en logs/backups | Seguridad/Privacidad | Media | Alto | enmascarado, políticas retención, acceso mínimo | Seguridad | Abierto |
| R-014 | Deuda técnica por "atajos" en núcleo | Técnico | Media | Alto | AGENTS.md, ADRs, revisión, tests | Ingeniería | Abierto |
| R-015 | Reloj desincronizado en terminales | Técnico | Media | Medio | UTC, detección skew, orden por secuencia/origen | Sync | Abierto |
